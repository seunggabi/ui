// @vitest-environment jsdom
import { afterEach, expect, test } from "vitest"
import { createVirtualizer } from "../src/index"

let cleanups: (() => void)[] = []
afterEach(() => {
  cleanups.forEach((cleanup) => cleanup())
  cleanups = []
  document.body.innerHTML = ""
})

// A 200px scroller whose scroll position can be set, as jsdom has no layout.
function scroller(contentHeight: () => number) {
  const el = document.createElement("div")
  let top = 0
  Object.defineProperties(el, {
    clientHeight: { get: () => 200 },
    scrollHeight: { get: () => Math.max(200, contentHeight()) },
    scrollTop: {
      get: () => top,
      set: (value: number) => {
        top = Math.max(0, Math.min(value, contentHeight() - 200))
      },
    },
  })
  el.scrollTo = ((options: ScrollToOptions) => {
    el.scrollTop = options.top ?? top
  }) as typeof el.scrollTo
  document.body.append(el)
  return el
}

const heights = [100, 50, 50, 100, 30, 80]

test("each row goes in the lane that ends first", () => {
  const rows = createVirtualizer({
    count: () => heights.length,
    estimate: (index) => heights[index],
    lanes: 2,
    overscan: 10,
  })
  expect(
    rows.items().map(({ index, lane, start }) => [index, lane, start])
  ).toEqual([
    [0, 0, 0],
    [1, 1, 0],
    [2, 1, 50],
    [3, 0, 100],
    [4, 1, 100],
    [5, 1, 130],
  ])
  expect(rows.size()).toBe(210)
})

test("a list of lanes renders the rows of every lane in view", () => {
  const rows = createVirtualizer({
    count: () => 1000,
    estimate: (index) => (index % 3 === 0 ? 120 : 60),
    lanes: 3,
    overscan: 0,
  })
  const el = scroller(() => rows.size())
  cleanups.push(rows.connect(el))
  el.scrollTop = 4000
  el.dispatchEvent(new Event("scroll"))
  const items = rows.items()
  for (const item of items) {
    expect(item.start + item.size).toBeGreaterThan(4000 - 120)
    expect(item.start).toBeLessThan(4200)
  }
  for (let lane = 0; lane < 3; lane++) {
    const shown = items.filter((item) => item.lane === lane)
    expect(shown[0].start).toBeLessThanOrEqual(4000)
    expect(shown.at(-1)!.start + shown.at(-1)!.size).toBeGreaterThanOrEqual(
      4200
    )
  }
})

test("a row measured at another size keeps every row in its lane", () => {
  const rows = createVirtualizer({
    count: () => heights.length,
    estimate: (index) => heights[index],
    lanes: 2,
    overscan: 10,
  })
  const row = document.createElement("div")
  row.getBoundingClientRect = () => ({ height: 20, width: 100 }) as DOMRect
  cleanups.push(rows.measure(0, row))
  expect(
    rows.items().map(({ index, lane, start }) => [index, lane, start])
  ).toEqual([
    [0, 0, 0],
    [1, 1, 0],
    [2, 1, 50],
    [3, 0, 20],
    [4, 1, 100],
    [5, 1, 130],
  ])
  expect(rows.size()).toBe(210)
})

test("a row above the fold that grows keeps the top row in view still", () => {
  const rows = createVirtualizer({
    count: () => 1000,
    estimate: () => 60,
    lanes: 3,
    overscan: 6,
  })
  const el = scroller(() => rows.size())
  cleanups.push(rows.connect(el))
  const heightOf = new Map<number, number>()
  const elements = new Map<number, HTMLElement>()
  // Renders and measures the rows not rendered yet, each 60px unless resized.
  const render = () => {
    for (const { index } of rows.items()) {
      if (!elements.has(index)) {
        const row = document.createElement("div")
        row.getBoundingClientRect = () =>
          ({ height: heightOf.get(index) ?? 60, width: 100 }) as DOMRect
        elements.set(index, row)
        cleanups.push(rows.measure(index, row))
      }
    }
  }
  // Scrolls down in steps, as a person does, measuring on the way.
  for (let top = 0; top <= 3000; top += 100) {
    el.scrollTop = top
    el.dispatchEvent(new Event("scroll"))
    render()
  }
  const top = () =>
    rows
      .items()
      .filter((item) => item.start >= el.scrollTop)
      .sort((a, b) => a.start - b.start)[0]
  const before = top()
  const offset = before.start - el.scrollTop
  // A rendered row above the fold grows, like when its image loads.
  const above = rows
    .items()
    .find((item) => item.start + item.size < el.scrollTop)!
  heightOf.set(above.index, 160)
  cleanups.push(rows.measure(above.index, elements.get(above.index)!))
  const shown = rows.items().find((item) => item.key === before.key)!
  expect(shown.start - el.scrollTop).toBe(offset)
})

test("a number of lanes that isn't finite counts as one lane", () => {
  for (const lanes of [Number.NaN, Number.POSITIVE_INFINITY]) {
    const rows = createVirtualizer({
      count: () => heights.length,
      estimate: (index) => heights[index],
      lanes,
      overscan: 10,
    })
    expect(rows.items()).toHaveLength(heights.length)
    expect(rows.size()).toBe(410)
  }
})

test("measuring rows in a list of lanes doesn't read every row's key again", () => {
  let keys = 0
  const rows = createVirtualizer({
    count: () => 100_000,
    estimate: () => 20,
    key: (index) => (keys++, `card-${index}`),
    lanes: 3,
  })
  const el = scroller(() => rows.size())
  cleanups.push(rows.connect(el))
  const items = rows.items()
  const before = keys
  for (const item of items) {
    const row = document.createElement("div")
    row.getBoundingClientRect = () => ({ height: 32, width: 100 }) as DOMRect
    cleanups.push(rows.measure(item.index, row))
  }
  rows.items()
  expect((keys - before) / items.length).toBeLessThan(1000)
})

test("a new number of lanes lays the list out again", () => {
  let lanes = 2
  const rows = createVirtualizer({
    count: () => heights.length,
    estimate: (index) => heights[index],
    get lanes() {
      return lanes
    },
    overscan: 10,
  })
  expect(rows.size()).toBe(210)
  lanes = 1
  rows.refresh()
  expect(rows.size()).toBe(410)
  expect(rows.items().some((item) => "lane" in item)).toBe(false)
})

test("the last row measured bigger grows the list", () => {
  const rows = createVirtualizer({
    count: () => heights.length,
    estimate: (index) => heights[index],
    lanes: 2,
    overscan: 10,
  })
  expect(rows.size()).toBe(210)
  const row = document.createElement("div")
  row.getBoundingClientRect = () => ({ height: 180, width: 100 }) as DOMRect
  cleanups.push(rows.measure(5, row))
  expect(rows.size()).toBe(310)
})
