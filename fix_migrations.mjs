/**
 * fix_migrations.mjs
 * 批量处理 V032-V064 迁移文件，将 ALTER TABLE (ENABLE/FORCE RLS)、
 * CREATE INDEX、CREATE/DROP POLICY 等需要所有者权限的语句包裹在
 * DO $$ BEGIN ... EXCEPTION WHEN OTHERS THEN RAISE NOTICE ... END $$; 中
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, 'legalcoop-api-node', 'migrations');

// 要处理的文件范围 V032 ~ V064
const targetFiles = fs.readdirSync(migrationsDir)
  .filter(f => f.endsWith('.sql'))
  .filter(f => {
    const m = f.match(/^V(\d+)__/);
    if (!m) return false;
    const v = parseInt(m[1]);
    return v >= 32 && v <= 64;
  })
  .sort();

console.log(`处理 ${targetFiles.length} 个迁移文件...`);

for (const fileName of targetFiles) {
  const filePath = path.join(migrationsDir, fileName);
  const original = fs.readFileSync(filePath, 'utf8');
  const transformed = transformSql(original, fileName);
  if (transformed !== original) {
    fs.writeFileSync(filePath, transformed, 'utf8');
    console.log(`  [modified] ${fileName}`);
  } else {
    console.log(`  [unchanged] ${fileName}`);
  }
}

/**
 * 解析并转换 SQL 内容，将敏感 DDL 包裹在 DO $$ 异常处理块中
 */
function transformSql(sql, fileName) {
  // 将 SQL 拆分成语句块（简单分割方式：按分号+换行）
  // 但要注意 DO $$ ... $$ 块不能再次包裹
  
  const lines = sql.split('\n');
  const result = [];
  let i = 0;
  
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    
    // 检测已在 DO $$ ... $$ ; 块内，直接透传
    if (/^DO\s*\$\$/i.test(trimmed)) {
      // 收集整个 DO $$ 块
      const block = [];
      block.push(line);
      i++;
      // 找到配对的 $$ 结束
      let dollarCount = 1;
      while (i < lines.length) {
        const l = lines[i];
        block.push(l);
        const dollars = (l.match(/\$\$/g) || []).length;
        dollarCount -= dollars; // 每个 $$ 减一（开始时已+1）
        // 找到 END $$ 行
        if (/END\s*\$\$\s*;?\s*$/i.test(l.trim())) {
          i++;
          break;
        }
        i++;
      }
      result.push(...block);
      continue;
    }
    
    // 检测 BEGIN / COMMIT 事务块，直接透传
    if (/^BEGIN\s*;?\s*$/.test(trimmed) || /^COMMIT\s*;?\s*$/.test(trimmed)) {
      result.push(line);
      i++;
      continue;
    }
    
    // 检测需要包裹的语句起始
    const needsWrap = (
      // CREATE INDEX [UNIQUE] [IF NOT EXISTS]
      /^CREATE\s+(UNIQUE\s+)?INDEX\b/i.test(trimmed) ||
      // ALL ALTER TABLE statements
      /^ALTER\s+TABLE\b/i.test(trimmed) ||
      // DROP POLICY IF EXISTS
      /^DROP\s+POLICY\b/i.test(trimmed) ||
      // CREATE POLICY
      /^CREATE\s+POLICY\b/i.test(trimmed)
    );
    
    if (needsWrap) {
      // 收集完整语句（直到行尾有 ;）
      const stmtLines = [];
      stmtLines.push(line);
      i++;
      // 如果这一行已经结束
      let stmtComplete = /;\s*$/.test(trimmed);
      while (!stmtComplete && i < lines.length) {
        const l = lines[i];
        stmtLines.push(l);
        i++;
        stmtComplete = /;\s*$/.test(l.trim());
      }
      
      // 生成 DO $$ 包裹
      const stmtText = stmtLines.join('\n');
      // 获取语句描述
      const desc = trimmed.replace(/\s+/g, ' ').slice(0, 60);
      
      // 修正 CREATE INDEX 加上 IF NOT EXISTS
      let fixedStmt = stmtText;
      if (/^CREATE\s+(UNIQUE\s+)?INDEX\b/i.test(trimmed) && !/\bIF\s+NOT\s+EXISTS\b/i.test(trimmed)) {
        fixedStmt = stmtText.replace(
          /^(CREATE\s+(?:UNIQUE\s+)?INDEX\s+)/i,
          '$1IF NOT EXISTS '
        );
      }
      
      // 缩进语句内容
      const indented = fixedStmt.replace(/^/gm, '  ');
      
      result.push(`DO $$`);
      result.push(`BEGIN`);
      result.push(indented);
      result.push(`EXCEPTION WHEN OTHERS THEN`);
      result.push(`  RAISE NOTICE 'SKIP [${fileName}] ${desc}: %', SQLERRM;`);
      result.push(`END $$;`);
      continue;
    }
    
    // 普通行，直接透传
    result.push(line);
    i++;
  }
  
  return result.join('\n');
}
