# Shop Ledger

**The day's accounts for a small meat shop, kept on the worker's phone. No notebook to add up at night, no phone call to the owner.**

<p>
  <img src="docs/screenshots/sale.png" width="200" alt="Sale screen">
  <img src="docs/screenshots/day.png" width="200" alt="Day screen">
  <img src="docs/screenshots/settings.png" width="200" alt="Settings">
  <img src="docs/screenshots/sale-malayalam.png" width="200" alt="Sale screen in Malayalam">
</p>
<p>
  <img src="docs/screenshots/credit.png" width="200" alt="A customer's credit page">
  <img src="docs/screenshots/reminder.png" width="200" alt="Credit reminder photo">
  <img src="docs/screenshots/month.png" width="200" alt="Owner's Month tab">
</p>

<sub>Screenshots use test data.</sub>

**Built for:** Alex, who runs the counter at St. Joseph's Chicken Stall, Vallithode
**Built:** 10–11 December 2026

Alex is the shopkeeper of a stall and he computes all the sales and amounts all at the end of the day on his own and then sends it all to the accountant everyday at night
This project would make Alex's work way easier by doing all the calculations and also sending it to the accountant as an excel sheet ready 
I visited on 10th December to know about his needs and again the next day for giving him the product and also to take feedback from him

**Screen recording (3 min):** [watch on Google Drive](https://drive.google.com/file/d/1dMBqu7_xiMpxZfprP_WCzKElyEt2oCMG/view?usp=drive_link) (a copy is also in [docs/demo.mp4](docs/demo.mp4)): the live app on Alex's phone and the owner's screens. Customer names are hidden in the recording.

## Why

- Every sale is written by hand: birds, kg and the amount paid.
- Every night the day is added up by hand, and the owner gets the figures by phone.
- One slip on one page carries into every day after it.

## Why Alex

I was looking for a shopkeeper who would actually have the patience to use an app every day. Alex is young and comfortable with technology, so he was willing to try it. An older shopkeeper would not bother with it and would rather keep doing the accounts by hand.

## Features

**At the counter**
- A sale in a few taps: product, birds, kg and grams, cash, GPay or credit.
- The amount fills itself in from the day's rate, and can be changed to what the customer actually paid.
- Stock received, dead birds, payouts and credit paid back, each on its own tab.

**Totals that add themselves**
- Cash in hand, stock left and who owes what, always up to date and carried to the next day.
- A Day screen with a box per product: what is left, what was sold, and anything that changed.
- Every entry shows the time it was saved; tap any entry to fix it or delete it.

**Credit, like a khata book**
- A page for each customer: every credit sale and payment with its date and time, and what they owe after each.
- Phone numbers picked from the phone's contacts (Sync from contacts) or typed in.
- A reminder in one tap: it copies a photo with the balance to pay and the shop's UPI ID, and opens the customer's WhatsApp chat with a short message typed in.

**For the owner**
- The same figures on his own phone, read-only. Customers' phone numbers stay hidden.
- A Month tab: the month's totals and one line per day; tap a day to open it.
- The day's summary sent on WhatsApp in one tap.

**For the accountant**
- One Excel file for a day or any range of days: daily summary, day book, sales, expenses, other income, debtors, credit lines and stock, one sheet each, with totals.

**Made for the shop**
- Malayalam and English, switched with one button.
- Keeps working without signal and catches up when it is back.
- Add products such as eggs, sold by weight or by count; set the opening cash, correct the stock, add old credit and the shop's UPI ID from Settings.
- Checks entries before saving, and asks before saving anything unusual.

## In real use

<!-- Draft: change the wording to your own. -->

Alex has used it at the counter since the morning of 11 December 2026, instead of the notebook. During the day he told me what he needed and I changed it the same day: adding eggs and other products, fixing a wrong entry, hiding the rates once set, simpler screens for his phone, and a proper credit book in place of the separate credit app he used.

The shop's real accounts are in it and there is no sign-in, so the live URL is kept private and is not in this repo.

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



- **Kg left is only on paper.** Birds are never re-weighed, so it drifts a little each day. The bird count is the number to trust.
- **It trusts what Alex types.** It blocks impossible entries and asks about odd ones, but a wrong number that looks normal gives a wrong total until he fixes it.
- **It is only as up to date as the entries.** A sale not entered during a rush is missing until it is.
- **No sign-in.** Anyone with the URL can change the accounts and see customers' phone numbers, so it is shared only with Alex and the owner.
- **Contacts and photos depend on the phone.** Sync from contacts works only in Chrome on Android; elsewhere numbers are typed in. WhatsApp can't take a photo and text together from a web page, so Alex sends the message, then pastes the photo.
- **Two phones editing the same entry:** the last save wins.
- **Checked against the book for two days only.** Days entered in the app have no handwritten totals to compare with.

## What's next


The stall's owner runs 9 shops, all kept by hand today. Next: a login for each shop, and one screen for the owner with every shop's day and the combined sales.

## Hand-in files

- [research.md](research.md): the problem, existing tools and sources
- [fieldwork.md](fieldwork.md): the visit, photos, the conversation with Alex and how the data was collected
- [data.csv](data.csv): 65 rows from Alex's notebook
- [reflection.md](reflection.md): what I got wrong, what I would cut, where AI helped
- [ai-chats/](ai-chats/): the AI chats I used

## Under the hood

React and Vite, with Firebase Firestore for the data (offline cache on), deployed on Vercel. Every push runs lint, 200+ tests, database-rule tests and phone-sized browser tests.

- [docs/setup.md](docs/setup.md): database setup, deploying, tests, the `data.csv` columns and settings.
- [docs/backend.md](docs/backend.md): moving the data to a backend server.
