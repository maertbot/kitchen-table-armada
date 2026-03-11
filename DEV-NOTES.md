# DEV-NOTES

## What worked

- Keeping the app browser-only and dependency-light made the overnight build manageable: the project ships with a single build dependency (`vite`) and pure ES modules for the parser, sim, and renderer.
- Representing the map as a small raster grid (`Uint8Array`) let the same data drive drawing tools, uploaded-photo parsing, navigability checks, battle collision avoidance, and print generation.
- The sim is simple but stable: doctrine weights, wind efficiency, obstacle avoidance, and broadside windows are enough to produce readable fleet behavior without needing full pathfinding.
- Rendering to cached painted backdrops and then layering dynamic ships/effects on top keeps the visual style rich without regenerating the entire sea texture every frame.

## What broke

- Rebuilding the painterly backdrop every animation frame would have been too expensive for the battle loop. The fix was caching backdrop canvases by terrain signature, canvas size, and render mode.
- `CanvasRenderingContext2D.roundRect()` is not a safe assumption if you care about broader browser coverage. The speech bubble now uses a manual rounded-rectangle path.
- The Playwright CLI was available in the environment, but browsers were not installed initially. Installing Chromium resolved the local screenshot verification pass.

## What was surprising

- The flood-fill parser works well on crude monochrome sketches as long as coastlines are reasonably sealed against the map edge; even simple synthetic “hand-drawn” maps parsed into valid navigable battlefields consistently.
- A small amount of doctrine bias goes a long way. Heavy-handed AI weights made fleets look erratic; modest flank/retreat weights produced better-looking lines of battle.
- The mobile layout held up with fewer changes than expected once the canvas areas were wrapped in fixed-aspect containers and all controls could collapse into full-width buttons.

## How to extend

- Add more terrain semantics in [src/lib/map.js](/Users/maertbot/Projects/kitchen-table-armada/src/lib/map.js): reefs, forts, currents, or named ports can all live in the same cell grid plus metadata.
- Expand battle behavior in [src/lib/simulation-core.js](/Users/maertbot/Projects/kitchen-table-armada/src/lib/simulation-core.js): boarding, command radius, chain shot, ammunition state, and weather fronts all fit into the current step-based loop.
- Improve chatter in [src/lib/chatter.js](/Users/maertbot/Projects/kitchen-table-armada/src/lib/chatter.js): add more personas, doctrine-specific lines, or ship-name-aware banter without touching the renderer.
- Tweak the visual language in [src/lib/rendering.js](/Users/maertbot/Projects/kitchen-table-armada/src/lib/rendering.js): all painterly backdrops, ship silhouettes, HUD lines, and print composition live there.
- Wire in sound effects in [src/app.js](/Users/maertbot/Projects/kitchen-table-armada/src/app.js): hook battle events to `AudioContext` or HTML audio for broadsides, wind, rigging creaks, and sinking cues.

## Gotchas

- GitHub Pages pathing matters. The Vite config is pinned to `base: '/kitchen-table-armada/'`, so rename the repo or base path together.
- The photo parser assumes dark marks on a light background. If users upload inverted or low-contrast images, the `Photo threshold` slider is the first control to reach for.
- Spawn pennants must land on navigable water. Dragging onto land will snap to the nearest reachable water cell rather than leaving an invalid start state.
- The test gate is headless and deterministic, but the UI still depends on browser canvas behavior. Keep an eye on Safari canvas quirks if you push the visuals harder.

## Mobile / responsive check

- Verified locally against the built preview at `http://127.0.0.1:4173/kitchen-table-armada/`.
- Desktop check: Chromium screenshot at 1280px-wide layout.
- Mobile check: Chromium screenshot at `390x844`.
- Breakpoints:
  - `980px`: hero, main grid, and print layout collapse to a single column.
  - `640px`: buttons stack full-width and the fleet cards collapse into a single column.
