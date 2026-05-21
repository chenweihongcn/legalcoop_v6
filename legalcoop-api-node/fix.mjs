import fs from 'fs';
const file = 'i:/LegalCoop_v6/legalcoop-web/src/views/CaseDetailView.vue';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(/\{\s*key:\s*label:\s*'[^']+'\s*\},?\r?\n\s*/, '');
// just in case
content = content.replace(/\{\s*key:\s*'overview',\s*label:\s*'.*?'\s*\},?\r?\n\s*/, '');
fs.writeFileSync(file, content);
