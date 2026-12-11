# കട കണക്ക് · Shop Ledger

**The day's accounts for a small meat shop, kept on the worker's phone. No notebook to add up at night, no phone call to the owner.**

<p>
  <img src="docs/screenshots/sale.png" width="200" alt="Sale screen">
  <img src="docs/screenshots/day.png" width="200" alt="Day screen">
  <img src="docs/screenshots/settings.png" width="200" alt="Settings">
  <img src="docs/screenshots/sale-malayalam.png" width="200" alt="Sale screen in Malayalam">
</p>

<sub>Screenshots use test data.</sub>

**Built for:** Alex, who runs the counter at St. Joseph's Chicken Stall, Vallithode
**Built:** 10–11 December 2026

<!-- TODO: one paragraph in your own words: who Alex is, what he does every night today, and what this changes. Add the date of your visit. -->

<!-- TODO: link to the 3-minute screen recording -->

## Why

- Every sale is written by hand: birds, kg and the amount paid.
- Every night the day is added up by hand, and the owner gets the figures by phone.
- One slip on one page carries into every day after it.

## Features

**At the counter**
- A sale in a few taps: product, birds, kg and grams, cash, GPay or credit.
- The amount fills itself in from the day's rate, and can be changed to what the customer actually paid.
- Stock received, dead birds, payouts and credit paid back, each on its own tab.

**Totals that add themselves**
- Cash in hand, stock left and who owes what, always up to date and carried to the next day.
- A Day screen with a box per product: what is left, what was sold, and anything that changed.
- Tap any entry to fix it or delete it.

**For the owner**
- The same figures on his own phone, read-only.
- The day's summary sent on WhatsApp in one tap.

**Made for the shop**
- Malayalam and English, switched with one button.
- Keeps working without signal and catches up when it is back.
- Add products such as eggs, sold by weight or by count; set the opening cash, correct the stock and add old credit from Settings.
- Checks entries before saving, and asks before saving anything unusual.

## In real use

<!-- Draft: change the wording to your own. -->

Alex has used it at the counter since the morning of 11 December 2026, instead of the notebook. During the day he told me what he needed and I changed it the same day: adding eggs and other products, fixing a wrong entry, hiding the rates once set, and simpler screens for his phone.

The shop's real accounts are in it and there is no sign-in, so the live address is kept private and is not in this repo.

## Get started

```bash
cd frontend
npm install
npm run dev       # the website, at http://localhost:5173
npm run report    # reads ../data.csv and prints every day's totals
```

To connect your own database and deploy, see [docs/setup.md](docs/setup.md).

### Real output

`data.csv` has 65 lines copied from two days of Alex's notebook (1 and 2 December 2026). `npm run report` gives:

```
65 rows read from ../data.csv: 65 used, 0 rejected

date       product                sold        ₹   ₹/kg    left (kg on paper)  cash in hand
------------------------------------------------------------------------------------------
2026-12-01 chicken      23 b, 50.25 kg     7930  157.8        24 b, 31.15 kg        ₹9,090
           meat                   2 kg      920    460                  1 kg              
           ellu                   0 kg        0      -                  4 kg              
           masala                 0 pk        0      -                 54 pk              
2026-12-02 chicken         16 b, 35 kg     5530    158        44 b, 78.15 kg        ₹9,210
           meat                   0 kg        0      -                  3 kg              
           ellu                   0 kg        0      -                  4 kg              
           masala                 0 pk        0      -                 54 pk              

Handwritten totals checked: all match

Paid back for credit from before these records:
  Customer A            ₹380
```

Every total Alex wrote by hand on those two pages matches what the code works out.

## What it gets wrong

<!-- Draft: change the wording to your own. -->

- **Kg left is only on paper.** Birds are never re-weighed, so it drifts a little each day. The bird count is the number to trust.
- **It trusts what Alex types.** It blocks impossible entries and asks about odd ones, but a wrong number that looks normal gives a wrong total until he fixes it.
- **It is only as up to date as the entries.** A sale not entered during a rush is missing until it is.
- **No sign-in.** Anyone with the address can change the accounts, so it is shared only with Alex and the owner.
- **Two phones editing the same entry:** the last save wins.
- **Checked against the book for two days only.** Days entered in the app have no handwritten totals to compare with.

## What's next

<!-- Draft: change the wording to your own. -->

The stall's owner runs 9 shops, all kept by hand today. Next: a login for each shop, and one screen for the owner with every shop's day and the combined sales.

## Under the hood

React and Vite, with Firebase Firestore for the data (offline cache on), deployed on Vercel. Every push runs lint, 170+ tests, database-rule tests and phone-sized browser tests.

- [docs/setup.md](docs/setup.md): database setup, deploying, tests, the `data.csv` columns and settings.
- [docs/backend.md](docs/backend.md): moving the data to a backend server.
