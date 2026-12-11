// Small helpers shared by the screens, the WhatsApp message and the tests.
// No React, no database: they turn numbers into text and typed text into numbers.

export const rupees = (n) => `₹${Number(n ?? 0).toLocaleString('en-IN')}`;

// Today as YYYY-MM-DD in the phone's own time zone (not UTC: the shop is in India).
export const todayIso = (now = new Date()) => now.toLocaleDateString('en-CA');

// "3 birds, 6.2 kg", "4 packets", "30 eggs" or "2 kg", in the chosen language.
// t is the label lookup from src/ui/i18n.js; t.products says how each product is counted.
export function quantity(p, o, t) {
  const product = t.products[p];
  if (product.unit === 'packet') return `${o.packets} ${t(`count_${p}`)}`;
  return product.live ? `${o.birds} ${t('birds')}, ${o.kg} kg` : `${o.kg} kg`;
}

// A stock change as text: "+1 birds, −0.65 kg", or "no change".
export function changeText(p, d, t) {
  const sign = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
  const parts = [];
  const product = t.products[p];
  if (product.live && d.birds) parts.push(`${sign(d.birds)} ${t('birds')}`);
  if (product.unit === 'packet' && d.packets) parts.push(`${sign(d.packets)} ${t(`count_${p}`)}`);
  if (product.unit === 'kg' && d.kg) parts.push(`${sign(d.kg)} kg`);
  return parts.length ? parts.join(', ') : t('noChange');
}

// Sale weights are typed as kg and grams, the way they are read off the scale: 2 kg + 850 g = 2.85 kg.
// Returns { kg: '2.85' }, { kg: '' } when both boxes are empty, or { kg: '', bad: true }.
export function joinKg(whole, grams) {
  const w = String(whole).trim();
  const g = String(grams).trim();
  if (w === '' && g === '') return { kg: '' };
  if (w !== '' && !/^\d+$/.test(w)) return { kg: '', bad: true };
  if (g !== '' && !/^\d{1,3}$/.test(g)) return { kg: '', bad: true };
  return { kg: String((Number(w || 0) * 1000 + Number(g || 0)) / 1000) };
}
