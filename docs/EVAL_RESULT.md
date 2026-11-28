# Evaluation of the real pipeline

Run on Thu 26 Nov 2026 (German time), about 00:30, on the author's own laptop (Intel i7-6820HQ from 2015, 4 cores, 15.8 GB RAM, no usable GPU, Chrome 157, Gemini Nano downloaded). Page: `eval.html`. It runs the same code as the app: `readOnDevice` (the AI on the device reads the raw letter), `maskLetter` (rules plus the names the AI found), `buildView` (wording and proof sentences by code). Letters: the five fictional samples in `public/samples/`. Gold answers: `public/samples/gold.json`.

## Final run

| Metric | Result |
|---|---|
| Deadlines found (every gold deadline shown) | 5 of 5 |
| Main amount found | 4 of 4 (letter 1 has no amount) |
| Proof sentence found in the letter for every shown date and amount | 5 of 5 |
| Reader's own personal data hidden (IDs, IBAN, phone, e-mail, own name and address) | 5 of 5 |
| Names of other people (landlord) hidden | 3 of 3 |
| Average time per letter | 21.8 s (19.6 s to 25.7 s) |
| Steps that ran on the device | all (reading, finding names, masking) |

Per letter: L1 25.7 s, L2 21.8 s, L3 19.6 s, L4 20.5 s, L5 21.2 s.

## How we got here (honest history)

| Version | Deadlines | Main amount | Average time |
|---|---|---|---|
| First test page, long answer with quotes and summary (G1, `docs/G1_RESULT.md`) | 5/5 | 3/4 raw, 4/4 masked | 55 s |
| Real app with a long answer (names, addresses, summary, quotes) | not scored | not scored | 140 s on one letter |
| Short answer (kind, sender, dates, amounts, names); wording and proof by code | 4/5 | 3/4 | 22 s |
| Plus code checks: dates after "bis (zum / spätestens)", ranges skipped, unlabelled dates dropped, sums named next to a deadline added | **5/5** | **4/4** | **21.8 s** |

The two changes that mattered: (1) the AI writes only values, so it answers 2.5x faster; (2) code checks what the AI proposes. On letter 2 the AI once picked the first day of the billing period as the deadline; code found the real one ("bis zum 10.12.2026").

## Through the Firebase AI Logic SDK (checked on Fri 27 Nov 2026)

The numbers above come from `eval.html`, which talks to Chrome's built-in model directly (no Firebase config). The same read was also run through the real Firebase SDK, `getGenerativeModel` with `InferenceMode.ONLY_ON_DEVICE` and `onDeviceParams` (placeholder project values, because `ONLY_ON_DEVICE` makes no network call). On letter 2 the answer was the same ("Pay 814.20 EUR by 10 December 2026", ledger entry "only on-device, 0 characters sent"). It took 42.9 s the first time (loading included) and 33.4 s the second time, so the SDK path is slower than the direct call on this laptop (about 22 s). The cloud modes were not run: there is no Firebase project yet.

## Hosted app and a speed warning (Fri 27 Nov 2026, evening German time)

The app is deployed to Firebase Hosting (https://lettergate-f666f.web.app). On the live page, in the author's normal Chrome, the fictional "Residence permit office" letter was read on the device through the Firebase SDK (`ONLY_ON_DEVICE`): right deadline (15 December 2026), German proof sentence shown, "0 characters sent". The read took **99.3 s** the first time and **93.1 s** the second time.

That is 3 to 4 times slower than the 22 s above, and it is not the hosted site. Right afterwards, on localhost, the same read took **102.7 s**, and a direct call to Chrome's model (no Firebase, no app code) took **83 s** (8.5 s to start, 74.6 s to answer). At that moment the laptop's CPU was at 100%, mostly because of an unrelated background program. A later run of 98.9 s happened when the CPU looked idle, so load alone does not explain it (see the full eval below). What we can say: the speed of on-device AI on this laptop varied **from 22 s to about 100 s** during one evening. Quote the range. The accuracy numbers do not depend on speed.

### Full eval on the live site, through the Firebase SDK (Sat 28 Nov 2026, about 06:00 German time)

`https://lettergate-f666f.web.app/eval.html`, same five letters, the production build, `ONLY_ON_DEVICE` through Firebase AI Logic, after I closed an extra Firebase console tab:

| Metric | Result |
|---|---|
| Deadlines found | 5 of 5 |
| Main amount found | 4 of 4 |
| Proof sentence found for every shown date and amount | 5 of 5 |
| Reader's own personal data hidden | 5 of 5 |
| Names of other people hidden | 3 of 3 |
| Average time per letter | 42.8 s |
| Steps that left the device | none (0 characters) |

Per letter: L1 48.7 s, L2 34.6 s, L3 32.9 s, L4 31.2 s, L5 66.6 s. So the accuracy numbers hold through the Firebase SDK on the hosted build, and the speed was 31 to 67 s, between the 22 s quiet-laptop number and the 80 to 100 s seen an hour earlier. The speed of Chrome's on-device model on this laptop varied by a factor of 4 during the evening; the cause is not known (it did not follow CPU load, battery or power plan; it was slowest while an extra heavy tab and an unrelated background program were running).

Also found on the hosted page: the small model sometimes returned the whole letterhead (name, street, postcode) as the "sender". Code now keeps only the organisation name (`cleanSender`, with a test).

## Limits of this result (read before quoting it)

- Five letters, written by the author, all in clean text. The code rules were tuned on these same letters, so the numbers are optimistic for other letters.
- Letters from other senders, other layouts, scans and photos are not tested.
- Gemini Nano is not deterministic: the same letter can give a different answer on another run (we saw this on letter 2). The code checks are there for that reason.
- Names of other people: the rules catch names after "Herr / Frau" and in the address block; the AI finds the rest. Three names in one letter is a very small sample.
- Speed is for a 2015 laptop; newer machines will be faster.
- The cloud steps (deeper help, reading with the cloud when there is no on-device model) are not part of this measurement.
