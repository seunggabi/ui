import { render } from "@solidjs/web"
import { flush, type JSX } from "solid-js"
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
import { Field, FieldLabel } from "../src/field"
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
HTMLElement.prototype.showPopover ??= function () {}
HTMLElement.prototype.hidePopover ??= function () {}
HTMLDialogElement.prototype.showModal ??= function () {}
HTMLDialogElement.prototype.close ??= function () {}

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

const search = () => <Input placeholder="Search emoji" />

const popups: Record<string, () => JSX.Element> = {
  popover: () => (
    <Popover defaultOpen>
      <PopoverTrigger>Add emoji</PopoverTrigger>
      <PopoverContent>{search()}</PopoverContent>
    </Popover>
  ),
  "hover card": () => (
    <HoverCard defaultOpen>
      <HoverCardTrigger>Add emoji</HoverCardTrigger>
      <HoverCardContent>{search()}</HoverCardContent>
    </HoverCard>
  ),
  dialog: () => (
    <Dialog defaultOpen>
      <DialogTrigger>Add emoji</DialogTrigger>
      <DialogContent>
        <DialogTitle>Emoji</DialogTitle>
        {search()}
      </DialogContent>
    </Dialog>
  ),
  "alert dialog": () => (
    <AlertDialog defaultOpen>
      <AlertDialogTrigger>Add emoji</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>Emoji</AlertDialogTitle>
        {search()}
      </AlertDialogContent>
    </AlertDialog>
  ),
  drawer: () => (
    <Drawer defaultOpen>
      <DrawerTrigger>Add emoji</DrawerTrigger>
      <DrawerContent>
        <DrawerTitle>Emoji</DrawerTitle>
        {search()}
      </DrawerContent>
    </Drawer>
  ),
  menu: () => (
    <Menu defaultOpen>
      <MenuTrigger>Add emoji</MenuTrigger>
      <MenuContent>{search()}</MenuContent>
    </Menu>
  ),
}

test.each(Object.keys(popups))(
  "a control inside a %s keeps its own id and name",
  async (name) => {
    const container = document.body.appendChild(document.createElement("div"))
    dispose = render(
      () => (
        <Field>
          <FieldLabel>Message</FieldLabel>
          <Input />
          {popups[name]!()}
        </Field>
      ),
      container
    )
    flush()
    await new Promise((resolve) => setTimeout(resolve, 20))
    flush()
    const [message, found] = container.querySelectorAll("input")
    expect(found!.placeholder).toBe("Search emoji")
    expect(message!.getAttribute("aria-labelledby")).toBe(
      container.querySelector("label")!.id
    )
    expect(found!.id).not.toBe(message!.id)
    expect(found!.hasAttribute("aria-labelledby")).toBe(false)
  }
)
