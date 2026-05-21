// ============================================================
// 文书中心 - 快速清缓存脚本
// 在浏览器 DevTools Console 中复制粘贴运行
// ============================================================

(async function clearAllCaches() {
  console.log('🧹 开始清除所有缓存...\n');

  try {
    // 1. 清除 localStorage 中的旧状态
    console.log('1️⃣ 清除 localStorage...');
    const keysToRemove = Object.keys(localStorage).filter(k => 
      k.includes('legalcoop') && (k.includes('docCenter') || k.includes('evident'))
    );
    keysToRemove.forEach(key => {
      localStorage.removeItem(key);
      console.log(`  ✓ 移除: ${key}`);
    });
    if (keysToRemove.length === 0) console.log('  (无相关 key)');

    // 2. 清除 sessionStorage
    console.log('\n2️⃣ 清除 sessionStorage...');
    const sessionKeys = Object.keys(sessionStorage).filter(k => k.includes('legalcoop'));
    sessionKeys.forEach(key => {
      sessionStorage.removeItem(key);
      console.log(`  ✓ 移除: ${key}`);
    });
    if (sessionKeys.length === 0) console.log('  (无相关 key)');

    // 3. 清除 Cache Storage
    console.log('\n3️⃣ 清除 Cache Storage...');
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      let cacheCount = 0;
      for (const name of cacheNames) {
        await caches.delete(name);
        console.log(`  ✓ 删除缓存: ${name}`);
        cacheCount++;
      }
      if (cacheCount === 0) console.log('  (无缓存项)');
    } else {
      console.log('  (此浏览器不支持 Cache API)');
    }

    // 4. 注销 Service Worker
    console.log('\n4️⃣ 注销 Service Worker...');
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      let swCount = 0;
      for (const registration of registrations) {
        await registration.unregister();
        console.log(`  ✓ 已注销: ${registration.scope}`);
        swCount++;
      }
      if (swCount === 0) console.log('  (无 Service Worker)');
    } else {
      console.log('  (此浏览器不支持 Service Worker)');
    }

    // 5. 清除 IndexedDB
    console.log('\n5️⃣ 清除 IndexedDB...');
    if ('indexedDB' in window) {
      const dbs = await indexedDB.databases();
      for (const db of dbs) {
        indexedDB.deleteDatabase(db.name);
        console.log(`  ✓ 删除数据库: ${db.name}`);
      }
      if (dbs.length === 0) console.log('  (无数据库)');
    } else {
      console.log('  (此浏览器不支持 IndexedDB)');
    }

    console.log('\n' + '='.repeat(50));
    console.log('✅ 缓存清除完成！');
    console.log('='.repeat(50));
    console.log('\n📌 现在请执行以下操作之一：');
    console.log('  A) 按 Ctrl + Shift + R 进行硬刷新');
    console.log('  B) 关闭此标签页并重新打开 legalcoop.cn');
    console.log('  C) 清除浏览器全部浏览数据 > 缓存的图片和文件\n');

  } catch (error) {
    console.error('❌ 清除缓存时出错:', error);
  }
})();
