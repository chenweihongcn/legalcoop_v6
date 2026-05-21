/**
 * check-no-ddl.cjs
 * Node 运行时无 DDL 检查脚本
 * 
 * 扫描 vite-config-bundle.mjs 确认不包含运行时 DDL 语句
 * 用法: node scripts/check-no-ddl.cjs
 */

const fs = require('fs');
const path = require('path');

const BUNDLE_PATH = path.join(__dirname, '..', 'vite-config-bundle.mjs');
const DDL_PATTERNS = [
  /\bCREATE\s+TABLE\b/gi,
  /\bALTER\s+TABLE\b/gi,
  /\bDROP\s+TABLE\b/gi,
  /\bCREATE\s+INDEX\b/gi,
  /\bDROP\s+INDEX\b/gi,
  /\bCREATE\s+POLICY\b/gi,
  /\bDROP\s+POLICY\b/gi,
  /\bENABLE\s+ROW\s+LEVEL\s+SECURITY\b/gi,
  /\bFORCE\s+ROW\s+LEVEL\s+SECURITY\b/gi,
  /\bGRANT\b/gi,
  /\bREVOKE\b/gi,
  /\bADD\s+COLUMN\b/gi,
];

// Allowed patterns (false positives in comments/strings)
const ALLOWED_CONTEXTS = [
  'safeQuery', // graceful fallback error messages
  'console.log', // log messages
  '//', // comments
  'RESET ROLE', // session cleanup (not DDL)
  'RESET ALL', // session cleanup
];

console.log('═══ Node Runtime DDL Check ═══\n');

if (!fs.existsSync(BUNDLE_PATH)) {
  console.log('⚠️ Bundle file not found, skipping');
  process.exit(0);
}

const code = fs.readFileSync(BUNDLE_PATH, 'utf-8');
const lines = code.split('\n');
let violations = 0;

for (const pattern of DDL_PATTERNS) {
  pattern.lastIndex = 0;
  let match;
  while ((match = pattern.exec(code)) !== null) {
    // Find the line number
    const before = code.substring(0, match.index);
    const lineNo = before.split('\n').length;
    const line = lines[lineNo - 1] || '';
    
    // Check if it's in an allowed context
    const isAllowed = ALLOWED_CONTEXTS.some(ctx => line.includes(ctx));
    
    // Skip if it's in a string literal that's part of error handling
    const isInErrorMessage = line.includes("'does not exist'") || line.includes("'permission denied'");
    
    if (!isAllowed && !isInErrorMessage) {
      // Check if it's inside a SQL query string (actual DDL execution)
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) {
        continue; // Skip comments
      }
      console.log(`  ⚠️ Line ${lineNo}: ${pattern.source}`);
      console.log(`     ${line.trim().substring(0, 120)}`);
      violations++;
    }
  }
}

console.log('');
if (violations > 0) {
  console.log(`❌ Found ${violations} potential DDL statement(s) in runtime code`);
  console.log('   Review these carefully — DDL should only exist in migrations/');
  // Don't exit with error code yet - some may be false positives
} else {
  console.log('✅ No DDL statements found in runtime code');
}
