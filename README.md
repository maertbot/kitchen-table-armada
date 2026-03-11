# Kitchen Table Armada

Kitchen Table Armada is a browser-only naval battle toy: sketch coastlines and hazards, auto-place fleets, watch an age-of-sail engagement resolve itself, and export a painterly after-action print as PNG.

## Features

- Touch-friendly map sketching with land, hazard, eraser, island stamp, and fleet pennant tools
- Photo upload pipeline for crude napkin charts using grayscale thresholding and edge detection
- Doctrine-driven auto-battle simulation with wind shifts, maneuvering, broadsides, morale, and captain chatter
- Canvas rendering styled as romantic maritime painting with tactical overlays
- High-resolution after-action print generation and PNG download
- Static-host friendly Vite build configured for GitHub Pages at `/kitchen-table-armada/`

## Run

```bash
npm install
npm run dev
```

## Verify

```bash
npm test
npm run build
npm run preview
```

## Deploy

```bash
npm run build
npx gh-pages -d dist
```

If you publish to `github.com/maertbot/kitchen-table-armada`, the built assets already use the correct base path for GitHub Pages.
