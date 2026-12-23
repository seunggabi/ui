// @vitest-environment jsdom
import { afterEach, expect, test } from "vitest"
import { createApp, h, nextTick, type Component, type VNode } from "vue"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../src/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "../src/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "../src/drawer"
import { Field, FieldError, FieldLabel } from "../src/field"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "../src/hover-card"
import { Input } from "../src/input"
import { Menu, MenuContent, MenuTrigger } from "../src/menu"
import { Popover, PopoverContent, PopoverTrigger } from "../src/popover"

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.getAnimations ??= () => []
HTMLElement.prototype.showPopover ??= function () {}
HTMLElement.prototype.hidePopover ??= function () {}
HTMLDialogElement.prototype.showModal ??= function () {}
HTMLDialogElement.prototype.close ??= function () {}

afterEach(() => document.body.replaceChildren())

const popup =
  (
    root: Component,
    trigger: Component,
    content: Component,
    title?: Component
  ) =>
  (search: VNode) =>
    h(root, { defaultOpen: true }, () => [
      h(trigger, null, () => "Add emoji"),
      h(content, null, () => [title && h(title, null, () => "Emoji"), search]),
    ])

const popups: Record<string, (search: VNode) => VNode> = {
  popover: popup(Popover, PopoverTrigger, PopoverContent),
  "hover card": popup(HoverCard, HoverCardTrigger, HoverCardContent),
  dialog: popup(Dialog, DialogTrigger, DialogContent, DialogTitle),
  "alert dialog": popup(
    AlertDialog,
    AlertDialogTrigger,
    AlertDialogContent,
    AlertDialogTitle
  ),
  drawer: popup(Drawer, DrawerTrigger, DrawerContent, DrawerTitle),
  menu: popup(Menu, MenuTrigger, MenuContent),
}

async function mount(render: () => VNode) {
  const container = document.body.appendChild(document.createElement("div"))
  createApp({ render }).mount(container)
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 20))
  return container
}

test.each(Object.keys(popups))(
  "a control inside a %s keeps its own id and name",
  async (name) => {
    const container = await mount(() =>
      h(Field, null, () => [
        h(FieldLabel, null, () => "Message"),
        h(Input),
        popups[name]!(h(Input, { placeholder: "Search emoji" })),
      ])
    )
    const [message, search] = container.querySelectorAll("input")
    expect(search!.placeholder).toBe("Search emoji")
    expect(message!.getAttribute("aria-labelledby")).toBe(
      container.querySelector("label")!.id
    )
    expect(search!.id).not.toBe(message!.id)
    expect(search!.hasAttribute("aria-labelledby")).toBe(false)
  }
)

test.each(Object.keys(popups))(
  "an error inside a %s still belongs to its field",
  async (name) => {
    const container = await mount(() =>
      h(Field, { invalid: true }, () => [
        h(FieldLabel, null, () => "Message"),
        h(Input),
        popups[name]!(h(FieldError, null, () => "Too short")),
      ])
    )
    const error = container.querySelector("[data-slot=field-error]")!
    expect(error.textContent).toBe("Too short")
    expect(
      container.querySelector("input")!.getAttribute("aria-describedby")
    ).toBe(error.id)
  }
)
