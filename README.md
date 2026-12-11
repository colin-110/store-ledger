# Shop ledger for St. Joseph's Chicken Stall, Vallithode

<!-- TODO: one paragraph in your own words: who Alex is, what he does every night today, and what this changes. Add the date of your visit. -->

**Place:** St. Joseph's Chicken Stall, Vallithode
**Person:** Alex, who runs the counter
**Built:** 10–11 December 2026

A phone-friendly website where Alex records stock, sales, dead birds, payouts and credit as the day goes. It works out the totals itself (cash in hand, stock left, who owes what), so the owner can see the day's accounts without the nightly phone call. Screens are in Malayalam or English, switched with one button.

<!-- TODO: link to the 3-minute screen recording -->

## What it does

- **Entries during the day:** sale (chicken, meat, ellu or masala; cash, GPay or credit), stock received, dead birds, payouts, other income, credit paid back.
- **Four tabs:** Sale, Stock, Money (with who owes) and Day (the day's totals and entries, with earlier days folded below). Settings is the ⚙ at the top: a short list where one row opens at a time.
- **Fixing a mistake:** on the Day tab every entry from the forms has Edit (opens it filled in; Save changes it) and Delete (two taps). Rates and opening cash are changed where they are set.
- **Little typing:** weights are picked from his most common past values or typed; the amount is filled in from the day's rate and can be changed. The amount saved is always what the customer paid.
- **Day's rate:** prices change every day, so the first time Alex opens his screens each day they ask for each product's rate (₹/kg, masala ₹/packet), filled in with the last one. A rate can still be changed later in the day from a closed fold below the sale form, or from Settings.
- **Settings (Alex only):** put any figure right, for starting fresh or after days that were not entered: the day's opening cash, the stock he actually has, credit customers owed from before the app, the day's rates, the products he sells (add one such as eggs, by weight or by count, with Malayalam and English names; rename or hide any product), and the shop settings (shop name on the WhatsApp message, whether the owner sees ₹/kg, and when the app asks "Save anyway?"), and the CSV import and export.
- **Totals:** cash in hand, stock left (chicken in birds and kg, meat and ellu in kg, masala in packets), money owed per customer, all carried from day to day. Stock is counted for a product only once some stock of it has been entered; until then "left" shows as not counted.
- **Credit:** a customer who pays back more than the records show they owe is settling a debt from before the records. That is listed on its own and does not count against their next credit sale.
- **Owner:** opens the main address to see each day, the history and who owes money, without changing anything. Alex can also send the day's summary on WhatsApp.
- **Old pages:** `data.csv` holds 20 days from Alex's notebook. `npm run report` recomputes every day and compares it with the totals he wrote by hand.

## Run it

The website is in `frontend/`:

```bash
cd frontend
npm install
npm run dev       # the website, at http://localhost:5173
npm run report    # reads ../data.csv and prints every day's totals
```

<!-- TODO: paste the real output of `npm run report` here once data.csv is filled in -->

### Firebase setup (once)

1. Create a project at console.firebase.google.com and add a **Web app**. Copy `frontend/.env.example` to `frontend/.env.local` and fill in the four values it shows.
2. **Firestore Database** → create it → **Rules** tab → paste `firestore.rules` → Publish.
3. Open `/alex` → **Import** → choose `data.csv` to load the old pages.

### Who sees what

There is no sign-in. The address decides the screens:

- `/alex`: Alex's screens, to add, edit and delete entries.
- `/` (the main address): the owner's screens, read-only.

Anyone who has the site's address can open either one, so the address is shared only with Alex and the owner.

### Deploy on Vercel

Import the repo on vercel.com, add the four `VITE_FIREBASE_…` variables under Settings → Environment Variables, and deploy. `vercel.json` builds from `frontend/`, runs `npm run check` first (lint, all unit and screen tests, build), so a version with a failing test is never deployed, and sends `/alex` to the app. With **Deployment Checks** turned on in Vercel, production also waits for the database-rules and browser tests on GitHub.

## Tests

Run from `frontend/`. All of them run on GitHub on every push (`.github/workflows/test.yml`).

```bash
npm run lint      # mistakes in the code (undefined names, React hook misuse)
npm test          # the shop's arithmetic, the WhatsApp message, the REST adapter and every screen; fails below 95% coverage
npm run test:rules  # firestore.rules in the Firebase emulator (needs Java)
npm run test:e2e  # the built site in a phone-sized Chrome against a fake backend
npm run check:all # all of the above, plus the build
```

- `tests/core/`: the rules of the ledger, with hand-worked cases in `fixtures/ledger-cases.json` (also meant for any future backend), thousands of random days that must always balance, and the real pages in `data.csv`.
- `tests/ui/`: every screen, with an in-memory database in place of Firestore.
- `tests/rules/`: good entries accepted and bad ones refused by the database itself.
- `tests/e2e/`: what Alex and the owner do, in a real browser, at two phone sizes.

## data.csv

One row per line written in the notebook:

| column | meaning |
|---|---|
| `date` | `2026-12-01` or `1/12/2026` |
| `type` | `rate`, `opening`, `delivery`, `sale`, `death`, `other_income`, `payout`, `gpay_total`, `credit_paid`, `written_total`, `count` (a stock correction: what Alex actually has at that point; an empty field stays as it was), `credit_old` (what a customer owed before the app: adds to what they owe, not a sale or cash) |
| `product` | `chicken` (default), `meat`, `ellu`, `masala`, or the id of a product added in Settings (e.g. `eggs`) |
| `birds`, `packets`, `kg`, `amount` | numbers; leave empty if not written. `birds` is for chicken only; `packets` is the count for any product sold by count (masala, eggs…), which has no kg. For `rate`, `amount` is the ₹/kg, or the price of one piece for a counted product |
| `mode` | `cash` (default), `gpay`, `credit` |
| `customer` | for credit; a label like "Customer A", never a real name |
| `label` | what a payout or other income was for; for `written_total`: `sales`, `closing` or `cash` |
| `note` | anything else |

<!-- TODO: how and when you copied the 20 days, with Alex's permission -->

## Settings

Alex changes the products, the shop name, whether the owner sees ₹/kg, and the "Save anyway?" limits in Settings (the ⚙ at the top of his screens); they are saved in the database (`settings/shop`). The four built-in products are in `frontend/src/core/products.js`. The defaults, and the rest, are at the top of `frontend/src/core/ledger.js`: the starting rate per product (used until Alex sets a day's rate) and `kgDriftAlert`: the kg difference when the chicken runs out is always shown, and setting a number here flags anything beyond it.

## What it gets wrong

<!-- TODO: in your own words. Starting points:
- kg left is only a paper figure: birds are never re-weighed, and a dead bird with no weight stays in it
- it trusts whatever Alex types; a wrong entry gives a wrong total until he deletes it
- the history view only shows chicken stock
- the owner sees the numbers only as well as the entries are made during a rush -->

## Built with

React + Vite and Firebase Firestore (offline cache on), deployed on Vercel. The website is in `frontend/`, so a `backend/` folder can sit next to it. All arithmetic is in `frontend/src/core/`, which has no UI or database code so it can be tested on its own; screens are in `frontend/src/ui/`, reading and writing in `frontend/src/data/`. To move the storage to a backend of your own (for example FastAPI), see [docs/backend.md](docs/backend.md).
