# Design notes

Puzzlebox has two themes, picked in Settings: **Ink Classic** (the default) and **Cozy Modern**. Each has a light and a dark variant, and light or dark is a separate choice.

## How themes work

- A theme is a set of tokens in `apps/web/src/app.css`: colours, corners, shadows, outlines and fonts. Components use the tokens and never a fixed look.
- `<html data-style="cozy">` turns on Cozy Modern. No attribute means Ink Classic. `apps/web/src/lib/theme.ts` saves the choice, and a small script in `app.html` applies it before first paint.
- Both blocks must set every token, because the previews in Settings show each theme inside the other.
- A few things tokens can't express sit at the end of a component's styles under `:root[data-style='cozy']`: the home card colours, the Clusters groups and the Spots board.
- Help text that names a colour uses `.only-ink` and `.only-cozy`.
- High contrast is a third choice, on top of either theme: `<html data-contrast="high">` replaces some tokens. Small text gets darker, every control gets a solid edge, and Fiver's marks turn blue and orange. A letter in the wrong spot also gets a dashed edge, so no mark depends on colour alone. Help text for it uses `.by-style` and `.only-high`.

## Layout

- Everything sits in one 560px column, except the crossword: from 900px wide, its clues sit beside the grid.
- Timed games share `Clock.svelte`, which has the pause button, and `Paused.svelte`, which stands in for the board.

## App icon

- The 2x2 logo mark comes on paper (`#f3efe4`) or near-black (`#14130f`, with the dark theme's red). People pick one in Settings, apart from the theme, because phones copy the icon once, when the app is installed.
- iPhones take it from the `apple-touch-icon` link and Android from the manifest. `app.html` and `apps/web/src/lib/icon.ts` point those links at the chosen version.
- `npm run icons` draws both and writes `manifest-dark.webmanifest` from the light one, so only edit `manifest.webmanifest`.

## Home cards

- The first game not started today gets the big "Up next" card. The rest are posters, and finished games shrink to small tiles under "Done today".
- Every card shows the game's own board, drawn by `GameArt.svelte` and cropped by the card's corner. The puzzles in the drawings are made up, never today's.
- A game is done once it has a result. Spots and Sudoku need all three levels, and Wordwheel needs the Wordsmith rank (`apps/web/src/lib/today.ts`).
- In Ink Classic, red marks what to play: the big card and the arrows. In Cozy Modern, each game keeps its own pastel and the boards tip by 6 degrees.

## Ink Classic

- Black ink, cream paper and one red. Every colour is a `light-dark()` pair.
- Square corners, 1.5px ink outlines and hard offset shadows (`3px 3px 0 var(--shadow)`).
- Space Grotesk for headings, IBM Plex Sans for text, IBM Plex Mono for labels and clocks. All fonts are bundled.
- Icons are inline SVG with square stroke caps. No emoji anywhere.

### Spots in Ink ("Ink frame")

- Regions have quiet pastel fills, with a 2.5px ink outline where two regions meet and a faint dashed line between squares of the same region. Squares with no rule get a dot grid.
- Each rule sits in a small square mono tag on the region's top-left corner, half outside the board. The tag fills with ink and gains a check when the rule is met, and turns red when it is broken.
- Dominoes are solid ink with cream spots and a hard shadow. While you drag one, it turns red and tilts slightly.
- The tray is a bordered card with a hard shadow and a "Dominoes · N left" header. An empty dashed slot keeps the place of each domino already on the board.

## Cozy Modern

Rounded tiles, soft shadows and warm pastels. It grew out of the "Soft tiles" mockup for Spots.

- **Colour:** warm paper ground `#f4f1ea`, white surfaces, ink `#1d1b18`, red `#c8283f`. Teal (`#1f6f66`) marks selected things, main buttons and right answers. The dark variant uses a deep warm grey ground and a light teal.
- **Six pastels,** each with a strong partner, colour the home cards, Clusters groups and Spots regions:

  | Pastel | Partner |
  | --- | --- |
  | `#f3b9a7` | `#a23f24` |
  | `#b8d4a6` | `#3f6a29` |
  | `#a9c4ea` | `#2f5a9c` |
  | `#f1d48a` | `#8a6510` |
  | `#cfb8e6` | `#6a4596` |
  | `#9fd7cf` | `#1f6f66` |

- **Shape:** no outlines on raised things, 8 to 28px corners, round icon buttons and pill-shaped buttons.
- **Type:** Nunito throughout, with no all-caps labels.
- **Fiver marks:** teal, peach and sand. They differ in lightness as well as hue.

### Spots in Cozy Modern

- Each region is one shape with 14px outer corners. Its squares join with no gap, and a 3px gap separates regions.
- Rules are pills in the region's partner colour. A met rule fills with it and gains a check. A broken rule fills red.
- Dominoes are white (off-white in dark) with a soft shadow. A dragged domino grows to 108% and its shadow deepens.
