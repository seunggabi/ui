---
"@ui-sdk/core": patch
"@ui-sdk/react": patch
"@ui-sdk/vue": patch
"@ui-sdk/solid": patch
"@ui-sdk/svelte": patch
"@ui-sdk/angular": patch
---

A Field no longer takes a control inside a Menu opened within it, as for a Popover, Dialog, Drawer or Hover Card. A Field Label or Field Error inside the content of one of these popups, or of a Combobox or Date Picker, still belongs to its Field: an error there had stopped showing. In Angular, a Field on the same element as a popup's content keeps its own control.
