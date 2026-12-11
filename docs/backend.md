# Moving to a backend of your own

Today the app talks straight to Firestore. Everything is set up so it can talk to your own server instead (FastAPI or anything else), without touching the screens.

## How the code is split

```
frontend/       the website (React + Vite); a backend/ folder can sit next to it
fixtures/       ledger-cases.json: the rules as data, for the website's tests and any backend's
firestore.rules what the database accepts today (tested in frontend/tests/rules/)

Inside frontend/:
src/core/   the shop's rules: ledger.js (all arithmetic and checks), csv.js, message.js (WhatsApp text), format.js
            no React, no database, so it can run anywhere
src/data/   where entries are kept
            store.js     picks the adapter: Firestore, or the REST API below
            firestore.js today's storage
            api.js       the same calls over HTTP, for your own server
src/ui/     the screens; they only call the store, never Firestore directly
tests/      core/ (rules), data/ (REST adapter), ui/ (screens), rules/ (firestore.rules), e2e/ (browser, with a fake backend)
```

The screens only ever use these calls, and both adapters provide them (`frontend/tests/data/adapters.test.js` checks this):

| Call | Does |
|---|---|
| `subscribe(onEntries, onError)` | calls `onEntries(list)` with every entry now and whenever they change; returns a function to stop |
| `addEntry(entry)` | saves one new entry |
| `updateEntry(id, fields)` | changes some fields of one entry (used for the day's rate) |
| `deleteEntry(id)` | removes one entry |
| `importEntries(list)` | saves many entries at once (the CSV import); returns how many |
| `subscribeSettings(onSettings, onError)` | calls `onSettings(fields)` with the saved shop settings (`{}` before any are saved) now and whenever they change |
| `saveSettings(fields)` | saves some of the shop settings, keeping the others |
| `subscribeCustomers(onCustomers, onError)` | calls `onCustomers(list)` with every saved credit customer (name and phone number) now and whenever they change |
| `saveCustomer(id, fields)` | `id` null: adds a customer; otherwise changes the fields given |
| `deleteCustomer(id)` | removes one customer (their credit entries stay) |

## Switching to your server

In `frontend/.env.local` (and on Vercel, under Environment Variables):

```
VITE_DATA_BACKEND=api
VITE_API_URL=https://your-server.example
```

The Firestore keys are then not needed. The server must allow the site's origin (its domain) in its CORS settings.

## The endpoints

All JSON. `frontend/src/data/api.js` calls exactly these.

| Method and path | Body | Answer |
|---|---|---|
| `GET /entries` | | every entry, as a list |
| `POST /entries` | one entry | the saved entry, with its `id` and `createdAt` |
| `PATCH /entries/{id}` | the fields to change | the changed entry |
| `DELETE /entries/{id}` | | `204`, no body |
| `POST /entries/import` | `{ "entries": [ ... ] }` | `{ "count": n }` |
| `GET /settings` | | the saved shop settings, `{}` if none |
| `PUT /settings` | the settings to change | all the saved settings |
| `GET /customers` | | every saved customer, as a list |
| `POST /customers` | `{ "name", "phone" }` | the saved customer, with its `id` |
| `PATCH /customers/{id}` | the fields to change | the changed customer |
| `DELETE /customers/{id}` | | `204`, no body |

Any error is a non-2xx status; its body text is shown on screen. The app asks for `GET /entries`, `GET /settings` and `GET /customers` every 5 seconds (`POLL_MS` in `api.js`) and straight after each change.

`frontend/tests/e2e/fake-server.js` is a working example of all of these in about 70 lines; the browser tests run the real site against it.

## An entry

The server sets `id` (any string) and `createdAt` (ISO 8601 time, e.g. `2026-12-01T09:15:00Z`); the app sends the rest. Within a day, entries are taken in `createdAt` order, then by `line`, so `createdAt` must be the time the entry was saved.

| Field | Type | Notes |
|---|---|---|
| `date` | string `YYYY-MM-DD` | required |
| `type` | string | required: `rate`, `opening`, `delivery`, `sale`, `death`, `other_income`, `payout`, `gpay_total`, `credit_paid`, `written_total`, `count`, `credit_old` |
| `product` | string or null | a product id: `chicken`, `meat`, `ellu`, `masala`, or one Alex added (lowercase letters, digits and `_`, at most 30: `PRODUCT_ID` in `products.js`) |
| `birds`, `packets`, `kg`, `amount` | number or null | 0 or more; birds, packets and kg at most 1000; amount at most 1,00,00,000 (`LIMITS` in `ledger.js`) |
| `mode` | string or null | `cash`, `gpay`, `credit` |
| `customer`, `label`, `note` | string or null | at most 200 characters. A credit sale and old credit need a customer |
| `source` | string | `app` or `csv` |
| `line` | number | only on imported rows: the line in data.csv |

Refuse any other field. These are the same checks as `firestore.rules`; the detailed checks (for example "a sale needs an amount") are in `checkEntry` in `frontend/src/core/ledger.js`. The server can run its own copy of those, or leave them to the app as Firestore does today.

## The shop settings

| Field | Type | Must be |
|---|---|---|
| `shopName` | string | 1 to 100 characters |
| `showRateToOwner` | boolean | |
| `maxBirdsPerSale` | whole number | 1 to 1000 |
| `maxKgPerSale` | number | more than 0, at most 1000 |
| `rateWarnLow` | number | between 0 and 1 (0.6 = ask below 60% of the day's rate) |
| `rateWarnHigh` | number | more than 1, at most 10 |
| `upiId` | string | Alex's UPI ID for credit reminders, like `9876543210@okaxis` (`UPI_ID` in `ledger.js`), or `''` for none |
| `products` | map of product id → product | at most 50. Each: `en`, `ml` (names, up to 40 characters), `unit` (`kg` or `packet`, meaning counted), `unitEn`, `unitMl` (what one piece is called), `hidden` (boolean), `order` (number). The app always sends the whole map. |

Refuse any other field. Same checks as `EDITABLE_SETTINGS` in `frontend/src/core/ledger.js`, `mergeProducts` in `frontend/src/core/products.js` (a product that fails is ignored, the rest still load) and `validSettings` in `firestore.rules`. Entries for a product that is not in the list are rejected by `checkEntry`, so a backend that works out totals needs the product list too.

## Moving the arithmetic too

If the server should also work out the totals (for a report, or to send the WhatsApp message itself), port `computeLedger` from `frontend/src/core/ledger.js`. To check a port gives the same numbers, run it on `fixtures/ledger-cases.json`: each case has entries (and sometimes shop settings) and the results expected, worked out by hand. `frontend/tests/core/fixtures.test.js` shows how the JavaScript version reads that file; a Python test can do the same with `json.load`.

## Moving the data

In Settings → Import, "Download all entries as CSV" gives every entry; `POST /entries/import` takes them back in.

## A customer

The Credit list keeps a phone number for each credit customer, so Alex can send a reminder: one tap copies the reminder photo and opens that customer's WhatsApp chat with the text typed in. The owner's screens never show the numbers.

| Field | Type | Notes |
|---|---|---|
| `name` | string | required, 1 to 200 characters. The same name as `customer` in the credit entries; names match whatever the case |
| `phone` | string or null | digits with an optional `+` in front, 6 to 15 digits, as `cleanPhone` in `frontend/src/core/credit.js` makes it (`+919876543210`) |

Refuse any other field. Phone numbers are personal data: a server of your own should only answer people who are signed in.
