// The shortcut that moves focus into a toast region. Regions on one page can
// share it, like the default F6. Its keys then go to the region focus is in,
// or else to the one showing the newest toast.
import { activeElement } from "../../foundation/platform/platform"
import { registerShortcut } from "../../foundation/shortcuts/shortcuts"

type ShortcutRegion = {
  el: HTMLElement
  keys: string
  // The order of the newest toast it shows, or undefined while it shows none.
  newest: () => number | undefined
  focus: () => void
}

const regions = new Set<ShortcutRegion>()

function takesShortcut(region: ShortcutRegion) {
  const newest = region.newest()
  if (newest === undefined) {
    return false
  }
  const doc = region.el.ownerDocument
  const active = activeElement(doc)
  if (region.el.contains(active)) {
    return true
  }
  for (const other of regions) {
    // A region off the page hears no keys, so it keeps them from no other.
    const shares =
      other !== region &&
      other.keys === region.keys &&
      other.el.isConnected &&
      other.el.ownerDocument === doc
    const theirs = shares ? other.newest() : undefined
    if (
      theirs !== undefined &&
      (theirs > newest || other.el.contains(active))
    ) {
      return false
    }
  }
  return true
}

function registerToastShortcut(region: ShortcutRegion) {
  regions.add(region)
  const unregister = registerShortcut(region.keys, () => region.focus(), {
    layer: region.el,
    // A function key, like F6, types nothing, so it works from text fields too.
    allowInInput: /^F\d+$/i.test(region.keys) || "modifier",
    when: () => takesShortcut(region),
    description: "Move focus to notifications",
  })
  return () => {
    regions.delete(region)
    unregister()
  }
}

export { registerToastShortcut }
