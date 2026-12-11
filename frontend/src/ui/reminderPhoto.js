// The credit reminder as a photo: the shop, the customer, how much is left to pay, the date,
// and Alex's UPI ID. Copied for pasting into the customer's WhatsApp chat, or shared through the Share menu.
import { rupees } from '../core/format.js';

const SIZE = 1080;
const GREEN = '#1f7a3a';
const FONT = "system-ui, 'Noto Sans Malayalam', sans-serif";

// Writes one line centred at y, made smaller until it fits the width.
function line(ctx, text, y, size, { weight = 400, color = '#1b1f1c', max = SIZE - 120 } = {}) {
  let px = size;
  do {
    ctx.font = `${weight} ${px}px ${FONT}`;
    px -= 4;
  } while (ctx.measureText(text).width > max && px > 20);
  ctx.fillStyle = color;
  ctx.fillText(text, SIZE / 2, y);
}

export function drawReminder(ctx, { t, shop, name, amount, day, upiId }) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, 0, SIZE, 170);
  line(ctx, shop, 85, 56, { weight: 700, color: '#ffffff' });
  line(ctx, name, 280, 64, { weight: 700 });
  line(ctx, t('balanceToPay'), 410, 46, { color: '#5b655e' });
  line(ctx, rupees(amount), 540, 150, { weight: 800, color: GREEN });
  line(ctx, t('asOf').replace('{date}', day), 670, 40, { color: '#5b655e' });
  if (upiId) {
    ctx.fillStyle = '#eef6f0';
    ctx.fillRect(60, 760, SIZE - 120, 250);
    line(ctx, t('payByUpi'), 830, 40, { color: '#5b655e' });
    line(ctx, upiId, 930, 64, { weight: 700 });
  }
}

// The photo as a PNG.
export function reminderBlob(details) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  drawReminder(canvas.getContext('2d'), details);
  return new Promise((done) => canvas.toBlob(done, 'image/png'));
}

// Puts the photo on the phone's clipboard, so Alex can paste it into the WhatsApp chat.
// It must start inside the tap (the photo is passed as a promise for that). Resolves to true or false.
export async function copyPhoto(blob) {
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

// Makes the photo, then opens the Share menu with it and the short text.
// Where photos cannot be shared (a computer), it is saved instead. Resolves to 'shared', 'saved' or 'cancelled'.
export async function sendReminderPhoto(details, text) {
  const blob = await reminderBlob(details);
  const file = new File([blob], 'reminder.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch (err) {
      if (err.name === 'AbortError') return 'cancelled';
      throw err;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: `reminder-${details.name.replace(/[^\w-]+/g, '_')}.png` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'saved';
}
