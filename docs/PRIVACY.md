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
- Offering the cloud steps on a public site to users in the EEA, Switzerland or the UK on the free tier is in tension with the sentence above. A build with `VITE_CLOUD_ENABLED=false` switches the cloud steps off completely (on-device only). Decide which build to host.

Source: https://aistudio.google.com/docs/terms (redirect target of https://ai.google.dev/gemini-api/terms).

## Not covered

- Photos and scans are not supported, so no image data is handled.
- Chrome's own handling of the on-device model is Google's; see Chrome's documentation for Gemini Nano. No data is sent to Google when the on-device model runs, according to Chrome's Prompt API documentation.
