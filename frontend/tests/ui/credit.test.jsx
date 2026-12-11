// @vitest-environment jsdom
// The Credit list under Money: a page per customer, their number, reminders, and syncing from the phone's contacts.
import { test, expect, vi, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import App from '../../src/ui/App.jsx';
import { fakeStore, morning, user, labelled } from './helpers.js';

const creditSale = { type: 'sale', product: 'chicken', birds: 1, kg: 2, amount: 300, mode: 'credit', customer: 'Customer A' };
const paidBack = { type: 'credit_paid', amount: 100, mode: 'gpay', customer: 'Customer A' };
const box = (label) => within(labelled(label)).getByRole('textbox');
const openMoney = (u) => u.click(screen.getByRole('button', { name: 'Money' }));
const page = () => within(document.querySelector('.person'));
const form = () => within(document.querySelector('.number-form'));

// The phone's contact list, as Chrome on Android offers it.
function phoneContacts(list) {
  const select = vi.fn(async () => list.shift() ?? []);
  Object.defineProperty(navigator, 'contacts', { value: { select }, configurable: true });
  window.ContactsManager = function ContactsManager() {};
  return select;
}
// A phone that can copy a photo, and opens links in WhatsApp (window.open is recorded).
function phoneClipboard({ copies = true, opens = true } = {}) {
  fakeCanvas();
  const writes = [];
  const opened = [];
  window.ClipboardItem = function ClipboardItem(items) { this.items = items; };
  Object.defineProperty(navigator, 'clipboard', {
    value: { write: vi.fn(async (items) => { if (!copies) throw new Error('Not allowed'); writes.push(items); }) },
    configurable: true,
  });
  vi.spyOn(window, 'open').mockImplementation((url) => { opened.push(url); return opens ? {} : null; });
  return { writes, opened };
}
afterEach(() => {
  delete navigator.contacts;
  delete window.ContactsManager;
});

test('a customer who owes opens to every credit line with its date and time; a number added there turns on the reminders', async () => {
  const u = user();
  const store = fakeStore([...morning, creditSale, paidBack]);
  render(<App store={store} worker />);
  await openMoney(u);
  expect(screen.queryByRole('button', { name: 'Sync from contacts' })).toBeNull(); // no contact list in this browser
  await u.click(screen.getByRole('button', { name: /^Customer A\s*₹200\s*no number/ }));
  expect(page().getByRole('heading').textContent).toBe('Customer A');
  expect(document.querySelector('.person .owed').textContent).toBe('Owes₹200');
  const lines = [...document.querySelectorAll('.person .entries li')].map((li) => li.textContent);
  // Newest first; times come from when each was saved (fakeStore: 04:00 and 05:00 UTC).
  expect(lines[0]).toMatch(/^Credit paid back−₹1001 Jan · .+ · GPay · owes ₹200$/);
  expect(lines[1]).toMatch(/^Credit given · Chicken\+₹3001 Jan · .+ · owes ₹300$/);
  expect(page().queryByRole('button', { name: 'Send on WhatsApp' })).toBeNull(); // needs a number
  expect(page().getByRole('button', { name: 'Share photo' })).toBeTruthy(); // the Share menu does not
  expect(page().getByText('Add their number to send it straight to their chat.')).toBeTruthy();
  expect(page().getByText(/Add your UPI ID in Settings/)).toBeTruthy();

  await u.click(page().getByRole('button', { name: 'Add number' }));
  await u.type(box('Phone number'), 'call me');
  await u.click(page().getByRole('button', { name: 'Save' }));
  expect(page().getByText('This is not a phone number')).toBeTruthy();
  await u.clear(box('Phone number'));
  await u.type(box('Phone number'), '98765 43210');
  await u.click(page().getByRole('button', { name: 'Save' }));
  expect(store.saveCustomer).toHaveBeenCalledWith(null, { name: 'Customer A', phone: '+919876543210' });

  expect(page().getByText('+91 98765 43210')).toBeTruthy();
  expect(document.querySelector('.person a[href^="tel:"]')).toBeNull(); // no call button: he calls from his contacts
  expect(page().queryByRole('button', { name: 'Share photo' })).toBeNull();
  expect(page().queryByText(/Add their number/)).toBeNull();
  const { opened, writes } = phoneClipboard();
  try {
    await u.click(page().getByRole('button', { name: 'Send on WhatsApp' }));
    expect(writes).toHaveLength(1); // the photo, copied before WhatsApp opens
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);
    expect(decodeURIComponent(opened[0].split('text=')[1])).toBe(
      "Customer A, balance to pay: ₹200. St. Joseph's Chicken Stall",
    );
    expect(page().getByText(/^Photo copied\. In WhatsApp, tap Send/)).toBeTruthy();
  } finally {
    vi.restoreAllMocks();
    delete navigator.clipboard;
    delete window.ClipboardItem;
  }
  expect(page().queryByRole('link', { name: 'SMS' })).toBeNull();

  await u.click(page().getByRole('button', { name: '‹ Credit' }));
  expect(screen.getByRole('button', { name: /^Customer A\s*₹200\s*\+91 98765 43210/ })).toBeTruthy();
});

test('a saved number can be changed, or removed by saving it empty', async () => {
  const u = user();
  const store = fakeStore([...morning, creditSale], {}, [{ name: 'customer a', phone: '+919876543210' }]);
  render(<App store={store} worker />);
  await openMoney(u);
  await u.click(screen.getByRole('button', { name: /^Customer A/ }));
  await u.click(page().getByRole('button', { name: 'Change number' }));
  expect(box('Phone number').value).toBe('+91 98765 43210');
  await u.click(page().getByRole('button', { name: 'Cancel' }));
  await u.click(page().getByRole('button', { name: 'Change number' }));
  await u.clear(box('Phone number'));
  await u.click(page().getByRole('button', { name: 'Save' }));
  expect(store.saveCustomer).toHaveBeenCalledWith('c1', { phone: null });
  expect(page().getByText('no number')).toBeTruthy();
});

test('Add customer: a name and a number; the name must be new and the number real', async () => {
  const u = user();
  const store = fakeStore([...morning, creditSale], {}, [{ name: 'Customer B', phone: '+919800000000' }]);
  render(<App store={store} worker />);
  await openMoney(u);
  await u.click(screen.getByRole('button', { name: 'Add customer' }));
  await u.click(form().getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Write a name')).toBeTruthy();
  await u.type(box('Name'), 'customer b');
  await u.type(box('Phone number'), '9811111111');
  await u.click(form().getByRole('button', { name: 'Save' }));
  expect(screen.getByText('This name is already on the list')).toBeTruthy();
  await u.clear(box('Name'));
  await u.type(box('Name'), '  New   Person ');
  await u.clear(box('Phone number'));
  await u.click(form().getByRole('button', { name: 'Save' }));
  expect(screen.getByText('This is not a phone number')).toBeTruthy();
  await u.type(box('Phone number'), '9811111111');
  await u.click(form().getByRole('button', { name: 'Save' }));
  expect(store.saveCustomer).toHaveBeenCalledWith(null, { name: 'New Person', phone: '+919811111111' });
  // Nobody new owes anything, so they are under "Nothing owed", folded.
  expect(screen.getByText('Nothing owed (2)')).toBeTruthy();
  expect(screen.getByRole('button', { name: /^New Person\s*\+91 98111 11111/ })).toBeTruthy();

  // Saved by mistake and never on credit: it can be taken off the list (two taps).
  await u.click(screen.getByRole('button', { name: /^New Person/ }));
  await u.click(page().getByRole('button', { name: 'Remove from list' }));
  expect(store.deleteCustomer).not.toHaveBeenCalled();
  await u.click(page().getByRole('button', { name: 'Tap again to delete' }));
  expect(store.deleteCustomer).toHaveBeenCalledWith('c2');
  expect(document.querySelector('.person')).toBeNull();
  await u.click(screen.getByRole('button', { name: 'Add customer' }));
  await u.click(form().getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByText('Name', { selector: 'label' })).toBeNull();
});

test('Sync from contacts saves the people picked: a credit name is joined, a changed number is updated', async () => {
  const u = user();
  const select = phoneContacts([
    [{ name: ['customer a'], tel: ['98765 43210'] }, { name: ['Customer B'], tel: ['9822222222'] }, { name: ['No Number'], tel: [] }],
    [{ name: ['Customer B'], tel: ['9822222222'] }],
    [],
  ]);
  const store = fakeStore([...morning, creditSale], {}, [{ name: 'Customer B', phone: '+919800000000' }]);
  render(<App store={store} worker />);
  await openMoney(u);
  await u.click(screen.getByRole('button', { name: 'Sync from contacts' }));
  expect(select).toHaveBeenCalledWith(['name', 'tel'], { multiple: true });
  expect(store.saveCustomer.mock.calls).toEqual([
    [null, { name: 'Customer A', phone: '+919876543210' }],
    ['c1', { phone: '+919822222222' }],
  ]);
  expect(screen.getByText('Saved 2 number(s)')).toBeTruthy();
  await u.click(screen.getByRole('button', { name: 'Sync from contacts' }));
  expect(screen.getByText('No new numbers')).toBeTruthy();
  await u.click(screen.getByRole('button', { name: 'Sync from contacts' })); // closed without picking
  expect(screen.queryByText('No new numbers')).toBeNull();
});

test('in the number form, Pick from contacts fills in the name and number', async () => {
  const u = user();
  phoneContacts([[{ name: ['Picked Person'], tel: ['+91 97000 00000'] }], []]);
  render(<App store={fakeStore(morning)} worker />);
  await openMoney(u);
  await u.click(screen.getByRole('button', { name: 'Add customer' }));
  await u.click(screen.getByRole('button', { name: 'Pick from contacts' }));
  expect(box('Name').value).toBe('Picked Person');
  expect(box('Phone number').value).toBe('+91 97000 00000');
  await u.click(screen.getByRole('button', { name: 'Pick from contacts' })); // closed without picking: nothing changes
  expect(box('Name').value).toBe('Picked Person');
});

test('a refusal from the database is shown', async () => {
  const u = user();
  const store = fakeStore([...morning, creditSale]);
  store.saveCustomer.mockRejectedValueOnce(new Error('Missing or insufficient permissions.'));
  render(<App store={store} worker />);
  await openMoney(u);
  await u.click(screen.getByRole('button', { name: /^Customer A/ }));
  await u.click(page().getByRole('button', { name: 'Add number' }));
  await u.type(box('Phone number'), '9876543210');
  await u.click(page().getByRole('button', { name: 'Save' }));
  expect(await page().findByText('Missing or insufficient permissions.')).toBeTruthy();
});

test('the owner sees each customer and their lines, but no reminders and no changes', async () => {
  const u = user();
  render(<App store={fakeStore([...morning, creditSale], {}, [{ name: 'Customer A', phone: '+919876543210' }])} worker={false} />);
  await u.click(screen.getByRole('button', { name: 'Credit' }));
  expect(screen.queryByRole('button', { name: 'Add customer' })).toBeNull();
  await u.click(screen.getByRole('button', { name: /^Customer A/ }));
  expect(document.querySelectorAll('.person .entries li')).toHaveLength(1);
  expect(page().queryByRole('button', { name: 'Send on WhatsApp' })).toBeNull();
  expect(page().queryByRole('button', { name: 'Share photo' })).toBeNull();
  expect(page().queryByRole('button', { name: 'Change number' })).toBeNull();
  // The owner sees no phone numbers, on the page or in the list.
  expect(document.body.textContent).not.toContain('98765');
  await u.click(page().getByRole('button', { name: '‹ Credit' }));
  expect(document.body.textContent).not.toContain('98765');
});

test('customers saved with a number are offered in the sale form', async () => {
  const u = user();
  render(<App store={fakeStore(morning, {}, [{ name: 'Saved Person', phone: '+919876543210' }])} worker />);
  await u.click(screen.getByRole('button', { name: 'Credit' }));
  expect([...document.querySelectorAll('#customer-list option')].map((o) => o.value)).toContain('Saved Person');
});

test('Day entries show the time each was saved, in the order they were saved', async () => {
  const u = user();
  const store = fakeStore(morning);
  render(<App store={store} worker />);
  await store.addEntry({ date: '2026-01-01', type: 'payout', amount: 50, label: 'tea', source: 'app' });
  await store.addEntry({ date: '2026-01-01', type: 'payout', amount: 70, label: 'csv row', source: 'csv' });
  await u.click(screen.getByRole('button', { name: 'Day' }));
  const titles = [...document.querySelectorAll('.entries .entry-title')].map((e) => e.textContent);
  expect(titles).toEqual(['Opening', 'Opening · Chicken', 'Rate · Chicken', 'Paid out · tea', 'Paid out · csv row']);
  const details = [...document.querySelectorAll('.entries li')].map((li) => li.querySelector('.entry-details')?.textContent ?? '');
  expect(details[3]).toBe('10:00 am'); // saved at 10:00 (the tests' clock)
  expect(details[4]).toBe(''); // an imported page has no real time
});

// The photo: drawn on a canvas, then shared (Share menu) or, where photos cannot be shared, saved.
function fakeCanvas() {
  const drawn = [];
  const ctx = { fillRect: vi.fn(), fillText: (text) => drawn.push(text), measureText: (text) => ({ width: text.length * 20 }) };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['png'], { type: 'image/png' })));
  return drawn;
}

test('Share photo: the photo shows the shop, the person, the balance, the day and the UPI ID, and goes to the Share menu', async () => {
  const u = user();
  const drawn = fakeCanvas();
  const share = vi.fn(async () => {});
  navigator.canShare = () => true;
  navigator.share = share;
  try {
    render(<App store={fakeStore([...morning, creditSale], { upiId: 'shop@okaxis' })} worker />);
    await openMoney(u);
    await u.click(screen.getByRole('button', { name: /^Customer A/ }));
    expect(page().queryByText(/Add your UPI ID/)).toBeNull();
    await u.click(page().getByRole('button', { name: 'Share photo' }));
    expect(drawn).toEqual(["St. Joseph's Chicken Stall", 'Customer A', 'Balance to pay', '₹300', 'As of 1 January 2026', 'Pay by UPI (GPay, PhonePe, Paytm)', 'shop@okaxis']);
    const [{ files, text }] = share.mock.calls[0];
    expect(files[0].name).toBe('reminder.png');
    expect(text).toBe("Customer A, balance to pay: ₹300. St. Joseph's Chicken Stall\nUPI: shop@okaxis");
    // Closing the Share menu without sending is not an error.
    share.mockRejectedValueOnce(Object.assign(new Error('cancelled'), { name: 'AbortError' }));
    await u.click(page().getByRole('button', { name: 'Share photo' }));
    expect(document.querySelector('.reminder .error')).toBeNull();
    share.mockRejectedValueOnce(new Error('Share failed'));
    await u.click(page().getByRole('button', { name: 'Share photo' }));
    expect(page().getByText('Share failed')).toBeTruthy();
  } finally {
    delete navigator.canShare;
    delete navigator.share;
    vi.restoreAllMocks();
  }
});

test('Share photo where photos cannot be shared: it is saved instead', async () => {
  const u = user();
  fakeCanvas();
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  try {
    render(<App store={fakeStore([...morning, creditSale])} worker />);
    await openMoney(u);
    await u.click(screen.getByRole('button', { name: /^Customer A/ }));
    await u.click(page().getByRole('button', { name: 'Share photo' }));
    expect(click).toHaveBeenCalled();
    expect(click.mock.contexts[0].download).toBe('reminder-Customer_A.png');
    expect(page().getByText('Photo saved: send it from your gallery')).toBeTruthy();
  } finally {
    vi.restoreAllMocks();
  }
});

test('Send on WhatsApp where the photo cannot be copied: it offers the Share menu instead', async () => {
  const u = user();
  const { opened } = phoneClipboard({ copies: false });
  const share = vi.fn(async () => {});
  navigator.canShare = () => true;
  navigator.share = share;
  try {
    render(<App store={fakeStore([...morning, creditSale], {}, [{ name: 'Customer A', phone: '+919876543210' }])} worker />);
    await openMoney(u);
    await u.click(screen.getByRole('button', { name: /^Customer A/ }));
    await u.click(page().getByRole('button', { name: 'Send on WhatsApp' }));
    expect(opened).toHaveLength(1); // the text still goes
    expect(page().queryByText(/^Photo copied/)).toBeNull();
    expect(page().getByText('This phone could not copy the photo. Share it instead:')).toBeTruthy();
    await u.click(page().getByRole('button', { name: 'Share photo' }));
    expect(share).toHaveBeenCalledTimes(1);
  } finally {
    delete navigator.canShare;
    delete navigator.share;
    delete navigator.clipboard;
    delete window.ClipboardItem;
    vi.restoreAllMocks();
  }
});

test('Send on WhatsApp on a browser with no clipboard for photos, or when WhatsApp is blocked from opening', async () => {
  const u = user();
  fakeCanvas();
  vi.spyOn(window, 'open').mockReturnValue(null); // a pop-up blocker
  try {
    render(<App store={fakeStore([...morning, creditSale], {}, [{ name: 'Customer A', phone: '+919876543210' }])} worker />);
    await openMoney(u);
    await u.click(screen.getByRole('button', { name: /^Customer A/ }));
    await u.click(page().getByRole('button', { name: 'Send on WhatsApp' }));
    expect(page().getByText(/could not copy the photo/)).toBeTruthy();
    expect(page().getByRole('link', { name: 'Open WhatsApp' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);
  } finally {
    vi.restoreAllMocks();
  }
});
