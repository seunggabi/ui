// What modal popups hold on the page, shared by every copy of ui-sdk on it.
// Apart from `modal.ts`, so asking whether a modal made an element inert, as
// a tab stop does, doesn't bundle the scroll lock.
const modalHolds = ((globalThis as Record<symbol, unknown>)[
  Symbol.for("ui-sdk.modal@2")
] ??= {
  holders: new WeakMap(),
  thaw: new WeakMap(),
  inert: new WeakMap(),
}) as {
  holders: WeakMap<Document, Set<object>>
  thaw: WeakMap<Document, () => void>
  inert: WeakMap<Element, number>
  watches?: WeakMap<Element, () => boolean>
  covers?: Set<(el: Element) => boolean>
}

// Whether a modal made `el` inert, which it takes back once it closes.
function inertByModal(el: Element) {
  return modalHolds.inert.has(el)
}

// Covers the page behind a modal until its freeze is in. Returns the lift.
function coverPage(covers: (el: Element) => boolean) {
  const all = (modalHolds.covers ??= new Set())
  all.add(covers)
  return () => void all.delete(covers)
}

// Whether `el` is behind a modal whose page freeze hasn't loaded, so it's
// out of reach before it's inert.
function coveredByModal(el: Element) {
  for (const covers of modalHolds.covers ?? []) {
    if (covers(el)) {
      return true
    }
  }
  return false
}

export { coverPage, coveredByModal, inertByModal, modalHolds }
