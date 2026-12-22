// @vitest-environment jsdom
import { afterEach, beforeAll, expect, test } from "vitest"
import { defineDialogElements } from "../src/dialog"
import { defineDrawerElements } from "../src/drawer"
import { defineFieldElements } from "../src/field"
import { defineHoverCardElements } from "../src/hover-card"
import { defineMenuElements } from "../src/menu"
import { definePopoverElements } from "../src/popover"

const wait = () => new Promise((resolve) => setTimeout(resolve, 20))

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Element.prototype.getAnimations ??= () => []
  Element.prototype.scrollIntoView ??= () => {}
  HTMLElement.prototype.showPopover ??= function () {}
  HTMLElement.prototype.hidePopover ??= function () {}
  HTMLDialogElement.prototype.showModal ??= function () {}
  HTMLDialogElement.prototype.close ??= function () {}
  ElementInternals.prototype.setFormValue ??= () => {}
  ElementInternals.prototype.setValidity ??= () => {}
  defineFieldElements()
  definePopoverElements()
  defineHoverCardElements()
  defineDialogElements()
  defineDrawerElements()
  defineMenuElements()
})

afterEach(() => document.body.replaceChildren())

const popups = ["popover", "hover-card", "dialog", "drawer", "menu"].flatMap(
  (name) => [
    [name, "open", " default-open"],
    [name, "closed", ""],
  ]
)

test.each(popups)(
  "a field takes its own control, not one in a %s that is %s",
  async (name, _, open) => {
    document.body.innerHTML = `
      <ui-field>
        <ui-field-label>Message</ui-field-label>
        <ui-${name}${open}>
          <ui-${name}-trigger><button>Add emoji</button></ui-${name}-trigger>
          <ui-${name}-content><input placeholder="Search emoji" /></ui-${name}-content>
        </ui-${name}>
        <input placeholder="Message" />
      </ui-field>`
    await wait()
    const label = document.querySelector("ui-field-label")!
    const [search, message] = document.querySelectorAll("input")
    expect(search!.id).toBe("")
    expect(search!.hasAttribute("aria-labelledby")).toBe(false)
    expect(message!.getAttribute("aria-labelledby")).toBe(label.id)
  }
)
