<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores'

const router = useRouter()
const auth = useAuthStore()

const form = ref({ newPassword: '', confirmPassword: '' })
const loading = ref(false)
const msg = ref('')
const showNewPassword = ref(false)
const showConfirmPassword = ref(false)

async function submit() {
  msg.value = ''
  if (!form.value.newPassword || !form.value.confirmPassword) {
    msg.value = '请完整填写新密码'
    return
  }
  if (form.value.newPassword.length < 6) {
    msg.value = '新密码至少 6 位'
    return
  }
  if (form.value.newPassword !== form.value.confirmPassword) {
    msg.value = '两次新密码不一致'
    return
  }

  loading.value = true
  try {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${auth.token}`,
      },
      body: JSON.stringify({
        newPassword: form.value.newPassword,
      }),
    })
    const data = await res.json()
    if (!res.ok) {
      msg.value = data?.message || '修改失败'
      return
    }
    auth.setMustResetPassword(false)
    msg.value = '✅ 密码修改成功，正在进入工作台...'
    setTimeout(() => router.replace('/app/cases'), 600)
  } catch {
    msg.value = '网络错误，请稍后重试'
  } finally {
    loading.value = false
  }
}

function logout() {
  auth.logout()
  router.replace('/login')
}
</script>

<template>
  <div class="force-reset-page">
    <div class="card">
      <h1>首次登录安全校验</h1>
      <p>平台已要求该账号先完成密码更新，更新成功后才可进入业务页面。此流程不会展示或下发任何密码明文。</p>

      <label>新密码</label>
      <div class="pwd-row">
        <input v-model="form.newPassword" :type="showNewPassword ? 'text' : 'password'" placeholder="至少 6 位" />
        <button type="button" class="btn-toggle" @click="showNewPassword = !showNewPassword">{{ showNewPassword ? '隐藏' : '显密' }}</button>
      </div>

      <label>确认新密码</label>
      <div class="pwd-row">
        <input v-model="form.confirmPassword" :type="showConfirmPassword ? 'text' : 'password'" placeholder="再次输入新密码" @keyup.enter="submit" />
        <button type="button" class="btn-toggle" @click="showConfirmPassword = !showConfirmPassword">{{ showConfirmPassword ? '隐藏' : '显密' }}</button>
      </div>

      <p v-if="msg" class="msg" :class="{ ok: msg.includes('✅') }">{{ msg }}</p>

      <div class="actions">
        <button class="btn-secondary" @click="logout">退出登录</button>
        <button class="btn-primary" :disabled="loading" @click="submit">{{ loading ? '提交中...' : '确认修改' }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.force-reset-page {
  min-height: calc(100vh - 64px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.card {
  width: 100%;
  max-width: 520px;
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 24px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.06);
}
h1 {
  margin: 0 0 8px;
  font-size: 22px;
}
p {
  margin: 0 0 16px;
  color: #4b5563;
}
label {
  display: block;
  font-size: 13px;
  color: #374151;
  margin: 12px 0 6px;
}
input {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  padding: 10px 12px;
}
input:focus {
  outline: none;
  border-color: #2563eb;
}
.pwd-row {
  display: flex;
  gap: 8px;
}
.btn-toggle {
  min-width: 64px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
}
.msg {
  margin-top: 12px;
  color: #dc2626;
}
.msg.ok {
  color: #16a34a;
}
.actions {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
.btn-primary,
.btn-secondary {
  border-radius: 8px;
  padding: 8px 14px;
  cursor: pointer;
  border: 1px solid transparent;
}
.btn-primary {
  background: #2563eb;
  color: #fff;
}
.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.btn-secondary {
  border-color: #d1d5db;
  background: #fff;
}
</style>
