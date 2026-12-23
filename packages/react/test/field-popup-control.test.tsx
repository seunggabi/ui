// @vitest-environment jsdom
import * as React from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, expect, test } from "vitest"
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

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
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

let root: Root | undefined

afterEach(async () => {
  await React.act(async () => root?.unmount())
  root = undefined
  document.body.replaceChildren()
})

const popups: Record<string, (search: React.ReactNode) => React.ReactNode> = {
  popover: (search) => (
    <Popover defaultOpen>
      <PopoverTrigger>Add emoji</PopoverTrigger>
      <PopoverContent>{search}</PopoverContent>
    </Popover>
  ),
  "hover card": (search) => (
    <HoverCard defaultOpen>
      <HoverCardTrigger>Add emoji</HoverCardTrigger>
      <HoverCardContent>{search}</HoverCardContent>
    </HoverCard>
  ),
  dialog: (search) => (
    <Dialog defaultOpen>
      <DialogTrigger>Add emoji</DialogTrigger>
      <DialogContent>
        <DialogTitle>Emoji</DialogTitle>
        {search}
      </DialogContent>
    </Dialog>
  ),
  "alert dialog": (search) => (
    <AlertDialog defaultOpen>
      <AlertDialogTrigger>Add emoji</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>Emoji</AlertDialogTitle>
        {search}
      </AlertDialogContent>
    </AlertDialog>
  ),
  drawer: (search) => (
    <Drawer defaultOpen>
      <DrawerTrigger>Add emoji</DrawerTrigger>
      <DrawerContent>
        <DrawerTitle>Emoji</DrawerTitle>
        {search}
      </DrawerContent>
    </Drawer>
  ),
  menu: (search) => (
    <Menu defaultOpen>
      <MenuTrigger>Add emoji</MenuTrigger>
      <MenuContent>{search}</MenuContent>
    </Menu>
  ),
}

test.each(Object.keys(popups))(
  "a control inside a %s keeps its own id and name",
  async (name) => {
    const host = document.body.appendChild(document.createElement("div"))
    root = createRoot(host)
    await React.act(async () =>
      root!.render(
        <Field>
          <FieldLabel>Message</FieldLabel>
          <Input />
          {popups[name]!(<Input placeholder="Search emoji" />)}
        </Field>
      )
    )
    await React.act(async () => {})
    const [message, search] = host.querySelectorAll("input")
    expect(search!.placeholder).toBe("Search emoji")
    expect(message!.getAttribute("aria-labelledby")).toBe(
      host.querySelector("label")!.id
    )
    expect(search!.id).not.toBe(message!.id)
    expect(search!.getAttribute("aria-labelledby")).toBeNull()
  }
)

test.each(Object.keys(popups))(
  "a field takes its own plain input, not one inside a %s",
  async (name) => {
    const host = document.body.appendChild(document.createElement("div"))
    root = createRoot(host)
    await React.act(async () =>
      root!.render(
        <Field>
          <FieldLabel>Message</FieldLabel>
          {popups[name]!(<input placeholder="Search emoji" />)}
          <input placeholder="Message" />
        </Field>
      )
    )
    await React.act(async () => {})
    const [search, message] = host.querySelectorAll("input")
    expect(search!.placeholder).toBe("Search emoji")
    expect(search!.id).toBe("")
    expect(search!.hasAttribute("aria-labelledby")).toBe(false)
    expect(message!.getAttribute("aria-labelledby")).toBe(
      host.querySelector("label")!.id
    )
  }
)

test.each(Object.keys(popups))(
  "an error inside a %s still belongs to its field",
  async (name) => {
    const host = document.body.appendChild(document.createElement("div"))
    root = createRoot(host)
    await React.act(async () =>
      root!.render(
        <Field invalid>
          <FieldLabel>Message</FieldLabel>
          <Input />
          {popups[name]!(<FieldError>Too short</FieldError>)}
        </Field>
      )
    )
    await React.act(async () => {})
    const error = host.querySelector("[data-slot=field-error]")!
    expect(error.textContent).toBe("Too short")
    expect(host.querySelector("input")!.getAttribute("aria-describedby")).toBe(
      error.id
    )
  }
)
