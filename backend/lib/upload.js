import { parseSpreadsheet, detectDataset } from './excel.js';
import { HttpError } from './rbac.js';

const MAX = 4 * 1024 * 1024; // Vercel request bodies are capped at 4.5 MB

export async function parseUploadedFile(file, datasetHint) {
  if (!file || typeof file.arrayBuffer !== 'function') throw new HttpError(400, 'No file uploaded');
  if (!/\.(xlsx|xls|csv)$/i.test(file.name || '')) throw new HttpError(400, 'Upload an .xlsx, .xls or .csv file');
  if (file.size > MAX) throw new HttpError(413, 'File too large (max 4 MB)');
  const rows = parseSpreadsheet(Buffer.from(await file.arrayBuffer()), file.name);
  if (!rows.length) throw new HttpError(400, 'The file has no data rows');
  if (rows.length > 5000) throw new HttpError(400, 'Max 5000 rows per upload');
  const dataset = ['inventory', 'sales'].includes(datasetHint) ? datasetHint : detectDataset(rows);
  return { rows, dataset };
}
