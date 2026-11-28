# Privacy: what leaves your device, and what Google's terms say

## What LetterGate does with a letter

| Step | Where it runs | What leaves the device |
|---|---|---|
| Read the letter (dates, amounts, names) | Gemini Nano in your Chrome, `ONLY_ON_DEVICE` | nothing |
| Find the proof sentences, build the wording | plain code in the page | nothing |
| Hide personal data (IBAN, phone, IDs, address block, names found in step 1, words you add) | plain code in the page | nothing |
| Deeper help (optional, only when you press a button) | Gemini in the cloud, through Firebase AI Logic, `ONLY_IN_CLOUD` | **the masked text shown in the panel "What would leave your device"**, nothing else |
| Read with the cloud (only when your browser has no on-device model, and only when you press the button) | Firebase AI Logic `PREFER_IN_CLOUD` | the same masked text |

There is no server of ours, no account, no analytics and no storage of letters. The page keeps nothing after you close it, except the light/dark choice.

The code enforces this with a type: everything that can reach the cloud takes a `MaskedText`, which only `maskLetter()` creates (`src/lib/masked.ts`, `src/lib/mask.ts`, `src/lib/router.ts`). `src/lib/router.test.ts` checks, with a recorder in place of the Firebase SDK, that the reader's own data never appears in a cloud-capable call and that the only step given the raw letter uses `ONLY_ON_DEVICE`.

## What Google's terms say about the cloud steps (read this before using them)

The cloud steps use the Gemini Developer API through Firebase AI Logic on the free Spark plan. In Google's Gemini API Additional Terms (page read on 27 Nov 2026, "Effective March 23, 2026"; check the live page, because terms change):

- Free use is an "Unpaid Service". For Unpaid Services Google may use submitted content and the responses "to provide, improve, and develop" its products, and human reviewers may read it. The terms say not to submit sensitive, confidential or personal information to Unpaid Services.
- For users in the EEA, Switzerland and the UK, the terms say the paid-service data rules apply to all services, even free ones.
- The terms also say: "You may use only Paid Services when making API Clients available to users in the European Economic Area, Switzerland, or the United Kingdom." A service counts as paid only when the project has an active Cloud Billing account.
- The hackathon rules say the required tools can be used at no cost through the free tier. The EEA sentence above is a standing term of the API; the rules do not mention it.

What this means for this project:

- The on-device path (reading, finding names, masking, calendar file) does not use the Gemini API at all.
- The cloud steps are optional and off until you press a button. They only get masked text, but masking is rule-based and can miss something, so the panel shows the exact text first and lets you hide more.
- Offering the cloud steps on a public site to users in the EEA, Switzerland or the UK on the free tier is in tension with the sentence above. Two build switches exist: `VITE_CLOUD_ENABLED=false` removes Firebase completely (Chrome's built-in model only), and `VITE_CLOUD_STEPS=false` keeps Firebase AI Logic for the on-device read (`ONLY_ON_DEVICE`) but switches off the two cloud steps. **The public demo is built with `VITE_CLOUD_STEPS=false`** (decided 28 Nov 2026): Google refuses the free tier for this project, and the hosted build has no App Check key, so a cloud button could only fail. The cloud code stays in the repository and is covered by tests (`src/lib/router.test.ts`); run it locally with the steps above.

## Recorded examples

For a browser without an on-device model, the page can replay a saved answer of the on-device model for one of the five fictional sample letters (`public/samples/recorded.json`, saved from `/eval.html` on 28 Nov 2026, one run per letter, nothing edited). The page labels it "Recorded example, no AI ran just now". Only the model call is replayed: hiding personal data, the proof sentences and the wording run for real on the sample text. The recording is offered only while the text in the box is exactly the sample; a letter you paste is never matched to a recording, and nothing is sent anywhere.

Source: https://aistudio.google.com/docs/terms (redirect target of https://ai.google.dev/gemini-api/terms).

## What happened when the cloud steps were run (Fri 27 Nov 2026, evening, German time)

The author's Firebase project (Spark plan, Gemini Developer API enabled through Firebase AI Logic, App Check with a debug token) was called from the local dev build, using only fictional sample letters.

| Call | Mode | Result |
|---|---|---|
| First "Read with the cloud" (masked text, 1,034 characters) | `PREFER_IN_CLOUD` | Answered by the cloud in 1.9 s; correct deadline and proof sentence; ledger "prefer in-cloud, 1,034 characters sent" |
| "Explain this letter" (masked text) | `ONLY_IN_CLOUD` | **Failed** every time (3 of 3): HTTP 403, "The Gemini API free tier is not available for this project. To use the Gemini API, please set up billing to upgrade to the paid tier." |
| Cloud read again, a few minutes later | `PREFER_IN_CLOUD` | The cloud refused (same 403) and the SDK **fell back to the on-device model**, which answered in 15.5 s. The ledger labels this "on device" because that is where the text was read |

What this means:

- The refusal is about the project's plan, not about App Check. Until this was found the app showed "App Check did not pass" for it; that was wrong and is fixed (new error code `cloud-unavailable`, with a test).
- It fits the standing term above: the free Gemini tier is not offered for a project like this one (the author is in Germany). Why the very first call worked is not known; it may be a short window after the API was enabled. The 403 has been consistent since.
- Without a paid plan (a billing account) the cloud-only steps cannot be offered, and the hosted app cannot count on the cloud being available to judges. The on-device steps and the `PREFER_IN_CLOUD` fall-back to the device do not depend on it.
- The refused calls did carry the masked fictional text to Google's servers; Google declined to process it. `PREFER_IN_CLOUD` always tries the cloud first, so the ledger now counts the masked text as sent for that step even when the answer comes from the device (it counts 0 only when the browser is offline). Before this fix the ledger showed 0 characters in that case, which under-counted. The raw letter was never part of any cloud-capable call.

## Not covered

- Photos and scans are not supported, so no image data is handled.
- Chrome's own handling of the on-device model is Google's; see Chrome's documentation for Gemini Nano. No data is sent to Google when the on-device model runs, according to Chrome's Prompt API documentation.
