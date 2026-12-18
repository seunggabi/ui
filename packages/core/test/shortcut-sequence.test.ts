// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import {
  ariaKeyshortcuts,
  formatShortcut,
  matchesShortcut,
} from "../src/foundation/platform/platform"
import { createShortcuts } from "../src/foundation/shortcuts/create-shortcuts"

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

const press = (
  key: string,
  init: KeyboardEventInit = {},
  target: Element = document.body
) => {
  const event = new KeyboardEvent("keydown", {
    key,
    code: /^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : "",
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  })
  target.dispatchEvent(event)
  return event.defaultPrevented
}

test("a sequence runs when its steps are pressed one after the other", () => {
  const set = createShortcuts()
  const inbox = vi.fn()
  set.register("g then i", inbox)
  expect(press("g")).toBe(false)
  expect(press("i")).toBe(true)
  expect(inbox).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("a sequence waits a second for its next step", () => {
  const set = createShortcuts()
  const inbox = vi.fn()
  set.register("g then i", inbox)
  press("g")
  vi.advanceTimersByTime(1000)
  press("i")
  expect(inbox).not.toHaveBeenCalled()
  set.destroy()
})

test("another key between the steps breaks the sequence", () => {
  const set = createShortcuts()
  const inbox = vi.fn()
  set.register("g then i", inbox)
  press("g")
  press("x")
  press("i")
  expect(inbox).not.toHaveBeenCalled()
  press("g")
  press("i")
  expect(inbox).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("a modifier pressed between the steps leaves the sequence going", () => {
  const set = createShortcuts()
  const help = vi.fn()
  set.register("g then ?", help)
  press("g")
  press("Shift", { shiftKey: true })
  press("?", { code: "Slash", shiftKey: true })
  expect(help).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("a sequence can have more than two steps", () => {
  const set = createShortcuts()
  const deploy = vi.fn()
  set.register("d then e then v", deploy)
  press("d")
  press("e")
  expect(deploy).not.toHaveBeenCalled()
  press("v")
  expect(deploy).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("a shortcut on the first step of a sequence waits until the sequence can't follow", () => {
  const set = createShortcuts()
  const find = vi.fn()
  const files = vi.fn()
  set.register("f", find)
  set.register("f then h", files)
  expect(press("f")).toBe(true)
  expect(find).not.toHaveBeenCalled()
  press("h")
  expect(files).toHaveBeenCalledTimes(1)
  expect(find).not.toHaveBeenCalled()
  press("f")
  vi.advanceTimersByTime(1000)
  expect(find).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("a held shortcut runs as soon as the next press goes on to something else", () => {
  const set = createShortcuts()
  const find = vi.fn()
  const next = vi.fn()
  set.register("f", find)
  set.register("f then h", vi.fn())
  set.register("j", next)
  press("f")
  press("j")
  expect(find).toHaveBeenCalledTimes(1)
  expect(next).toHaveBeenCalledTimes(1)
  expect(find.mock.invocationCallOrder[0]).toBeLessThan(
    next.mock.invocationCallOrder[0]
  )
  set.destroy()
})

test("a held shortcut that was unregistered meanwhile doesn't run", () => {
  const set = createShortcuts()
  const find = vi.fn()
  const off = set.register("f", find)
  set.register("f then h", vi.fn())
  press("f")
  off()
  vi.advanceTimersByTime(1000)
  expect(find).not.toHaveBeenCalled()
  set.destroy()
})

test("a sequence of plain keys waits while someone types in a text field", () => {
  const set = createShortcuts()
  const inbox = vi.fn()
  set.register("g then i", inbox)
  const input = document.createElement("input")
  document.body.append(input)
  press("g", {}, input)
  press("i", {}, input)
  expect(inbox).not.toHaveBeenCalled()
  set.destroy()
})

test("a sequence with Command, Control or Option at every step runs in a text field", () => {
  const set = createShortcuts()
  const chord = vi.fn()
  set.register("ctrl+k then ctrl+s", chord)
  const input = document.createElement("input")
  document.body.append(input)
  press("k", { ctrlKey: true }, input)
  press("s", { ctrlKey: true }, input)
  expect(chord).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("a sequence sits beside other shortcuts for the same action", () => {
  const set = createShortcuts()
  const inbox = vi.fn()
  set.register("g then i mod+i", inbox)
  press("i", { ctrlKey: true })
  press("g")
  press("i")
  expect(inbox).toHaveBeenCalledTimes(2)
  set.destroy()
})

test("a hint shows a sequence's steps with a space between, and aria-keyshortcuts leaves it out", () => {
  const plain = (text: string) => text.replace(/[⁦⁩]/g, "")
  expect(plain(formatShortcut("g then i", false))).toBe("G I")
  expect(plain(formatShortcut("mod+k then mod+s", true))).toBe("⌘K ⌘S")
  expect(plain(formatShortcut("  g   then  i ", false))).toBe("G I")
  expect(ariaKeyshortcuts("g then i", false)).toBe("")
  expect(ariaKeyshortcuts("g then i mod+i", false)).toBe("Control+I")
})

test("a sequence never matches a single press", () => {
  const event = new KeyboardEvent("keydown", { key: "i", code: "KeyI" })
  expect(matchesShortcut(event, "g then i", false)).toBe(false)
})

test("list includes a sequence with its formatted hint", () => {
  const set = createShortcuts()
  set.register("g then i", () => {}, { description: "Go to inbox" })
  const [info] = set.list()
  expect(info.keys).toBe("g then i")
  expect(info.hint.replace(/[⁦⁩]/g, "")).toBe("G I")
  expect(info.ariaKeyshortcuts).toBe("")
  set.destroy()
})

test("a sequence in progress goes on when the page's only shortcut registers again", () => {
  const set = createShortcuts()
  const first = set.register("g then i", vi.fn())
  press("g")
  first()
  const inbox = vi.fn()
  set.register("g then i", inbox)
  press("i")
  expect(inbox).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("a held shortcut runs when the page's only shortcut registers again", () => {
  const set = createShortcuts()
  const first = set.register("g g then i", vi.fn())
  press("g")
  first()
  const go = vi.fn()
  set.register("g g then i", go)
  vi.advanceTimersByTime(1000)
  expect(go).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("a sequence in progress ends a second after its last shortcut left", () => {
  const set = createShortcuts()
  const first = set.register("g then i", vi.fn())
  press("g")
  first()
  vi.advanceTimersByTime(1000)
  const inbox = vi.fn()
  set.register("g then i", inbox)
  press("i")
  expect(inbox).not.toHaveBeenCalled()
  set.destroy()
})

test("a finished sequence wins over a shortcut on its last key", () => {
  const set = createShortcuts()
  const inbox = vi.fn()
  const info = vi.fn()
  set.register("g then i", inbox)
  set.register("i", info)
  press("g")
  press("i")
  expect(inbox).toHaveBeenCalledTimes(1)
  expect(info).not.toHaveBeenCalled()
  press("i")
  expect(info).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("a sequence that a longer one starts with waits for the longer one", () => {
  const set = createShortcuts()
  const two = vi.fn()
  const three = vi.fn()
  set.register("g then i", two)
  set.register("g then i then x", three)
  press("g")
  press("i")
  expect(two).not.toHaveBeenCalled()
  press("x")
  expect(three).toHaveBeenCalledTimes(1)
  expect(two).not.toHaveBeenCalled()
  press("g")
  press("i")
  vi.advanceTimersByTime(1000)
  expect(two).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("a held shortcut runs when the next press starts another sequence", () => {
  const set = createShortcuts()
  const go = vi.fn()
  const inbox = vi.fn()
  const help = vi.fn()
  set.register("g", go)
  set.register("g then i", inbox)
  set.register("h then k", help)
  press("g")
  press("h")
  expect(go).toHaveBeenCalledTimes(1)
  press("k")
  expect(help).toHaveBeenCalledTimes(1)
  expect(inbox).not.toHaveBeenCalled()
  set.destroy()
})

test("a held shortcut gets its press with the path it had", () => {
  const set = createShortcuts()
  const host = document.body.appendChild(document.createElement("div"))
  const button = host
    .attachShadow({ mode: "open" })
    .appendChild(document.createElement("button"))
  let target: EventTarget | undefined
  set.register("g", (event) => {
    target = event.composedPath()[0]
  })
  set.register("g then i", vi.fn())
  press("g", {}, button)
  vi.advanceTimersByTime(1000)
  expect(target).toBe(button)
  set.destroy()
})

test("a held shortcut registered again while it waits still runs", () => {
  const set = createShortcuts()
  const first = vi.fn()
  const again = vi.fn()
  const unregister = set.register("g then i", first)
  set.register("g then i then x", vi.fn())
  press("g")
  press("i")
  unregister()
  set.register("g then i", again)
  vi.advanceTimersByTime(1000)
  expect(first).not.toHaveBeenCalled()
  expect(again).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("a held shortcut that leaves while it waits doesn't run", () => {
  const set = createShortcuts()
  const go = vi.fn()
  const unregister = set.register("g", go)
  set.register("g then i", vi.fn())
  press("g")
  unregister()
  vi.advanceTimersByTime(1000)
  expect(go).not.toHaveBeenCalled()
  set.destroy()
})

test("the first step of a sequence held with a modifier is claimed from the browser", () => {
  const set = createShortcuts()
  const save = vi.fn()
  set.register("mod+k then mod+s", save)
  expect(press("k", { ctrlKey: true })).toBe(true)
  expect(press("s", { ctrlKey: true })).toBe(true)
  expect(save).toHaveBeenCalledTimes(1)
  set.destroy()
})

test("two held shortcuts both run, in the order they were pressed", () => {
  const set = createShortcuts()
  const ran: string[] = []
  set.register("g", () => ran.push("g"))
  set.register("i", () => ran.push("i"))
  set.register("g then i then x", () => ran.push("long"))
  press("g")
  press("i")
  expect(ran).toEqual([])
  vi.advanceTimersByTime(1000)
  expect(ran).toEqual(["g", "i"])
  press("g")
  press("i")
  press("x")
  expect(ran).toEqual(["g", "i", "long"])
  set.destroy()
})

test("a held shortcut runs before a sequence that began after it finishes", () => {
  const set = createShortcuts()
  const ran: string[] = []
  set.register("g", () => ran.push("g"))
  set.register("g then i then x", () => ran.push("long"))
  set.register("i then k", () => ran.push("i then k"))
  press("g")
  press("i")
  press("k")
  expect(ran).toEqual(["g", "i then k"])
  set.destroy()
})

test("a lock or AltGr key pressed between the steps leaves the sequence going", () => {
  for (const key of ["AltGraph", "CapsLock", "Fn", "NumLock"]) {
    const set = createShortcuts()
    const inbox = vi.fn()
    set.register("g then i", inbox)
    press("g")
    press(key)
    press("i")
    expect(inbox, key).toHaveBeenCalledTimes(1)
    set.destroy()
  }
})

test("a held shortcut that leaves doesn't hand its press to an older one", () => {
  const set = createShortcuts()
  const page = vi.fn()
  const panel = vi.fn()
  set.register("g", page)
  set.register("g then i", vi.fn())
  const leave = set.register("g", panel)
  press("g")
  leave()
  vi.advanceTimersByTime(1000)
  expect(panel).not.toHaveBeenCalled()
  expect(page).not.toHaveBeenCalled()
  set.destroy()
})
