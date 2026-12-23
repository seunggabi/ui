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
  import { Field, FieldError, FieldLabel } from "../../src/field"
  import {
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
  } from "../../src/hover-card"
  import { Input } from "../../src/input"
  import { Menu, MenuContent, MenuTrigger } from "../../src/menu"
  import { Popover, PopoverContent, PopoverTrigger } from "../../src/popover"

  let { popup, error = false }: { popup: string; error?: boolean } = $props()
</script>

{#snippet content()}
  {#if error}
    <FieldError>Too short</FieldError>
  {:else}
    <Input placeholder="Search emoji" />
  {/if}
{/snippet}

<Field invalid={error}>
  <FieldLabel>Message</FieldLabel>
  <Input />
  {#if popup === "popover"}
    <Popover defaultOpen>
      <PopoverTrigger>Add emoji</PopoverTrigger>
      <PopoverContent>{@render content()}</PopoverContent>
    </Popover>
  {:else if popup === "hover card"}
    <HoverCard defaultOpen>
      <HoverCardTrigger>Add emoji</HoverCardTrigger>
      <HoverCardContent>{@render content()}</HoverCardContent>
    </HoverCard>
  {:else if popup === "dialog"}
    <Dialog defaultOpen>
      <DialogTrigger>Add emoji</DialogTrigger>
      <DialogContent>
        <DialogTitle>Emoji</DialogTitle>
        {@render content()}
      </DialogContent>
    </Dialog>
  {:else if popup === "alert dialog"}
    <AlertDialog defaultOpen>
      <AlertDialogTrigger>Add emoji</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>Emoji</AlertDialogTitle>
        {@render content()}
      </AlertDialogContent>
    </AlertDialog>
  {:else if popup === "drawer"}
    <Drawer defaultOpen>
      <DrawerTrigger>Add emoji</DrawerTrigger>
      <DrawerContent>
        <DrawerTitle>Emoji</DrawerTitle>
        {@render content()}
      </DrawerContent>
    </Drawer>
  {:else}
    <Menu defaultOpen>
      <MenuTrigger>Add emoji</MenuTrigger>
      <MenuContent>{@render content()}</MenuContent>
    </Menu>
  {/if}
</Field>
