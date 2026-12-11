# Component Anatomy

Penpot plugin that draws a component's full spec on the canvas, modelled on Spectacular (formerly Specs) for Figma. Available in English and French ([lire en français](README.md)).

## Install

- [ ] In Penpot: `Ctrl + Alt + P` → paste `https://smeeters.github.io/anatomy/manifest.json` → Install
- [ ] Self-hosted Docker: if the plugin manager doesn't show, add `enable-plugins` to `PENPOT_FLAGS` (frontend)

## Use

- [ ] Select a main component, a copy, a variant set or a plain board
- [ ] **Output** tab: pick the sections and the number of columns
- [ ] Click **Generate** → the spec is drawn to the right of the component
- [ ] **Data** tab: copy the YAML/JSON contract (for an AI chat) or download it (YAML, JSON, Markdown)

## Sections

| Section | Content |
|---|---|
| Anatomy | Grey panel with the artwork and numbered markers radiating outward; on the right, each element with its attributes |
| Props | Every prop value shown as an exhibit (other props at default) with what changes; missing combinations |
| Layout and spacing | Padding (green) and gaps (blue) on the artwork; alignment, direction, resizing, padding, item spacing |
| Modes | The component captured under each selected token theme (active sets restored afterwards) |
| Foundations | Element / property / token or style / value table; subcomponents and icon glyphs |
| Data | The YAML or JSON contract, drawn as text |

## Known limits

- Penpot has no boolean props, slots or bindings: only variant props are documented.
- Modes really switch the active token sets during export (briefly visible to other users).
- Anatomy stops at 40 elements; the foundations table at 200 rows.

## Version

1.0.2 — manifest format `2`.
