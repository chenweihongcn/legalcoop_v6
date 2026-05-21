<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const isProduction = window.location.hostname.endsWith('.legalcoop.cn') || window.location.hostname === 'legalcoop.cn'

/* ─── Trial form ─── */
const trialForm = ref({ teamName: '', teamCode: '', contactName: '', phone: '', email: '', city: '' })
const trialMsg = ref('')
const submitting = ref(false)

/* Slug check */
const slugStatus = ref<'idle'|'checking'|'available'|'taken'>('idle')
let slugTimer: ReturnType<typeof setTimeout> | null = null

watch(() => trialForm.value.teamCode, (val) => {
  if (slugTimer) clearTimeout(slugTimer)
  const slug = val.trim()
  if (!slug || slug.length < 3) { slugStatus.value = 'idle'; return }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) { slugStatus.value = 'idle'; return }
  slugStatus.value = 'checking'
  slugTimer = setTimeout(async () => {
    try {
      const r = await fetch(`/api/public/tenants/check?slug=${encodeURIComponent(slug)}`)
      const d = await r.json()
      slugStatus.value = d.exists ? 'taken' : 'available'
    } catch { slugStatus.value = 'idle' }
  }, 400)
})

/* Success modal */
const showSuccessModal = ref(false)
const trialResult = ref<any>(null)

async function submitTrial() {
  const f = trialForm.value
  if (!f.teamName.trim() || !f.teamCode.trim() || !f.contactName.trim() || !f.phone.trim()) {
    trialMsg.value = '请填写所有必填项'; return
  }
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(f.teamCode.trim())) {
    trialMsg.value = '团队代号格式无效（仅小写字母、数字、连字符，3~64字符）'; return
  }
  if (slugStatus.value === 'taken') { trialMsg.value = '该团队代号已被占用'; return }
  submitting.value = true; trialMsg.value = ''
  try {
    const res = await fetch('/api/public/trial-apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenantName: f.teamName.trim(),
        slug: f.teamCode.trim(),
        contactName: f.contactName.trim(),
        phone: f.phone.trim(),
        email: f.email.trim() || undefined,
        city: f.city.trim() || undefined,
      })
    })
    const data = await res.json()
    if (data.code === 'OK') {
      trialResult.value = data.data
      trialMsg.value = ''
      showSuccessModal.value = true
      setTimeout(() => goTrialLogin(data.data.slug), 5000)
    } else {
      trialMsg.value = data.message || '申请失败'
    }
  } catch { trialMsg.value = '网络错误，请稍后重试' }
  finally { submitting.value = false }
}

/* FAQ */
const faqOpen = ref<number>(-1)
function toggleFaq(i: number) { faqOpen.value = faqOpen.value === i ? -1 : i }
const faqs = [
  { q: '律谷适合什么规模的团队？', a: '从个人律师到百人规模的律所均可使用。系统按团队隔离数据，支持灵活的角色与权限配置。' },
  { q: '数据安全如何保障？', a: '每个团队拥有独立的数据库 Schema，行级安全策略（RLS）确保数据隔离。所有传输均通过 HTTPS 加密。' },
  { q: '是否支持手机端使用？', a: '系统采用响应式设计，可在平板和手机浏览器中使用。原生移动端 App 正在规划中。' },
  { q: '试用期到期后数据会丢失吗？', a: '试用期结束后数据会保留 90 天，您可以随时升级为正式版继续使用。' },
  { q: '如何迁移已有案件数据？', a: '支持 Excel 批量导入案件基本信息。如需定制迁移方案，可联系我们的技术支持团队。' },
  { q: '可以自定义案件阶段和字段吗？', a: '支持。管理员可在「字典管理」中配置案由类型、案件阶段、自定义标签等，满足不同业务场景需求。' },
]

/* Nav */
function goLogin() {
  const last = localStorage.getItem('lc_last_tenant')
  if (last) {
    if (isProduction) window.location.href = `https://${last}.legalcoop.cn/login`
    else router.push(`/t/${last}/login`)
  } else {
    router.push('/find-team')
  }
}

function goTrialLogin(slug: string) {
  if (isProduction) window.location.href = `https://${slug}.legalcoop.cn/login`
  else router.push(`/t/${slug}/login`)
}
</script>

<template>
  <div class="landing theme-public-page">
    <!-- ═══ Nav ═══ -->
    <header class="landing-nav">
      <div class="nav-inner">
        <div class="nav-brand" @click="$router.push('/')">
          <span class="brand-icon">⚖</span>
          <span class="brand-name">律谷</span>
          <span class="brand-eng">LegalCoop</span>
        </div>
        <nav class="nav-links">
          <a href="#features">功能介绍</a>
          <a href="#pricing">定价</a>
          <a href="#faq">常见问题</a>
          <a href="#trial">申请试用</a>
          <button class="nav-login-btn" @click="goLogin">团队登录</button>
        </nav>
      </div>
    </header>

    <!-- ═══ Hero ═══ -->
    <section class="hero">
      <div class="hero-inner">
        <div class="hero-text">
          <h1>专为执行而生的<br>法律工作台</h1>
          <p class="hero-sub">律谷 LegalCoop — 从案件受理到结案归档，一站式管理，让团队协作触手可及</p>
          <div class="hero-cta">
            <a href="#trial" class="btn-primary">免费试用</a>
            <button class="btn-ghost" @click="goLogin">团队登录 →</button>
          </div>
        </div>
        <div class="hero-visual">
          <!-- CSS Dashboard mockup -->
          <div class="mockup-dashboard">
            <div class="mockup-topbar">
              <span class="mockup-dot" /><span class="mockup-dot" /><span class="mockup-dot" />
              <span class="mockup-title">案件看板</span>
            </div>
            <div class="mockup-body">
              <div class="mockup-stat"><span class="stat-num">126</span><span class="stat-label">进行中</span></div>
              <div class="mockup-stat"><span class="stat-num">48</span><span class="stat-label">本月新增</span></div>
              <div class="mockup-stat"><span class="stat-num">97%</span><span class="stat-label">按期结案</span></div>
            </div>
            <div class="mockup-bars">
              <div class="bar" style="width:85%"/><div class="bar" style="width:62%"/><div class="bar" style="width:94%"/><div class="bar" style="width:45%"/>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ═══ Features ═══ -->
    <section id="features" class="features">
      <h2 class="section-title">为什么选择律谷</h2>
      <p class="section-desc">一站式法律执行管理，让团队更专注于核心业务</p>
      <div class="features-grid">
        <div class="feature-card">
          <div class="feature-icon">📋</div>
          <h3>案件管理</h3>
          <p>创建、跟踪、归档，案件全生命周期管理，每一步都清晰可控</p>
        </div>
        <div class="feature-card">
          <div class="feature-icon">👥</div>
          <h3>团队协作</h3>
          <p>多角色分工、任务分配、实时同步，团队高效协作不再困难</p>
        </div>
        <div class="feature-card">
          <div class="feature-icon">📁</div>
          <h3>文书中心</h3>
          <p>安全存储、按案件归类、在线预览，文件管理井井有条</p>
        </div>
        <div class="feature-card">
          <div class="feature-icon">📊</div>
          <h3>数据统计</h3>
          <p>案件进展、团队效率、关键指标，数据驱动每一个决策</p>
        </div>
      </div>
    </section>

    <!-- ═══ Trust / Testimonials ═══ -->
    <section class="trust">
      <h2 class="section-title">律所正在使用律谷</h2>
      <p class="section-desc">来自不同规模团队的信赖</p>
      <div class="trust-grid">
        <div class="trust-card">
          <div class="trust-logo">亮剑</div>
          <h4>亮剑律师事务所</h4>
          <p>专注民商事诉讼，20 人团队，使用律谷后案件流转效率提升 40%</p>
        </div>
        <div class="trust-card">
          <div class="trust-logo">正合</div>
          <h4>正合法律服务</h4>
          <p>覆盖知识产权与合规业务，律谷帮助实现文件与案件一体化管理</p>
        </div>
        <div class="trust-card">
          <div class="trust-logo">至信</div>
          <h4>至信联合律所</h4>
          <p>跨地域 3 个办公室协同办案，借助律谷多租户架构无缝协作</p>
        </div>
      </div>
    </section>

    <!-- ═══ Pricing ═══ -->
    <section id="pricing" class="pricing">
      <h2 class="section-title">灵活方案，按需选择</h2>
      <p class="section-desc">即将推出正式定价，目前所有功能免费开放</p>
      <div class="pricing-grid">
        <div class="pricing-card">
          <h4>免费版</h4>
          <div class="pricing-price">¥0<span>/月</span></div>
          <ul>
            <li>最多 5 名成员</li>
            <li>基础案件管理</li>
            <li>文件存储 1GB</li>
            <li>邮件支持</li>
          </ul>
          <a href="#trial" class="btn-ghost btn-sm">开始使用</a>
        </div>
        <div class="pricing-card pricing-card--featured">
          <span class="pricing-badge">推荐</span>
          <h4>专业版</h4>
          <div class="pricing-price">即将推出</div>
          <ul>
            <li>不限成员数</li>
            <li>高级统计报表</li>
            <li>自定义字段与流程</li>
            <li>优先技术支持</li>
          </ul>
          <a href="#trial" class="btn-primary btn-sm">联系我们</a>
        </div>
        <div class="pricing-card">
          <h4>企业版</h4>
          <div class="pricing-price">即将推出</div>
          <ul>
            <li>私有化部署</li>
            <li>LDAP / SSO 集成</li>
            <li>SLA 保障</li>
            <li>专属客户经理</li>
          </ul>
          <a href="#trial" class="btn-ghost btn-sm">联系我们</a>
        </div>
      </div>
    </section>

    <!-- ═══ FAQ ═══ -->
    <section id="faq" class="faq">
      <h2 class="section-title">常见问题</h2>
      <div class="faq-list">
        <div v-for="(item, i) in faqs" :key="i" class="faq-item" :class="{ open: faqOpen === i }">
          <button class="faq-q" @click="toggleFaq(i)">
            <span>{{ item.q }}</span>
            <span class="faq-arrow">{{ faqOpen === i ? '−' : '+' }}</span>
          </button>
          <div v-show="faqOpen === i" class="faq-a">{{ item.a }}</div>
        </div>
      </div>
    </section>

    <!-- ═══ Trial ═══ -->
    <section id="trial" class="trial">
      <h2 class="section-title">立即开通，三分钟上手</h2>
      <p class="section-desc">填写以下信息，即刻创建您的团队工作台</p>
      <div class="trial-form-card">
        <div class="trial-grid">
          <label class="field">
            <span class="field-label">团队名称 <span class="req">*</span></span>
            <input v-model="trialForm.teamName" placeholder="例：亮剑律师事务所" />
          </label>
          <label class="field">
            <span class="field-label">团队代号 <span class="req">*</span></span>
            <input v-model="trialForm.teamCode" placeholder="例：liangjian（用于登录地址）" />
            <span class="slug-hint">
              登录地址将为：<b>{{ trialForm.teamCode || '...' }}</b>.legalcoop.cn
              <span v-if="slugStatus === 'checking'" class="slug-status slug-checking">校验中...</span>
              <span v-else-if="slugStatus === 'available'" class="slug-status slug-ok">✓ 可用</span>
              <span v-else-if="slugStatus === 'taken'" class="slug-status slug-taken">✗ 已占用</span>
            </span>
          </label>
          <label class="field">
            <span class="field-label">联系人姓名 <span class="req">*</span></span>
            <input v-model="trialForm.contactName" placeholder="您的姓名" />
          </label>
          <label class="field">
            <span class="field-label">手机号 <span class="req">*</span></span>
            <input v-model="trialForm.phone" placeholder="用于接收开通信息" />
          </label>
          <label class="field">
            <span class="field-label">邮箱 <span class="opt">选填</span></span>
            <input v-model="trialForm.email" type="email" placeholder="team@example.com" />
          </label>
          <label class="field">
            <span class="field-label">所在城市 <span class="opt">选填</span></span>
            <input v-model="trialForm.city" placeholder="例：北京" />
          </label>
        </div>
        <p v-if="trialMsg" class="trial-error">{{ trialMsg }}</p>
        <button class="btn-primary trial-submit" :disabled="submitting || slugStatus === 'taken'" @click="submitTrial">
          {{ submitting ? '开通中...' : '立即开通' }}
        </button>
      </div>
    </section>

    <!-- ═══ Footer ═══ -->
    <footer class="landing-footer">
      <div class="footer-inner">
        <div class="footer-brand">
          <span>⚖ 律谷 LegalCoop</span>
          <span class="footer-slogan">专为执行而生的法律工作台</span>
        </div>
        <div class="footer-links">
          <router-link to="/find-team">查找团队</router-link>
          <a href="#features">功能介绍</a>
          <a href="#faq">常见问题</a>
        </div>
        <p class="footer-copy">© 2026 律谷 LegalCoop. All rights reserved.</p>
        <p class="footer-icp">
          <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">浙ICP备2026014747号</a>
        </p>
      </div>
    </footer>

    <!-- ═══ Success Modal ═══ -->
    <Teleport to="body">
      <div v-if="showSuccessModal" class="modal-overlay" @click.self="showSuccessModal = false">
        <div class="modal-card">
          <div class="modal-icon">✓</div>
          <h3>团队开通成功</h3>
          <dl class="modal-info">
            <dt>团队代号</dt><dd>{{ trialResult?.slug }}</dd>
            <dt>团队名称</dt><dd>{{ trialResult?.tenantName }}</dd>
            <dt>管理员账号</dt><dd class="credential">{{ trialResult?.adminLoginName }}</dd>
            <dt>初始密码</dt><dd class="credential">{{ trialResult?.adminPassword }}</dd>
          </dl>
          <p class="modal-tip">⚠️ 请立即保存以上账号和密码，登录后建议尽快修改密码</p>
          <p class="modal-redirect">5 秒后自动跳转到登录页...</p>
          <button class="btn-primary btn-sm" @click="goTrialLogin(trialResult?.slug)">立即登录</button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap');

/* ─── Base ─── */
.landing {
  font-family: 'PingFang SC', -apple-system, 'Helvetica Neue', sans-serif;
  color: var(--pub-on-surface, #111c2d);
  background: var(--pub-surface-container-lowest, #fff);
}
h1, h2, h3, h4, .brand-name, .stat-num, .pricing-price {
  font-family: 'Manrope', sans-serif;
  letter-spacing: var(--pub-letter-spacing-display, 0.1px);
}

/* ─── Section Helpers ─── */
.section-title {
  text-align: center; font-size: 32px; font-weight: 700;
  color: var(--pub-on-surface); margin: 0 0 12px;
}
.section-desc {
  text-align: center; font-size: 16px;
  color: var(--pub-text-secondary, #586579); margin: 0 0 48px;
}

/* ─── Buttons ─── */
.btn-primary {
  padding: 14px 32px; border-radius: var(--pub-radius-default, 4px); border: none;
  background: var(--pub-primary-gradient); color: #fff;
  font-size: 16px; font-weight: 600; cursor: pointer; transition: all 0.2s;
  text-decoration: none; display: inline-block;
}
.btn-primary:hover { transform: translateY(-1px); box-shadow: 0 8px 24px rgba(0,55,208,0.2); }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
.btn-ghost {
  padding: 14px 32px; border-radius: var(--pub-radius-default, 4px);
  border: 1px solid var(--pub-ghost-border, rgba(196,197,217,0.15));
  background: var(--pub-surface-container-lowest, #fff);
  color: var(--pub-on-surface, #111c2d);
  font-size: 16px; font-weight: 600; cursor: pointer; transition: all 0.2s;
  text-decoration: none; display: inline-block;
}
.btn-ghost:hover { border-color: var(--pub-primary, #0037d0); color: var(--pub-primary); }
.btn-sm { padding: 10px 24px; font-size: 14px; }

/* ═══════ Nav ═══════ */
.landing-nav {
  position: fixed; top: 0; left: 0; right: 0; z-index: 100;
  background: rgba(255,255,255,0.95); backdrop-filter: blur(12px);
  box-shadow: var(--pub-ambient-shadow);
}
.nav-inner {
  max-width: 1200px; margin: 0 auto; padding: 0 32px;
  display: flex; justify-content: space-between; align-items: center; height: 64px;
}
.nav-brand { display: flex; align-items: center; gap: 8px; cursor: pointer; }
.brand-icon { font-size: 24px; }
.brand-name { font-size: 20px; font-weight: 700; color: var(--pub-primary, #0037d0); }
.brand-eng { font-size: 12px; color: var(--pub-text-muted, #8592a6); font-weight: 500; }
.nav-links { display: flex; align-items: center; gap: 28px; }
.nav-links a {
  color: var(--pub-text-secondary, #586579); text-decoration: none;
  font-size: 14px; font-weight: 500; transition: color 0.15s;
}
.nav-links a:hover { color: var(--pub-primary, #0037d0); }
.nav-login-btn {
  padding: 8px 20px; border-radius: var(--pub-radius-default);
  border: none; background: var(--pub-primary-gradient); color: #fff;
  font-size: 14px; font-weight: 600; cursor: pointer; transition: all 0.2s;
}
.nav-login-btn:hover { box-shadow: 0 4px 12px rgba(0,55,208,0.2); }

/* ═══════ Hero ═══════ */
.hero {
  padding: 120px 32px 80px;
  background: linear-gradient(165deg, var(--pub-surface, #f9f9ff) 0%, var(--pub-surface-container-low, #f0f3ff) 100%);
}
.hero-inner {
  max-width: 1200px; margin: 0 auto;
  display: grid; grid-template-columns: 1fr 1fr; gap: 60px; align-items: center;
}
.hero-text h1 {
  font-size: 44px; font-weight: 800; line-height: 1.2;
  color: var(--pub-on-surface); margin: 0 0 20px;
}
.hero-sub {
  font-size: 18px; color: var(--pub-text-secondary, #586579);
  line-height: 1.7; margin: 0 0 36px;
}
.hero-cta { display: flex; gap: 16px; }

/* Dashboard mockup */
.hero-visual { display: flex; justify-content: center; }
.mockup-dashboard {
  width: 100%; max-width: 420px;
  background: var(--pub-surface-container-lowest, #fff);
  border: 1px solid var(--pub-ghost-border);
  border-radius: var(--pub-radius-medium, 6px);
  box-shadow: var(--pub-shadow-composite);
  overflow: hidden;
}
.mockup-topbar {
  display: flex; align-items: center; gap: 6px;
  padding: 12px 16px; background: var(--pub-surface-container-low, #f0f3ff);
}
.mockup-dot {
  width: 8px; height: 8px; border-radius: 50%;
  background: var(--pub-outline-variant, #c4c5d9);
}
.mockup-title {
  margin-left: 8px; font-size: 12px; font-weight: 600;
  color: var(--pub-text-secondary);
}
.mockup-body {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;
  padding: 20px 16px 12px;
}
.mockup-stat { text-align: center; }
.stat-num {
  display: block; font-size: 28px; font-weight: 800;
  color: var(--pub-primary, #0037d0);
}
.stat-label {
  font-size: 11px; color: var(--pub-text-muted, #8592a6);
  letter-spacing: var(--pub-letter-spacing-label);
}
.mockup-bars { padding: 8px 16px 20px; display: flex; flex-direction: column; gap: 8px; }
.bar {
  height: 6px; border-radius: 3px;
  background: linear-gradient(90deg, var(--pub-primary, #0037d0), var(--pub-primary-container, #1b4dff));
  opacity: 0.6;
}

/* ═══════ Features ═══════ */
.features {
  padding: 80px 32px;
  background: var(--pub-surface-container-lowest, #fff);
}
.features-grid {
  max-width: 1000px; margin: 0 auto;
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px;
}
.feature-card {
  background: var(--pub-surface-container-lowest, #fff);
  border: 1px solid var(--pub-ghost-border);
  border-radius: var(--pub-radius-medium); padding: 32px 24px;
  text-align: center; transition: all 0.2s;
}
.feature-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--pub-shadow-composite);
}
.feature-icon { font-size: 36px; margin-bottom: 16px; }
.feature-card h3 {
  font-size: 16px; font-weight: 600;
  color: var(--pub-on-surface); margin: 0 0 10px;
}
.feature-card p {
  font-size: 14px; color: var(--pub-text-secondary); line-height: 1.6; margin: 0;
}

/* ═══════ Trust ═══════ */
.trust {
  padding: 80px 32px;
  background: var(--pub-surface-container-low, #f0f3ff);
}
.trust-grid {
  max-width: 960px; margin: 0 auto;
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px;
}
.trust-card {
  background: var(--pub-surface-container-lowest, #fff);
  border: 1px solid var(--pub-ghost-border);
  border-radius: var(--pub-radius-medium); padding: 28px 24px;
  text-align: center; transition: box-shadow 0.2s;
}
.trust-card:hover { box-shadow: var(--pub-shadow-composite); }
.trust-logo {
  width: 48px; height: 48px; border-radius: 50%;
  background: var(--pub-primary-gradient); color: #fff;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 16px; font-weight: 700; margin-bottom: 12px;
}
.trust-card h4 { font-size: 16px; font-weight: 600; color: var(--pub-on-surface); margin: 0 0 8px; }
.trust-card p { font-size: 13px; color: var(--pub-text-secondary); line-height: 1.6; margin: 0; }

/* ═══════ Pricing ═══════ */
.pricing {
  padding: 80px 32px;
  background: var(--pub-surface-container-lowest, #fff);
}
.pricing-grid {
  max-width: 900px; margin: 0 auto;
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px;
}
.pricing-card {
  background: var(--pub-surface-container-lowest, #fff);
  border: 1px solid var(--pub-ghost-border);
  border-radius: var(--pub-radius-medium); padding: 32px 24px;
  text-align: center; position: relative; transition: all 0.2s;
}
.pricing-card:hover { box-shadow: var(--pub-shadow-composite); }
.pricing-card--featured {
  border-color: var(--pub-primary, #0037d0);
  box-shadow: var(--pub-shadow-composite);
}
.pricing-badge {
  position: absolute; top: -12px; left: 50%; transform: translateX(-50%);
  background: var(--pub-primary-gradient); color: #fff;
  font-size: 12px; font-weight: 600; padding: 4px 16px;
  border-radius: 12px;
}
.pricing-card h4 { font-size: 18px; font-weight: 700; color: var(--pub-on-surface); margin: 0 0 8px; }
.pricing-price { font-size: 32px; font-weight: 800; color: var(--pub-primary); margin: 0 0 20px; }
.pricing-price span { font-size: 14px; font-weight: 400; color: var(--pub-text-muted); }
.pricing-card ul { list-style: none; padding: 0; margin: 0 0 24px; text-align: left; }
.pricing-card li {
  padding: 8px 0; font-size: 14px; color: var(--pub-text-secondary);
  border-bottom: 1px solid var(--pub-ghost-border);
}
.pricing-card li::before { content: '✓ '; color: var(--pub-primary); font-weight: 600; }

/* ═══════ FAQ ═══════ */
.faq {
  padding: 80px 32px;
  background: var(--pub-surface-container-low, #f0f3ff);
}
.faq-list { max-width: 720px; margin: 0 auto; }
.faq-item {
  border-bottom: 1px solid var(--pub-ghost-border);
}
.faq-q {
  width: 100%; display: flex; justify-content: space-between; align-items: center;
  padding: 18px 0; background: none; border: none; cursor: pointer;
  font-size: 15px; font-weight: 600; color: var(--pub-on-surface);
  text-align: left; transition: color 0.15s;
}
.faq-q:hover { color: var(--pub-primary); }
.faq-arrow {
  font-size: 20px; font-weight: 300;
  color: var(--pub-text-muted); flex-shrink: 0; margin-left: 16px;
}
.faq-a {
  padding: 0 0 18px; font-size: 14px; line-height: 1.7;
  color: var(--pub-text-secondary);
}

/* ═══════ Trial ═══════ */
.trial { padding: 80px 32px; background: var(--pub-surface-container-lowest, #fff); }
.trial-form-card {
  max-width: 680px; margin: 0 auto;
  background: var(--pub-surface-container-lowest, #fff);
  border: 1px solid var(--pub-ghost-border);
  border-radius: var(--pub-radius-medium); padding: 36px;
  box-shadow: var(--pub-shadow-composite);
}
.trial-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.field { display: flex; flex-direction: column; gap: 6px; }
.field-label {
  font-size: 13px; font-weight: 500;
  color: var(--pub-text-secondary);
  letter-spacing: var(--pub-letter-spacing-label);
}
.req { color: var(--pub-error, #c51d13); }
.opt { color: var(--pub-text-muted, #8592a6); font-weight: 400; font-size: 12px; }
.trial-grid input {
  padding: 10px 14px;
  border: 1px solid var(--pub-ghost-border);
  border-radius: var(--pub-radius-default);
  font-size: 14px; color: var(--pub-on-surface);
  background: var(--pub-surface-container-lowest, #fff);
  transition: border-color 0.15s;
}
.trial-grid input:focus {
  outline: none; border: 2px solid var(--pub-primary, #0037d0);
  padding: 9px 13px; /* compensate border growth */
}
.slug-hint { font-size: 11px; color: var(--pub-text-muted); }
.slug-hint b { color: var(--pub-primary); }
.slug-status { margin-left: 6px; font-weight: 600; }
.slug-checking { color: var(--pub-text-muted); }
.slug-ok { color: var(--pub-success, #15803d); }
.slug-taken { color: var(--pub-error, #c51d13); }
.trial-error { color: var(--pub-error, #c51d13); font-size: 13px; margin: 12px 0 0; }
.trial-submit { margin-top: 24px; width: 100%; }

/* ═══════ Footer ═══════ */
.landing-footer {
  padding: 48px 32px 32px;
  background: var(--pub-surface-container-low, #f0f3ff);
}
.footer-inner { max-width: 1200px; margin: 0 auto; text-align: center; }
.footer-brand {
  display: flex; align-items: center; justify-content: center; gap: 12px;
  font-size: 16px; font-weight: 600; color: var(--pub-on-surface);
  margin-bottom: 16px;
}
.footer-slogan { font-size: 13px; font-weight: 400; color: var(--pub-text-muted); }
.footer-links {
  display: flex; justify-content: center; gap: 24px; margin-bottom: 20px;
}
.footer-links a {
  font-size: 13px; color: var(--pub-text-secondary); text-decoration: none; transition: color 0.15s;
}
.footer-links a:hover { color: var(--pub-primary); }
.footer-copy { font-size: 12px; color: var(--pub-text-muted); margin: 0; }
.footer-icp { font-size: 12px; margin: 8px 0 0; }
.footer-icp a { color: var(--pub-text-muted); text-decoration: none; }
.footer-icp a:hover { color: var(--pub-primary); }

/* ═══════ Modal ═══════ */
.modal-overlay {
  position: fixed; inset: 0; z-index: 1000;
  background: rgba(17,28,45,0.5); backdrop-filter: blur(4px);
  display: flex; align-items: center; justify-content: center;
}
.modal-card {
  background: var(--pub-surface-container-lowest, #fff);
  border-radius: var(--pub-radius-medium); padding: 40px;
  max-width: 420px; width: 90%; text-align: center;
  box-shadow: var(--pub-shadow-composite);
}
.modal-icon {
  width: 56px; height: 56px; border-radius: 50%;
  background: var(--pub-primary-gradient); color: #fff;
  font-size: 28px; font-weight: 700;
  display: inline-flex; align-items: center; justify-content: center;
  margin-bottom: 16px;
}
.modal-card h3 { font-size: 20px; font-weight: 700; color: var(--pub-on-surface); margin: 0 0 20px; }
.modal-info {
  display: grid; grid-template-columns: 100px 1fr; gap: 8px;
  text-align: left; font-size: 14px; margin: 0 0 16px;
}
.modal-info dt { color: var(--pub-text-muted); font-weight: 500; }
.modal-info dd { color: var(--pub-on-surface); margin: 0; font-weight: 600; }
.modal-tip { font-size: 12px; color: var(--pub-warning, #f59e0b); margin: 0 0 8px; }
.modal-info dd.credential { font-family: 'Courier New', monospace; font-weight: 700; color: var(--pub-primary, #0037d0); user-select: all; }
.modal-redirect { font-size: 13px; color: var(--pub-text-muted); margin: 0 0 16px; }

/* ═══════ Responsive ═══════ */
@media (max-width: 1024px) {
  .hero-inner { grid-template-columns: 1fr; text-align: center; }
  .hero-cta { justify-content: center; }
  .hero-visual { order: -1; }
  .mockup-dashboard { max-width: 360px; }
  .features-grid { grid-template-columns: repeat(2, 1fr); }
  .trust-grid { grid-template-columns: repeat(2, 1fr); }
  .pricing-grid { grid-template-columns: 1fr; max-width: 380px; }
}
@media (max-width: 768px) {
  .hero { padding: 100px 20px 60px; }
  .hero-text h1 { font-size: 32px; }
  .hero-sub { font-size: 16px; }
  .hero-cta { flex-direction: column; align-items: center; }
  .features-grid, .trust-grid { grid-template-columns: 1fr; }
  .trial-grid { grid-template-columns: 1fr; }
  .nav-links a:not(:last-child) { display: none; }
  .pricing-grid { grid-template-columns: 1fr; max-width: 340px; }
}
</style>
