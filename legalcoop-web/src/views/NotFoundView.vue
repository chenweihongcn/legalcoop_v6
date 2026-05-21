<template>
  <div class="not-found">
    <h2>404</h2>
    <p>页面不存在</p>
    <router-link to="/cases" class="back-link">返回项目工作台</router-link>
  </div>
</template>

<style scoped>
.not-found {
  display: flex; flex-direction: column; align-items: center;
  justify-content: center; height: 60vh; color: #6b6f82;
}
h2 { font-size: 60px; margin: 0; color: #4a4d5e; }
p { font-size: 16px; margin: 8px 0 24px; }
.back-link { color: #818cf8; text-decoration: none; font-size: 13px; }
.back-link:hover { text-decoration: underline; }
</style>
