import { flushSync, mount, unmount } from "svelte"
import { afterEach, expect, test } from "vitest"
import App from "./apps/field-popup-control-app.svelte"

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
HTMLElement.prototype.showPopover ??= function () {}
HTMLElement.prototype.hidePopover ??= function () {}
HTMLDialogElement.prototype.showModal ??= function () {}
HTMLDialogElement.prototype.close ??= function () {}

let app: ReturnType<typeof mount> | undefined

afterEach(() => {
  if (app) {
    unmount(app)
  }
  app = undefined
  document.body.replaceChildren()
})

test.each([
  "popover",
  "hover card",
  "dialog",
  "alert dialog",
  "drawer",
  "menu",
])("a control inside a %s keeps its own id and name", async (popup) => {
  app = mount(App, { target: document.body, props: { popup } })
  flushSync()
  await new Promise((resolve) => setTimeout(resolve, 20))
  flushSync()
  const [message, search] = document.querySelectorAll("input")
  expect(search!.placeholder).toBe("Search emoji")
  expect(message!.getAttribute("aria-labelledby")).toBe(
    document.querySelector("label")!.id
  )
  expect(search!.id).not.toBe(message!.id)
  expect(search!.hasAttribute("aria-labelledby")).toBe(false)
})

test.each([
  "popover",
  "hover card",
  "dialog",
  "alert dialog",
  "drawer",
  "menu",
])("an error inside a %s still belongs to its field", async (popup) => {
  app = mount(App, { target: document.body, props: { popup, error: true } })
  flushSync()
  await new Promise((resolve) => setTimeout(resolve, 20))
  flushSync()
  const error = document.querySelector("[data-slot=field-error]")!
  expect(error.textContent).toBe("Too short")
  expect(
    document.querySelector("input")!.getAttribute("aria-describedby")
  ).toBe(error.id)
})
