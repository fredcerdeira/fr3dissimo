---
name: Fred Cerdeira
description: One-page sports portfolio. Black, grayscale photography, condensed uppercase type and a single race orange.
colors:
  night-asphalt: "#0b0b0c"
  asphalt-raised: "#131315"
  asphalt-deep: "#1b1b1e"
  chalk: "#f2f1ec"
  dust-gray: "#a3a29c"
  race-sheet-paper: "#f2f1ec"
  bib-black: "#111112"
  pencil-gray: "#5d5c57"
  race-orange: "#ff6b2c"
  burnt-orange: "#b8400c"
  hairline-on-dark: "rgba(242,241,236,.14)"
  hairline-on-paper: "rgba(17,17,18,.15)"
typography:
  display:
    fontFamily: "Archivo, Arial Narrow, sans-serif"
    fontSize: "clamp(56px, 8vw, 128px)"
    fontWeight: 900
    lineHeight: 0.9
    letterSpacing: "0em"
    fontVariation: "'wdth' 62"
  numeral:
    fontFamily: "Archivo, Arial Narrow, sans-serif"
    fontSize: "min(32cqi, 128px)"
    fontWeight: 900
    lineHeight: 1
    fontVariation: "'wdth' 62"
  headline:
    fontFamily: "Archivo, Arial Narrow, sans-serif"
    fontSize: "clamp(24px, 2.4vw, 32px)"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "0.02em"
    fontVariation: "'wdth' 62"
  title:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  intro:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
  data:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "'tnum' 1"
  label:
    fontFamily: "Space Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
    letterSpacing: "0.14em"
rounded:
  none: "0"
  flag: "2px"
  pill: "999px"
spacing:
  gutter: "clamp(20px, 4vw, 56px)"
  section: "clamp(80px, 12vw, 160px)"
  block: "56px"
  stack: "24px"
  cluster: "12px"
components:
  button-primary:
    backgroundColor: "{colors.race-orange}"
    textColor: "{colors.bib-black}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "46px"
  button-ghost:
    backgroundColor: "rgba(11,11,12,.35)"
    textColor: "{colors.chalk}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "46px"
  button-ghost-on-paper:
    backgroundColor: "transparent"
    textColor: "{colors.bib-black}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "46px"
  button-ghost-on-paper-hover:
    backgroundColor: "{colors.bib-black}"
    textColor: "{colors.race-sheet-paper}"
  nav-cta:
    backgroundColor: "{colors.race-orange}"
    textColor: "{colors.bib-black}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "38px"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.bib-black}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  chip-selected:
    backgroundColor: "{colors.bib-black}"
    textColor: "{colors.race-sheet-paper}"
    rounded: "{rounded.pill}"
  partner-card:
    backgroundColor: "rgba(17,17,18,.05)"
    textColor: "{colors.bib-black}"
    rounded: "{rounded.none}"
    padding: "24px"
  partner-card-hover:
    backgroundColor: "{colors.bib-black}"
    textColor: "{colors.race-sheet-paper}"
  session-icon:
    textColor: "currentColor"
    size: "20px"
    strokeWidth: "1.75"
---

# Design System: Fred Cerdeira

<!-- impeccable:design-map -->
Name: Fred Cerdeira
Colors: primary: race-orange #ff6b2c; neutral: night-asphalt #0b0b0c; primary: burnt-orange #b8400c; neutral: asphalt-raised #131315; neutral: asphalt-deep #1b1b1e; neutral: chalk #f2f1ec (+6 more in the sidecar)
Fonts: Archivo (display, numeral, headline); Barlow (title, intro, body, data); Space Mono (label)
Spacing: gutter clamp(20px, 4vw, 56px), section clamp(80px, 12vw, 160px), block 56px, stack 24px, cluster 12px
Radius: none 0, flag 2px, pill 999px
North Star: "The Start Line"
Rules:
- The One Orange Rule. Race Orange is the only hue on the page.
- The Paper Swap Rule. On Race-Sheet Paper, Race Orange becomes Burnt Orange and Dust Gray becomes Pencil Gray.
- The Condensed Voice Rule. Archivo appears only uppercase, only at weight 900, only at width 62.
- The Tabular Rule. Any number a visitor might compare (times, distances, hours) uses tabular figures so columns line up.
- The Hairline Rule. Separate with a 1px hairline, not a box or a shadow.
Elevation:
- Lede lift: text-shadow: 0 1px 12px rgba(0,0,0,.6)
- Flag ring: 0 0 0 1px rgba(17,17,18,.12)
Don't:
- Don't add a second accent colour, gradients on text, or coloured photo treatments.
- Don't round photos, tiles or cards; rounding belongs only to pill controls.
- Don't add drop shadows to cards or buttons.
- Don't set sentences in Archivo or use it in lowercase.
- Don't put Race Orange text on Race-Sheet Paper.
- Don't fill a tile with sample or rounded-up numbers; training figures come from the Garmin data file only.
Do:
- Do keep every photograph grayscale (`filter: grayscale(1)`), with contrast lifted slightly; let colour return only on gallery hover.
- Do put a Night Asphalt scrim between any photo and the text on top of it.
- Do use Race Orange for one primary action per view and for achievement marks; switch to Burnt Orange on paper.
- Do set headings and big numbers in uppercase Archivo 900 at width 62, and labels in uppercase Space Mono at 12px with 0.14em tracking.
- Do separate content with hairlines and space, and use tabular figures for anything numeric.
- Do give every motion a reduced-motion fallback that shows the final state immediately.
- Do draw icons as single-colour line drawings on a 24×24 grid (`assets/icons/sessions.svg`), sized and weighted by `--icon-size` and `--icon-stroke`, in the colour of the text beside them.
Full: .impeccable/design-full.md (read a section when you need its detail)
