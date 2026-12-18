// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest"

// A page where the code that shows a popup hasn't loaded yet, as on a first
// visit, which the setup file loads for every other test.
async function page() {
  const { createStore } = await import("../src/foundation/kernel/store")
  const { createPopupLayer, modalTriple, pageFreeze, shownCode } =
    await import("../src/foundation/popups/popup")
  return { createStore, createPopupLayer, modalTriple, pageFreeze, shownCode }
}

// jsdom has no layout, so nothing scrolls.
Element.prototype.scrollTo ??= () => {}

// Browsers reflect `inert` to the attribute, which an agent reads. jsdom doesn't.
Object.defineProperty(HTMLElement.prototype, "inert", {
  configurable: true,
  get(this: HTMLElement) {
    return this.hasAttribute("inert")
  },
  set(this: HTMLElement, value: boolean) {
    this.toggleAttribute("inert", value)
  },
})

const unbinds: (() => void)[] = []
const settle = () => new Promise((done) => setTimeout(done))

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  vi.doUnmock("../src/foundation/popups/popup-shown")
  vi.doUnmock("../src/foundation/popups/modal")
  unbinds.splice(0).forEach((unbind) => unbind())
  document.body.replaceChildren()
})

async function popover(open = false, modal = false) {
  const { createStore, createPopupLayer, modalTriple, ...codes } = await page()
  const trigger = document.body.appendChild(document.createElement("button"))
  const el = document.body.appendChild(document.createElement("div"))
  const field = el.appendChild(document.createElement("input"))
  const completed: boolean[] = []
  const store = createStore({ open, mounted: open }, [])
  const popup = createPopupLayer({
    preset: modal ? "dialog" : "popover",
    store,
    trigger: () => trigger,
    close: () => store.set({ open: false }),
    modal: () => modalTriple(modal),
    onOpenChangeComplete: (opened) => completed.push(opened),
  })
  // jsdom shows no popover, and nothing in one that isn't showing takes focus.
  const bind = (inline = false) =>
    unbinds.push(popup.bind(el, { inline, initialFocus: () => field }))
  return { ...codes, trigger, el, field, store, popup, completed, bind }
}

test("content that opens before the popup code loaded stays hidden until it has", async () => {
  const { el, store, popup, shownCode, bind } = await popover()
  popup.opening("pointer")
  store.set({ open: true })
  bind()
  expect(shownCode.loaded()).toBeUndefined()
  expect(el.hidden).toBe(true)
  expect(popup.element()).toBeUndefined()

  await shownCode.load()
  await settle()
  expect(el.hidden).toBe(false)
  expect(el.getAttribute("popover")).toBe("manual")
  expect(popup.element()).toBe(el)
  expect(popup.layer()).toBeDefined()
})

test("a render that shows the waiting content hides it again", async () => {
  const { el, store, popup, bind } = await popover()
  popup.opening("pointer")
  store.set({ open: true })
  bind()
  el.hidden = false
  await Promise.resolve()
  expect(el.hidden).toBe(true)
})

test("focus moves in once the content shows", async () => {
  const { field, store, popup, shownCode, bind } = await popover()
  popup.opening("keyboard")
  store.set({ open: true })
  bind(true)
  expect(document.activeElement).not.toBe(field)

  await shownCode.load()
  await settle()
  expect(document.activeElement).toBe(field)
})

test("content open from the start stays hidden until the code loads", async () => {
  const { el, popup, shownCode, bind } = await popover(true)
  bind()
  expect(el.hidden).toBe(true)

  await shownCode.load()
  await settle()
  expect(el.hidden).toBe(false)
  expect(el.getAttribute("popover")).toBe("manual")
  expect(popup.element()).toBe(el)
})

test("a backdrop stays hidden with the content, whichever binds first", async () => {
  const { el, store, popup, shownCode } = await popover()
  const early = document.body.appendChild(document.createElement("div"))
  const late = document.body.appendChild(document.createElement("div"))
  popup.opening("pointer")
  store.set({ open: true })
  unbinds.push(popup.bind(el, { backdrop: () => early }))
  unbinds.push(popup.backdrop(late))
  expect([early.hidden, late.hidden]).toEqual([true, true])

  await shownCode.load()
  await settle()
  expect(early.hidden).toBe(false)
})

test("a field that took focus as the content mounted has it again once the content shows", async () => {
  const { el, field, store, popup, shownCode } = await popover()
  const other = el.appendChild(document.createElement("input"))
  popup.opening("pointer")
  store.set({ open: true })
  other.focus()
  unbinds.push(popup.bind(el, { inline: true, initialFocus: () => field }))

  await shownCode.load()
  await Promise.resolve()
  expect(document.activeElement).toBe(other)
})

test("a popup whose code fails to load closes, and the next open loads it again", async () => {
  vi.doMock("../src/foundation/popups/popup-shown", () => {
    throw new Error("offline")
  })
  const { el, store, popup, shownCode, bind } = await popover()
  popup.opening("pointer")
  store.set({ open: true })
  bind()
  await vi.waitFor(() => expect(store.get().open).toBe(false))
  expect(shownCode.loaded()).toBeUndefined()

  vi.doUnmock("../src/foundation/popups/popup-shown")
  unbinds.splice(0).forEach((unbind) => unbind())
  popup.opening("pointer")
  store.set({ open: true })
  bind()
  await vi.waitFor(() => expect(el.getAttribute("popover")).toBe("manual"))
})

test("kept content whose code failed to load shows on the next open", async () => {
  vi.doMock("../src/foundation/popups/popup-shown", () => {
    throw new Error("offline")
  })
  const { el, store, popup, shownCode, bind } = await popover()
  bind()
  await settle()
  expect(shownCode.loaded()).toBeUndefined()

  vi.doUnmock("../src/foundation/popups/popup-shown")
  popup.opening("pointer")
  store.set({ open: true })
  await vi.waitFor(() => expect(el.getAttribute("popover")).toBe("manual"))
  expect(popup.element()).toBe(el)
})

test("a popup that closed while its code loaded never shows", async () => {
  const { el, store, popup, completed, shownCode, bind } = await popover()
  popup.opening("pointer")
  store.set({ open: true })
  bind()
  store.set({ open: false })
  expect(store.get().mounted).toBe(false)
  expect(completed).toEqual([false])

  await shownCode.load()
  await settle()
  expect(el.hasAttribute("popover")).toBe(false)
  expect(popup.element()).toBeUndefined()
})

test("content that left while its code loaded never shows", async () => {
  const { el, store, popup, shownCode, bind } = await popover()
  popup.opening("pointer")
  store.set({ open: true })
  bind()
  unbinds.splice(0).forEach((unbind) => unbind())

  await shownCode.load()
  await settle()
  expect(el.hasAttribute("popover")).toBe(false)
  expect(popup.element()).toBeUndefined()
})

test("a modal popup waits for the page freeze too, and freezes the page once shown", async () => {
  const { trigger, el, store, popup, pageFreeze, shownCode, bind } =
    await popover(false, true)
  popup.opening("pointer")
  store.set({ open: true })
  bind()
  await shownCode.load()
  await pageFreeze.load()
  await settle()
  expect(el.getAttribute("popover")).toBe("manual")
  await vi.waitFor(() => expect(trigger.inert).toBe(true))

  store.set({ open: false })
  expect(trigger.inert).toBe(false)
})

test("the element shown in the content's place stays hidden with it", async () => {
  const { el, store, popup, shownCode } = await popover()
  const viewport = document.body.appendChild(document.createElement("div"))
  viewport.append(el)
  popup.opening("pointer")
  store.set({ open: true })
  unbinds.push(popup.bind(el, { host: () => viewport }))
  expect(viewport.hidden).toBe(true)
  viewport.hidden = false
  await Promise.resolve()
  expect(viewport.hidden).toBe(true)
  await shownCode.load()
  await settle()
  expect(viewport.hidden).toBe(false)
})

test("content that binds again while its code loads stays hidden after the first unbinds", async () => {
  const { el, store, popup, shownCode } = await popover()
  const moved = document.body.appendChild(document.createElement("div"))
  popup.opening("pointer")
  store.set({ open: true })
  const first = popup.bind(el)
  unbinds.push(popup.bind(moved))
  first()
  moved.hidden = false
  await Promise.resolve()
  expect(moved.hidden).toBe(true)
  await shownCode.load()
})

test("a popup whose code fails to load gives focus a field in it took back to the trigger", async () => {
  vi.doMock("../src/foundation/popups/popup-shown", () => {
    throw new Error("offline")
  })
  const { trigger, el, field, store, popup } = await popover()
  popup.opening("pointer")
  store.set({ open: true })
  field.focus()
  unbinds.push(popup.bind(el, { inline: true }))
  await vi.waitFor(() => expect(store.get().open).toBe(false))
  expect(document.activeElement).toBe(trigger)
  vi.doUnmock("../src/foundation/popups/popup-shown")
})

test("a popup whose code fails to load leaves focus where the user moved it since", async () => {
  vi.doMock("../src/foundation/popups/popup-shown", () => {
    throw new Error("offline")
  })
  const { el, field, store, popup } = await popover()
  const other = document.body.appendChild(document.createElement("input"))
  popup.opening("pointer")
  store.set({ open: true })
  field.focus()
  unbinds.push(popup.bind(el, { inline: true }))
  other.focus()
  await vi.waitFor(() => expect(store.get().open).toBe(false))
  expect(document.activeElement).toBe(other)
})

test("a controlled popup whose code fails to load gives focus back before its parent closes it", async () => {
  vi.doMock("../src/foundation/popups/popup-shown", () => {
    throw new Error("offline")
  })
  const { createStore, createPopupLayer, modalTriple } = await page()
  const trigger = document.body.appendChild(document.createElement("button"))
  const el = document.body.appendChild(document.createElement("div"))
  const field = el.appendChild(document.createElement("input"))
  const store = createStore({ open: false, mounted: false }, [])
  let asked = false
  const popup = createPopupLayer({
    preset: "popover",
    store,
    trigger: () => trigger,
    close: () => (asked = true),
    modal: () => modalTriple(false),
  })
  popup.opening("pointer")
  store.set({ open: true })
  field.focus()
  unbinds.push(popup.bind(el, { inline: true }))
  await vi.waitFor(() => expect(asked).toBe(true))
  expect(store.get().open).toBe(true)
  expect(document.activeElement).toBe(trigger)
})

// A popover that isn't modal at first, with the page freeze's code not loaded.
async function turnsModal(stays = false) {
  const { createStore, createPopupLayer, modalTriple, ...codes } = await page()
  const trigger = document.body.appendChild(document.createElement("button"))
  const el = document.body.appendChild(document.createElement("div"))
  const store = createStore({ open: false, mounted: false }, [])
  const mode = { modal: false }
  const popup = createPopupLayer({
    preset: "dialog",
    store,
    trigger: () => trigger,
    close: (_reason, { focus }) => {
      if (!stays) {
        popup.returnFocus(focus)
        store.set({ open: false })
      }
    },
    modal: () => modalTriple(mode.modal),
  })
  const open = () => {
    popup.opening("pointer")
    store.set({ open: true })
    unbinds.push(popup.bind(el, { inline: true }))
  }
  return { ...codes, trigger, el, store, popup, mode, open }
}

test("a backdrop that binds while content shown before waits for code stays hidden", async () => {
  const { store, popup, mode, open, shownCode, pageFreeze } = await turnsModal()
  open()
  await shownCode.load()
  await settle()
  store.set({ open: false })
  unbinds.splice(0).forEach((unbind) => unbind())

  mode.modal = true
  const backdrop = document.body.appendChild(document.createElement("div"))
  open()
  unbinds.push(popup.backdrop(backdrop))
  expect(backdrop.hidden).toBe(true)
  await pageFreeze.load()
})

test("a popup that turns modal while shown closes when the page freeze fails to load", async () => {
  vi.doMock("../src/foundation/popups/modal", () => {
    throw new Error("offline")
  })
  const { trigger, el, store, popup, mode, open, shownCode } =
    await turnsModal()
  const field = el.appendChild(document.createElement("input"))
  open()
  await shownCode.load()
  await settle()
  field.focus()
  mode.modal = true
  popup.updateModal()
  await vi.waitFor(() => expect(store.get().open).toBe(false))
  expect(document.activeElement).toBe(trigger)
  vi.doUnmock("../src/foundation/popups/modal")
})

// A checkbox on the page behind the popup, and an agent's try at checking it.
async function background(into: Element = document.body) {
  const { checkbox } = await import("../src/components/checkbox/checkbox")
  const { bind } = await import("../src/foundation/kernel/part")
  const { createAgent } = await import("../src/page/agent/agent")
  const terms = checkbox({ id: "terms" })
  const label = into.appendChild(document.createElement("label"))
  const box = label.appendChild(document.createElement("button"))
  label.append("Accept the terms")
  unbinds.push(bind(terms.part("root"), box), () => terms.destroy())
  const agent = createAgent()
  const check = async () =>
    (
      await agent.act({
        steps: [
          { ref: "Accept the terms", action: "setChecked", args: [true] },
        ],
      })
    ).error?.message
  return { terms, agent, check }
}

test("an agent finds the page covered while a popup that turned modal waits for the page freeze", async () => {
  let arrive = () => {}
  const arrived = new Promise<void>((done) => (arrive = done))
  vi.doMock("../src/foundation/popups/modal", async (original) => {
    await arrived
    return original()
  })
  const { store, popup, mode, open, shownCode, pageFreeze } = await turnsModal()
  open()
  await shownCode.load()
  await settle()
  const { terms, agent, check } = await background()
  mode.modal = true
  popup.updateModal()
  expect(await check()).toMatch(/is behind/)
  const waiting = agent.snapshot()

  arrive()
  await pageFreeze.load()
  await settle()
  expect(await check()).toMatch(/is behind/)
  expect(terms.get().checked).toBe(false)
  expect(agent.snapshot()).toEqual(waiting)

  store.set({ open: false })
  expect(agent.snapshot()).not.toEqual(waiting)
  expect(await check()).toBeUndefined()
  expect(terms.get().checked).toBe(true)
})

test("an agent finds the page covered for as long as a modal popup whose page freeze failed stays open", async () => {
  vi.doMock("../src/foundation/popups/modal", () => {
    throw new Error("offline")
  })
  const { store, popup, mode, open, shownCode, pageFreeze } =
    await turnsModal(true)
  open()
  await shownCode.load()
  await settle()
  const { terms, check } = await background()
  mode.modal = true
  popup.updateModal()
  await pageFreeze.load().catch(() => {})
  await settle()
  expect(store.get().open).toBe(true)
  expect(await check()).toMatch(/is behind/)
  expect(terms.get().checked).toBe(false)

  store.set({ open: false })
  expect(await check()).toBeUndefined()
})

// The modal code held back until `arrive` is called, as on a slow connection.
function slowFreeze() {
  let arrive = () => {}
  const arrived = new Promise<void>((done) => (arrive = done))
  vi.doMock("../src/foundation/popups/modal", async (original) => {
    await arrived
    return original()
  })
  return () => arrive()
}

test.each([
  ["a toast region", () => document.createElement("section")],
  [
    "a live region",
    () => {
      const region = document.createElement("div")
      region.setAttribute("role", "status")
      return region
    },
  ],
])(
  "an agent still reaches %s while a popup that turned modal waits for the page freeze",
  async (name, create) => {
    const arrive = slowFreeze()
    const { bindPersistentLayer } =
      await import("../src/foundation/platform/layers")
    const { popup, mode, open, shownCode, pageFreeze } = await turnsModal()
    const region = document.body.appendChild(create())
    if (name === "a toast region") {
      unbinds.push(bindPersistentLayer(region))
    }
    open()
    await shownCode.load()
    await settle()
    const { terms, check } = await background(region)
    mode.modal = true
    popup.updateModal()
    expect(await check()).toBeUndefined()
    expect(terms.get().checked).toBe(true)
    arrive()
    await pageFreeze.load()
  }
)

test("a popup waiting for the page freeze covers what the freeze makes inert, not what holds the popup", async () => {
  const arrive = slowFreeze()
  const { coveredByModal } =
    await import("../src/foundation/popups/modal-inert")
  const { el, popup, mode, open, shownCode, pageFreeze } = await turnsModal()
  const panel = document.body.appendChild(document.createElement("div"))
  const beside = panel.appendChild(document.createElement("button"))
  panel.append(el)
  open()
  await shownCode.load()
  await settle()
  mode.modal = true
  popup.updateModal()
  const covered = () => [panel, beside, el].map(coveredByModal)
  expect(covered()).toEqual([false, true, false])

  arrive()
  await pageFreeze.load()
  await settle()
  expect(covered()).toEqual([false, false, false])
  expect([panel, beside, el].map((one) => one.inert)).toEqual([
    false,
    true,
    false,
  ])
})

test("an agent reaches the page again once a popup whose page freeze never loaded starts to close", async () => {
  vi.doMock("../src/foundation/popups/modal", () => {
    throw new Error("offline")
  })
  const { el, store, popup, mode, open, shownCode, pageFreeze } =
    await turnsModal(true)
  open()
  await shownCode.load()
  await settle()
  const { check } = await background()
  mode.modal = true
  popup.updateModal()
  await pageFreeze.load().catch(() => {})
  await settle()
  expect(await check()).toMatch(/is behind/)

  el.getAnimations = () => [
    { finished: new Promise(() => {}), cancel() {} } as unknown as Animation,
  ]
  store.set({ open: false })
  expect(store.get().mounted).toBe(true)
  expect(await check()).toBeUndefined()
})
