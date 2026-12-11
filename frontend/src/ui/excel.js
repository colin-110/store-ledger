// Turns the accountant's workbook (src/core/accounts.js) into an .xlsx file: a title, the period,
// bold headers that stay on screen when scrolling, ₹ and kg number formats, and a bold total row.
const FORMATS = { money: '#,##0.00', kg: '0.000', count: '0', date: 'dd-mm-yyyy' };
const GREEN = '#E8F2EB';

// "2026-12-01" as an Excel date (no time of day, so no time zone can move it to another day).
const excelDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

function cell(value, kind, style = {}) {
  if (value === null || value === undefined || value === '') return style.backgroundColor || style.topBorderStyle ? { value: '', ...style } : null;
  if (kind === 'date' && typeof value === 'string') return { value: excelDate(value), type: Date, format: FORMATS.date, ...style };
  if (typeof value === 'number') return { value, type: Number, format: FORMATS[kind] ?? FORMATS.money, align: 'right', ...style };
  return { value: String(value), type: String, ...style };
}

// The sheets, ready for write-excel-file: [{ sheet, data, columns, stickyRowsCount }].
export function toSheets(book) {
  return book.sheets.map((s) => {
    const width = s.columns.length;
    const data = [
      [{ value: `${book.shop}: ${s.title}`, fontWeight: 'bold', fontSize: 14, columnSpan: width }, ...Array(width - 1).fill(null)],
      [{ value: book.period, columnSpan: width }, ...Array(width - 1).fill(null)],
      s.columns.map((c) => ({ value: c.header, fontWeight: 'bold', backgroundColor: GREEN, wrap: true, alignVertical: 'center', borderStyle: 'thin', borderColor: '#B9D8C2' })),
      ...(s.rows.length ? s.rows.map((r) => r.map((v, i) => cell(v, s.columns[i].kind))) : [[{ value: 'Nothing in this period', fontStyle: 'italic' }]]),
    ];
    if (s.total) data.push(s.total.map((v, i) => cell(v, i === 0 ? 'text' : s.columns[i].kind, { fontWeight: 'bold', topBorderStyle: 'thin' })));
    if (s.note) data.push([], [{ value: s.note, fontStyle: 'italic', textColor: '#5B655E', columnSpan: width }, ...Array(width - 1).fill(null)]);
    return { sheet: s.name, data, columns: s.columns.map((c) => ({ width: c.width })), stickyRowsCount: 3, orientation: 'landscape' };
  });
}

// Builds the file and saves it to the phone's Downloads. The library is loaded only when asked for.
export async function downloadWorkbook(book) {
  const { default: writeExcelFile } = await import('write-excel-file/universal-single-thread');
  const blob = await writeExcelFile(toSheets(book), { fontFamily: 'Calibri', fontSize: 11 }).toBlob();
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: book.fileName });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return blob;
}
