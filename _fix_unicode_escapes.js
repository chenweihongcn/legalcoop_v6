/**
 * Fix literal \uXXXX escape sequences in .vue files
 * These appear as raw text in Vue templates instead of actual Unicode chars
 */
const fs = require('fs');
const path = require('path');

const files = [
  'legalcoop-web/src/components/case/TwoTrackPanorama.vue',
  'legalcoop-web/src/components/case/NodeTaskPanel.vue',
  'legalcoop-web/src/components/case/InvestigationTaskPanel.vue',
  'legalcoop-web/src/components/case/InvestigationBranchPanel.vue',
  'legalcoop-web/src/components/case/ProceedingNodeTimeline.vue',
  'legalcoop-web/src/components/case/ProceedingListPanel.vue',
  'legalcoop-web/src/views/platform/PlatformTenantDetailView.vue',
];

let totalFixed = 0;

for (const rel of files) {
  const fp = path.join(__dirname, rel);
  if (!fs.existsSync(fp)) {
    console.log(`SKIP (not found): ${rel}`);
    continue;
  }
  const original = fs.readFileSync(fp, 'utf8');
  // Replace all literal \uXXXX sequences with actual Unicode characters
  const fixed = original.replace(/\\u([0-9a-fA-F]{4})/g, (match, hex) => {
    return String.fromCharCode(parseInt(hex, 16));
  });
  if (fixed !== original) {
    const count = (original.match(/\\u[0-9a-fA-F]{4}/g) || []).length;
    fs.writeFileSync(fp, fixed, 'utf8');
    console.log(`FIXED: ${rel} (${count} replacements)`);
    totalFixed += count;
  } else {
    console.log(`OK (no escapes): ${rel}`);
  }
}

console.log(`\nTotal: ${totalFixed} escape sequences fixed`);
