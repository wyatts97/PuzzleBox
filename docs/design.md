# Design notes

Puzzlebox ships one theme today, **Ink**, with light and dark variants. This file records how Ink works and keeps looks we liked for later, so a future theme picker has something to start from.

## Ink (current)

- Every colour is a `light-dark()` pair in `apps/web/src/app.css`: `--bg`, `--surface`, `--text`, `--muted`, `--line`, `--border`, `--shadow`, `--accent`, `--accent-text`.
- Square corners, 1.5px ink outlines and hard offset shadows (`3px 3px 0 var(--shadow)`).
- Space Grotesk for headings, IBM Plex Sans for text, IBM Plex Mono for labels and clocks. All fonts are bundled.
- Icons are inline SVG with square stroke caps. No emoji anywhere.

### Spots in Ink ("Ink frame")

- Regions have quiet pastel fills, with a 2.5px ink outline where two regions meet and a faint dashed line between squares of the same region. Squares with no rule get a dot grid.
- Each rule sits in a small square mono tag on the region's top-left corner, half outside the board. The tag fills with ink and gains a check when the rule is met, and turns red when it is broken.
- Dominoes are solid ink with cream spots and a hard shadow. While you drag one, it turns red and tilts slightly.
- The tray is a bordered card with a hard shadow and a "Dominoes · N left" header. An empty dashed slot keeps the place of each domino already on the board.

## Saved for later: Soft tiles

A softer, app-like look we liked for Spots. Keep it in mind as a second theme once all the games are done and there is a theme picker. The interactive mockup is on the "Spots redesign mockups" design canvas (board B).

What makes it different from Ink:

- **Shape:** rounded everything. Each region is drawn as one merged shape with 14px outer corners. Squares of the same region join with no gap, and a 3px gap separates different regions. Buttons are 44px circles on white with a soft shadow (`0 1px 3px rgba(0,0,0,.12)`).
- **Colour:** warm paper ground `#f4f1ea`, ink `#1d1b18`, muted `#6b665c`, red `#c8283f` for broken rules.
- **Region fills,** each with a darker partner used for its rule badge:

  | Fill | Badge |
  | --- | --- |
  | `#f3b9a7` | `#a23f24` |
  | `#b8d4a6` | `#3f6a29` |
  | `#a9c4ea` | `#2f5a9c` |
  | `#f1d48a` | `#8a6510` |
  | `#cfb8e6` | `#6a4596` |
  | `#9fd7cf` | `#1f6f66` |

- **Rule badges:** pills 26px tall on the region's corner. Open rules are white with the region's dark colour as text and border. A rule that's met fills with that dark colour and shows a white check. A broken rule fills red.
- **Dominoes:** white tiles with rounded corners (rx 2.4 in a 20×10 box), ink spots, and a soft drop shadow (`0 3px 5px rgba(29,27,24,.22)`). While dragging, the domino grows to 108% and the shadow deepens (`0 12px 16px rgba(29,27,24,.3)`). The target squares show as white rounded insets.
- **Tray:** a white bottom sheet with 28px top corners, a grab handle, four dominoes per row, and a one-line hint ("Drag onto the board · tap to turn").
- **Header:** centred title, number and clock under it in mono, round back and reset buttons on either side.
- **Dark variant (not designed yet):** keep the same shapes. Use a deep warm grey ground, region fills at about 35% lightness with the badge colours lifted to stay readable, and dominoes in an off-white so they still stand out.

To make it a theme, the shapes would need tokens of their own (corner radius, shadow style, outline width) as well as colours, because Ink's square corners and hard shadows are written into several components.
