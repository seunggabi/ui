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
import { Field, FieldLabel } from "../src/field"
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
