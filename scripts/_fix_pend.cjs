// One-shot fix: remove p.end() from interest module section (lines ~762-1060)
const fs = require('fs');
const file = 'legalcoop-api-node/vite-config-bundle.mjs';
let content = fs.readFileSync(file, 'utf8');
const lines = content.split('\n');

// Interest module is between "Interest Module: DB-backed handlers" and audit-events handler
const startMarker = '// ═══ Interest Module: DB-backed handlers ═══';
const endMarker = 'audit-events';

let startLine = -1, endLine = -1;
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes(startMarker)) startLine = i;
  if (startLine >= 0 && lines[i].includes(endMarker)) { endLine = i; break; }
}

console.log(`Interest module: lines ${startLine+1} to ${endLine+1}`);

let count = 0;
for (let i = startLine; i < endLine; i++) {
  if (lines[i].includes('p.end()')) {
    lines[i] = lines[i].replace('; p.end()', '').replace('p.end();', '').replace('p.end()', '');
    // Clean up any resulting double semicolons or trailing semicolons
    lines[i] = lines[i].replace(/;\s*;/g, ';').replace(/\s+$/, '');
    count++;
  }
}

console.log(`Removed ${count} p.end() calls`);
fs.writeFileSync(file, lines.join('\n'), 'utf8');
console.log('File saved');
