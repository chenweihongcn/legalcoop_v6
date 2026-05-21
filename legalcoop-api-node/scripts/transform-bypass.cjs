#!/usr/bin/env node
/**
 * One-shot script: Transform all scattered SET LOCAL app.platform_bypass calls
 * into withPlatformBypass helper calls.
 * 
 * Run: node scripts/transform-bypass.cjs
 * 
 * This script:
 * 1. Reads vite-config-bundle.mjs
 * 2. For each handler that uses SET LOCAL app.platform_bypass:
 *    - Wraps handler body in withPlatformBypass(async (client) => { ... })
 *    - Removes pool.connect(), RESET ALL/ROLE, client.release()
 *    - Removes redundant BEGIN if present (withPlatformBypass handles it)
 * 3. Writes transformed file back
 * 4. Reports all changes
 */
'use strict';
const fs = require('fs');
const path = require('path');

const BUNDLE = path.resolve(__dirname, '..', 'vite-config-bundle.mjs');
let src = fs.readFileSync(BUNDLE, 'utf8');
const lines = src.split('\n');
let changeCount = 0;

// Find all lines with SET LOCAL app.platform_bypass
const bypassLines = [];
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('SET LOCAL app.platform_bypass') && !lines[i].trimStart().startsWith('//') && !lines[i].trimStart().startsWith('*')) {
    bypassLines.push(i);
  }
}

console.log(`Found ${bypassLines.length} SET LOCAL bypass lines to transform`);

// Skip the one inside withPlatformBypass helper itself
const helperDefLine = lines.findIndex(l => l.includes('async function withPlatformBypass'));
if (helperDefLine >= 0) {
  const helperBypassIdx = bypassLines.findIndex(bl => bl > helperDefLine && bl < helperDefLine + 10);
  if (helperBypassIdx >= 0) {
    console.log(`Skipping line ${bypassLines[helperBypassIdx] + 1} (inside withPlatformBypass helper)`);
    bypassLines.splice(helperBypassIdx, 1);
  }
}

console.log(`${bypassLines.length} call sites to refactor:\n`);

// For each bypass line, identify the surrounding pattern and plan transformation
for (const bLine of bypassLines) {
  const lineNum = bLine + 1;
  const trimmed = lines[bLine].trim();
  
  // Find pool.connect() above this line (within 10 lines)
  let connectLine = -1;
  for (let j = bLine - 1; j >= Math.max(0, bLine - 10); j--) {
    if (lines[j].includes('pool.connect()')) {
      connectLine = j;
      break;
    }
  }
  
  // Find the try { above
  let tryLine = -1;
  for (let j = bLine - 1; j >= Math.max(0, bLine - 5); j--) {
    if (lines[j].trim().startsWith('try {') || lines[j].trim() === 'try {') {
      tryLine = j;
      break;
    }
  }
  
  // Check if there's a BEGIN right above
  let beginLine = -1;
  for (let j = bLine - 1; j >= Math.max(0, bLine - 3); j--) {
    if (lines[j].includes('"BEGIN"')) {
      beginLine = j;
      break;
    }
  }
  
  // Determine handler name
  let handlerName = '(inline)';
  for (let j = bLine; j >= Math.max(0, bLine - 30); j--) {
    const m = lines[j].match(/async\s+function\s+(\w+)/);
    if (m) { handlerName = m[1]; break; }
  }
  
  console.log(`Line ${lineNum}: ${handlerName} | connect:${connectLine+1} try:${tryLine+1} begin:${beginLine >= 0 ? beginLine+1 : 'N/A'}`);
}

// Now perform the actual transformations
// Strategy: process from bottom to top to preserve line numbers

const sortedLines = [...bypassLines].sort((a, b) => b - a); // bottom-up

for (const bLine of sortedLines) {
  const indent = lines[bLine].match(/^(\s*)/)[1];
  
  // Find pool.connect() above
  let connectLine = -1;
  for (let j = bLine - 1; j >= Math.max(0, bLine - 10); j--) {
    if (lines[j].includes('pool.connect()')) {
      connectLine = j;
      break;
    }
  }
  
  // Find BEGIN above (within 3 lines)
  let beginLine = -1;
  for (let j = bLine - 1; j >= Math.max(0, bLine - 3); j--) {
    if (lines[j].includes('"BEGIN"')) {
      beginLine = j;
      break;
    }
  }
  
  // Find try { line
  let tryLine = -1;
  for (let j = bLine - 1; j >= Math.max(0, bLine - 5); j--) {
    if (lines[j].trim().match(/^try\s*\{/)) {
      tryLine = j;
      break;
    }
  }
  
  // Find the matching catch/finally for this try
  // We need to find the end of the try-catch-finally block to:
  // 1. Remove COMMIT/ROLLBACK in catch if BEGIN was present
  // 2. Remove RESET ALL/ROLE + client.release() in finally
  // 3. Replace finally with just closing })
  
  // Determine enclosing function boundary to find the finally block
  let funcEndLine = -1;
  let braceDepth = 0;
  let funcStartLine = -1;
  
  // Find function start
  for (let j = bLine; j >= Math.max(0, bLine - 50); j--) {
    if (lines[j].match(/async\s+function\s+\w+/) || lines[j].match(/\(async\s*\(\)\s*=>\s*\{/)) {
      funcStartLine = j;
      break;
    }
  }
  
  // For the refactoring, we need to handle several sub-patterns:
  
  // Pattern 1: Replace SET LOCAL line with withPlatformBypass callback start
  // Pattern 2: Remove pool.connect() line and surrounding const
  // Pattern 3: Remove BEGIN line if present
  // Pattern 4: Replace try { with try { await withPlatformBypass(async (client) => {
  // Pattern 5: Find and clean up finally/catch blocks
  
  // Step 1: Replace the SET LOCAL line with nothing (the bypass is now in the helper)
  lines[bLine] = '';
  
  // Step 2: Remove BEGIN if present
  if (beginLine >= 0) {
    lines[beginLine] = '';
  }
  
  // Step 3: Remove pool.connect() line  
  if (connectLine >= 0) {
    lines[connectLine] = '';
  }
  
  // Step 4: Add withPlatformBypass callback opening at the try line
  if (tryLine >= 0) {
    const tryIndent = lines[tryLine].match(/^(\s*)/)[1];
    lines[tryLine] = `${tryIndent}try {\n${tryIndent}  await withPlatformBypass(async (client) => {`;
  }
  
  // Step 5: Find and transform the finally/catch block
  // We need to find the end of the try block and add the callback closing
  // Also need to clean up RESET ALL, RESET ROLE, client.release(), and redundant COMMIT/ROLLBACK
  
  // Scan down from bypass line to find } catch / } finally patterns
  let foundEndOfTry = false;
  for (let j = bLine + 1; j < Math.min(lines.length, bLine + 200); j++) {
    const lt = lines[j].trim();
    
    // Remove standalone COMMIT that's followed by json response (for handlers with BEGIN)
    if (beginLine >= 0 && lt.match(/^await client\.query\("COMMIT"\)/)) {
      lines[j] = ''; // Helper handles COMMIT
      continue;
    }
    
    // Remove standalone ROLLBACK (when it's in catch block for handlers with BEGIN) 
    // But keep ROLLBACK that's followed by return json (business logic early exit)
    if (beginLine >= 0 && lt.match(/^await client\.query\("ROLLBACK"\)/) && !lines[j+1]?.trim().startsWith('return json')) {
      // Check if this is in a catch block (for error handling)
      // If the line before or around is a catch, remove it
      let inCatch = false;
      for (let k = j - 1; k >= Math.max(0, j - 5); k--) {
        if (lines[k].trim().match(/\}\s*catch/)) { inCatch = true; break; }
      }
      if (inCatch) {
        lines[j] = '';
      }
    }
    
    // Transform ROLLBACK in catch for BEGIN handlers  
    // "await client.query("ROLLBACK").catch(() => {"  → remove  
    if (beginLine >= 0 && lt.match(/await client\.query\("ROLLBACK"\)\.catch\(\(\)/)) {
      lines[j] = '';
      // Also remove the closing }); of the .catch
      if (j + 1 < lines.length && lines[j+1].trim() === '});') {
        lines[j+1] = '';
      }
      continue;
    }
    
    // Find "} catch (err) {" pattern — insert callback closing before it
    if (lt.match(/^\}\s*catch\s*\(/) && !foundEndOfTry) {
      foundEndOfTry = true;
      const catchIndent = lines[j].match(/^(\s*)/)[1];
      lines[j] = `${catchIndent}  });\n${lines[j]}`;
      continue;
    }
    
    // Find "} catch (err) { json(..." single-line pattern
    if (lt.match(/^\}\s*catch\s*\(err\)\s*\{/) && lt.includes('json(res') && !foundEndOfTry) {
      foundEndOfTry = true;
      const catchIndent = lines[j].match(/^(\s*)/)[1];
      lines[j] = `${catchIndent}  });\n${lines[j]}`;
      continue;  
    }
    
    // Clean up finally blocks
    if (lt.match(/^\}\s*finally\s*\{/) || lt === 'finally {') {
      // Remove the entire finally block
      let depth = 0;
      let finallyStart = j;
      for (let k = j; k < Math.min(lines.length, j + 10); k++) {
        for (const ch of lines[k]) {
          if (ch === '{') depth++;
          if (ch === '}') depth--;
        }
        lines[k] = '';
        if (depth <= 0) break;
      }
      break; // Done with this handler
    }
    
    // Single-line finally: "finally { try { ... } catch(_e) {} client.release(); }"
    if (lt.startsWith('finally {') && lt.includes('client.release()')) {
      lines[j] = '';
      break;
    }
  }
  
  // Clean up empty lines created by removals
  changeCount++;
}

// Remove excessive blank lines (3+ consecutive → 1)
const result = lines.filter(l => l !== '').join('\n');

fs.writeFileSync(BUNDLE, result, 'utf8');
console.log(`\n✅ Transformed ${changeCount} handlers. File written.`);
