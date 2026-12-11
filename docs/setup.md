# Setup, tests and data

The details behind the [README](../README.md).

## Database setup (once)

1. Create a project at console.firebase.google.com and add a **Web app**. Copy `frontend/.env.example` to `frontend/.env.local` and fill in the four values it shows.
2. **Firestore Database** → create it → **Rules** tab → paste `firestore.rules` → Publish.
3. Open `/alex` → ⚙ Settings → **Import** → choose `data.csv` to load the old pages.

## Who sees what

There is no sign-in. The route (the path after the domain) decides the screens:

- `/alex`: Alex's screens, to add, edit and delete entries.
- `/` (the root route): the owner's screens, read-only.

Anyone who has the site's URL can open either route, so it is shared only with Alex and the owner, and the URL of the shop's copy is not written in this repo.

## Deploy on Vercel

Import the repo on vercel.com, add the four `VITE_FIREBASE_…` variables under Settings → Environment Variables, and deploy. `vercel.json` builds from `frontend/` and runs `npm run check` first (lint, all unit and screen tests, build), so a version with a failing test is never deployed.

## Tests

Run from `frontend/`. All of them also run on GitHub on every push (`.github/workflows/test.yml`).

```bash
npm run lint        # mistakes in the code
npm test            # the shop's arithmetic, the WhatsApp message and every screen; fails below 95% coverage
npm run test:rules  # firestore.rules in the Firebase emulator (needs Java)
npm run test:e2e    # the built site in a phone-sized Chrome against a fake backend
npm run check:all   # all of the above, plus the build
```

- `tests/core/`: the rules of the ledger, with hand-worked cases in `fixtures/ledger-cases.json`, thousands of random days that must always balance, and the real pages in `data.csv`.
- `tests/ui/`: every screen, with an in-memory database in place of Firestore.
- `tests/rules/`: good entries accepted and bad ones refused by the database itself.
- `tests/e2e/`: what Alex and the owner do, in a real browser, at two phone sizes.

## data.csv

One row per line written in the notebook:

| column | meaning |
|---|---|
| `date` | `2026-12-01` or `1/12/2026` |
| `type` | `rate`, `opening`, `delivery`, `sale`, `death`, `other_income`, `payout`, `gpay_total`, `credit_paid`, `written_total`, `count` (a stock correction: what Alex actually has at that point), `credit_old` (what a customer owed before the app) |
| `product` | `chicken` (default), `meat`, `ellu`, `masala`, or the id of a product added in Settings (e.g. `eggs`) |
| `birds`, `packets`, `kg`, `amount` | numbers; leave empty if not written. `birds` is for chicken only; `packets` is the count for anything sold by count (masala, eggs). For `rate`, `amount` is the ₹/kg, or the price of one piece |
| `mode` | `cash` (default), `gpay`, `credit` |
| `customer` | for credit; a label like "Customer A", never a real name |
| `label` | what a payout or other income was for; for `written_total`: `sales`, `closing` or `cash` |
| `note` | anything else |

## Settings

Alex changes the products, the shop name, his UPI ID (shown on credit reminders), whether the owner sees ₹/kg, and the "Save anyway?" limits in Settings (⚙); they are saved in the database (`settings/shop`). The four built-in products are in `frontend/src/core/products.js`; the other defaults are at the top of `frontend/src/core/ledger.js`.

## How the code is laid out

React + Vite and Firebase Firestore (offline cache on), deployed on Vercel. The website is in `frontend/`, so a `backend/` folder can sit next to it. All arithmetic is in `frontend/src/core/` (no screen or database code, so it can be tested on its own); screens are in `frontend/src/ui/`; reading and writing in `frontend/src/data/`. To move the data to a backend of your own, see [backend.md](backend.md).
