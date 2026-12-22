<script lang="ts">
  import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogTitle,
    AlertDialogTrigger,
  } from "../../src/alert-dialog"
  import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogTrigger,
  } from "../../src/dialog"
  import {
    Drawer,
    DrawerContent,
    DrawerTitle,
    DrawerTrigger,
  } from "../../src/drawer"
  import { Field, FieldLabel } from "../../src/field"
  import {
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
  } from "../../src/hover-card"
  import { Input } from "../../src/input"
  import { Menu, MenuContent, MenuTrigger } from "../../src/menu"
  import { Popover, PopoverContent, PopoverTrigger } from "../../src/popover"

  let { popup }: { popup: string } = $props()
</script>

<Field>
  <FieldLabel>Message</FieldLabel>
  <Input />
  {#if popup === "popover"}
    <Popover defaultOpen>
      <PopoverTrigger>Add emoji</PopoverTrigger>
      <PopoverContent><Input placeholder="Search emoji" /></PopoverContent>
    </Popover>
  {:else if popup === "hover card"}
    <HoverCard defaultOpen>
      <HoverCardTrigger>Add emoji</HoverCardTrigger>
      <HoverCardContent><Input placeholder="Search emoji" /></HoverCardContent>
    </HoverCard>
  {:else if popup === "dialog"}
    <Dialog defaultOpen>
      <DialogTrigger>Add emoji</DialogTrigger>
      <DialogContent>
        <DialogTitle>Emoji</DialogTitle>
        <Input placeholder="Search emoji" />
      </DialogContent>
    </Dialog>
  {:else if popup === "alert dialog"}
    <AlertDialog defaultOpen>
      <AlertDialogTrigger>Add emoji</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>Emoji</AlertDialogTitle>
        <Input placeholder="Search emoji" />
      </AlertDialogContent>
    </AlertDialog>
  {:else if popup === "drawer"}
    <Drawer defaultOpen>
      <DrawerTrigger>Add emoji</DrawerTrigger>
      <DrawerContent>
        <DrawerTitle>Emoji</DrawerTitle>
        <Input placeholder="Search emoji" />
      </DrawerContent>
    </Drawer>
  {:else}
    <Menu defaultOpen>
      <MenuTrigger>Add emoji</MenuTrigger>
      <MenuContent><Input placeholder="Search emoji" /></MenuContent>
    </Menu>
  {/if}
</Field>
