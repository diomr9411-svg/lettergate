# LetterGate

**Understand a German official letter privately.** Paste the text of a letter from the immigration office, your health insurer, the university or your landlord. LetterGate tells you what it is, what to do and by when, how much, and shows the German sentence each answer comes from. Your personal data is hidden on your device before anything can leave it.

Built for the #BuildHybridAI 2026 hackathon with **Firebase AI Logic hybrid inference**: the AI on your device (Gemini Nano in Chrome) reads the letter; the cloud (Gemini) is used only when you ask for deeper help, and it only ever sees masked text.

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

Measured with `eval.html` on a 2015 laptop (Intel i7-6820HQ, 4 cores, no usable GPU), five fictional letters, on-device only:

| Metric | Result |
|---|---|
| Deadlines found | 5 of 5 |
| Main amount found | 4 of 4 |
| Proof sentence found for every shown date and amount | 5 of 5 |
| Reader's own personal data hidden | 5 of 5 |
| Names of other people hidden | 3 of 3 |
| Average time per letter | 21.8 s |

These are small, author-written letters and the checks were tuned on them. See [`docs/EVAL_RESULT.md`](docs/EVAL_RESULT.md) for the full table, the history and the limits, and [`docs/G1_RESULT.md`](docs/G1_RESULT.md) for the first test of Gemini Nano on German letters.

## Run it

Needs Node 20 or newer and Chrome desktop 139 or newer (Chrome 149+ for German input).

```
npm install
npm run dev          # http://localhost:5173
npm run check        # types, lint with accessibility rules, UI rules, tests
npm test             # 97 tests: masking, evidence, wording, colour contrast
```

The first time, click "Download" in the header: Chrome downloads Gemini Nano once (a few GB). Then open `/eval.html` to reproduce the results table.

### Cloud steps (optional)

Reading and masking work with the on-device model alone. For the "deeper help" step and for browsers without an on-device model, create a free Firebase project, add a web app, enable **Firebase AI Logic** with the Gemini Developer API (no billing needed), copy `.env.example` to `.env` and fill it in. App Check is required by Firebase AI Logic: in development the app prints a debug token to the browser console, which you register under Security > App Check > Apps > Manage debug tokens. The hosted build uses the reCAPTCHA v3 provider (`VITE_RECAPTCHA_SITE_KEY`). Never commit `.env` or a debug token.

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

- **The optional cloud steps use Google's free Gemini API.** Google's terms for free use let Google use submitted text to improve its products, and say that only paid services may be used when an app is made available to users in the EEA, Switzerland or the UK. Reading, masking and the calendar file never use it. See [`docs/PRIVACY.md`](docs/PRIVACY.md); `VITE_CLOUD_ENABLED=false` builds an on-device-only version.
- Not legal advice. LetterGate says what a letter says. It does not calculate legal deadlines.
- Text only for now. Photos and scans are not supported.
- Tested on five fictional letters (see Results). Other senders and layouts may need more rules.
- Gemini Nano is small and not deterministic. That is why code checks every date and amount against the letter.
- On-device AI needs Chrome desktop and a few GB of disk; other browsers use the cloud on masked text after a click.

## AI tools used

This project was built with Claude Code (Anthropic). The app itself uses Gemini Nano in Chrome and Gemini through Firebase AI Logic. No pre-existing project code was reused; the Firebase and Chrome Prompt API usage follows their public documentation.

## Licence

Apache-2.0, see `LICENSE`.
