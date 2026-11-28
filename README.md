# LetterGate

**Understand a German official letter privately.** Paste the text of a letter from the immigration office, your health insurer, the university or your landlord. LetterGate tells you what it is, what to do and by when, how much, and shows the German sentence each answer comes from. Your personal data is hidden on your device before anything can leave it.

Built for the #BuildHybridAI 2026 hackathon with **Firebase AI Logic hybrid inference**: the AI on your device (Gemini Nano in Chrome) reads the letter; the cloud (Gemini) is used only when you ask for deeper help, and it only ever sees masked text.

**Live app:** https://lettergate-f666f.web.app (Chrome on a desktop computer; the first time, Chrome downloads its on-device model, a few GB). No on-device model in your browser, or no wish to download it? Load a sample letter and press "See a recorded read of this sample": it replays the answer the on-device model really gave for that fictional letter (clearly labelled), and everything after the model call runs live. Add `?nodevice` to the address to see the page the way such a browser sees it.

**The public demo has the two cloud steps switched off.** Google refuses its free Gemini tier for the author's project (HTTP 403, see below), so a cloud button could only fail. The demo still reads on the device through Firebase AI Logic (`ONLY_ON_DEVICE`). The cloud code is in the repository, tested with a recorder in place of the SDK, and runs when you build it yourself (see "Cloud steps").

> All sample letters in `public/samples/` are fictional. Do not add real letters to this repository.

## The problem

International students in Germany receive letters in German with deadlines and money in them. To understand one, you either read German or paste the whole letter into a cloud AI, with your name, address, case number and IBAN inside. LetterGate shows a third way: read it with an AI on your own device, and send nothing unless you see exactly what is sent and press a button.

## How it works

```
 your letter (raw text)
        |
        v
 [1] Read on the device      Firebase AI Logic  ONLY_ON_DEVICE   (Gemini Nano; can never reach the cloud)
        |   finds: kind, sender, dates, amounts, person names
        v
 [2] Code checks and words    finds the German sentence that proves every date and amount,
        |                     drops dates that are not deadlines, builds the English "what to do"
        v
 [3] Hide personal data       rules (IBAN, phone, IDs, address block ...) + names from step 1
        |                     -> a MaskedText (a type the cloud functions require)
        v
 [4] Deeper help (optional)   Firebase AI Logic  ONLY_IN_CLOUD    (only after your click, masked text only;
                              the real names are put back on your device afterwards)

 No on-device model in the browser? Step 1 becomes: the cloud reads the masked text, after your click
 (Firebase AI Logic PREFER_IN_CLOUD, which falls back to the device if the cloud is unreachable).
```

Why this split: reading a letter is a small, private, frequent task, so it runs for free on the device. Deeper explanations and a German reply draft need a big model, so they go to the cloud, with the personal data replaced by placeholders such as `[PERSON_1]`.

### What makes the privacy checkable

- **A type, not a promise.** Everything that can talk to the cloud takes a `MaskedText`, which only `maskLetter()` can create. Passing a raw string is a compile error (`src/lib/masked.ts`, `src/lib/router.ts`).
- **The masked text is on screen.** The panel "What would leave your device" shows the exact text, the placeholders highlighted, and "796 of 851 characters would be sent".
- **A privacy ledger** lists every step, where it ran (device, rules, cloud), how many characters were sent and how many items were hidden.
- **You are the last gate.** You can hide any extra word, and the cloud buttons stay off until you press them.
- **Proof, not trust.** Every date and amount shows the sentence of your letter it was found in, found by code. A value that appears nowhere in the letter is flagged.

## Results

Measured with `eval.html` on a 2015 laptop (Intel i7-6820HQ, 4 cores, no usable GPU), five fictional letters, on-device only. The same five-of-five accuracy was measured again on the hosted site through the Firebase SDK on 28 Nov 2026 (see `docs/EVAL_RESULT.md`):

| Metric | Result |
|---|---|
| Deadlines found | 5 of 5 |
| Main amount found | 4 of 4 |
| Proof sentence found for every shown date and amount | 5 of 5 |
| Reader's own personal data hidden | 5 of 5 |
| Names of other people hidden | 3 of 3 |
| Average time per letter | 21.8 s direct from Chrome's model; 42.8 s through the Firebase SDK on the hosted site (31 to 67 s per letter). On a bad hour the same laptop needed 80 to 100 s |

These are small, author-written letters and the checks were tuned on them. See [`docs/EVAL_RESULT.md`](docs/EVAL_RESULT.md) for the full table, the history and the limits, and [`docs/G1_RESULT.md`](docs/G1_RESULT.md) for the first test of Gemini Nano on German letters.

## Run it

Needs Node 20 or newer and Chrome desktop 139 or newer (Chrome 149+ for German input).

```
npm install
npm run dev          # http://localhost:5173
npm run check        # types, lint with accessibility rules, UI rules, tests
npm test             # 130 tests: masking, evidence, wording, router privacy rule, recorded examples, colour contrast
```

The first time, click "Download" in the header: Chrome downloads Gemini Nano once (a few GB). Then open `/eval.html` to reproduce the results table.

### Cloud steps (optional)

Reading and masking work with the on-device model alone. For the "deeper help" step and for browsers without an on-device model, create a Firebase project, add a web app, enable **Firebase AI Logic** with the Gemini Developer API, copy `.env.example` to `.env` and fill it in. App Check is required by Firebase AI Logic: in development the app prints a debug token to the browser console, which you register under Security > App Check > Apps > Manage debug tokens and keep in `.env.development.local` (git-ignored, and never read by a production build; `npm run check:bundle` fails if a token ends up in `dist`). The hosted build uses the reCAPTCHA v3 provider (`VITE_RECAPTCHA_SITE_KEY`). Never commit `.env` or a debug token. `VITE_CLOUD_STEPS=false` (in `.env.production.local`, git-ignored) keeps Firebase for the on-device read and switches the cloud steps off; the public demo is built that way.

**What we saw when we ran the cloud steps (27 Nov 2026, free Spark plan, project owner in Germany).** The first cloud read worked (1.9 s). After that Google refused every cloud call with `403: The Gemini API free tier is not available for this project ... set up billing`. `ONLY_IN_CLOUD` (deeper help) then failed every time, and `PREFER_IN_CLOUD` fell back to the on-device model by itself (15.5 s). So the "no billing needed" route may not be open to projects in the EEA, Switzerland or the UK; a billing account is needed there. The app shows a clear "Cloud help is not available here" message and keeps working on the device. Details and the exact table: [`docs/PRIVACY.md`](docs/PRIVACY.md).

## Project layout

```
src/lib/redact.ts     masking rules (IBAN, phone, IDs, address block ...) and restore()
src/lib/mask.ts       the only place that creates a MaskedText
src/lib/router.ts     one place that decides where each step runs (Firebase AI Logic modes)
src/lib/card.ts       the small card the AI returns, and the code that finds the proof sentence
src/lib/view.ts       English wording, labels, deadline checks (dates after "bis zum", ranges skipped)
src/lib/prompts.ts    prompts and JSON schemas
src/lib/ledger.ts     the privacy ledger
src/features/         screens (controller hook useLetterGate + views)
src/ui/               shared parts (Button, Badge, SectionCard, ...)
src/styles/           tokens.css (all colours and sizes), base.css, components.css
eval.html, g1.html    in-browser evaluation and the first model test
docs/                 DESIGN.md, EVAL_RESULT.md, G1_RESULT.md
```

## Limits

- **The optional cloud steps use Google's Gemini API, and on the free plan they were refused for the author's project (see above).** Google's terms for free use let Google use submitted text to improve its products, and say that only paid services may be used when an app is made available to users in the EEA, Switzerland or the UK. Reading, masking and the calendar file never use it. The cloud half of the hybrid design is therefore built and tested only as far as described above (one successful cloud read, refusals after that). See [`docs/PRIVACY.md`](docs/PRIVACY.md); `VITE_CLOUD_ENABLED=false` builds an on-device-only version.
- Not legal advice. LetterGate says what a letter says. It does not calculate legal deadlines.
- Text only for now. Photos and scans are not supported.
- Tested on five fictional letters (see Results). Other senders and layouts may need more rules.
- Gemini Nano is small and not deterministic. That is why code checks every date and amount against the letter. Example from 28 Nov 2026: for "1.826,12" it wrote 1.82612. Code saw that this sum is not in the letter, found that it is a misreading of one that is, showed the letter's figure and said so on screen. A sum the code cannot confirm is shown as "Not found in the letter. Check it yourself."
- The first read after the page has been idle is slow on an old laptop (Chrome loads the model; 70 to 107 s were measured), later reads were 31 to 42 s. Newer machines are faster.
- Texts longer than about 20,000 characters do not fit the on-device model (9,216 tokens); the page warns above 15,000.
- On-device AI needs Chrome desktop and a few GB of disk; other browsers use the cloud on masked text after a click.

## AI tools used

This project was built with Claude Code (Anthropic). The app itself uses Gemini Nano in Chrome and Gemini through Firebase AI Logic. No pre-existing project code was reused; the Firebase and Chrome Prompt API usage follows their public documentation.

## Licence

Apache-2.0, see `LICENSE`.
