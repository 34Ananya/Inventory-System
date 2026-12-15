// Regenerates sample-data/ (and public/samples/ for in-app download) from the brand snapshot.
import fs from 'node:fs';
import * as XLSX from 'xlsx';
const snap = JSON.parse(fs.readFileSync(new URL('../backend/db/brand-snapshot.json', import.meta.url)));
const out = ['sample-data', 'public/samples'];
out.forEach((d) => fs.mkdirSync(d, { recursive: true }));

const inv = snap.products.map((p, i) => ({ sku: p.sku, title: p.title, product_type: p.product_type, size: p.sizes[0], price: Number(p.price), stock: [0, 3, 25, 40, 12, 60, 8, 2, 30, 18, 45, 6, 22, 15, 33][i % 15], reorder_level: 5, location: i % 3 ? 'Gurugram WH' : 'Mumbai WH' }));
const newProducts = [
  { sku: 'NEW-LINEN-OLV-40', title: 'Sample Olive Linen Shirt - Coast', product_type: 'Formal Shirts', size: '40', price: 2999, stock: 20, reorder_level: 5 },
  { sku: 'NEW-LINEN-OLV-42', title: 'Sample Olive Linen Shirt - Coast', product_type: 'Formal Shirts', size: '42', price: 2999, stock: 14, reorder_level: 5 },
  { sku: 'NEW-CHINO-NVY-32', title: 'Sample Navy Stretch Chino - Harbor', product_type: 'men-trousers', size: '32', price: 3499, stock: 4, reorder_level: 6 },
];
const days = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const sales = snap.products.slice(0, 10).map((p, i) => ({ sold_at: days(i + 1), sku: p.sku, quantity: (i % 3) + 1, unit_price: Number(p.price), channel: ['Website', 'Mobile App', 'Myntra', 'Retail Store'][i % 4], city: ['Delhi', 'Mumbai', 'Bengaluru', 'Pune', 'Gurugram'][i % 5] }));

const write = (name, rows) => {
  const ws = XLSX.utils.json_to_sheet(rows);
  for (const d of out) {
    fs.writeFileSync(`${d}/${name}.csv`, XLSX.utils.sheet_to_csv(ws));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
    fs.writeFileSync(`${d}/${name}.xlsx`, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  }
};
write('inventory-update', inv);
write('new-products', newProducts);
write('sales-import', sales);
fs.copyFileSync('backend/db/brand-snapshot.json', 'sample-data/brand-catalog-snapshot.json');
console.log('sample data written to', out.join(', '));
