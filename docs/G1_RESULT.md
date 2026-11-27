# G1: can Gemini Nano read German letters?

Run on Wed 25 Nov 2026, about 23:00 German time, on the author's own laptop (Intel i7-6820HQ, 4 cores, 15.8 GB RAM, no usable GPU, Chrome 157). Model: Chrome's built-in Gemini Nano, downloaded once. Test page: `g1.html`. Letters: the five fictional samples in `public/samples/`, each read twice, once raw and once masked by `redact()`. Gold answers: `public/samples/gold.json`.

| Letter | Mode | Seconds | Deadline | Main amount |
|---|---|---|---|---|
| L1 residence permit office | raw | 49.0 | right | - |
| L1 | masked | 44.8 | right | - |
| L2 health insurance notice | raw | 59.3 | right | **wrong** (monthly 135.70 instead of total 814.20) |
| L2 | masked | 64.1 | right | right |
| L3 broadcasting fee reminder | raw | 66.3 | right | right |
| L3 | masked | 61.2 | right | right |
| L4 university re-registration | raw | 44.2 | right | right |
| L4 | masked | 46.0 | right | right |
| L5 landlord utility bill | raw | 56.4 | right | right |
| L5 | masked | 67.2 | right | right |

Summary printed by the page:
- raw: deadline 5/5, amount 3/4, 0 errors, average 55.0 s per letter
- masked: deadline 5/5, amount 4/4, 0 errors, average 56.7 s per letter

## Gate rule and decision

Pass = deadline right on at least 4 of 5 letters, main amount right on at least 4 of 5 (here 4 letters have an amount), and about 60 s or less per letter.

- Deadlines: pass on both modes.
- Amounts: pass on masked (4/4); raw is 3/4 (75%), just under the line.
- Time: average 55-57 s passes; single runs went up to 67 s, so it is slow on this 2015 laptop.

**Decision: Design A.** The on-device model reads the letter. Reading masked text works as well as reading raw text, so the cloud fallback (cloud reads the masked text when there is no on-device model) is credible too.

## What we saw, and what we did about it

1. **Wrong main amount on L2 (raw).** The model listed only the monthly amount. The sentence with the deadline contains the total. Fix: a code cross-check adds amounts that appear in the same sentence as a deadline (`addDeadlineAmounts` in `src/lib/card.ts`), and the prompt now says "list every sum the reader has to pay".
2. **The letter's own date reported as a deadline (L3).** Fix: the prompt says a deadline is never the date the letter was written.
3. **German words in English fields.** The model sometimes wrote `Überweisung` in an English field. Fix: the prompt is stricter; the evidence sentence (found by code) stays German on purpose, so the reader can compare.
4. **Quotes written by the model are slow and can be invented.** Fix: the model no longer writes quotes. The supporting sentence is found by code (`findEvidence`), and a date or amount that appears nowhere in the letter is flagged.
5. **Speed.** Output length drives the time on a slow CPU. Fix: the prompt limits every text field to a few words. The final timing is measured again with the real app (see `README` results table when `npm run eval` exists).

## Not tested yet

- The cloud paths (needs the Firebase project).
- A browser without an on-device model.
- Letters from other senders or in poor scans.
