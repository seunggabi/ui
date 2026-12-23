// Builds one Vite + Vue app per Nuxt UI component and prints gzip -9 sizes of
// the entry (static graph) and of the chunks loaded later.
//   SDK=published|base|branch node playgrounds/vue/.size/measure.mjs [--json out.json] [app...]
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs"
import path from "node:path"
import { gzipSync } from "node:zlib"
import { build } from "vite"
import vue from "@vitejs/plugin-vue"
import ui from "@nuxt/ui/vite"

const here = import.meta.dirname
const sdkRoots = {
  base: "/Users/benjamincanac/GitHub/vercel-labs/ui/.claude/worktrees/bundle-size-base",
  branch: "/Users/benjamincanac/GitHub/vercel-labs/ui/.claude/worktrees/bundle-size",
}
const sdk = process.env.SDK ?? "published"
const args = process.argv.slice(2)
const jsonAt = args.indexOf("--json")
const jsonOut = jsonAt < 0 ? undefined : args.splice(jsonAt, 2)[1]

const parts = {
  avatar: `<UAvatar alt="Ada Lovelace" />`,
  badge: `<UBadge label="New" />`,
  input: `<UInput placeholder="Email" />`,
  tooltip: `<UTooltip text="Tip"><UButton label="Tip" /></UTooltip>`,
  popover: `<UPopover><UButton label="Open" /><template #content>Content</template></UPopover>`,
  select: `<USelect :items="['Apple', 'Banana']" placeholder="Pick" />`,
  dialog: `<UDialog title="Title"><UButton label="Open" /><template #body>Body</template></UDialog>`,
  tabs: `<UTabs :items="[{ label: 'A', content: 'a' }, { label: 'B', content: 'b' }]" />`,
  menu: `<UMenu :items="[{ label: 'Profile' }, { label: 'Settings' }]"><UButton label="Menu" /></UMenu>`,
  toast: `<UToaster /><UButton label="Toast" @click="useToast().add({ title: 'Hi' })" />`,
}
const apps = { button: [] }
for (const name of Object.keys(parts)) apps[`button+${name}`] = [name]
apps.page = ["avatar", "input", "tooltip", "popover", "select", "dialog", "tabs"]

// The local builds of @ui-sdk/core and @ui-sdk/vue, by their published exports.
function sdkAlias(root) {
  return ["core", "vue"].flatMap((name) => {
    const dir = path.join(root, "packages", name)
    const manifest = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"))
    return Object.entries(manifest.publishConfig.exports)
      .filter(([key, value]) => key !== "./package.json" && !key.endsWith(".css") && value.default)
      .map(([key, value]) => ({
        find: new RegExp(`^@ui-sdk/${name}${key === "." ? "" : key.slice(1).replace(/[/.]/g, "\\$&")}$`),
        replacement: path.join(dir, value.default),
      }))
  })
}

const gz = (code) => gzipSync(code, { level: 9 }).length
const short = (id) => id.replace(/^.*\/node_modules\//, "").replace(/^.*\/packages\/(core|vue)\/(dist|src)\//, "sdk-$1/").replace(/^.*\/src\/runtime\//, "ui/")

async function measure(name) {
  const dir = path.join(here, "apps", name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, "App.vue"), `<template><UButton label="App" />${apps[name].map((key) => parts[key]).join("")}</template>\n`)
  writeFileSync(path.join(dir, "main.css"), `@import "tailwindcss";\n@import "@nuxt/ui";\n`)
  writeFileSync(path.join(dir, "main.ts"), `import "./main.css"\nimport { createApp } from "vue"\nimport ui from "@nuxt/ui/vue-plugin"\nimport App from "./App.vue"\ncreateApp(App).use(ui).mount("#app")\n`)
  writeFileSync(path.join(dir, "index.html"), `<div id="app"></div><script type="module" src="./main.ts"></script>`)
  const chunks = []
  await build({
    root: dir,
    configFile: false,
    logLevel: "error",
    resolve: { alias: sdkRoots[sdk] ? sdkAlias(sdkRoots[sdk]) : [], dedupe: ["vue"] },
    plugins: [
      vue(),
      ui({ dts: false }),
      {
        name: "collect",
        generateBundle(_, bundle) {
          for (const chunk of Object.values(bundle)) {
            if (chunk.type === "chunk") {
              chunks.push({
                file: chunk.fileName,
                isEntry: chunk.isEntry,
                imports: chunk.imports,
                gz: gz(chunk.code),
                modules: Object.fromEntries(Object.entries(chunk.modules).filter(([, m]) => m.renderedLength > 0).map(([id, m]) => [short(id), m.renderedLength])),
              })
            }
          }
        },
      },
    ],
    build: { write: false, modulePreload: { polyfill: false }, target: "esnext" },
  })
  const byFile = new Map(chunks.map((chunk) => [chunk.file, chunk]))
  const eager = new Set()
  const visit = (file) => {
    if (!eager.has(file) && byFile.has(file)) {
      eager.add(file)
      byFile.get(file).imports.forEach(visit)
    }
  }
  chunks.filter((chunk) => chunk.isEntry).forEach((chunk) => visit(chunk.file))
  const sum = (list) => list.reduce((total, chunk) => total + chunk.gz, 0)
  const entry = chunks.filter((chunk) => eager.has(chunk.file))
  const lazy = chunks.filter((chunk) => !eager.has(chunk.file))
  const sdkBytes = (list) => list.reduce((total, chunk) => total + Object.entries(chunk.modules).filter(([id]) => id.startsWith("sdk-") || id.startsWith("@ui-sdk/")).reduce((n, [, size]) => n + size, 0), 0)
  return {
    entry: sum(entry),
    lazy: sum(lazy),
    sdkRendered: sdkBytes(entry),
    chunks: chunks.map((chunk) => ({ ...chunk, eager: eager.has(chunk.file) })),
  }
}

const names = args.length ? ["button", ...args.filter((name) => name !== "button")] : Object.keys(apps)
const results = {}
for (const name of names) results[name] = await measure(name)
rmSync(path.join(here, "apps"), { recursive: true, force: true })
const kb = (n) => (n / 1000).toFixed(2).padStart(7)
console.log(`sdk: ${sdk}`)
console.log("app".padEnd(20), "  entry", "   lazy", " over button")
for (const name of names) {
  const r = results[name]
  console.log(name.padEnd(20), kb(r.entry), kb(r.lazy), name === "button" ? "" : kb(r.entry - results.button.entry))
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(results))
