# Fieldwork

**Place:** St. Joseph's Chicken Stall, Vallithode
**Person:** Alex, who runs the counter
**Date:** 10 December 2026

## Visit

I decided to go to this shop specifically because the shopkeeper was young and would actually use an app or a mobile-based website for his day-to-day business and he also uses an app called Khatabook to enter all the credits of each person
I stayed there talking to Alex for around 1 hour to ask him about how his business runs and how he takes care of all the business aspects and all the accounts and the things behind 
he used a book to document all the entries and then manually calculated the cash in hand left and all the credits and the stock at the end of the day and would call the accountant at night
I went there at night so he would be free to talk about 
Went again the next day with the website the nextday morning an he gave me suggestions and features to improve in the website so it actually is helpful for him
and did changes to the software throughout the day and made it actually helpful for alex



## Photos

Taken at the stall on 10 December 2026 at 18:07 (the time is in each file name). These are the blurred copies; the originals stay out of the repo.

| | |
|---|---|
| ![Shop front](evidence/shop-front_2026-12-10_1807.jpg) | ![Counter](evidence/counter_2026-12-10_1807.jpg) |
| Shop front | The counter |
| ![Birds pen](evidence/birds-pen_2026-12-10_1807.jpg) | |
| The birds pen | |

## Conversation

### Name and role

Alex, who runs the counter at St. Joseph's Chicken Stall.

### Three things they said


1. He calculates and maintains the ledger at the end of the day and calls the accountant everyday at night spending a lot of time at night doing this
2. He uses an app called Khatabook to keep an account of all the credits he has to do and would appreciate an app that would unify everything together
3. Prices of meat is hard to predict and needs a lot of data and also a lot of factors influence the price which are hard to be predicted although general prediction is possible

### One thing that surprised me

He calls the accountant every single night to get the accounts ready 
he spends a significant amount of time just doing that every day

## The data

`data.csv` has 65 rows: every line from two days (1 and 2 December 2026) of Alex's notebook, one row per line, including his handwritten totals (`written_total`) so the code can be checked against them. The columns are explained in [docs/setup.md](docs/setup.md#datacsv). Customer names are replaced with labels such as "Customer A".

### How I collected data.csv

he gave me the accounts for 2 days that is 1st and 2nd Dec which I used for testing out the website calculations and to get an idea of how everything works 
long-term data isn't needed as there is no ml model or prediction used
I tried to OCR the entries from his notebook but a lot of entries were read wrong and had to manually correct it
