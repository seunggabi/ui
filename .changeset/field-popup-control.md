---
"@ui-sdk/core": patch
"@ui-sdk/react": patch
"@ui-sdk/vue": patch
"@ui-sdk/solid": patch
"@ui-sdk/svelte": patch
"@ui-sdk/angular": patch
---

A Field no longer takes a control inside the content of a Popover, Hover Card, Dialog, Alert Dialog, Drawer or Menu as its own. An Input there took the Field's control id and label, so two controls shared an id and the popup's one was named by the Field's label. A control that lives in the popup's content needs a Field of its own there, or its own `name` and label, since the Field around the popup no longer gives it its `name` and `disabled` either. A Field Label or Field Error inside the content still belongs to its Field, also in a Combobox's or Date Picker's content, where an error stopped showing.
