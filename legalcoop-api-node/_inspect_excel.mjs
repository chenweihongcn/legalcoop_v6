import XLSX from 'xlsx';

const filePath = process.argv[2];
if (!filePath) {
  console.error('missing file path');
  process.exit(1);
}

const workbook = XLSX.readFile(filePath, { cellDates: false });
const sheetName = workbook.SheetNames[0];
const worksheet = workbook.Sheets[sheetName];
const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '' });
const headers = Array.isArray(rows[0]) ? rows[0].map((cell) => String(cell || '').trim()) : [];
const dataRows = rows.slice(1).filter((row) => Array.isArray(row) && row.some((cell) => String(cell || '').trim() !== ''));
console.log(JSON.stringify({ filePath, sheetName, headers, dataRowCount: dataRows.length, totalRowCount: rows.length }, null, 2));
