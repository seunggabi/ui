// @vitest-environment jsdom
import { Component, type Type } from "@angular/core"
import { expect, test, vi } from "vitest"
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
import { mount } from "./mount"

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
HTMLElement.prototype.showPopover ??= function () {}
HTMLElement.prototype.hidePopover ??= function () {}
HTMLDialogElement.prototype.showModal ??= function () {}
HTMLDialogElement.prototype.close ??= function () {}

const field = [Field, FieldLabel, Input]

@Component({
  selector: "test-root",
  imports: [...field, Popover, PopoverContent, PopoverTrigger],
  template: `
    <div uiField>
      <label uiFieldLabel>Message</label>
      <input uiInput />
      <ng-container uiPopover defaultOpen>
        <button uiPopoverTrigger>Add emoji</button>
        <div *uiPopoverContent>
          <input uiInput placeholder="Search emoji" />
        </div>
      </ng-container>
    </div>
  `,
})
class InPopover {}

@Component({
  selector: "test-root",
  imports: [...field, HoverCard, HoverCardContent, HoverCardTrigger],
  template: `
    <div uiField>
      <label uiFieldLabel>Message</label>
      <input uiInput />
      <ng-container uiHoverCard defaultOpen>
        <a uiHoverCardTrigger href="#">Add emoji</a>
        <div *uiHoverCardContent>
          <input uiInput placeholder="Search emoji" />
        </div>
      </ng-container>
    </div>
  `,
})
class InHoverCard {}

@Component({
  selector: "test-root",
  imports: [...field, Dialog, DialogContent, DialogTitle, DialogTrigger],
  template: `
    <div uiField>
      <label uiFieldLabel>Message</label>
      <input uiInput />
      <ng-container uiDialog defaultOpen>
        <button uiDialogTrigger>Add emoji</button>
        <div *uiDialogContent>
          <h2 uiDialogTitle>Emoji</h2>
          <input uiInput placeholder="Search emoji" />
        </div>
      </ng-container>
    </div>
  `,
})
class InDialog {}

@Component({
  selector: "test-root",
  imports: [
    ...field,
    AlertDialog,
    AlertDialogContent,
    AlertDialogTitle,
    AlertDialogTrigger,
  ],
  template: `
    <div uiField>
      <label uiFieldLabel>Message</label>
      <input uiInput />
      <ng-container uiAlertDialog defaultOpen>
        <button uiAlertDialogTrigger>Add emoji</button>
        <div *uiAlertDialogContent>
          <h2 uiAlertDialogTitle>Emoji</h2>
          <input uiInput placeholder="Search emoji" />
        </div>
      </ng-container>
    </div>
  `,
})
class InAlertDialog {}

@Component({
  selector: "test-root",
  imports: [...field, Drawer, DrawerContent, DrawerTitle, DrawerTrigger],
  template: `
    <div uiField>
      <label uiFieldLabel>Message</label>
      <input uiInput />
      <ng-container uiDrawer defaultOpen>
        <button uiDrawerTrigger>Add emoji</button>
        <div *uiDrawerContent>
          <h2 uiDrawerTitle>Emoji</h2>
          <input uiInput placeholder="Search emoji" />
        </div>
      </ng-container>
    </div>
  `,
})
class InDrawer {}

@Component({
  selector: "test-root",
  imports: [...field, Menu, MenuContent, MenuTrigger],
  template: `
    <div uiField>
      <label uiFieldLabel>Message</label>
      <input uiInput />
      <ng-container uiMenu defaultOpen>
        <button uiMenuTrigger>Add emoji</button>
        <div *uiMenuContent>
          <input uiInput placeholder="Search emoji" />
        </div>
      </ng-container>
    </div>
  `,
})
class InMenu {}

const popups: [string, Type<unknown>][] = [
  ["popover", InPopover],
  ["hover card", InHoverCard],
  ["dialog", InDialog],
  ["alert dialog", InAlertDialog],
  ["drawer", InDrawer],
  ["menu", InMenu],
]

test.each(popups)(
  "a control inside a %s keeps its own id and name",
  async (_, component) => {
    const { host, settle } = await mount(component)
    await vi.waitFor(() =>
      expect(host.querySelectorAll("input")).toHaveLength(2)
    )
    await settle()
    const [message, search] = host.querySelectorAll("input")
    expect(search!.placeholder).toBe("Search emoji")
    expect(message!.getAttribute("aria-labelledby")).toBe(
      host.querySelector("label")!.id
    )
    expect(search!.id).not.toBe(message!.id)
    expect(search!.hasAttribute("aria-labelledby")).toBe(false)
  }
)

@Component({
  selector: "test-root",
  imports: [
    ...field,
    FieldError,
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
  ],
  template: `
    <div uiField invalid>
      <label uiFieldLabel>Message</label>
      <input uiInput />
      <ng-container uiHoverCard defaultOpen>
        <a uiHoverCardTrigger href="#">Why</a>
        <div *uiHoverCardContent>
          <div uiFieldError>Too short</div>
        </div>
      </ng-container>
    </div>
  `,
})
class ErrorInHoverCard {}

test("an error inside a hover card still belongs to its field", async () => {
  const { host, settle } = await mount(ErrorInHoverCard)
  await vi.waitFor(() =>
    expect(host.querySelector("[data-slot=field-error]")).not.toBeNull()
  )
  await settle()
  const error = host.querySelector<HTMLElement>("[data-slot=field-error]")!
  expect(error.hidden).toBe(false)
  expect(host.querySelector("input")!.getAttribute("aria-describedby")).toBe(
    error.id
  )
})

const onContent = `
  <ng-container uiPopover defaultOpen>
    <button uiPopoverTrigger>Rename</button>
    <div uiPopoverContent uiField>
      <label uiFieldLabel>Name</label>
      <input uiInput />
    </div>
  </ng-container>
`

@Component({
  selector: "test-root",
  imports: [...field, Popover, PopoverContent, PopoverTrigger],
  template: onContent,
})
class FieldFirst {}

@Component({
  selector: "test-root",
  imports: [Popover, PopoverContent, PopoverTrigger, ...field],
  template: onContent,
})
class FieldLast {}

test.each([
  ["first", FieldFirst],
  ["last", FieldLast],
])(
  "a field on a popover's content keeps its control, imported %s",
  async (_, component) => {
    const { host, settle } = await mount(component)
    await settle()
    const input = host.querySelector("input")!
    const label = host.querySelector("label")!
    expect(input.getAttribute("aria-labelledby")).toBe(label.id)
    expect(label.htmlFor).toBe(input.id)
  }
)
