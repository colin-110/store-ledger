import { mergeProducts } from '../core/products.js';

const PRODUCTS_DEFAULT = mergeProducts(null);
// Every label on screen, in English and Malayalam.
// DRAFT Malayalam: check every line with Alex and fix anything that reads oddly.
// The third product is always "Meat" in English; Malayalam uses the shop signboard's word.
const en = {
  appName: 'Shop ledger',
  language: 'മലയാളം',
  notConfigured: 'Firebase keys are missing. Copy .env.example to .env.local and fill it in.',
  loading: 'Loading…',
  date: 'Date', today: 'Today',
  tab_sale: 'Sale', tab_stock: 'Stock', tab_money: 'Money', tab_today: 'Day', tab_history: 'History', tab_credit: 'Credit', tab_import: 'Import',
  type_sale: 'Sale', type_delivery: 'Stock received', type_death: 'Died', type_other_income: 'Other income',
  type_payout: 'Paid out', type_credit_paid: 'Credit paid back', type_opening: 'Opening', type_gpay_total: 'GPay total',
  type_written_total: 'Written total', type_rate: 'Rate', type_count: 'Correct stock',
  paperNow: 'On paper now', change: 'Change', noChange: 'no change', stockChanged: 'Stock changed',
  rateToday: "Today's rates", set: 'Set', perKg: '₹/kg', perPacket: '₹/packet',
  oneRate: 'Enter at least one rate', labelNeeded: 'Write what it was for',
  saveRates: 'Save rates', packets: 'Packets', notCounted: 'not counted (no stock entered)',
  creditFromBefore: 'Paid back for credit from before these records',
  kgWhole: 'Kg', grams: 'Grams',
  gramsBad: 'Weight: kg must be a whole number and grams 0 to 999 (e.g. 2 kg 850 g)', checkThis: 'Please check:', saveAnyway: 'Save anyway',
  product_chicken: 'Chicken', product_meat: 'Meat', product_ellu: 'Ellu', product_masala: 'Masala',
  birds: 'Birds', kg: 'Weight (kg)', amount: 'Amount paid (₹)', amountOut: 'Amount (₹)', mode: 'Payment',
  mode_cash: 'Cash', mode_gpay: 'GPay', mode_credit: 'Credit',
  customer: 'Customer', label: 'What for', note: 'Note',
  suggested: 'usual price', save: 'Save', saved: 'Saved', fixThese: 'Please fix:',
  sold: 'Sold', received: 'Received', died: 'Died', left: 'Left', onPaper: 'on paper', rate: '₹/kg',
  cashInHand: 'Cash in hand', otherIncome: 'Other income', paidOut: 'Paid out', creditGiven: 'Credit given',
  creditPaid: 'Credit paid back', creditOutstanding: 'Total owed to shop', gpay: 'GPay',
  noEntries: 'Nothing entered for this day yet.', entries: 'Entries', delete: 'Delete', confirmDelete: 'Tap again to delete',
  sendWhatsApp: 'Send to owner on WhatsApp', checks: 'To check',
  owes: 'Owes', nobodyOwes: 'Nobody owes the shop money.',
  importTitle: 'Import old ledger pages (data.csv)', importRows: 'rows', importRejected: 'rejected',
  importUpload: 'Upload', importDone: 'Imported', importAlready: 'Some CSV rows are already uploaded. Uploading again will count them twice.',
  exportCsv: 'Download all entries as CSV',
  summaryTitle: 'Accounts', summaryStock: 'Stock left',
  summarySales: 'Sales', summaryCash: 'Cash', summaryCredit: 'Credit', summaryWritten: 'Written total',
  start: 'Start', weightDiff: 'Weight difference', rateWord: 'rate', avg: 'average', openingCash: 'Opening cash', cashSales: 'Cash sales',
  tab_settings: 'Settings', type_credit_old: 'Old credit', amountOwed: 'Amount owed (₹)', oldCreditAdded: 'Old credit added',
  openingCashHelp: 'Cash in the drawer when the day started. Every entry of the day is counted on top of it.',
  stockHelp: 'Type what you actually have now.', oldCreditHelp: 'What a customer already owed before the app. Not a sale, not cash.',
  shopSettings: 'Shop settings', shopNameLabel: 'Shop name (top of the WhatsApp message)', ownerSeesRate: 'Owner sees ₹/kg',
  warnLimits: 'Ask "Save anyway?" when', maxBirds: 'Birds in one sale are more than', maxKg: 'Kg in one sale is more than',
  rateLow: 'Price is below this % of the rate', rateHigh: 'Price is above this % of the rate', settingsBad: 'Please check:',
  products: 'Products', addProduct: 'Add a product', edit: 'Edit', add: 'Add', cancel: 'Cancel',
  nameMl: 'Name in Malayalam', nameEn: 'Name in English', howSold: 'How it is sold',
  byWeight: 'By weight (kg)', byCount: 'By count',
  unitNameMl: 'What one is called, in Malayalam (e.g. മുട്ട)', unitNameEn: 'What one is called, in English (e.g. egg)',
  hideProduct: 'Not sold now (hide it)', hiddenTag: 'hidden', productNameNeeded: 'Write a name',
  nameTooLong: 'Names must be 40 letters or fewer', tooManyProducts: 'No more products can be added (50 at most)',
  unitLocked: 'How it is sold cannot change: it already has entries.', unitChicken: 'Chicken is always counted in birds and kg.',
  syncContacts: 'Sync from contacts', addCustomer: 'Add customer', name: 'Name', phone: 'Phone number',
  pickContact: 'Pick from contacts', addNumber: 'Add number', changeNumber: 'Change number', noNumber: 'no number',
  phoneBad: 'This is not a phone number', nameTaken: 'This name is already on the list', paidUp: 'Nothing owed',
  balance: 'owes', sendReminder: 'Send a reminder', removeCustomer: 'Remove from list',
  contactsSaved: 'Saved {n} number(s)', contactsNone: 'No new numbers',
  reminder: '{name}, balance to pay: {amount}. {shop}', upiLine: 'UPI: {upi}',
  balanceToPay: 'Balance to pay', asOf: 'As of {date}', payByUpi: 'Pay by UPI (GPay, PhonePe, Paytm)',
  remindWhatsApp: 'Send on WhatsApp', sharePhoto: 'Share photo', openWhatsApp: 'Open WhatsApp',
  photoCopied: 'Photo copied. In WhatsApp, tap Send, then long-press the message box, tap Paste and send the photo.',
  photoNotCopied: 'This phone could not copy the photo. Share it instead:', noNumberHint: 'Add their number to send it straight to their chat.',
  upiMissing: 'Add your UPI ID in Settings → Shop settings to show it on the reminder.',
  photoSaved: 'Photo saved: send it from your gallery', upiLabel: 'Your UPI ID, shown on credit reminders (e.g. 98765xxxxx@okaxis)',
  tab_month: 'Month', prevMonth: 'Previous month', nextMonth: 'Next month',
  excelTitle: 'For the accountant (Excel)', excelHelp: 'Daily summary, day book, sales, expenses, other income, debtors, credit lines and stock: one sheet each.',
  from: 'From', to: 'To', downloadExcel: 'Download Excel', excelDone: 'Saved {file} to Downloads', rangeBad: '"From" must be on or before "To"',
};

const ml = {
  appName: 'കട കണക്ക്',
  language: 'English',
  notConfigured: 'Firebase കീകൾ ഇല്ല. .env.example നോക്കി .env.local ഉണ്ടാക്കുക.',
  loading: 'ലോഡ് ചെയ്യുന്നു…',
  date: 'തീയതി', today: 'ഇന്ന്',
  tab_sale: 'വിൽപ്പന', tab_stock: 'സ്റ്റോക്ക്', tab_money: 'പണം', tab_today: 'ദിവസം', tab_history: 'പഴയത്', tab_credit: 'കടം', tab_import: 'ഇംപോർട്ട്',
  type_sale: 'വിൽപ്പന', type_delivery: 'വന്ന സ്റ്റോക്ക്', type_death: 'ചത്തത്', type_other_income: 'മറ്റു വരവ്',
  type_payout: 'ചെലവ്', type_credit_paid: 'കടം തിരിച്ചു കിട്ടി', type_opening: 'തുടക്കം', type_gpay_total: 'ജി-പേ ആകെ',
  type_written_total: 'എഴുതിയ ആകെ', type_rate: 'വില', type_count: 'സ്റ്റോക്ക് ശരിയാക്കുക',
  paperNow: 'ഇപ്പോൾ കണക്കിൽ', change: 'മാറ്റം', noChange: 'മാറ്റമില്ല', stockChanged: 'സ്റ്റോക്ക് മാറ്റി',
  rateToday: 'ഇന്നത്തെ വില', set: 'മാറ്റുക', perKg: '₹/കിലോ', perPacket: '₹/പാക്കറ്റ്',
  oneRate: 'ഒരു വിലയെങ്കിലും ഇടുക', labelNeeded: 'എന്തിനാണെന്ന് എഴുതുക',
  saveRates: 'വില സേവ് ചെയ്യുക', packets: 'പാക്കറ്റ്', notCounted: 'എണ്ണിയിട്ടില്ല (സ്റ്റോക്ക് ചേർത്തിട്ടില്ല)',
  creditFromBefore: 'ഈ കണക്കിന് മുൻപുള്ള കടം തിരിച്ചു കിട്ടിയത്',
  kgWhole: 'കിലോ', grams: 'ഗ്രാം',
  gramsBad: 'തൂക്കം: കിലോ മുഴുവൻ സംഖ്യ, ഗ്രാം 0 മുതൽ 999 വരെ (ഉദാ. 2 കിലോ 850 ഗ്രാം)', checkThis: 'ഒന്നു നോക്കുക:', saveAnyway: 'എന്നാലും സേവ് ചെയ്യുക',
  product_chicken: 'കോഴി', product_meat: 'പോത്ത്', product_ellu: 'എല്ല്', product_masala: 'മസാല',
  birds: 'എണ്ണം', kg: 'തൂക്കം (കിലോ)', amount: 'കിട്ടിയ തുക (₹)', amountOut: 'തുക (₹)', mode: 'പണം കിട്ടിയത്',
  mode_cash: 'ക്യാഷ്', mode_gpay: 'ജി-പേ', mode_credit: 'കടം',
  customer: 'ആള്', label: 'എന്തിന്', note: 'കുറിപ്പ്',
  suggested: 'സാധാരണ വില', save: 'സേവ്', saved: 'സേവ് ചെയ്തു', fixThese: 'ഇത് ശരിയാക്കുക:',
  sold: 'വിറ്റത്', received: 'വന്നത്', died: 'ചത്തത്', left: 'ബാക്കി', onPaper: 'കണക്കിൽ', rate: '₹/കിലോ',
  cashInHand: 'കയ്യിലുള്ള ക്യാഷ്', otherIncome: 'മറ്റു വരവ്', paidOut: 'ചെലവ്', creditGiven: 'കടം കൊടുത്തത്',
  creditPaid: 'കടം തിരിച്ചു കിട്ടിയത്', creditOutstanding: 'ആകെ കിട്ടാനുള്ള കടം', gpay: 'ജി-പേ',
  noEntries: 'ഈ ദിവസം ഒന്നും എഴുതിയിട്ടില്ല.', entries: 'എൻട്രികൾ', delete: 'കളയുക', confirmDelete: 'കളയാൻ വീണ്ടും തൊടുക',
  sendWhatsApp: 'ഉടമയ്ക്ക് വാട്സാപ്പിൽ അയയ്ക്കുക', checks: 'നോക്കേണ്ടത്',
  owes: 'കിട്ടാനുള്ളത്', nobodyOwes: 'ആരും കടം തരാനില്ല.',
  importTitle: 'പഴയ കണക്ക് ഇംപോർട്ട് ചെയ്യുക (data.csv)', importRows: 'വരികൾ', importRejected: 'തെറ്റിയവ',
  importUpload: 'അപ്‌ലോഡ്', importDone: 'ഇംപോർട്ട് ചെയ്തു', importAlready: 'ചില CSV വരികൾ നേരത്തെ അപ്‌ലോഡ് ചെയ്തതാണ്. വീണ്ടും ചെയ്താൽ രണ്ടു തവണ കൂട്ടും.',
  exportCsv: 'എല്ലാ എൻട്രികളും CSV ആയി ഡൗൺലോഡ് ചെയ്യുക',
  summaryTitle: 'കണക്ക്', summaryStock: 'ബാക്കി സ്റ്റോക്ക്',
  summarySales: 'വിൽപ്പന', summaryCash: 'ക്യാഷ്', summaryCredit: 'കടം', summaryWritten: 'എഴുതിയ ആകെ',
  start: 'തുടക്കം', weightDiff: 'തൂക്ക വ്യത്യാസം', rateWord: 'വില', avg: 'ശരാശരി', openingCash: 'തുടക്കത്തിലെ ക്യാഷ്', cashSales: 'ക്യാഷ് വിൽപ്പന',
  tab_settings: 'ക്രമീകരണം', type_credit_old: 'പഴയ കടം', amountOwed: 'കടം തുക (₹)', oldCreditAdded: 'പഴയ കടം ചേർത്തത്',
  openingCashHelp: 'ദിവസം തുടങ്ങുമ്പോൾ പെട്ടിയിലുണ്ടായിരുന്ന ക്യാഷ്. അന്നത്തെ എല്ലാ എൻട്രികളും ഇതിനു മുകളിൽ കൂട്ടും.',
  stockHelp: 'ഇപ്പോൾ കയ്യിലുള്ളത് ടൈപ്പ് ചെയ്യുക.', oldCreditHelp: 'ആപ്പിനു മുമ്പേ ഒരാൾ തരാനുണ്ടായിരുന്നത്. വിൽപ്പനയല്ല, ക്യാഷുമല്ല.',
  shopSettings: 'കടയുടെ ക്രമീകരണം', shopNameLabel: 'കടയുടെ പേര് (വാട്സ്ആപ്പ് മെസേജിന്റെ മുകളിൽ)', ownerSeesRate: 'ഉടമയ്ക്ക് ₹/കിലോ കാണിക്കുക',
  warnLimits: '"എന്നാലും സേവ് ചെയ്യുക" എന്ന് ചോദിക്കേണ്ടത്', maxBirds: 'ഒരു വിൽപ്പനയിൽ ഇതിലും കൂടുതൽ എണ്ണം', maxKg: 'ഒരു വിൽപ്പനയിൽ ഇതിലും കൂടുതൽ കിലോ',
  rateLow: 'വില ഈ % ൽ താഴെ ആയാൽ', rateHigh: 'വില ഈ % ൽ മുകളിൽ ആയാൽ', settingsBad: 'ഒന്നു നോക്കുക:',
  products: 'സാധനങ്ങൾ', addProduct: 'പുതിയ സാധനം ചേർക്കുക', edit: 'മാറ്റുക', add: 'ചേർക്കുക', cancel: 'വേണ്ട',
  nameMl: 'മലയാളത്തിലെ പേര്', nameEn: 'ഇംഗ്ലീഷിലെ പേര്', howSold: 'എങ്ങനെ വിൽക്കുന്നു',
  byWeight: 'തൂക്കത്തിന് (കിലോ)', byCount: 'എണ്ണത്തിന്',
  unitNameMl: 'ഒന്നിനെ എന്ത് വിളിക്കും, മലയാളത്തിൽ (ഉദാ. മുട്ട)', unitNameEn: 'ഒന്നിനെ എന്ത് വിളിക്കും, ഇംഗ്ലീഷിൽ (ഉദാ. egg)',
  hideProduct: 'ഇപ്പോൾ വിൽക്കുന്നില്ല (മറയ്ക്കുക)', hiddenTag: 'മറച്ചത്', productNameNeeded: 'ഒരു പേര് എഴുതുക',
  nameTooLong: 'പേര് 40 അക്ഷരത്തിൽ കൂടരുത്', tooManyProducts: 'ഇനി സാധനം ചേർക്കാൻ പറ്റില്ല (പരമാവധി 50)',
  unitLocked: 'എൻട്രികൾ ഉള്ളതുകൊണ്ട് വിൽക്കുന്ന രീതി മാറ്റാൻ പറ്റില്ല.', unitChicken: 'കോഴി എപ്പോഴും എണ്ണവും കിലോയും ആണ്.',
  syncContacts: 'കോൺടാക്റ്റിൽ നിന്ന് എടുക്കുക', addCustomer: 'ആളെ ചേർക്കുക', name: 'പേര്', phone: 'ഫോൺ നമ്പർ',
  pickContact: 'കോൺടാക്റ്റിൽ നിന്ന്', addNumber: 'നമ്പർ ചേർക്കുക', changeNumber: 'നമ്പർ മാറ്റുക', noNumber: 'നമ്പർ ഇല്ല',
  phoneBad: 'ഇത് ഫോൺ നമ്പർ അല്ല', nameTaken: 'ഈ പേര് ലിസ്റ്റിൽ ഉണ്ട്', paidUp: 'കടമില്ലാത്തവർ',
  balance: 'ബാക്കി', sendReminder: 'ഓർമ്മിപ്പിക്കുക', removeCustomer: 'ലിസ്റ്റിൽ നിന്ന് മാറ്റുക',
  contactsSaved: '{n} നമ്പർ സേവ് ചെയ്തു', contactsNone: 'പുതിയ നമ്പർ ഒന്നുമില്ല',
  reminder: '{name}, തരാനുള്ള ബാക്കി: {amount}. {shop}', upiLine: 'UPI: {upi}',
  balanceToPay: 'തരാനുള്ള ബാക്കി', asOf: '{date} വരെ', payByUpi: 'UPI വഴി അയക്കാം (GPay, PhonePe, Paytm)',
  remindWhatsApp: 'വാട്സ്ആപ്പിൽ അയക്കുക', sharePhoto: 'ഫോട്ടോ ഷെയർ ചെയ്യുക', openWhatsApp: 'വാട്സ്ആപ്പ് തുറക്കുക',
  photoCopied: 'ഫോട്ടോ കോപ്പി ചെയ്തു. വാട്സ്ആപ്പിൽ Send അമർത്തുക, പിന്നെ മെസേജ് ബോക്സിൽ അമർത്തിപ്പിടിച്ച് Paste ചെയ്ത് ഫോട്ടോ അയക്കുക.',
  photoNotCopied: 'ഈ ഫോണിൽ ഫോട്ടോ കോപ്പി ആയില്ല. ഷെയർ ചെയ്യുക:', noNumberHint: 'നമ്പർ ചേർത്താൽ നേരിട്ട് അവരുടെ ചാറ്റിലേക്ക് അയക്കാം.',
  upiMissing: 'ഓർമ്മിപ്പിക്കലിൽ UPI ID കാണിക്കാൻ ക്രമീകരണം → കടയുടെ ക്രമീകരണം ൽ ചേർക്കുക.',
  photoSaved: 'ഫോട്ടോ സേവ് ചെയ്തു: ഗാലറിയിൽ നിന്ന് അയക്കുക', upiLabel: 'നിങ്ങളുടെ UPI ID, കടം ഓർമ്മിപ്പിക്കുമ്പോൾ കാണിക്കും (ഉദാ. 98765xxxxx@okaxis)',
  tab_month: 'മാസം', prevMonth: 'മുൻ മാസം', nextMonth: 'അടുത്ത മാസം',
  excelTitle: 'അക്കൗണ്ടന്റിന് (Excel)', excelHelp: 'ദിവസ സംഗ്രഹം, ദിവസ പുസ്തകം, വിൽപ്പന, ചെലവ്, മറ്റു വരവ്, കടക്കാർ, കടം വരികൾ, സ്റ്റോക്ക്: ഓരോന്നും ഓരോ ഷീറ്റിൽ.',
  from: 'മുതൽ', to: 'വരെ', downloadExcel: 'Excel ഡൗൺലോഡ് ചെയ്യുക', excelDone: '{file} Downloads ൽ സേവ് ചെയ്തു', rangeBad: '"മുതൽ" തീയതി "വരെ" തീയതിക്ക് മുമ്പോ അതേ ദിവസമോ ആകണം',
};

export const LANGS = { en, ml };

// t(key) gives the label in the chosen language. It also knows the products (built in and Alex's own):
//   t('product_eggs')  the product's name
//   t('count_eggs')    the word after a count: "54 Packets", "30 eggs" (kg products: "kg")
//   t('per_eggs')      the price unit: "₹/kg", "₹/packet", "₹/egg"
// t.products is that product list, so the screens and the message read units from the same place.
const plain = (lang) => (key) => LANGS[lang]?.[key] ?? en[key] ?? key;
export function makeT(lang, products = PRODUCTS_DEFAULT) {
  const base = plain(lang);
  const t = (key) => {
    const m = /^(product|count|per)_(.+)$/.exec(key);
    const p = m && products[m[2]];
    if (!p) return base(key);
    const [, kind, id] = m;
    if (kind === 'product') return p.names?.[lang] ?? (LANGS[lang]?.[key] ?? en[key] ?? id);
    if (p.unit === 'kg') return kind === 'count' ? 'kg' : base('perKg');
    if (kind === 'count') return p.unitNames?.[lang] ?? base('packets');
    return p.unitNames ? `₹/${p.unitNames[lang]}` : base('perPacket');
  };
  t.products = products;
  t.lang = lang;
  return t;
}
