// One set of keyboard shortcuts with one key listener per document, scoped to the open layers.
import { dev, warn } from "#dev"
import {
  activeLayers,
  escapeOwnedAt,
  escapesLayerAbove,
  findLayer,
  inPersistentLayer,
  type Layer,
} from "../platform/layers"
import { isBrowser } from "../platform/env"
import {
  ariaKeyshortcuts,
  eachShortcut,
  formatShortcut,
  hasCommandModifier,
  isApple,
  matchedShortcut,
  startedSequence,
  stepsOf,
} from "../platform/platform"
import { inPopupElement } from "../popups/popup-elements"
import { isComposing, on } from "../kernel/events"
import {
  activatesControl,
  isShortcutAllowed,
  isTypingIn,
  shortcutOrder,
} from "./shortcut-order"

/**
 * Runs when a shortcut's keys are pressed. The key press is already marked handled.
 * @stable
 */
type ShortcutHandler = (event: KeyboardEvent) => void

/**
 * Where and when a registered shortcut runs.
 * @stable
 */
type ShortcutOptions = {
  /**
   * A named scope, like `"editor"`. The shortcut runs only while `setScope(name, true)` is in effect.
   * @defaultValue undefined, so it runs in every scope
   */
  scope?: string
  /**
   * An element inside a popup, or a function that returns one. The shortcut belongs to that popup: it
   * runs only while the popup is open, and keeps running while a modal is open above the page. An
   * element on the page makes it a page shortcut, which a modal pauses. An element in a persistent
   * layer, like a toast region, keeps it running over every modal. A closed popup's content that
   * stays in the page, hidden, keeps it from running. The shortcut hears key presses in that
   * element's document, like an iframe's, as it is when the shortcut is registered.
   * @defaultValue undefined, a page shortcut
   */
  layer?: Element | (() => Element | null | undefined)
  /**
   * Whether it runs while focus is in a text field: `true` always, `false` never, like an undo
   * that leaves a field's own undo alone, and `"modifier"` only when the keys hold Command,
   * Control or Option, since other keys typed into a field are text.
   * @defaultValue "modifier"
   */
  allowInInput?: boolean | "modifier"
  /**
   * Whether it runs again while the keys are held down, like `j` moving through a list.
   * @defaultValue false, so it runs once per press
   */
  repeat?: boolean
  /** Checked each time the keys are pressed, and by `list()`. The shortcut runs only while it returns true. */
  when?: () => boolean
  /** What the shortcut does, for a help screen that lists them. */
  description?: string
}

/**
 * A registered shortcut, as `list()` describes it for a help screen.
 * @stable
 */
type ShortcutInfo = {
  /** The keys it was registered with, like `"mod+k"`. */
  keys: string
  /** The keys formatted for this platform: `⌘K` on Apple platforms and `Ctrl+K` elsewhere. */
  hint: string
  /** The keys as `aria-keyshortcuts` names them, like `"Meta+K"`. */
  ariaKeyshortcuts: string
  /** What it does, from `description`. */
  description?: string
  /** Its named scope, from `scope`. */
  scope?: string
}

/**
 * Keys like `"mod+k"`, or a function read on every key press, for keys that change. Nothing turns
 * it off. Several shortcuts for one action go in one string with a space between, like
 * `"mod+shift+z mod+y"`; hints show the first. A sequence joins its steps with `then`, like
 * `"g then i"`, each pressed within a second of the one before.
 * @stable
 */
type ShortcutKeys = string | (() => string | null | undefined)

type Entry = {
  keys: ShortcutKeys
  handler: ShortcutHandler
  options: ShortcutOptions
  id: number
  doc?: Document
}

// Each set's matching, for core's components, kept off the public `Shortcuts`.
const claimants = new WeakMap<object, (event: KeyboardEvent) => boolean>()

// A shortcut hears the keys of its layer element's document, like a trigger's
// in an iframe, whose keys never reach the page's document.
const documentOf = (layer: ShortcutOptions["layer"]) =>
  (typeof layer === "function" ? layer() : layer)?.ownerDocument ?? document

const keysOf = (entry: Entry) =>
  (typeof entry.keys === "function" ? entry.keys() : entry.keys) || undefined

// The same keys on every platform, to tell conflicting registrations apart.
function normalize(keys: string) {
  return eachShortcut(keys).map((one) =>
    stepsOf(one)
      .map((step) => ariaKeyshortcuts(step, true).split("+").sort().join("+"))
      .join(" then ")
  )
}

// How long a sequence waits for its next step, like "i" after "g" of "g then i".
const sequenceTimeout = 1000

const modifierKeys = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "AltGraph",
  "CapsLock",
  "Fn",
  "FnLock",
  "NumLock",
  "ScrollLock",
])

// A press that can type a step of a sequence: not a held key repeating, and
// not a modifier or lock key alone, like Shift on its way to "?".
const typesStep = (event: KeyboardEvent) =>
  !event.repeat && !modifierKeys.has(event.key)

/**
 * Creates a set of keyboard shortcuts with one key listener per document,
 * which starts with that document's first registration and stops after its
 * last. The page has one set, the shared `shortcuts`, which components and
 * apps register into.
 */
function createShortcuts() {
  const entries: Entry[] = []
  const scopes = new Set<string>()
  let next = 0
  const listening = new Map<Document, () => void>()
  // The presses of a sequence typed so far, and the shortcuts held back while
  // a sequence that starts with their keys may still follow, like "g" before
  // "g then i", oldest first.
  let earlier: KeyboardEvent[] = []
  type Held = {
    entry: Entry
    event: KeyboardEvent
    steps: number
    matched: string
    before: KeyboardEvent[]
  }
  let held: Held[] = []
  let timeout: ReturnType<typeof setTimeout> | undefined

  function topBlocking() {
    return activeLayers()
      .filter((layer: Layer) => layer.blocking)
      .at(-1)?.order
  }

  // A shortcut's place among the layers, if it may run at all right now.
  function runnable(entry: Entry, blocking: number | undefined) {
    const { scope, when, layer } = entry.options
    if (scope !== undefined && !scopes.has(scope)) {
      return null
    }
    if (when && !when()) {
      return null
    }
    const order = shortcutOrder(
      layer,
      findLayer,
      inPersistentLayer,
      inPopupElement
    )
    return isShortcutAllowed(order, blocking) ? order : null
  }

  function contextOf(event: KeyboardEvent) {
    return {
      typing: isTypingIn(event.composedPath()[0]),
      activates: activatesControl(event.composedPath()[0], event.key),
      blocking: topBlocking(),
    }
  }

  // An entry's place among the layers when its matched keys may run now.
  function allowedOrder(
    entry: Entry,
    matched: string,
    context: ReturnType<typeof contextOf>
  ) {
    const allow = entry.options.allowInInput ?? "modifier"
    if (
      context.typing &&
      !(allow === "modifier" ? hasCommandModifier(matched) : allow)
    ) {
      return null
    }
    if (context.activates && !hasCommandModifier(matched)) {
      return null
    }
    return runnable(entry, context.blocking)
  }

  function shortcutFor(event: KeyboardEvent) {
    if (event.defaultPrevented || isComposing(event)) {
      return undefined
    }
    // Read only once some keys match, so typing that matches nothing allocates nothing.
    let context: ReturnType<typeof contextOf> | undefined
    let best:
      | { entry: Entry; order: number; matched: string; steps: number }
      | undefined
    const apple = isApple()
    const target = event.target as Node | null
    const from = target?.ownerDocument ?? target
    for (const entry of entries) {
      if (from && entry.doc && entry.doc !== from) {
        continue
      }
      const keys = keysOf(entry)
      const matched = keys && matchedShortcut(event, keys, apple, earlier)
      if (!matched) {
        continue
      }
      context ??= contextOf(event)
      const order = allowedOrder(entry, matched, context)
      if (order === null) {
        continue
      }
      // The topmost layer's shortcut wins, then the longest sequence, like
      // "g then i" over "i", then the newest registration.
      const steps = stepsOf(matched).length
      if (
        !best ||
        order > best.order ||
        (order === best.order &&
          (steps > best.steps ||
            (steps === best.steps && entry.id > best.entry.id)))
      ) {
        best = { entry, order, matched, steps }
      }
    }
    // Escape closes the topmost layer first, like an open tooltip, even when
    // the layers started listening after the shortcuts did.
    if (
      !best ||
      (event.repeat && !best.entry.options.repeat) ||
      (event.key === "Escape" &&
        (escapesLayerAbove(best.order, best.entry.doc) ||
          escapeOwnedAt(event.composedPath()[0] as Node)))
    ) {
      return undefined
    }
    return best
  }

  // Whether a press types the start of a sequence that may run, without
  // finishing it, as its step `least` or later.
  function startsSequence(event: KeyboardEvent, least = 1) {
    if (event.defaultPrevented || isComposing(event)) {
      return false
    }
    let context: ReturnType<typeof contextOf> | undefined
    const apple = isApple()
    const target = event.target as Node | null
    const from = target?.ownerDocument ?? target
    for (const entry of entries) {
      if (from && entry.doc && entry.doc !== from) {
        continue
      }
      const keys = keysOf(entry)
      const started =
        keys && startedSequence(event, keys, apple, earlier, least)
      if (!started) {
        continue
      }
      context ??= contextOf(event)
      if (allowedOrder(entry, started, context) !== null) {
        return true
      }
    }
    return false
  }

  function endSequence() {
    clearTimeout(timeout)
    earlier = []
    held = []
  }

  function follow(event: KeyboardEvent) {
    clearTimeout(timeout)
    earlier.push(event)
    timeout = setTimeout(runHeld, sequenceTimeout)
  }

  function runHeld() {
    const waiting = held
    endSequence()
    run(waiting)
  }

  function run(waiting: Held[]) {
    for (const current of waiting) {
      const entry = heldEntry(current)
      if (entry && runnable(entry, topBlocking()) !== null) {
        entry.handler(current.event)
      }
    }
  }

  // How many steps a sequence that ends at the next press needs to have begun
  // at or before a held shortcut's first press, so it goes on from it.
  const stepsFrom = (current: Held) =>
    earlier.length - current.before.length + current.steps

  // A registration that replaced the held one, like a hook's once its
  // description changed, runs in its place. One that only left doesn't.
  function heldEntry(current: Held) {
    if (entries.includes(current.entry)) {
      return current.entry
    }
    const apple = isApple()
    let found: Entry | undefined
    for (const entry of entries) {
      const keys = keysOf(entry)
      if (
        entry.doc === current.entry.doc &&
        keys &&
        matchedShortcut(current.event, keys, apple, current.before) ===
          current.matched &&
        entry.id > (found ?? current.entry).id
      ) {
        found = entry
      }
    }
    return found
  }

  // A held shortcut runs after its press's dispatch, when `composedPath()` is
  // empty, so the press keeps the path it had, like a target in a shadow root.
  function keepPath(event: KeyboardEvent) {
    const path = event.composedPath()
    Object.defineProperty(event, "composedPath", { value: () => path })
    return event
  }

  function onKeydown(event: KeyboardEvent) {
    const step = typesStep(event)
    let found = shortcutFor(event)
    // A held shortcut runs once the next press doesn't go on from it, even
    // when that press starts or finishes a sequence that began after it.
    if (step && held.length) {
      const steps = found?.steps ?? 0
      const left = held.filter(
        (current) =>
          steps < stepsFrom(current) &&
          !startsSequence(event, stepsFrom(current))
      )
      // What it typed goes with it, so a later press can't use it again.
      if (left.length) {
        const cut = left.at(-1)!.before.length + 1
        held = held
          .slice(left.length)
          .map((current) => ({ ...current, before: current.before.slice(cut) }))
        earlier = earlier.slice(cut)
        run(left)
        found = shortcutFor(event)
      }
    }
    const starts = step && startsSequence(event)
    if (!found) {
      if (starts) {
        // A step held with a modifier is the browser's too, like Control+K.
        if (event.ctrlKey || event.metaKey || event.altKey) {
          event.preventDefault()
        }
        follow(event)
      } else if (step) {
        endSequence()
      }
      return
    }
    // "g" waits while "g then i" may follow, and runs after a second without
    // it, and so does "g then i" while "g then i then x" may.
    const waits = step && startsSequence(event, found.steps)
    event.preventDefault()
    if (waits) {
      // A longer sequence that finished takes the place of the shortcuts it began with.
      const from = found.steps
      held = held.filter((current) => from < stepsFrom(current))
      held.push({
        entry: found.entry,
        event: keepPath(event),
        steps: from,
        matched: found.matched,
        before: [...earlier],
      })
      follow(event)
      return
    }
    endSequence()
    found.entry.handler(event)
  }

  const shortcuts = {
    /**
     * Registers a shortcut, like `register("mod+k", openSearch)`. Keys are
     * `+`-separated: `mod` is Command on Apple platforms and Control elsewhere.
     * Returns a function that unregisters it.
     */
    register(
      keys: ShortcutKeys,
      handler: ShortcutHandler,
      options: ShortcutOptions = {}
    ) {
      // Development builds only, so production skips the scan.
      const taken =
        dev && typeof keys === "string" && !options.when
          ? normalize(keys).find((key) =>
              entries.some(
                (entry) =>
                  typeof entry.keys === "string" &&
                  normalize(entry.keys).includes(key) &&
                  entry.options.scope === options.scope &&
                  entry.options.layer === options.layer &&
                  !entry.options.when
              )
            )
          : undefined
      if (dev && taken) {
        warn(
          `The shortcut "${keys}" is registered twice in the same scope. The newest one wins.`
        )
      }
      const doc = isBrowser ? documentOf(options.layer) : undefined
      const entry = { keys, handler, options, id: next++, doc }
      entries.push(entry)
      if (doc && !listening.has(doc)) {
        listening.set(doc, on(doc, "keydown", onKeydown))
      }
      return () => {
        const index = entries.indexOf(entry)
        if (index !== -1) {
          entries.splice(index, 1)
        }
        if (doc && !entries.some((other) => other.doc === doc)) {
          listening.get(doc)?.()
          listening.delete(doc)
        }
      }
    },
    /** The shortcuts that would run now, oldest first, formatted for this platform. For a help screen. */
    list() {
      const blocking = isBrowser ? topBlocking() : undefined
      const apple = isApple()
      return entries
        .filter(
          (entry) => !!keysOf(entry) && runnable(entry, blocking) !== null
        )
        .map((entry) => ({
          keys: keysOf(entry)!,
          hint: formatShortcut(keysOf(entry)!, apple),
          ariaKeyshortcuts: ariaKeyshortcuts(keysOf(entry)!, apple),
          description: entry.options.description,
          scope: entry.options.scope,
        }))
    },
    /** Turns a named scope on or off. Shortcuts registered with that `scope` run only while it's on. */
    setScope(name: string, active: boolean) {
      if (active) {
        scopes.add(name)
      } else {
        scopes.delete(name)
      }
    },
    /** Whether a named scope is on. */
    isScopeActive: (name: string) => scopes.has(name),
    /** Unregisters every shortcut and stops listening. */
    destroy() {
      endSequence()
      entries.length = 0
      scopes.clear()
      listening.forEach((stop) => stop())
      listening.clear()
    },
  }
  claimants.set(shortcuts, (event) => !!shortcutFor(event))
  return shortcuts
}

const runsShortcut = (shortcuts: object, event: KeyboardEvent) =>
  claimants.get(shortcuts)?.(event) ?? false

export {
  createShortcuts,
  runsShortcut,
  type ShortcutHandler,
  type ShortcutInfo,
  type ShortcutKeys,
  type ShortcutOptions,
}
