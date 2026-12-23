A page with one Tooltip ships 26.7 kB gzip of popup code in its first chunk, and most of it only runs once a popup is open: the top layer, positioning, the dismissal layer, focus moving in and back, and the page freeze of a modal one.

This PR splits `createPopupLayer` in two. `popup.ts` keeps the open and close decisions. The new `popup-shown.ts` holds what a shown popup needs and loads with `import()`, like `platform/position.ts` for a placed popup and `popups/modal.ts` for a modal one. A trigger's bind starts the loads. Content that binds before they're in stays hidden with its backdrop, the way a sheet already waits for its code, and closes if they fail to load. The moved code is the old code with the state both halves share on one object.

Entry chunk of a Vite production build of a Vue app per component, gzip -9, over the same app with only a Button:

| Component | Before | After |
| --- | --- | --- |
| Tooltip | 26.68 kB | 15.44 kB |
| Popover | 30.18 kB | 18.69 kB |
| Hover Card | 25.96 kB | 14.31 kB |
| Select | 46.98 kB | 37.10 kB |
| Dialog | 26.71 kB | 20.71 kB |
| Menu | 37.88 kB | 27.07 kB |
| Tabs | 12.98 kB | 12.88 kB |
| Toast | 17.54 kB | 17.53 kB |

`pnpm size` shows the same in every framework, like React's tooltip going from 41.13 to 29.84 kB and Angular's from 41.55 to 30.42 kB. I left `size-budget.json` alone, since `pnpm size` already reports main well over it on my machine.

What the diff doesn't show: the code still loads on every page with a popup, 12.7 kB right after mount for a tooltip, so the total goes up about 1.5 kB. A popup pressed before it arrives shows once it's in, and Escape does nothing until then. Content open from the start now hides between hydration and the code arriving, since core can't tell hydrated content from a client mount, which would otherwise sit unplaced in the page. An adapter could tell it later.

@shadcn an app's own unit tests now see a popup show after the `import()` resolves. `settle()` from `@ui-sdk/core/testing` waits for it here, and our tests preload it in `packages/core/test/setup.ts` through internal paths. Would you take a public preload in `@ui-sdk/core/testing` for a test setup file? I kept it out of this PR.
