// Builds one minimal Vite + Vue app per component against the built packages
// and prints gzip -9 sizes: entry (static graph) and lazy (dynamic chunks).
//   node .bench/measure.mjs [--json out.json] [--modules app] [app...]
import { createRequire } from "node:module"
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { gzipSync } from "node:zlib"

const root = path.resolve(import.meta.dirname, "..")
const require = createRequire(path.join(root, "examples/package.json"))
const { build } = await import(pathToFileURL(require.resolve("vite")).href)
const vue = (await import(pathToFileURL(require.resolve("@vitejs/plugin-vue")).href)).default

const args = process.argv.slice(2)
const flag = (name) => {
  const at = args.indexOf(name)
  return at < 0 ? undefined : args.splice(at, 2)[1]
}
const jsonOut = flag("--json")
const showModules = flag("--modules")

const parts = {
  avatar: ["avatar", "Avatar, AvatarImage, AvatarFallback", `<Avatar><AvatarImage src="/a.png" alt="A" /><AvatarFallback>A</AvatarFallback></Avatar>`],
  input: ["input", "Input, InputGroup, InputClear", `<InputGroup><Input placeholder="x" /><InputClear aria-label="Clear">x</InputClear></InputGroup>`],
  tooltip: ["tooltip", "Tooltip, TooltipTrigger, TooltipContent, TooltipArrow", `<Tooltip><TooltipTrigger>Tip</TooltipTrigger><TooltipContent>Text<TooltipArrow /></TooltipContent></Tooltip>`],
  popover: ["popover", "Popover, PopoverTrigger, PopoverContent, PopoverArrow, PopoverTitle, PopoverDescription, PopoverClose", `<Popover><PopoverTrigger>Open</PopoverTrigger><PopoverContent><PopoverTitle>T</PopoverTitle><PopoverDescription>D</PopoverDescription><PopoverClose>Close</PopoverClose><PopoverArrow /></PopoverContent></Popover>`],
  "hover-card": ["hover-card", "HoverCard, HoverCardTrigger, HoverCardContent", `<HoverCard><HoverCardTrigger href="#">@a</HoverCardTrigger><HoverCardContent>Card</HoverCardContent></HoverCard>`],
  select: ["select", "Select, SelectTrigger, SelectValue, SelectContent, SelectList, SelectGroup, SelectGroupLabel, SelectSeparator, SelectItem, SelectItemText, SelectItemIndicator", `<Select default-value="a"><SelectTrigger aria-label="Pick"><SelectValue placeholder="Pick" /></SelectTrigger><SelectContent><SelectList><SelectGroup><SelectGroupLabel>G</SelectGroupLabel><SelectItem value="a"><SelectItemText>A</SelectItemText><SelectItemIndicator /></SelectItem><SelectSeparator /><SelectItem value="b"><SelectItemText>B</SelectItemText></SelectItem></SelectGroup></SelectList></SelectContent></Select>`],
  dialog: ["dialog", "Dialog, DialogTrigger, DialogBackdrop, DialogContent, DialogTitle, DialogDescription, DialogClose", `<Dialog><DialogTrigger>Open</DialogTrigger><DialogBackdrop /><DialogContent><DialogTitle>T</DialogTitle><DialogDescription>D</DialogDescription><DialogClose>Close</DialogClose></DialogContent></Dialog>`],
  tabs: ["tabs", "Tabs, TabsList, TabsIndicator, TabsTab, TabsPanel", `<Tabs default-value="a"><TabsList aria-label="T"><TabsTab value="a">A</TabsTab><TabsTab value="b">B</TabsTab><TabsIndicator /></TabsList><TabsPanel value="a">A</TabsPanel><TabsPanel value="b">B</TabsPanel></Tabs>`],
  menu: ["menu", "Menu, MenuTrigger, MenuContent, MenuGroup, MenuGroupLabel, MenuItem, MenuSeparator", `<Menu><MenuTrigger>Open</MenuTrigger><MenuContent><MenuGroup><MenuGroupLabel>G</MenuGroupLabel><MenuItem value="a">A</MenuItem></MenuGroup><MenuSeparator /><MenuItem value="b">B</MenuItem></MenuContent></Menu>`],
  toast: ["toast", "ToastRegion, toast", `<ToastRegion /><button @click="toast('Hi')">Toast</button>`],
}
const apps = { base: null, button: [] }
for (const name of Object.keys(parts)) apps[`button+${name}`] = [name]
apps["page"] = ["avatar", "input", "tooltip", "popover", "select", "dialog", "tabs"]

const core = JSON.parse(readFileSync(path.join(root, "packages/core/package.json"), "utf8"))
const fromSource = process.env.FROM !== "dist"
const alias = [
  { find: /^vue$/, replacement: require.resolve("vue/dist/vue.runtime.esm-bundler.js") },
  { find: /^@ui-sdk\/vue\/(.+)$/, replacement: path.join(root, fromSource ? "packages/vue/src/$1.ts" : "packages/vue/dist/$1.js") },
  ...Object.entries(fromSource ? core.exports : core.publishConfig.exports)
    .filter(([key, value]) => key !== "./package.json" && !key.endsWith(".css") && !key.includes("*") && (fromSource || value.default))
    .map(([key, value]) => ({
      find: new RegExp(`^@ui-sdk/core${key === "." ? "" : key.slice(1).replace(/[/.]/g, "\\$&")}$`),
      replacement: path.join(root, "packages/core", fromSource ? value : value.default),
    })),
]

const gz = (code) => gzipSync(code, { level: 9 }).length
const short = (id) => id.replace(root + "/", "").replace(/^packages\/(core|vue)\/(dist|src)\//, "$1/").replace(/\.ts$/, ".js").replace(/^node_modules\/.*node_modules\//, "")

async function measure(name) {
  const dir = path.join(import.meta.dirname, "apps", name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const used = apps[name]
  const imports = used === null ? "" : [`import { Button } from "@ui-sdk/vue/button"`, ...used.map((key) => `import { ${parts[key][1]} } from "@ui-sdk/vue/${parts[key][0]}"`)].join("\n")
  const template = used === null ? `<button>App</button>` : `<Button>App</Button>${used.map((key) => parts[key][2]).join("")}`
  writeFileSync(path.join(dir, "App.vue"), `<script setup lang="ts">\n${imports}\n</script>\n<template>${template}</template>\n`)
  writeFileSync(path.join(dir, "main.ts"), `import { createApp } from "vue"\nimport App from "./App.vue"\ncreateApp(App).mount("#app")\nwindow.lazy = () => import("./lazy")\n`)
  writeFileSync(path.join(dir, "lazy.ts"), `const lazy = 1\nexport { lazy }\n`)
  writeFileSync(path.join(dir, "index.html"), `<div id="app"></div><script type="module" src="./main.ts"></script>`)
  const chunks = []
  const importers = {}
  await build({
    root: dir,
    configFile: false,
    logLevel: "error",
    resolve: { alias },
    plugins: [
      vue(),
      {
        name: "collect",
        generateBundle(_, bundle) {
          for (const chunk of Object.values(bundle)) {
            if (chunk.type !== "chunk") continue
            for (const id of Object.keys(chunk.modules)) {
              if (chunk.modules[id].renderedLength > 0) importers[short(id)] = (this.getModuleInfo(id)?.importers ?? []).map(short)
            }
            chunks.push({
              file: chunk.fileName,
              isEntry: chunk.isEntry,
              imports: chunk.imports,
              dynamicImports: chunk.dynamicImports,
              code: chunk.code,
              modules: Object.fromEntries(Object.entries(chunk.modules).filter(([, m]) => m.renderedLength > 0).map(([id, m]) => [short(id), m.renderedLength])),
            })
          }
        },
      },
    ],
    build: { write: false, rollupOptions: process.env.BUNDLE_VUE ? {} : { external: ["vue"] }, modulePreload: { polyfill: false }, target: "esnext" },
  })
  // Static graph from the entry: what the page loads up front.
  const byFile = new Map(chunks.map((chunk) => [chunk.file, chunk]))
  const eager = new Set()
  const visit = (file) => {
    if (eager.has(file) || !byFile.has(file)) return
    eager.add(file)
    byFile.get(file).imports.forEach(visit)
  }
  chunks.filter((chunk) => chunk.isEntry).forEach((chunk) => visit(chunk.file))
  const entry = chunks.filter((chunk) => eager.has(chunk.file))
  const lazy = chunks.filter((chunk) => !eager.has(chunk.file))
  const modulesOf = (list) => Object.assign({}, ...list.map((chunk) => chunk.modules))
  return {
    entry: entry.reduce((sum, chunk) => sum + gz(chunk.code), 0),
    lazy: lazy.reduce((sum, chunk) => sum + gz(chunk.code), 0),
    chunks: chunks.map((chunk) => ({ file: chunk.file, gz: gz(chunk.code), eager: eager.has(chunk.file), imports: chunk.imports, modules: Object.keys(chunk.modules) })),
    entryModules: modulesOf(entry),
    lazyModules: modulesOf(lazy),
    importers,
  }
}

const names = args.length ? ["base", "button", ...args.filter((n) => n !== "base" && n !== "button")] : Object.keys(apps)
const results = {}
for (const name of names) results[name] = await measure(name)
rmSync(path.join(import.meta.dirname, "apps"), { recursive: true, force: true })
const kb = (n) => (n / 1000).toFixed(2).padStart(7)
console.log("app".padEnd(20), "  entry", "   lazy", "  +entry over button")
for (const name of names) {
  const r = results[name]
  const over = name === "base" ? "" : name === "button" ? kb(r.entry - results.base.entry) + " (over base)" : kb(r.entry - results.button.entry)
  console.log(name.padEnd(20), kb(r.entry), kb(r.lazy), over)
}
if (showModules) {
  const r = results[showModules]
  const baseline = showModules === "button" ? results.base : results.button
  for (const [label, mods, skip] of [["entry", r.entryModules, baseline.entryModules], ["lazy", r.lazyModules, {}]]) {
    console.log(`\n${showModules} ${label} modules (raw minified bytes), not in ${showModules === "button" ? "base" : "button"}:`)
    for (const [id, size] of Object.entries(mods).filter(([id]) => !(id in skip)).sort((a, b) => b[1] - a[1])) console.log(String(size).padStart(7), id)
  }
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v])), null, 1))
