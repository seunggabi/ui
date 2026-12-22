---
"@ui-sdk/core": patch
"@ui-sdk/react": patch
"@ui-sdk/vue": patch
"@ui-sdk/solid": patch
"@ui-sdk/svelte": patch
"@ui-sdk/angular": patch
---

A Field no longer takes a control inside the content of a Popover, Hover Card, Dialog, Alert Dialog, Drawer or Menu as its own. An Input there took the Field's control id and label, so two controls shared an id and the popup's one was named by the Field's label.
