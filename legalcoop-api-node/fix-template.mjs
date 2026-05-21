import fs from 'fs';
const file = 'i:/LegalCoop_v6/legalcoop-web/src/views/CaseDetailView.vue';
let content = fs.readFileSync(file, 'utf8');

const toInsert = \
        <!-- Workbench (Merged Overview & Tasks) -->
        <CaseWorkbenchTabView 
          v-if="activeTab === 'workbench'" 
          :caseId="caseId" 
          @navigate="setActiveTab" 
        />
\;

content = content.replace('<div class="tab-content">', '<div class="tab-content">\\n' + toInsert);
fs.writeFileSync(file, content);
console.log('Fixed CaseDetailView template');
