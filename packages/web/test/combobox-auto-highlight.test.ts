// @vitest-environment jsdom
import { beforeAll, expect, test } from "vitest"
import { defineComboboxElements } from "../src/combobox"

beforeAll(() => {
  ElementInternals.prototype.setFormValue ??= () => {}
  ElementInternals.prototype.setValidity ??= () => {}
  defineComboboxElements()
})

test("autoHighlight reads true, or false with allow-custom-value, until set", () => {
  document.body.innerHTML = `
    <ui-combobox></ui-combobox>
    <ui-combobox allow-custom-value></ui-combobox>
    <ui-combobox allow-custom-value auto-highlight></ui-combobox>`
  const [plain, custom, set] = [
    ...document.querySelectorAll("ui-combobox"),
  ] as (HTMLElement & { autoHighlight: unknown })[]
  expect(plain.autoHighlight).toBe(true)
  expect(custom.autoHighlight).toBe(false)
  expect(set.autoHighlight).toBe(true)
})
