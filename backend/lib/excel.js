// Excel / CSV parsing and generation (SheetJS). Handles .xlsx, .xls and .csv.
import * as XLSX from 'xlsx';

const normKey = (k) => String(k).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)/g, '');

export function parseSpreadsheet(buffer, filename = '') {
  const isCsv = /\.csv$/i.test(filename);
  const wb = isCsv ? XLSX.read(buffer.toString('utf8'), { type: 'string' }) : XLSX.read(buffer, { type: 'buffer' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  return raw.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [normKey(k), typeof v === 'string' ? v.trim() : v])));
}

export function detectDataset(rows) {
  const keys = new Set(Object.keys(rows[0] || {}));
  if ((keys.has('quantity') || keys.has('qty')) && (keys.has('sold_at') || keys.has('date') || keys.has('order_date') || keys.has('channel'))) return 'sales';
  return 'inventory';
}

export function toFile(rows, { format = 'xlsx', sheet = 'Data' } = {}) {
  const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ note: 'no rows' }]);
  if (format === 'csv') return { body: XLSX.utils.sheet_to_csv(ws), type: 'text/csv; charset=utf-8', ext: 'csv' };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheet.slice(0, 31));
  return { body: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx' };
}
