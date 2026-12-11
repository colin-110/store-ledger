// Reads a CSV file's text into objects keyed by the header row.
// Handles quoted fields, Windows line endings and blank lines. Rows starting with # are comments.
// Each row keeps its line number so errors can point at the exact line in data.csv.
export const COLUMNS = ['date', 'type', 'product', 'birds', 'packets', 'kg', 'amount', 'mode', 'customer', 'label', 'note'];

export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let rowLine = 1;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else { if (c === '\n') line++; field += c; }
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push({ cells: row, line: rowLine });
      row = [];
      field = '';
      line++;
      rowLine = line;
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push({ cells: row, line: rowLine });
  }

  const filled = rows.filter((r) => r.cells.some((c) => c.trim() !== '') && !r.cells[0].trim().startsWith('#'));
  if (!filled.length) return [];
  const header = filled[0].cells.map((h) => h.trim().toLowerCase());
  return filled.slice(1).map((r) => {
    const o = { line: r.line };
    header.forEach((h, i) => (o[h] = r.cells[i] ?? ''));
    return o;
  });
}

export function toCsv(entries) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [COLUMNS.join(','), ...entries.map((e) => COLUMNS.map((c) => esc(e[c])).join(','))].join('\n') + '\n';
}
