# Design notes

LetterGate is a single-screen tool: paste a German letter, see what it says, see exactly what would leave the device.

## Product card

| | |
|---|---|
| Product | LetterGate, a privacy-first helper for German official letters |
| Primary user | An international student in Germany, a few minutes per letter, phone or laptop |
| Slowest device | A 2015 laptop (4 cores, 16 GB RAM, 2 GB graphics card) and a mid-range phone |
| Density | Roomy and comfortable (reading a letter is not data entry) |
| Brand colour | One blue, plus a neutral scale and three status colours |
| Typeface | Inter, self-hosted (no request to a font server) |
| Themes | Light and dark, following the system, with a switch |
| Language | English interface, German letters as input |
| Browser | Chrome desktop 139+ for the on-device model; other browsers fall back to the cloud on masked text |

## Principles

1. **Show, do not promise.** The masked text, the counts and the ledger are on screen, so the privacy claim can be checked.
2. **Quote first.** Every deadline and amount shows the sentence it was read from, and the app says whether that sentence really is in the letter.
3. **Extract, do not advise.** The app says what the letter says. It never calculates legal deadlines or gives legal advice.
4. **Honest states.** Model downloading, no on-device model, offline, quota used up, bad answer: each has a message that says what happened and what to do.
5. **One way to do each thing.** One button component, one badge, one card, one loader.

## Visual system

- All colours, sizes, spacing, radii, motion times and layers are variables in `src/styles/tokens.css`. No other file may contain a colour or a pixel value; `npm run check:ui` fails the build if one does.
- Light and dark come from one declaration each (`light-dark()`).
- Cards are white surfaces with a one-pixel hairline, no shadow. The canvas carries a faint dot texture so the page is not flat.
- Status colours carry meaning only, and every status has words and an icon as well.
- Spacing uses named steps on a 4 px rhythm. Gutters are 16, 24 and 32 px; the page uses the full width and splits into two columns on wide screens (letter on the left, results on the right).
- Motion: only colour feedback on controls and one skeleton fade. Nothing moves on results. Reduced motion is respected.

## Loading

A loader waits 250 ms before it shows, so a fast answer shows nothing. Buttons become busy at once and ignore a second press. The skeleton has the shape of the card that is coming and is announced to screen readers immediately.

## Accessibility

- Text contrast of at least 4.5:1 is tested against the real stylesheet in both themes (`src/styles/tokens.contrast.test.ts`).
- axe-core reports no violations at 320 px and 1024 px in light and dark.
- Visible focus ring on every control, full keyboard use, a skip link, one `h1`, landmarks, labelled fields, live regions for status and errors.
- Touch targets are 44 px high.

## Performance

First-load JavaScript is about 82 KB gzip (budget 120 KB, `npm run check:bundle`). Firebase is loaded on demand, only when a model step needs it.

## Checks

`npm run check` runs types, lint with accessibility rules, the UI rules check and the tests. `npm run build` then `npm run check:bundle` checks the size budget.
