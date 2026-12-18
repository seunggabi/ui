---
"@ui-sdk/core": patch
"@ui-sdk/web": patch
---

Combobox and Autocomplete highlight the first match while typing by default, so Enter chooses it, as Command, Trigger Menu and a searchable Select already do. An item whose label is the text wins over an earlier partial match. With `allowCustomValue`, Combobox keeps it off unless you set it, so Enter keeps the typed text as blur does. Text set from code, cleared or emptied highlights nothing. Breaking: set `autoHighlight` to `false` to keep the old behavior, where Enter keeps the typed text until an arrow key highlights a match, like in a search field.
