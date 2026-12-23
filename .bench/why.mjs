// node .bench/why.mjs <results.json> <app> <module-substr>...: live importers of a module in an app's build.
import { readFileSync } from "node:fs"
const [file, app, ...names] = process.argv.slice(2)
const r = JSON.parse(readFileSync(file, "utf8"))[app]
const live = new Set([...Object.keys(r.entryModules), ...Object.keys(r.lazyModules)])
for (const name of names) {
  for (const id of Object.keys(r.importers).filter((id) => id.includes(name))) {
    console.log(`${id} (${r.entryModules[id] ?? "lazy " + r.lazyModules[id]}) <- ${r.importers[id].filter((i) => live.has(i)).join(", ")}`)
  }
}
