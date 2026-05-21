/**
 * vite-mock-tabs.mjs
 * Mock API handlers for all case-detail tab endpoints.
 * Used by vite.config.ts middleware.
 */
import pg from 'pg'
const { Pool: PgPool } = pg
const dbPool = new PgPool({
  host: 'localhost', port: 5432,
  database: 'legalcoop', user: 'legalcoop', password: 'legalcoop',
})

// ── In-memory stores (per caseId) ──────────────────────────
const clueStore = {}      // caseId → ClueListItemDTO[]
const trackStore = {}     // caseId → TrackDTO[]
const evidenceStore = {}  // caseId → EvidenceDetail[]
const timelineStore = {}  // caseId → TimelineEvent[]
const taskStore = {}      // caseId → TaskListItem[]
const alertStore = {}     // caseId → AlertItem[]
const fundTxStore = {}    // caseId → FundTransaction[]
const fundAllocStore = {} // caseId → FundAllocation[]
const claimItemStore = {} // caseId → ClaimItem[]
const ruleSetStore = {}   // caseId → InterestRuleSet[]
const interestEventStore = {} // caseId → InterestEvent[]
const paymentAppStore = {} // caseId → PaymentApplication[]
const calcRunStore = {}   // caseId → CalcRun[]
const calcRunLineStore = {} // runId → CalcRunLine[]
const rateIndexStore = [  // platform-level LPR rates
  { id: 'LPR-2024-01', indexCode: 'LPR_1Y', effectiveDate: '2024-01-22', rateValue: 0.0345, sourceLabel: '2024年1月LPR' },
  { id: 'LPR-2024-07', indexCode: 'LPR_1Y', effectiveDate: '2024-07-22', rateValue: 0.0335, sourceLabel: '2024年7月LPR' },
  { id: 'LPR-2024-10', indexCode: 'LPR_1Y', effectiveDate: '2024-10-21', rateValue: 0.0310, sourceLabel: '2024年10月LPR' },
  { id: 'LPR-2025-01', indexCode: 'LPR_1Y', effectiveDate: '2025-01-20', rateValue: 0.0310, sourceLabel: '2025年1月LPR' },
]
const documentStore = {}  // caseId → DocumentDetail[]
const auditStore = {}     // caseId → AuditListItem[]
const retroStore = {}     // caseId → RetrospectiveData
const noteStore = {}      // caseId → CollaborationNote[]
const contactStore = {}   // caseId → CourtContact[]
const fileStore = {}      // fileId → { fileName, contentType, size }

let idSeq = Date.now()
function genId(prefix = 'ID') { return `${prefix}-${(++idSeq).toString(36).toUpperCase()}` }
function now() { return new Date().toISOString() }

function ok(res, data) {
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ code: 'OK', data }))
}
function notFound(res, msg = 'Not found') {
  res.writeHead(404, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ code: 'NOT_FOUND', message: msg }))
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = ''
    req.on('data', c => body += c)
    req.on('end', () => { try { resolve(JSON.parse(body || '{}')) } catch { resolve({}) } })
  })
}

function extractTenantId(req) {
  const auth = req.headers?.authorization || ''
  if (!auth.startsWith('Bearer ')) return null
  try {
    const parts = auth.slice(7).split('.')
    if (parts.length < 2) return null
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString())
    return payload.tenant_id || null
  } catch {
    return null
  }
}

async function setTenantContext(client, req) {
  const tenantId = extractTenantId(req)
  if (!tenantId) {
    const err = new Error('Missing tenant context')
    err.status = 401
    throw err
  }
  await client.query("SELECT set_config($1, $2, true)", ['app.current_tenant', tenantId])
  return tenantId
}

/**
 * Register all tab mock endpoints on the Vite middleware server.
 * Call this from within the vite configureServer plugin.
 */
export function registerTabMocks(server) {
  server.middlewares.use(async (req, res, next) => {
    const url = req.url?.split('?')[0] || ''
    const method = req.method || 'GET'
    const qs = new URLSearchParams((req.url || '').split('?')[1] || '')

    // ─── Clues & Tracks: handled by vite.config.ts DB-backed handlers ───
    let m

    // ═══════════════════════════════════════════════════════════════════
    // ─── TEAM MEMBERS: list team members for dropdowns  ──────────────
    // ═══════════════════════════════════════════════════════════════════
    if (url === '/api/tenant/team-members' && method === 'GET') {
      const client = await dbPool.connect()
      try {
        const tenantId = await setTenantContext(client, req)
        const { rows } = await client.query(
          `SELECT user_id, display_name, role_code, status FROM tenant_app.tenant_users
           WHERE tenant_id=$1 AND status = 'ACTIVE' AND COALESCE(login_name,'') <> ''
           ORDER BY created_at ASC`, [tenantId])
        const roleLabels = {
          team_lead: '团队主管', TEAM_LEAD: '团队主管', senior_lawyer: '资深律师',
          lead_lawyer: '主办律师', associate_lawyer: '协办律师',
          assistant_lawyer: '助理律师', paralegal: '律师助理',
          team_admin: '管理员', TEAM_ADMIN: '管理员', client_viewer: '客户',
        }
        return ok(res, rows.map(r => ({
          userId: r.user_id, displayName: r.display_name,
          roleCode: r.role_code, roleLabel: roleLabels[r.role_code] || r.role_code,
        })))
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ code: 'ERROR', message: err.message }))
      } finally { client.release() }
    }

    // ─── CASES SEARCH: search cases for related-case picker ──────────
    if (url === '/api/tenant/cases-search' && method === 'GET') {
      const keyword = qs.get('keyword') || ''
      if (!keyword.trim()) return ok(res, [])
      const client = await dbPool.connect()
      try {
        await setTenantContext(client, req)
        const { rows } = await client.query(
          `SELECT id, case_no, case_title, stage_code, client_name, status
           FROM tenant_app.cases
           WHERE (case_title ILIKE $1 OR case_no ILIKE $1 OR client_name ILIKE $1)
           ORDER BY updated_at DESC LIMIT 10`, [`%${keyword}%`])
        return ok(res, rows.map(r => ({
          caseId: r.id, caseNo: r.case_no, caseName: r.case_title,
          stageCode: r.stage_code, clientName: r.client_name, status: r.status,
        })))
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ code: 'ERROR', message: err.message }))
      } finally { client.release() }
    }

    // ═══════════════════════════════════════════════════════════════════
    // ─── GRAPH: DB-backed Penetration Graph API ─────────────────────
    // ═══════════════════════════════════════════════════════════════════

    // ─── GET /api/tenant/cases/:caseId/graph ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/graph$/)) && method === 'GET') {
      const caseId = m[1]
      const client = await dbPool.connect()
      try {
        await setTenantContext(client, req)

        // 1. Get case meta
        const { rows: caseRows } = await client.query(
          'SELECT id, stage_code, case_title FROM tenant_app.cases WHERE id=$1', [caseId])
        const stageCode = caseRows[0]?.stage_code || 'UNKNOWN'

        // 2. Get subjects linked to this case (via case_subjects junction)
        const { rows: subjectRows } = await client.query(`
          SELECT s.id, s.name, s.subject_kind, s.id_type, s.id_no_masked, s.mobile_masked,
                 s.risk_level, s.status, s.source_type, cs.role_in_case
          FROM tenant_app.subjects s
          JOIN tenant_app.case_subjects cs ON cs.subject_id = s.id
          WHERE cs.case_id = $1
          ORDER BY s.created_at
        `, [caseId])

        // 3. Get asset clues for this case
        const { rows: clueRows } = await client.query(`
          SELECT id, clue_type, title, detail_json, verification_status, linked_subject_id, summary
          FROM tenant_app.asset_clues
          WHERE case_id = $1
          ORDER BY created_at
        `, [caseId])

        // 4. Get subject relations for this case
        const { rows: relRows } = await client.query(`
          SELECT id, source_subject_id, target_subject_id, relation_type,
                 strength_code, score_code, source_type
          FROM tenant_app.subject_relations
          WHERE case_id = $1
          ORDER BY created_at
        `, [caseId])

        // Map subjects → nodes
        const subjectKindToType = {
          NATURAL_PERSON: 'PERSON', LEGAL_PERSON: 'COMPANY', LEGAL_ENTITY: 'COMPANY',
          ENTERPRISE: 'COMPANY', PERSON: 'PERSON', COMPANY: 'COMPANY',
          INDIVIDUAL: 'PERSON', ORGANIZATION: 'COMPANY', UNINCORPORATED_ORG: 'COMPANY',
        }
        const nodes = subjectRows.map(s => ({
          id: s.id,
          label: s.name,
          type: subjectKindToType[s.subject_kind] || s.subject_kind || 'SUBJECT',
          tags: [s.role_in_case === 'DEBTOR' ? '被执行人' : s.role_in_case === 'APPLICANT' ? '申请人' : s.role_in_case || ''].filter(Boolean),
          status: s.status || 'ACTIVE',
          sensitive: s.risk_level === 'HIGH' || s.risk_level === 'SUSPICIOUS',
          summary: s.id_no_masked ? `证件: ${s.id_no_masked}` : null,
        }))

        // Map asset_clues → nodes
        const clueTypeToNodeType = {
          BANK_ACCOUNT: 'BANK', REAL_ESTATE: 'REAL_ESTATE', VEHICLE: 'VEHICLE',
          STOCK: 'STOCK', INSURANCE: 'INSURANCE', FUND: 'FUND', PROPERTY: 'PROPERTY',
          DEPOSIT: 'BANK', SALARY: 'BANK', OTHER: 'ASSET',
        }
        const clueStatusToNodeStatus = {
          PENDING: 'NORMAL', VERIFIED: 'CONFIRMED', REJECTED: 'INACTIVE',
          IN_PROGRESS: 'ACTIVE', FROZEN: 'FROZEN', SEIZED: 'SEIZED',
        }
        for (const c of clueRows) {
          nodes.push({
            id: c.id,
            label: c.title,
            type: clueTypeToNodeType[c.clue_type] || 'ASSET',
            tags: [c.clue_type],
            status: clueStatusToNodeStatus[c.verification_status] || c.verification_status || 'NORMAL',
            sensitive: false,
            summary: c.summary || null,
          })
        }

        // Map subject_relations → edges
        const edges = relRows.map(r => ({
          id: r.id,
          source: r.source_subject_id,
          target: r.target_subject_id,
          type: r.relation_type,
          strength: r.strength_code || null,
          score: r.score_code || null,
          sourceType: r.source_type || null,
          attrs: null,
        }))

        // Add clue → subject edges (asset_clue.linked_subject_id)
        for (const c of clueRows) {
          if (c.linked_subject_id) {
            edges.push({
              id: `CL-${c.id}`,
              source: c.linked_subject_id,
              target: c.id,
              type: 'OWNERSHIP',
              strength: null, score: null, sourceType: 'CLUE', attrs: null,
            })
          }
        }

        return ok(res, {
          meta: { caseId, stageCode, generatedAt: now(), partial: false },
          nodes,
          edges,
        })
      } catch (err) {
        console.error('[graph] GET graph error:', err.message)
        res.writeHead(500, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ code: 'ERROR', message: err.message }))
      } finally { client.release() }
    }

    // ─── POST /api/tenant/cases/:caseId/graph/expand ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/graph\/expand$/)) && method === 'POST') {
      const caseId = m[1]
      const body = await readBody(req)
      const nodeId = body.nodeId
      const client = await dbPool.connect()
      try {
        await setTenantContext(client, req)
        // Find relations where this subject is source or target but NOT already in this case
        const { rows: expandRels } = await client.query(`
          SELECT sr.id, sr.source_subject_id, sr.target_subject_id, sr.relation_type,
                 sr.strength_code, sr.score_code, sr.source_type
          FROM tenant_app.subject_relations sr
          WHERE (sr.source_subject_id = $1 OR sr.target_subject_id = $1)
            AND sr.case_id != $2
          LIMIT 20
        `, [nodeId, caseId])
        const otherIds = new Set()
        for (const r of expandRels) {
          if (r.source_subject_id !== nodeId) otherIds.add(r.source_subject_id)
          if (r.target_subject_id !== nodeId) otherIds.add(r.target_subject_id)
        }
        let deltaNodes = []
        if (otherIds.size > 0) {
          const ids = Array.from(otherIds)
          const { rows } = await client.query(
            `SELECT id, name, subject_kind, status, risk_level FROM tenant_app.subjects WHERE id = ANY($1)`, [ids])
          deltaNodes = rows.map(s => ({
            id: s.id, label: s.name, type: s.subject_kind || 'SUBJECT',
            tags: [], status: s.status || 'ACTIVE', sensitive: s.risk_level === 'HIGH', summary: null,
          }))
        }
        const deltaEdges = expandRels.map(r => ({
          id: r.id, source: r.source_subject_id, target: r.target_subject_id,
          type: r.relation_type, strength: r.strength_code, score: r.score_code,
          sourceType: r.source_type, attrs: null,
        }))
        return ok(res, { deltaNodes, deltaEdges })
      } catch (err) {
        console.error('[graph] expand error:', err.message)
        return ok(res, { deltaNodes: [], deltaEdges: [] })
      } finally { client.release() }
    }

    // ─── GET /api/tenant/cases/:caseId/graph/node/:nodeId ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/graph\/node\/([^/]+)$/)) && method === 'GET') {
      const [, caseId, nodeId] = m
      const client = await dbPool.connect()
      try {
        await setTenantContext(client, req)
        // Try subjects first
        let { rows } = await client.query('SELECT * FROM tenant_app.subjects WHERE id=$1', [nodeId])
        let node
        if (rows.length) {
          const s = rows[0]
          node = { id: s.id, label: s.name, type: s.subject_kind || 'SUBJECT', tags: [], status: s.status || 'ACTIVE', sensitive: s.risk_level === 'HIGH', summary: s.id_no_masked ? `证件: ${s.id_no_masked}` : null }
        } else {
          // Try asset_clues
          const { rows: clueRows } = await client.query('SELECT * FROM tenant_app.asset_clues WHERE id=$1', [nodeId])
          if (clueRows.length) {
            const c = clueRows[0]
            node = { id: c.id, label: c.title, type: c.clue_type || 'ASSET', tags: [c.clue_type], status: c.verification_status || 'NORMAL', sensitive: false, summary: c.summary || null }
          } else {
            node = { id: nodeId, label: nodeId, type: 'SUBJECT', tags: [], status: 'UNKNOWN', sensitive: false, summary: null }
          }
        }
        // Get evidences linked to this node
        const { rows: evRows } = await client.query(
          'SELECT id, title, evidence_type, status FROM tenant_app.evidences WHERE (subject_id=$1 OR clue_id=$1) AND case_id=$2 LIMIT 20',
          [nodeId, caseId])
        // Get timeline events
        const { rows: tlRows } = await client.query(
          `SELECT id, action_code AS event_code, reason AS title, created_at AS happened_at
           FROM tenant_app.audit_events WHERE target_id=$1 ORDER BY created_at DESC LIMIT 10`, [nodeId])
        // Get tasks
        const { rows: taskRows } = await client.query(
          `SELECT id, title, status FROM tenant_app.case_tasks WHERE case_id=$1 AND (note LIKE '%' || $2 || '%' OR title LIKE '%' || $2 || '%') LIMIT 10`,
          [caseId, nodeId])
        return ok(res, {
          node,
          evidences: evRows,
          timeline: tlRows.map(t => ({ id: t.id, eventCode: t.event_code, title: t.title || t.event_code, happenedAt: t.happened_at?.toISOString?.() || t.happened_at })),
          tasks: taskRows,
          actions: ['EXPAND', 'INVESTIGATE', 'FREEZE', 'MARK_SUSPICIOUS'],
        })
      } catch (err) {
        console.error('[graph] node detail error:', err.message)
        return ok(res, { node: { id: nodeId, label: nodeId, type: 'SUBJECT', tags: [], status: 'UNKNOWN', sensitive: false, summary: null }, evidences: [], timeline: [], tasks: [], actions: [] })
      } finally { client.release() }
    }

    // ─── POST /api/tenant/cases/:caseId/graph/nodes (add node) ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/graph\/nodes$/)) && method === 'POST') {
      const caseId = m[1]
      const body = await readBody(req)
      const client = await dbPool.connect()
      try {
        await client.query('BEGIN')
        await setTenantContext(client, req)
        // Get tenant_id from case
        const { rows: caseRow } = await client.query('SELECT tenant_id FROM tenant_app.cases WHERE id=$1', [caseId])
        const tenantId = caseRow[0]?.tenant_id
        if (!tenantId) { await client.query('ROLLBACK'); return notFound(res, '案件不存在') }

        const nodeType = body.type || 'SUBJECT'
        const isAsset = ['BANK', 'REAL_ESTATE', 'VEHICLE', 'PROPERTY', 'INSURANCE', 'STOCK', 'FUND', 'ASSET'].includes(nodeType)

        if (isAsset) {
          // Insert into asset_clues
          const clueId = genId('CLU')
          const clueTypeMap = { BANK: 'BANK_ACCOUNT', REAL_ESTATE: 'REAL_ESTATE', VEHICLE: 'VEHICLE', PROPERTY: 'PROPERTY', INSURANCE: 'INSURANCE', STOCK: 'STOCK', FUND: 'FUND', ASSET: 'OTHER' }
          await client.query(
            `INSERT INTO tenant_app.asset_clues (id, tenant_id, case_id, clue_type, title, source_type, verification_status, linked_subject_id)
             VALUES ($1, $2, $3, $4, $5, 'MANUAL', 'PENDING', $6)`,
            [clueId, tenantId, caseId, clueTypeMap[nodeType] || 'OTHER', body.label || '新资产', body.linkedSubjectId || null])
          await client.query('COMMIT')
          return ok(res, { id: clueId, label: body.label, type: nodeType, tags: body.tags || [], status: 'NORMAL', sensitive: false, summary: null })
        } else {
          // Insert into subjects + case_subjects
          const subjectId = genId('SUB')
          const kindMap = { PERSON: 'NATURAL_PERSON', COMPANY: 'LEGAL_PERSON', SUBJECT: 'NATURAL_PERSON' }
          await client.query(
            `INSERT INTO tenant_app.subjects (id, tenant_id, subject_kind, name, source_type, status)
             VALUES ($1, $2, $3, $4, 'MANUAL', 'ACTIVE')`,
            [subjectId, tenantId, kindMap[nodeType] || 'NATURAL_PERSON', body.label || '新主体'])
          // Link to case
          const csId = genId('CS')
          const roleInCase = body.roleInCase || 'RELATED'
          await client.query(
            `INSERT INTO tenant_app.case_subjects (id, tenant_id, case_id, subject_id, role_in_case)
             VALUES ($1, $2, $3, $4, $5)`,
            [csId, tenantId, caseId, subjectId, roleInCase])
          await client.query('COMMIT')
          return ok(res, { id: subjectId, label: body.label, type: nodeType, tags: body.tags || [], status: 'ACTIVE', sensitive: false, summary: null })
        }
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {})
        console.error('[graph] add node error:', err.message)
        res.writeHead(500, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ code: 'ERROR', message: err.message }))
      } finally { client.release() }
    }

    // ─── POST /api/tenant/cases/:caseId/graph/edges (add relation) ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/graph\/edges$/)) && method === 'POST') {
      const caseId = m[1]
      const body = await readBody(req)
      const client = await dbPool.connect()
      try {
        await client.query('BEGIN')
        await setTenantContext(client, req)
        const { rows: caseRow } = await client.query('SELECT tenant_id FROM tenant_app.cases WHERE id=$1', [caseId])
        const tenantId = caseRow[0]?.tenant_id
        if (!tenantId) { await client.query('ROLLBACK'); return notFound(res, '案件不存在') }
        const edgeId = genId('REL')
        await client.query(
          `INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, source_type, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'MANUAL', $8)`,
          [edgeId, tenantId, caseId, body.sourceId, body.targetId, body.relationType || 'AFFILIATED', body.strength || 'E1', body.createdBy || 'admin'])
        await client.query('COMMIT')
        return ok(res, { id: edgeId, source: body.sourceId, target: body.targetId, type: body.relationType, strength: body.strength || null })
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {})
        console.error('[graph] add edge error:', err.message)
        res.writeHead(500, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ code: 'ERROR', message: err.message }))
      } finally { client.release() }
    }

    // ─── POST /api/tenant/cases/:caseId/graph/actions (execute action on node) ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/graph\/actions$/)) && method === 'POST') {
      const caseId = m[1]
      const body = await readBody(req)
      const action = body.action
      const nodeId = body.nodeId
      const client = await dbPool.connect()
      try {
        await client.query('BEGIN')
        await setTenantContext(client, req)
        const { rows: caseRow } = await client.query('SELECT tenant_id FROM tenant_app.cases WHERE id=$1', [caseId])
        const tenantId = caseRow[0]?.tenant_id
        if (!tenantId) { await client.query('ROLLBACK'); return notFound(res, '案件不存在') }

        if (action === 'FREEZE') {
          // Create a freeze task
          const taskId = genId('TASK')
          await client.query(
            `INSERT INTO tenant_app.case_tasks (id, tenant_id, case_id, title, task_type, status, priority, created_by, created_by_name, note)
             VALUES ($1, $2, $3, $4, 'FREEZE_APPLY', 'ASSIGNED', 'HIGH', 'admin', '系统', $5)`,
            [taskId, tenantId, caseId, `冻结申请 - ${body.nodeLabel || nodeId}`, `图谱节点操作: 对 ${body.nodeLabel || nodeId} 发起冻结`])
          await client.query('COMMIT')
          return ok(res, { taskId, message: '冻结任务已创建' })

        } else if (action === 'INVESTIGATE') {
          // Create investigation track
          const trackId = genId('TRK')
          await client.query(
            `INSERT INTO tenant_app.investigation_tracks (id, tenant_id, case_id, type, title, status, created_by)
             VALUES ($1, $2, $3, 'FIELD_VISIT', $4, 'OPEN', 'admin')`,
            [trackId, tenantId, caseId, `调查 - ${body.nodeLabel || nodeId}`])
          await client.query('COMMIT')
          return ok(res, { trackId, message: '调查轨迹已创建' })

        } else if (action === 'MARK_SUSPICIOUS') {
          // Update risk_level on subject
          await client.query(
            `UPDATE tenant_app.subjects SET risk_level = 'SUSPICIOUS' WHERE id = $1`, [nodeId])
          // Also try updating asset_clue status
          await client.query(
            `UPDATE tenant_app.asset_clues SET verification_status = 'SUSPICIOUS' WHERE id = $1`, [nodeId])
          await client.query('COMMIT')
          return ok(res, { message: '已标记为可疑' })

        } else {
          await client.query('ROLLBACK')
          return ok(res, { message: `操作 ${action} 已记录` })
        }
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {})
        console.error('[graph] action error:', err.message)
        res.writeHead(500, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ code: 'ERROR', message: err.message }))
      } finally { client.release() }
    }

    // ─── Evidence: handled by vite.config.ts DB-backed handlers ───

    // ─── Files: handled by vite.config.ts (uses relative URLs, no port hardcoding) ───

    // ═══════════════════════════════════════════════════════════════════
    // ─── OVERVIEW STATS: DB-backed aggregated overview data  ─────────
    // ═══════════════════════════════════════════════════════════════════
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/overview-stats$/)) && method === 'GET') {
      const caseId = m[1]
      const client = await dbPool.connect()
      try {
        await setTenantContext(client, req)
        // 1. Case basics
        const { rows: caseRows } = await client.query(
          `SELECT id, principal_amount, stage_code, created_at, tenant_id, owner_user_id
           FROM tenant_app.cases WHERE id=$1`, [caseId])
        if (!caseRows.length) return notFound(res, '案件不存在')
        const cs = caseRows[0]
        const principalAmount = parseFloat(cs.principal_amount || 0)

        // 2. Asset clue stats
        const { rows: clueStats } = await client.query(
          `SELECT COUNT(*) AS total_clues,
             COALESCE(SUM(CASE WHEN verification_status IN ('FROZEN','SEIZED') THEN COALESCE(amount,0) ELSE 0 END), 0) AS frozen_amount,
             COALESCE(SUM(CASE WHEN verification_status = 'RECOVERED' THEN COALESCE(amount,0) ELSE 0 END), 0) AS recovered_amount,
             COUNT(CASE WHEN verification_status IN ('FROZEN','SEIZED') THEN 1 END) AS frozen_count,
             COUNT(CASE WHEN verification_status = 'RECOVERED' THEN 1 END) AS recovered_count
           FROM tenant_app.asset_clues WHERE case_id=$1`, [caseId])
        const cs2 = clueStats[0] || {}

        // 3. Subjects with clue counts
        const { rows: subjectRows } = await client.query(
          `SELECT s.id, s.name, s.subject_kind, s.risk_level, csu.role_in_case,
                  (SELECT COUNT(*) FROM tenant_app.asset_clues ac WHERE ac.linked_subject_id = s.id AND ac.case_id=$1) AS clue_count
           FROM tenant_app.case_subjects csu
           JOIN tenant_app.subjects s ON s.id = csu.subject_id
           WHERE csu.case_id=$1
           ORDER BY csu.created_at`, [caseId])
        const kindMap2 = { NATURAL_PERSON: 'PERSON', LEGAL_PERSON: 'COMPANY', ENTERPRISE: 'COMPANY', UNINCORPORATED_ORG: 'COMPANY' }
        const subjects = subjectRows.map(s => ({
          id: s.id, name: s.name, type: kindMap2[s.subject_kind] || 'PERSON',
          role: s.role_in_case || 'RELATED', riskLevel: s.risk_level || 'NORMAL',
          clueCount: parseInt(s.clue_count) || 0,
        }))

        // 4. Pending tasks
        let pendingTaskCount = 0
        try {
          const { rows: taskStats } = await client.query(
            `SELECT COUNT(*) AS cnt FROM tenant_app.case_tasks WHERE case_id=$1 AND status != 'DONE'`, [caseId])
          pendingTaskCount = parseInt(taskStats[0]?.cnt) || 0
        } catch {}

        // 5. Evidence count
        let evidenceCount = 0
        try {
          const { rows: evStats } = await client.query(
            `SELECT COUNT(*) AS cnt FROM tenant_app.evidences WHERE case_id=$1`, [caseId])
          evidenceCount = parseInt(evStats[0]?.cnt) || 0
        } catch {}

        // 6. Recent events
        let recentEvents = []
        try {
          const { rows: evtRows } = await client.query(
            `(SELECT id, event_code AS type, title, happened_at, actor_user_id AS actor FROM tenant_app.audit_events WHERE case_id=$1 ORDER BY happened_at DESC LIMIT 8)
             UNION ALL
             (SELECT id, 'TASK' AS type, title, created_at AS happened_at, assigned_to AS actor FROM tenant_app.case_tasks WHERE case_id=$1 ORDER BY created_at DESC LIMIT 4)
             ORDER BY happened_at DESC LIMIT 8`, [caseId])
          recentEvents = evtRows.map(e => ({
            id: e.id, type: e.type || 'EVENT', title: e.title,
            happenedAt: e.happened_at?.toISOString?.() || null, actor: e.actor || null,
          }))
        } catch {}

        // 7. Team members
        let teamMembers = []
        try {
          const { rows: memberRows } = await client.query(
            `SELECT cm.user_id, cm.role AS member_role, tu.display_name, tu.role_code
             FROM tenant_app.case_members cm
             JOIN tenant_app.tenant_users tu ON tu.user_id = cm.user_id AND tu.tenant_id = cm.tenant_id
             WHERE cm.case_id=$1 ORDER BY cm.created_at`, [caseId])
          teamMembers = memberRows.map(m2 => ({
            userId: m2.user_id, name: m2.display_name || m2.user_id,
            role: m2.member_role || m2.role_code || 'member',
          }))
        } catch {}
        if (cs.owner_user_id && !teamMembers.find(tm => tm.userId === cs.owner_user_id)) {
          try {
            const { rows: ownerRows } = await client.query(
              'SELECT display_name, role_code FROM tenant_app.tenant_users WHERE user_id=$1 AND tenant_id=$2', [cs.owner_user_id, cs.tenant_id])
            if (ownerRows.length) teamMembers.unshift({ userId: cs.owner_user_id, name: ownerRows[0].display_name, role: 'owner' })
          } catch {}
        }

        // 8. Key dates
        const keyDates = [{ label: '案件创建', date: cs.created_at?.toISOString?.()?.substring(0,10), status: 'past' }]

        const recoveryRate = principalAmount > 0 ? (parseFloat(cs2.recovered_amount) / principalAmount * 100) : 0

        return ok(res, {
          principalAmount,
          frozenAmount: parseFloat(cs2.frozen_amount) || 0,
          recoveredAmount: parseFloat(cs2.recovered_amount) || 0,
          frozenCount: parseInt(cs2.frozen_count) || 0,
          recoveredCount: parseInt(cs2.recovered_count) || 0,
          respondentsCount: subjects.length,
          assetClueCount: parseInt(cs2.total_clues) || 0,
          pendingTaskCount,
          evidenceCount,
          recoveryRate: Math.round(recoveryRate * 10) / 10,
          caseDays: Math.floor((Date.now() - new Date(cs.created_at).getTime()) / 86400000),
          subjects,
          recentEvents,
          teamMembers,
          keyDates,
        })
      } catch (err) {
        console.error('[overview] error:', err.message)
        res.writeHead(500, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ code: 'ERROR', message: err.message }))
      } finally { client.release() }
    }

    // ─── Route: /api/tenant/cases/:caseId/timeline ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/timeline$/)) && method === 'GET') {
      const caseId = m[1]
      const events = timelineStore[caseId] || getDefaultTimeline(caseId)
      const type = qs.get('type')
      const filtered = type ? events.filter(e => e.type === type) : events
      return ok(res, filtered)
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/timeline\/([^/]+)$/)) && method === 'GET') {
      const [, caseId, eventId] = m
      const ev = (timelineStore[caseId] || []).find(e => e.eventId === eventId)
      return ev ? ok(res, { ...ev, requestId: null, resultCode: 'OK' }) : notFound(res)
    }

    // ─── Route: /api/tenant/cases/:caseId/tasks ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/tasks$/))) {
      const caseId = m[1]
      if (method === 'GET') {
        const tasks = taskStore[caseId] || []
        const status = qs.get('status')
        return ok(res, status ? tasks.filter(t => t.status === status) : tasks)
      }
      if (method === 'POST') {
        const body = await readBody(req)
        const task = {
          taskId: genId('TASK'), caseId, title: body.title || '新任务',
          taskType: body.taskType || 'FOLLOW_UP', status: 'OPEN',
          priority: body.priority || 'MEDIUM',
          assigneeId: body.assigneeId || 'admin', assigneeName: '管理员',
          dueAt: body.dueAt || null,
          relatedType: body.relatedType || null, relatedId: body.relatedId || null,
          createdBy: 'admin', createdAt: now(), updatedAt: now()
        };
        (taskStore[caseId] = taskStore[caseId] || []).push(task)
        addTimeline(caseId, 'TASK_CREATED', `创建任务: ${task.title}`, 'TASK', task.taskId)
        return ok(res, task)
      }
    }
    // ─── Route: /api/tenant/cases/:caseId/tasks/:taskId ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/tasks\/([^/]+)$/)) && method === 'PATCH') {
      const [, caseId, taskId] = m
      const body = await readBody(req)
      const task = (taskStore[caseId] || []).find(t => t.taskId === taskId)
      if (!task) return notFound(res, 'Task not found')
      if (body.status) task.status = body.status
      if (body.assigneeId) task.assigneeId = body.assigneeId
      if (body.dueAt) task.dueAt = body.dueAt
      task.updatedAt = now()
      addTimeline(caseId, 'TASK_UPDATED', `任务更新: ${task.title} → ${task.status}`, 'TASK', taskId)
      return ok(res, task)
    }

    // ─── Route: /api/tenant/cases/:caseId/alerts ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/alerts$/)) && method === 'GET') {
      return ok(res, alertStore[m[1]] || [])
    }

    // ─── Route: /api/tenant/cases/:caseId/funds/summary ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/funds\/summary$/)) && method === 'GET') {
      const caseId = m[1]
      const txs = fundTxStore[caseId] || []
      const allocs = fundAllocStore[caseId] || []
      return ok(res, {
        caseId,
        totalReceived: txs.filter(t => t.type === 'RECEIVED').reduce((s, t) => s + t.amount, 0),
        totalAllocated: allocs.reduce((s, a) => s + a.amount, 0),
        totalPending: txs.filter(t => t.status === 'PENDING').reduce((s, t) => s + t.amount, 0),
        totalReturned: txs.filter(t => t.type === 'RETURNED').reduce((s, t) => s + t.amount, 0),
        currency: 'CNY',
        lastTransactionAt: txs.length ? txs[txs.length - 1].occurredAt : null,
        lastAllocationAt: allocs.length ? allocs[allocs.length - 1].createdAt : null,
      })
    }
    // ─── Route: /api/tenant/cases/:caseId/fund-transactions ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/fund-transactions$/))) {
      const caseId = m[1]
      if (method === 'GET') return ok(res, fundTxStore[caseId] || [])
      if (method === 'POST') {
        const body = await readBody(req)
        const tx = {
          transactionId: genId('FUND'), caseId, type: body.type || 'RECEIVED',
          status: body.status || 'COMPLETED', amount: Number(body.amount) || 0,
          currency: body.currency || 'CNY', payerName: body.payerName || null,
          referenceNo: body.referenceNo || null, occurredAt: body.occurredAt || now(),
          note: body.note || null, createdBy: 'admin', createdAt: now()
        };
        (fundTxStore[caseId] = fundTxStore[caseId] || []).push(tx)
        addTimeline(caseId, 'FUND_RECEIVED', `案款到账: ¥${tx.amount}`, 'FUND', tx.transactionId)
        return ok(res, tx)
      }
    }
    // ─── Route: /api/tenant/cases/:caseId/fund-allocations ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/fund-allocations$/))) {
      const caseId = m[1]
      if (method === 'GET') return ok(res, fundAllocStore[caseId] || [])
      if (method === 'POST') {
        const body = await readBody(req)
        const alloc = {
          allocationId: genId('ALLOC'), caseId, sourceTransactionId: body.sourceTransactionId || '',
          allocationType: body.allocationType || 'PRINCIPAL', amount: Number(body.amount) || 0,
          currency: body.currency || 'CNY', receiverType: body.receiverType || null,
          receiverName: body.receiverName || '', note: body.note || null,
          createdBy: 'admin', createdAt: now()
        };
        (fundAllocStore[caseId] = fundAllocStore[caseId] || []).push(alloc)
        addTimeline(caseId, 'FUND_ALLOCATED', `案款分配: ¥${alloc.amount} → ${alloc.receiverName}`, 'FUND', alloc.allocationId)
        return ok(res, alloc)
      }
    }

    // ─── Route: /api/tenant/cases/:caseId/claim-items ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/claim-items$/))) {
      const caseId = m[1]
      if (method === 'GET') return ok(res, (claimItemStore[caseId] || []).filter(ci => ci.enabled))
      if (method === 'POST') {
        const body = await readBody(req)
        const item = {
          id: genId('CI'), caseId, category: body.category || 'PRINCIPAL',
          label: body.label || '', amount: Number(body.amount) || 0,
          currency: body.currency || 'CNY', rateBasis: body.rateBasis || null,
          rateValue: body.rateValue != null ? Number(body.rateValue) : null,
          startDate: body.startDate || null, endDate: body.endDate || null,
          legalRef: body.legalRef || null, note: body.note || null,
          sortOrder: (claimItemStore[caseId] || []).length, enabled: true,
          createdBy: 'admin', createdAt: now(), updatedAt: now()
        };
        (claimItemStore[caseId] = claimItemStore[caseId] || []).push(item)
        return ok(res, item)
      }
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/claim-items\/([^/]+)$/))) {
      const [, caseId, itemId] = m
      if (method === 'PUT') {
        const body = await readBody(req)
        const list = claimItemStore[caseId] || []
        const idx = list.findIndex(ci => ci.id === itemId)
        if (idx < 0) return notFound(res, 'Claim item not found')
        Object.assign(list[idx], body, { updatedAt: now() })
        return ok(res, list[idx])
      }
      if (method === 'DELETE') {
        const list = claimItemStore[caseId] || []
        const idx = list.findIndex(ci => ci.id === itemId)
        if (idx >= 0) list[idx].enabled = false
        return ok(res, {})
      }
    }

    // ─── Route: /api/tenant/cases/:caseId/interest-rule-sets ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-rule-sets$/))) {
      const caseId = m[1]
      if (method === 'GET') return ok(res, (ruleSetStore[caseId] || []).filter(rs => rs.enabled))
      if (method === 'POST') {
        const body = await readBody(req)
        const rs = {
          id: genId('RS'), caseId, name: body.name || '默认规则',
          isDefault: body.isDefault ?? true, enabled: true,
          paymentOrderJson: body.paymentOrderJson || ['EXECUTION_FEE_ADVANCE','PRESERVATION_FEE','APPRAISAL_FEE','AUCTION_FEE','ANNOUNCEMENT_FEE','CASE_FEE','GENERAL_INTEREST_FIXED','GENERAL_INTEREST_FLOATING','OVERDUE_INTEREST','PRINCIPAL','OTHER_MONEY'],
          generalInterestPolicyJson: body.generalInterestPolicyJson || {},
          overdueInterestPolicyJson: body.overdueInterestPolicyJson || { type: 'EXEC_DELAY_2014', dailyRate: 0.000175 },
          roundingPolicyJson: body.roundingPolicyJson || { precision: 2, mode: 'HALF_UP' },
          pausePolicyJson: body.pausePolicyJson || {},
          displayLegalRefsJson: body.displayLegalRefsJson || [],
          note: body.note || null, createdBy: 'admin', createdAt: now(), updatedAt: now()
        };
        (ruleSetStore[caseId] = ruleSetStore[caseId] || []).push(rs)
        return ok(res, rs)
      }
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-rule-sets\/([^/]+)$/)) && method === 'PUT') {
      const [, caseId, rsId] = m
      const body = await readBody(req)
      const list = ruleSetStore[caseId] || []
      const rs = list.find(r => r.id === rsId)
      if (!rs) return notFound(res, 'Rule set not found')
      Object.assign(rs, body, { updatedAt: now() })
      return ok(res, rs)
    }

    // ─── Route: /api/tenant/cases/:caseId/interest-events ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-events$/))) {
      const caseId = m[1]
      if (method === 'GET') return ok(res, (interestEventStore[caseId] || []).filter(e => e.enabled))
      if (method === 'POST') {
        const body = await readBody(req)
        const ev = {
          id: genId('IE'), caseId, eventType: body.eventType || 'TITLE_EFFECTIVE',
          eventDate: body.eventDate || now().substring(0, 10),
          amount: body.amount != null ? Number(body.amount) : null,
          description: body.description || null, enabled: true,
          sortOrder: (interestEventStore[caseId] || []).length,
          createdBy: 'admin', createdAt: now(), updatedAt: now()
        };
        (interestEventStore[caseId] = interestEventStore[caseId] || []).push(ev)
        return ok(res, ev)
      }
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-events\/([^/]+)$/))) {
      const [, caseId, evId] = m
      if (method === 'PUT') {
        const body = await readBody(req)
        const list = interestEventStore[caseId] || []
        const ev = list.find(e => e.id === evId)
        if (!ev) return notFound(res, 'Interest event not found')
        Object.assign(ev, body, { updatedAt: now() })
        return ok(res, ev)
      }
      if (method === 'DELETE') {
        const list = interestEventStore[caseId] || []
        const ev = list.find(e => e.id === evId)
        if (ev) ev.enabled = false
        return ok(res, {})
      }
    }

    // ─── Route: /api/tenant/cases/:caseId/payment-applications ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/payment-applications$/))) {
      const caseId = m[1]
      if (method === 'GET') return ok(res, (paymentAppStore[caseId] || []).filter(pa => pa.enabled))
      if (method === 'POST') {
        const body = await readBody(req)
        const pa = {
          id: genId('PA'), caseId, sourceTxnId: body.sourceTxnId || null,
          effectiveDate: body.effectiveDate || now().substring(0, 10),
          totalAmount: Number(body.totalAmount) || 0,
          appliedJson: body.appliedJson || [], status: 'APPLIED',
          note: body.note || null, enabled: true,
          createdBy: 'admin', createdAt: now(), updatedAt: now()
        };
        (paymentAppStore[caseId] = paymentAppStore[caseId] || []).push(pa)
        return ok(res, pa)
      }
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/payment-applications\/([^/]+)\/revoke$/)) && method === 'PATCH') {
      const [, caseId, paId] = m
      const list = paymentAppStore[caseId] || []
      const pa = list.find(p => p.id === paId)
      if (!pa) return notFound(res, 'Payment application not found')
      pa.status = 'REVOKED'; pa.updatedAt = now()
      return ok(res, pa)
    }

    // ─── Route: /api/tenant/cases/:caseId/interest-calc-runs ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-calc-runs$/))) {
      const caseId = m[1]
      if (method === 'GET') return ok(res, calcRunStore[caseId] || [])
      if (method === 'POST') {
        const body = await readBody(req)
        const calcDate = body.calcDate || now().substring(0, 10)
        const claims = (claimItemStore[caseId] || []).filter(ci => ci.enabled)
        const payments = (paymentAppStore[caseId] || []).filter(pa => pa.enabled && pa.status === 'APPLIED')
        let totalPrincipal = 0, totalInterest = 0, totalOverdue = 0, totalFees = 0, totalOtherMoney = 0, totalPaid = 0
        const lines = []
        const feeCats = new Set(['CASE_FEE','PRESERVATION_FEE','APPRAISAL_FEE','AUCTION_FEE','ANNOUNCEMENT_FEE','EXECUTION_FEE_ADVANCE'])
        for (const ci of claims) {
          const days = ci.startDate ? Math.max(0, Math.floor((new Date(calcDate) - new Date(ci.startDate)) / 86400000)) : 0
          let interest = 0
          if (ci.rateValue && days > 0) interest = Math.round(ci.amount * ci.rateValue / 365 * days * 100) / 100
          const paid = payments.reduce((s, pa) => s + (pa.appliedJson || []).filter(a => a.claimItemId === ci.id).reduce((ss, a) => ss + Number(a.appliedAmount || 0), 0), 0)
          if (ci.category === 'PRINCIPAL') totalPrincipal += ci.amount
          else if (ci.category.startsWith('GENERAL_INTEREST')) totalInterest += (interest || ci.amount)
          else if (ci.category === 'OVERDUE_INTEREST') totalOverdue += (interest || ci.amount)
          else if (ci.category === 'OTHER_MONEY') totalOtherMoney += ci.amount
          else if (feeCats.has(ci.category)) totalFees += ci.amount
          totalPaid += paid
          lines.push({
            id: genId('CL'), runId: '', claimItemId: ci.id, category: ci.category,
            label: ci.label, baseAmount: ci.amount, rateApplied: ci.rateValue,
            days, startDate: ci.startDate, endDate: calcDate,
            interestAmount: interest, paidAmount: paid,
            outstanding: ci.amount + interest - paid, sortOrder: ci.sortOrder
          })
        }
        // Add overdue interest line (迟延履行利息 per 最高院标准: 日万分之一点七五)
        if (totalPrincipal > 0) {
          const events = (interestEventStore[caseId] || []).filter(e => e.enabled)
          const dueEvent = events.find(e => e.eventType === 'DUE_DATE')
          if (dueEvent) {
            const overdueDays = Math.max(0, Math.floor((new Date(calcDate) - new Date(dueEvent.eventDate)) / 86400000))
            if (overdueDays > 0) {
              const overdueAmount = Math.round(totalPrincipal * 0.000175 * overdueDays * 100) / 100
              totalOverdue += overdueAmount
              lines.push({
                id: genId('CL'), runId: '', claimItemId: null, category: 'OVERDUE_INTEREST',
                label: '迟延履行期间加倍债务利息', baseAmount: totalPrincipal, rateApplied: 0.000175,
                days: overdueDays, startDate: dueEvent.eventDate, endDate: calcDate,
                interestAmount: overdueAmount, paidAmount: 0, outstanding: overdueAmount, sortOrder: 999
              })
            }
          }
        }
        const grandTotal = totalPrincipal + totalInterest + totalOverdue + totalFees + totalOtherMoney - totalPaid
        const run = {
          id: genId('CR'), caseId, ruleSetId: body.ruleSetId || null, calcDate,
          status: 'PREVIEW', totalPrincipal, totalInterest, totalOverdue, totalFees, totalOtherMoney,
          totalPaid, grandTotal, confirmedBy: null, confirmedAt: null,
          note: body.note || null, createdBy: 'admin', createdAt: now()
        }
        lines.forEach(l => l.runId = run.id);
        (calcRunStore[caseId] = calcRunStore[caseId] || []).push(run)
        calcRunLineStore[run.id] = lines
        return ok(res, run)
      }
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-calc-runs\/([^/]+)\/confirm$/)) && method === 'PATCH') {
      const [, caseId, runId] = m
      const list = calcRunStore[caseId] || []
      const run = list.find(r => r.id === runId)
      if (!run) return notFound(res, 'Calc run not found')
      run.status = 'CONFIRMED'; run.confirmedBy = 'admin'; run.confirmedAt = now()
      return ok(res, run)
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-calc-runs\/([^/]+)\/lines$/)) && method === 'GET') {
      const runId = m[2]
      return ok(res, calcRunLineStore[runId] || [])
    }

    // ─── Route: /api/platform/interest-rate-index ───
    if (url.match(/^\/api\/platform\/interest-rate-index/) && method === 'GET') {
      const urlObj = new URL(url, 'http://localhost')
      const code = urlObj.searchParams.get('indexCode')
      const filtered = code ? rateIndexStore.filter(r => r.indexCode === code) : rateIndexStore
      return ok(res, filtered)
    }

    // ─── Documents: handled by DB-backed routes in vite.config.ts ───
    // (removed from here — see vite.config.ts document CRUD handlers)

    // ─── Route: /api/tenant/cases/:caseId/audit-events ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/audit-events$/)) && method === 'GET') {
      const caseId = m[1]
      return ok(res, auditStore[caseId] || getDefaultAuditEvents(caseId))
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/audit-events\/([^/]+)$/)) && method === 'GET') {
      const [, caseId, auditId] = m
      const ev = (auditStore[caseId] || getDefaultAuditEvents(caseId)).find(a => a.auditId === auditId)
      return ev ? ok(res, { ...ev, detailJson: { action: ev.actionCode }, actorRoleCode: 'team_admin' }) : notFound(res)
    }

    // ─── Route: /api/tenant/cases/:caseId/milestones ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/milestones$/)) && method === 'POST') {
      const caseId = m[1]
      try {
        const body = await readBody(req)
        const milestoneId = genId('MS')
        addTimeline(caseId, 'MILESTONE', body.title || '里程碑', 'MILESTONE', milestoneId)
        // Also write to DB timeline
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        const { rows: caseRows } = await c.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [caseId])
        const tenantId = caseRows[0]?.tenant_id || 'unknown'
        await c.query(
          `INSERT INTO tenant_app.case_timeline (id, tenant_id, case_id, type, title, summary, source_type, source_id, operator_id, occurred_at)
           VALUES ($1, $2, $3, 'MILESTONE', $4, $5, 'MILESTONE', $6, 'admin', NOW())`,
          [genId('TL'), tenantId, caseId, body.title || '里程碑', body.content || '', milestoneId]
        )
        c.release(); p.end()
        return ok(res, { milestoneId, title: body.title, category: body.category })
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // archive-readiness: handled by DB-backed route below
    // archive/finalize: handled by DB-backed route below

    // retrospective: handled by DB-backed route below

    // ─── Route: /api/tenant/cases/:caseId/collaboration-notes ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/collaboration-notes$/))) {
      const caseId = m[1]
      if (method === 'GET') return ok(res, noteStore[caseId] || [])
      if (method === 'POST') {
        const body = await readBody(req)
        const note = {
          noteId: genId('NOTE'), caseId, noteType: body.noteType || 'INTERNAL',
          content: body.content || '', nextAction: body.nextAction || null,
          nextActionDueAt: body.nextActionDueAt || null,
          createdBy: 'admin', createdAt: now()
        };
        (noteStore[caseId] = noteStore[caseId] || []).push(note)
        addTimeline(caseId, 'NOTE_CREATED', `协作备注: ${note.content.substring(0, 30)}`, 'NOTE', note.noteId)
        return ok(res, note)
      }
    }

    // ─── Route: /api/tenant/cases/:caseId/court-contacts ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/court-contacts$/))) {
      const caseId = m[1]
      if (method === 'GET') return ok(res, contactStore[caseId] || [])
      if (method === 'POST') {
        const body = await readBody(req)
        const contact = {
          contactId: genId('CONTACT'), caseId, courtName: body.courtName || '',
          judgeName: body.judgeName || '', contactMethod: body.contactMethod || 'PHONE',
          summary: body.summary || '', contactedAt: body.contactedAt || now(),
          createdBy: 'admin', createdAt: now()
        };
        (contactStore[caseId] = contactStore[caseId] || []).push(contact)
        addTimeline(caseId, 'COURT_CONTACT', `对接法院: ${contact.courtName}`, 'CONTACT', contact.contactId)
        return ok(res, contact)
      }
    }

    // ─── Route: /api/tenant/cases/:caseId/archive-readiness ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/archive-readiness$/)) && method === 'GET') {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        const { rows: caseRows } = await c.query(`SELECT id, stage_code, status, principal_amount, created_at, case_type, archive_status, archived_at FROM tenant_app.cases WHERE id=$1`, [caseId])
        const cs = caseRows[0] || {}
        const [clueR, trackR, collabR, retroR] = await Promise.all([
          c.query(`SELECT count(*) as cnt FROM tenant_app.asset_clues WHERE case_id=$1`, [caseId]),
          c.query(`SELECT count(*) as cnt FROM tenant_app.investigation_tracks WHERE case_id=$1`, [caseId]),
          c.query(`SELECT count(*) as cnt FROM tenant_app.case_collaborations WHERE case_id=$1`, [caseId]),
          c.query(`SELECT * FROM tenant_app.case_retrospectives WHERE case_id=$1`, [caseId]),
        ])
        const clueCount = parseInt(clueR.rows[0]?.cnt || '0')
        const trackCount = parseInt(trackR.rows[0]?.cnt || '0')
        const collabCount = parseInt(collabR.rows[0]?.cnt || '0')
        const principalAmount = parseFloat(cs.principal_amount || 0)
        const daysSinceCreated = cs.created_at ? Math.ceil((Date.now() - new Date(cs.created_at).getTime()) / 86400000) : 0
        const retRow = retroR.rows[0]
        const stageOk = ['EXEC_COMPLETED', 'CLOSED'].includes(cs.stage_code || '') || cs.process_stage === 'CLOSED'
        const retroOk = !!(retRow && retRow.outcome)
        const stageLabels = { INTAKE: '收案审批中', FILING: '收案审批中', PRE_FILING: '收案审批中', REVIEW: '收案审批中', IN_EXECUTION: '正在办理中', SETTLEMENT: '正在办理中', RESUMED_EXEC: '正在办理中', INVESTIGATE: '正在办理中', EXECUTE: '正在办理中', ENFORCE: '正在办理中', SETTLE: '正在办理中', PAUSED: '暂停办理', SUSPENDED: '暂停办理', HOLD: '暂停办理', WITHDRAWN: '解除委托', TERMINATED_MANDATE: '解除委托', CANCELLED_MANDATE: '解除委托', EXEC_COMPLETED: '结案归档', CLOSED: '结案归档', ARCHIVED: '结案归档', PRE_LIT_PREP: '诉前准备', PRE_EXEC_REVIEW: '执前审理', APPLY_EXEC: '申请执行', FIRST_EXEC: '首次执行', RESUME_EXEC: '恢复执行' }
        const checklist = [
          { code: 'CASE_STAGE', title: '案件阶段', passed: stageOk, message: stageOk ? '已达到归档阶段' : `当前: ${stageLabels[cs.stage_code] || cs.stage_code || '未知'}，需执行完毕或结案`, required: true },
          { code: 'CLUES_EXIST', title: '线索录入', passed: clueCount > 0, message: clueCount > 0 ? `${clueCount} 条线索` : '无线索记录', required: false },
          { code: 'RETRO_DONE', title: '复盘已填写', passed: retroOk, message: retroOk ? '已填写复盘' : '建议先完成复盘', required: false },
          { code: 'COLLAB_DONE', title: '协作跟进完结', passed: true, message: `${collabCount} 条协作记录`, required: false },
        ]
        let retro = null
        if (retRow) {
          retro = { id: retRow.id, rating: retRow.rating || 0, outcome: retRow.outcome || '', successTags: retRow.success_tags || [], improvementTags: retRow.improvement_tags || [], followupItems: retRow.followup_items || [], typicalIssues: retRow.typical_issues || '', archiveType: retRow.archive_type || 'NORMAL', archiveSummary: retRow.archive_summary || '', archiveNo: retRow.archive_no, retentionYears: retRow.retention_years || 10, archivedAt: retRow.archived_at?.toISOString() || null, archivedBy: retRow.archived_by || null }
        }
        c.release(); p.end()
        return ok(res, { caseId, canArchive: checklist.filter(x=>x.required).every(x=>x.passed), archiveStatus: (retRow?.archived_at || cs.archived_at) ? 'ARCHIVED' : (stageOk ? 'READY' : 'NOT_READY'), checklist, stats: { clueCount, trackCount, collabCount, totalAmount: principalAmount, recoveredAmount: 0, daysSinceCreated }, retro })
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/retrospective ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/retrospective$/))) {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'GET') {
          const { rows } = await c.query(`SELECT * FROM tenant_app.case_retrospectives WHERE case_id=$1`, [caseId])
          c.release(); p.end()
          if (rows.length) { const r = rows[0]; return ok(res, { id: r.id, caseId, rating: r.rating, outcome: r.outcome, successTags: r.success_tags, improvementTags: r.improvement_tags, followupItems: r.followup_items, typicalIssues: r.typical_issues }) }
          return ok(res, { caseId, outcome: null })
        }
        if (method === 'POST') {
          const body = await readBody(req)
          const { rows: existing } = await c.query(`SELECT id FROM tenant_app.case_retrospectives WHERE case_id=$1`, [caseId])
          if (existing.length) {
            await c.query(`UPDATE tenant_app.case_retrospectives SET rating=$2, outcome=$3, success_tags=$4, improvement_tags=$5, followup_items=$6, typical_issues=$7, updated_at=NOW() WHERE case_id=$1`,
              [caseId, body.rating||0, body.outcome||'', JSON.stringify(body.successTags||[]), JSON.stringify(body.improvementTags||[]), JSON.stringify(body.followupItems||[]), body.typicalIssues||''])
          } else {
            const { rows: caseRows } = await c.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [caseId])
            const tenantId = caseRows[0]?.tenant_id || 'unknown'
            await c.query(`INSERT INTO tenant_app.case_retrospectives (id, tenant_id, case_id, rating, outcome, success_tags, improvement_tags, followup_items, typical_issues) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
              ['RET-'+genId('R'), tenantId, caseId, body.rating||0, body.outcome||'', JSON.stringify(body.successTags||[]), JSON.stringify(body.improvementTags||[]), JSON.stringify(body.followupItems||[]), body.typicalIssues||''])
          }
          c.release(); p.end()
          return ok(res, { caseId, saved: true })
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/extract-playbook ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/extract-playbook$/)) && method === 'GET') {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        const { rows: caseRows } = await c.query(`SELECT * FROM tenant_app.cases WHERE id=$1`, [caseId])
        const cs = caseRows[0] || {}
        const { rows: tracks } = await c.query(`SELECT type, title, result, occurred_at FROM tenant_app.investigation_tracks WHERE case_id=$1 ORDER BY occurred_at`, [caseId])
        const steps = tracks.map((t, i) => ({ order: i+1, day: 'D'+(i+1), action: t.type||'调查', detail: t.title+(t.result?': '+t.result:''), clueType: '' }))
        const { rows: clues } = await c.query(`SELECT clue_type, count(*) as cnt FROM tenant_app.asset_clues WHERE case_id=$1 GROUP BY clue_type ORDER BY cnt DESC`, [caseId])
        const clueChecklist = clues.map(cl => ({ type: cl.clue_type, label: cl.clue_type, priority: parseInt(cl.cnt)>1?'HIGH':'MEDIUM' }))
        const { rows: collabs } = await c.query(`SELECT category, contact_name, title, created_at FROM tenant_app.case_collaborations WHERE case_id=$1 ORDER BY created_at`, [caseId])
        const collabNodes = collabs.map(co => ({ timing: co.created_at?.toISOString()?.substring(0,10)||'', target: co.contact_name||'', action: co.title||'', category: co.category||'' }))
        const { rows: retroRows } = await c.query(`SELECT * FROM tenant_app.case_retrospectives WHERE case_id=$1`, [caseId])
        const retro = retroRows[0]; const warnings = []
        if (retro?.improvement_tags) { for (const tag of retro.improvement_tags) warnings.push({level:'MEDIUM',text:tag}) }
        if (retro?.typical_issues) warnings.push({level:'HIGH',text:retro.typical_issues})
        const days = cs.created_at ? Math.ceil((Date.now()-new Date(cs.created_at).getTime())/86400000) : 0
        c.release(); p.end()
        return ok(res, { title: (cs.case_title||'案件')+' 打法', description: `从案件 ${cs.case_no||caseId} 沉淀`, caseType: cs.case_type||'', tags: [], investigationSteps: steps, clueChecklist, collaborationNodes: collabNodes, riskWarnings: warnings, sourceCaseIds: [caseId], avgRecoveryRate: retro?.rating?retro.rating*20:0, avgDurationDays: days })
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/playbooks ───
    if (url === '/api/tenant/playbooks' || url.startsWith('/api/tenant/playbooks?')) {
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'GET') {
          const { rows } = await c.query(`SELECT * FROM tenant_app.case_playbooks ORDER BY updated_at DESC`)
          const items = rows.map(r => ({ id: r.id, title: r.title, description: r.description, caseType: r.case_type, tags: r.tags||[], applicableRange: r.applicable_range, status: r.status, avgRecoveryRate: parseFloat(r.avg_recovery_rate||0), avgDurationDays: r.avg_duration_days, usageCount: r.usage_count, sourceCaseIds: r.source_case_ids||[], stepsCount: (r.investigation_steps||[]).length, cluesCount: (r.clue_checklist||[]).length, collabCount: (r.collaboration_nodes||[]).length, warningsCount: (r.risk_warnings||[]).length, createdBy: r.created_by, createdAt: r.created_at?.toISOString(), updatedAt: r.updated_at?.toISOString() }))
          c.release(); p.end()
          return ok(res, items)
        }
        if (method === 'POST') {
          const body = await readBody(req)
          let tenantId = 'unknown'
          if (body.sourceCaseIds?.length) { const { rows } = await c.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [body.sourceCaseIds[0]]); tenantId = rows[0]?.tenant_id || 'unknown' }
          const id = 'PB-' + genId('PB')
          await c.query(`INSERT INTO tenant_app.case_playbooks (id,tenant_id,title,description,case_type,tags,applicable_range,investigation_steps,clue_checklist,collaboration_nodes,document_checklist,risk_warnings,timeline_milestones,source_case_ids,avg_recovery_rate,avg_duration_days,status,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
            [id, tenantId, body.title, body.description||'', body.caseType||'', JSON.stringify(body.tags||[]), body.applicableRange||'', JSON.stringify(body.investigationSteps||[]), JSON.stringify(body.clueChecklist||[]), JSON.stringify(body.collaborationNodes||[]), JSON.stringify(body.documentChecklist||[]), JSON.stringify(body.riskWarnings||[]), JSON.stringify(body.timelineMilestones||[]), JSON.stringify(body.sourceCaseIds||[]), body.avgRecoveryRate||0, body.avgDurationDays||0, body.status||'PUBLISHED', 'admin'])
          c.release(); p.end()
          return ok(res, { id })
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/playbooks/:id ───
    if ((m = url.match(/^\/api\/tenant\/playbooks\/([^/]+)$/))) {
      const pbId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'GET') {
          const { rows } = await c.query(`SELECT * FROM tenant_app.case_playbooks WHERE id=$1`, [pbId])
          c.release(); p.end()
          if (!rows.length) return notFound(res)
          const r = rows[0]
          return ok(res, { id: r.id, title: r.title, description: r.description, caseType: r.case_type, tags: r.tags||[], applicableRange: r.applicable_range, status: r.status, investigationSteps: r.investigation_steps||[], clueChecklist: r.clue_checklist||[], collaborationNodes: r.collaboration_nodes||[], documentChecklist: r.document_checklist||[], riskWarnings: r.risk_warnings||[], timelineMilestones: r.timeline_milestones||[], sourceCaseIds: r.source_case_ids||[], avgRecoveryRate: parseFloat(r.avg_recovery_rate||0), avgDurationDays: r.avg_duration_days, usageCount: r.usage_count, createdBy: r.created_by, createdAt: r.created_at?.toISOString(), updatedAt: r.updated_at?.toISOString() })
        }
        if (method === 'PUT') {
          const body = await readBody(req)
          await c.query(`UPDATE tenant_app.case_playbooks SET title=$2,description=$3,case_type=$4,tags=$5,applicable_range=$6,investigation_steps=$7,clue_checklist=$8,collaboration_nodes=$9,document_checklist=$10,risk_warnings=$11,status=$12,updated_at=NOW() WHERE id=$1`,
            [pbId, body.title, body.description||'', body.caseType||'', JSON.stringify(body.tags||[]), body.applicableRange||'', JSON.stringify(body.investigationSteps||[]), JSON.stringify(body.clueChecklist||[]), JSON.stringify(body.collaborationNodes||[]), JSON.stringify(body.documentChecklist||[]), JSON.stringify(body.riskWarnings||[]), body.status||'PUBLISHED'])
          c.release(); p.end()
          return ok(res, { id: pbId })
        }
        if (method === 'DELETE') {
          await c.query(`DELETE FROM tenant_app.case_playbooks WHERE id=$1`, [pbId])
          c.release(); p.end()
          return ok(res, {})
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/funds/summary ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/funds\/summary$/)) && method === 'GET') {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        const { rows: caseRows } = await c.query(`SELECT principal_amount FROM tenant_app.cases WHERE id=$1`, [caseId])
        const principalAmount = parseFloat(caseRows[0]?.principal_amount || 0)
        const { rows: txRows } = await c.query(`SELECT COALESCE(SUM(CASE WHEN type!='refund' AND status='CONFIRMED' THEN amount END),0) as recv, COALESCE(SUM(CASE WHEN status='PENDING' THEN amount END),0) as pend, COALESCE(SUM(CASE WHEN type='refund' AND status='CONFIRMED' THEN amount END),0) as refund FROM tenant_app.fund_transactions WHERE case_id=$1`, [caseId])
        const { rows: allocRows } = await c.query(`SELECT COALESCE(SUM(amount),0) as alloc FROM tenant_app.fund_allocations WHERE case_id=$1`, [caseId])
        const recv = parseFloat(txRows[0]?.recv||0), pend = parseFloat(txRows[0]?.pend||0), refund = parseFloat(txRows[0]?.refund||0), alloc = parseFloat(allocRows[0]?.alloc||0)
        const rate = principalAmount > 0 ? Math.round(Math.min(recv/principalAmount*100,100)*10)/10 : 0
        c.release(); p.end()
        return ok(res, { caseId, totalReceived: recv, totalAllocated: alloc, totalPending: pend, totalReturned: refund, currency:'CNY', principalAmount, recoveryRate: rate })
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/fund-transactions ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/fund-transactions$/))) {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'GET') {
          const { rows } = await c.query(`SELECT * FROM tenant_app.fund_transactions WHERE case_id=$1 ORDER BY occurred_at DESC`, [caseId])
          c.release(); p.end()
          return ok(res, rows.map(r => ({ transactionId: r.id, caseId: r.case_id, type: r.type, status: r.status, amount: parseFloat(r.amount), currency: r.currency, payerName: r.payer_name, referenceNo: r.reference_no, occurredAt: r.occurred_at?.toISOString(), note: r.note, createdBy: r.created_by, createdAt: r.created_at?.toISOString() })))
        }
        if (method === 'POST') {
          const body = await readBody(req)
          const { rows: caseRows } = await c.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [caseId])
          const tenantId = caseRows[0]?.tenant_id || 'unknown'
          const id = 'FT-' + genId('FT')
          await c.query(`INSERT INTO tenant_app.fund_transactions (id,tenant_id,case_id,type,status,amount,currency,payer_name,reference_no,note,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
            [id, tenantId, caseId, body.type||'court_transfer', body.status||'PENDING', body.amount||0, body.currency||'CNY', body.payerName||null, body.referenceNo||null, body.note||null, 'admin'])
          c.release(); p.end()
          return ok(res, { transactionId: id })
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/fund-allocations ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/fund-allocations$/))) {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'GET') {
          const { rows } = await c.query(`SELECT * FROM tenant_app.fund_allocations WHERE case_id=$1 ORDER BY created_at DESC`, [caseId])
          c.release(); p.end()
          return ok(res, rows.map(r => ({ allocationId: r.id, caseId: r.case_id, sourceTransactionId: r.source_transaction_id, allocationType: r.allocation_type, amount: parseFloat(r.amount), currency: r.currency, receiverType: r.receiver_type, receiverName: r.receiver_name, note: r.note, status: r.status, createdBy: r.created_by, createdAt: r.created_at?.toISOString() })))
        }
        if (method === 'POST') {
          const body = await readBody(req)
          const { rows: caseRows } = await c.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [caseId])
          const tenantId = caseRows[0]?.tenant_id || 'unknown'
          const id = 'FA-' + genId('FA')
          await c.query(`INSERT INTO tenant_app.fund_allocations (id,tenant_id,case_id,source_transaction_id,allocation_type,amount,currency,receiver_type,receiver_name,note,status,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
            [id, tenantId, caseId, body.sourceTransactionId||null, body.allocationType||'to_applicant', body.amount||0, body.currency||'CNY', body.receiverType||null, body.receiverName||'', body.note||null, 'PENDING', 'admin'])
          c.release(); p.end()
          return ok(res, { allocationId: id })
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/claim-items (SQL) ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/claim-items$/))) {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'GET') {
          const { rows } = await c.query(`SELECT * FROM tenant_app.case_claim_items WHERE case_id=$1 AND enabled=true ORDER BY sort_order`, [caseId])
          c.release(); p.end()
          return ok(res, rows.map(r => ({ id: r.id, caseId: r.case_id, category: r.category, label: r.label, amount: parseFloat(r.amount), currency: r.currency, rateBasis: r.rate_basis, rateValue: r.rate_value ? parseFloat(r.rate_value) : null, startDate: r.start_date, endDate: r.end_date, legalRef: r.legal_ref, note: r.note, sortOrder: r.sort_order, enabled: r.enabled, createdBy: r.created_by, createdAt: r.created_at?.toISOString(), updatedAt: r.updated_at?.toISOString() })))
        }
        if (method === 'POST') {
          const body = await readBody(req)
          const { rows: caseRows } = await c.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [caseId])
          const tenantId = caseRows[0]?.tenant_id || 'unknown'
          const id = 'CI-' + genId('CI')
          await c.query(`INSERT INTO tenant_app.case_claim_items (id,tenant_id,case_id,category,label,amount,currency,rate_basis,rate_value,start_date,end_date,legal_ref,note,sort_order,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
            [id, tenantId, caseId, body.category||'PRINCIPAL', body.label||'', body.amount||0, body.currency||'CNY', body.rateBasis||null, body.rateValue||null, body.startDate||null, body.endDate||null, body.legalRef||null, body.note||null, body.sortOrder||0, 'admin'])
          c.release(); p.end()
          return ok(res, { id })
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/claim-items\/([^/]+)$/))) {
      const [, caseId, itemId] = m
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'PUT') {
          const body = await readBody(req)
          const sets = []; const vals = [itemId]; let i = 2
          for (const [k, col] of [['category','category'],['label','label'],['amount','amount'],['rateBasis','rate_basis'],['rateValue','rate_value'],['startDate','start_date'],['endDate','end_date'],['legalRef','legal_ref'],['note','note']]) {
            if (body[k] !== undefined) { sets.push(`${col}=$${i++}`); vals.push(body[k]) }
          }
          sets.push('updated_at=NOW()')
          if (sets.length > 1) await c.query(`UPDATE tenant_app.case_claim_items SET ${sets.join(',')} WHERE id=$1`, vals)
          c.release(); p.end()
          return ok(res, { id: itemId })
        }
        if (method === 'DELETE') {
          await c.query(`UPDATE tenant_app.case_claim_items SET enabled=false, updated_at=NOW() WHERE id=$1`, [itemId])
          c.release(); p.end()
          return ok(res, {})
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/interest-rule-sets (SQL) ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-rule-sets$/))) {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'GET') {
          const { rows } = await c.query(`SELECT * FROM tenant_app.case_interest_rule_sets WHERE case_id=$1 AND enabled=true ORDER BY is_default DESC, created_at`, [caseId])
          c.release(); p.end()
          return ok(res, rows.map(r => ({ id: r.id, caseId: r.case_id, name: r.name, isDefault: r.is_default, enabled: r.enabled, paymentOrderJson: r.payment_order_json, generalInterestPolicyJson: r.general_interest_policy_json, overdueInterestPolicyJson: r.overdue_interest_policy_json, roundingPolicyJson: r.rounding_policy_json, pausePolicyJson: r.pause_policy_json, displayLegalRefsJson: r.display_legal_refs_json, note: r.note, createdBy: r.created_by, createdAt: r.created_at?.toISOString(), updatedAt: r.updated_at?.toISOString() })))
        }
        if (method === 'POST') {
          const body = await readBody(req)
          const { rows: caseRows } = await c.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [caseId])
          const tenantId = caseRows[0]?.tenant_id || 'unknown'
          const id = 'RS-' + genId('RS')
          await c.query(`INSERT INTO tenant_app.case_interest_rule_sets (id,tenant_id,case_id,name,is_default,payment_order_json,general_interest_policy_json,overdue_interest_policy_json,rounding_policy_json,pause_policy_json,display_legal_refs_json,note,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
            [id, tenantId, caseId, body.name||'默认规则', body.isDefault??true, JSON.stringify(body.paymentOrderJson||[]), JSON.stringify(body.generalInterestPolicyJson||{}), JSON.stringify(body.overdueInterestPolicyJson||{}), JSON.stringify(body.roundingPolicyJson||{}), JSON.stringify(body.pausePolicyJson||{}), JSON.stringify(body.displayLegalRefsJson||[]), body.note||null, 'admin'])
          c.release(); p.end()
          return ok(res, { id })
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-rule-sets\/([^/]+)$/)) && method === 'PUT') {
      const [, caseId, rsId] = m
      try {
        const body = await readBody(req)
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        const sets = []; const vals = [rsId]; let i = 2
        for (const [k, col, json] of [['name','name',false],['isDefault','is_default',false],['paymentOrderJson','payment_order_json',true],['generalInterestPolicyJson','general_interest_policy_json',true],['overdueInterestPolicyJson','overdue_interest_policy_json',true],['roundingPolicyJson','rounding_policy_json',true],['pausePolicyJson','pause_policy_json',true],['displayLegalRefsJson','display_legal_refs_json',true],['note','note',false]]) {
          if (body[k] !== undefined) { sets.push(`${col}=$${i++}`); vals.push(json ? JSON.stringify(body[k]) : body[k]) }
        }
        sets.push('updated_at=NOW()')
        if (sets.length > 1) await c.query(`UPDATE tenant_app.case_interest_rule_sets SET ${sets.join(',')} WHERE id=$1`, vals)
        c.release(); p.end()
        return ok(res, { id: rsId })
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/interest-events (SQL) ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-events$/))) {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'GET') {
          const { rows } = await c.query(`SELECT * FROM tenant_app.case_interest_events WHERE case_id=$1 AND enabled=true ORDER BY event_date, sort_order`, [caseId])
          c.release(); p.end()
          return ok(res, rows.map(r => ({ id: r.id, caseId: r.case_id, eventType: r.event_type, eventDate: r.event_date, amount: r.amount ? parseFloat(r.amount) : null, description: r.description, enabled: r.enabled, sortOrder: r.sort_order, createdBy: r.created_by, createdAt: r.created_at?.toISOString() })))
        }
        if (method === 'POST') {
          const body = await readBody(req)
          const { rows: caseRows } = await c.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [caseId])
          const tenantId = caseRows[0]?.tenant_id || 'unknown'
          const id = 'IE-' + genId('IE')
          await c.query(`INSERT INTO tenant_app.case_interest_events (id,tenant_id,case_id,event_type,event_date,amount,description,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [id, tenantId, caseId, body.eventType||'TITLE_EFFECTIVE', body.eventDate, body.amount||null, body.description||null, 'admin'])
          c.release(); p.end()
          return ok(res, { id })
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-events\/([^/]+)$/))) {
      const [, caseId, evId] = m
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'PUT') {
          const body = await readBody(req)
          const sets = []; const vals = [evId]; let i = 2
          for (const [k, col] of [['eventType','event_type'],['eventDate','event_date'],['amount','amount'],['description','description']]) {
            if (body[k] !== undefined) { sets.push(`${col}=$${i++}`); vals.push(body[k]) }
          }
          sets.push('updated_at=NOW()')
          if (sets.length > 1) await c.query(`UPDATE tenant_app.case_interest_events SET ${sets.join(',')} WHERE id=$1`, vals)
          c.release(); p.end()
          return ok(res, { id: evId })
        }
        if (method === 'DELETE') {
          await c.query(`UPDATE tenant_app.case_interest_events SET enabled=false, updated_at=NOW() WHERE id=$1`, [evId])
          c.release(); p.end()
          return ok(res, {})
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/payment-applications (SQL) ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/payment-applications$/))) {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'GET') {
          const { rows } = await c.query(`SELECT * FROM tenant_app.case_payment_applications WHERE case_id=$1 AND enabled=true ORDER BY effective_date DESC`, [caseId])
          c.release(); p.end()
          return ok(res, rows.map(r => ({ id: r.id, caseId: r.case_id, sourceTxnId: r.source_txn_id, effectiveDate: r.effective_date, totalAmount: parseFloat(r.total_amount), appliedJson: r.applied_json, status: r.status, note: r.note, enabled: r.enabled, createdBy: r.created_by, createdAt: r.created_at?.toISOString() })))
        }
        if (method === 'POST') {
          const body = await readBody(req)
          const { rows: caseRows } = await c.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [caseId])
          const tenantId = caseRows[0]?.tenant_id || 'unknown'
          const id = 'PA-' + genId('PA')
          await c.query(`INSERT INTO tenant_app.case_payment_applications (id,tenant_id,case_id,source_txn_id,effective_date,total_amount,applied_json,status,note,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,'APPLIED',$8,$9)`,
            [id, tenantId, caseId, body.sourceTxnId||null, body.effectiveDate, body.totalAmount||0, JSON.stringify(body.appliedJson||[]), body.note||null, 'admin'])
          c.release(); p.end()
          return ok(res, { id })
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/payment-applications\/([^/]+)\/revoke$/)) && method === 'PATCH') {
      const [, caseId, paId] = m
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        await c.query(`UPDATE tenant_app.case_payment_applications SET status='REVOKED', updated_at=NOW() WHERE id=$1`, [paId])
        c.release(); p.end()
        return ok(res, { id: paId })
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/interest-calc-runs (SQL) ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-calc-runs$/))) {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        if (method === 'GET') {
          const { rows } = await c.query(`SELECT * FROM tenant_app.case_interest_calc_runs WHERE case_id=$1 ORDER BY created_at DESC`, [caseId])
          c.release(); p.end()
          return ok(res, rows.map(r => ({ id: r.id, caseId: r.case_id, ruleSetId: r.rule_set_id, calcDate: r.calc_date, status: r.status, totalPrincipal: parseFloat(r.total_principal), totalInterest: parseFloat(r.total_interest), totalOverdue: parseFloat(r.total_overdue), totalFees: parseFloat(r.total_fees), totalPaid: parseFloat(r.total_paid), grandTotal: parseFloat(r.grand_total), confirmedBy: r.confirmed_by, confirmedAt: r.confirmed_at?.toISOString(), note: r.note, createdBy: r.created_by, createdAt: r.created_at?.toISOString() })))
        }
        if (method === 'POST') {
          const body = await readBody(req)
          const { rows: caseRows } = await c.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [caseId])
          const tenantId = caseRows[0]?.tenant_id || 'unknown'
          const calcDate = body.calcDate || new Date().toISOString().substring(0, 10)
          // Fetch claim items
          const { rows: claims } = await c.query(`SELECT * FROM tenant_app.case_claim_items WHERE case_id=$1 AND enabled=true ORDER BY sort_order`, [caseId])
          // Fetch payment applications
          const { rows: payments } = await c.query(`SELECT * FROM tenant_app.case_payment_applications WHERE case_id=$1 AND enabled=true AND status='APPLIED'`, [caseId])
          // Fetch events
          const { rows: events } = await c.query(`SELECT * FROM tenant_app.case_interest_events WHERE case_id=$1 AND enabled=true ORDER BY event_date`, [caseId])
          let totalPrincipal = 0, totalInterest = 0, totalOverdue = 0, totalFees = 0, totalOtherMoney = 0, totalPaid = 0
          const feeCats = new Set(['CASE_FEE','PRESERVATION_FEE','APPRAISAL_FEE','AUCTION_FEE','ANNOUNCEMENT_FEE','EXECUTION_FEE_ADVANCE'])
          const lines = []
          for (const ci of claims) {
            const amt = parseFloat(ci.amount)
            const days = ci.start_date ? Math.max(0, Math.floor((new Date(calcDate) - new Date(ci.start_date)) / 86400000)) : 0
            let interest = 0
            const rv = ci.rate_value ? parseFloat(ci.rate_value) : 0
            if (rv && days > 0) interest = Math.round(amt * rv / 365 * days * 100) / 100
            const paid = payments.reduce((s, pa) => s + ((pa.applied_json || []).filter(a => a.claimItemId === ci.id).reduce((ss, a) => ss + Number(a.appliedAmount || 0), 0)), 0)
            if (ci.category === 'PRINCIPAL') totalPrincipal += amt
            else if (ci.category.startsWith('GENERAL_INTEREST')) totalInterest += (interest || amt)
            else if (ci.category === 'OVERDUE_INTEREST') totalOverdue += (interest || amt)
            else if (ci.category === 'OTHER_MONEY') totalOtherMoney += amt
            else if (feeCats.has(ci.category)) totalFees += amt
            totalPaid += paid
            lines.push({ claimItemId: ci.id, category: ci.category, label: ci.label, baseAmount: amt, rateApplied: rv || null, days, startDate: ci.start_date, endDate: calcDate, interestAmount: interest, paidAmount: paid, outstanding: amt + interest - paid, sortOrder: ci.sort_order })
          }
          // Overdue interest calc (日万分之一点七五)
          if (totalPrincipal > 0) {
            const dueEvent = events.find(e => e.event_type === 'DUE_DATE')
            if (dueEvent) {
              const overdueDays = Math.max(0, Math.floor((new Date(calcDate) - new Date(dueEvent.event_date)) / 86400000))
              if (overdueDays > 0) {
                const overdueAmt = Math.round(totalPrincipal * 0.000175 * overdueDays * 100) / 100
                totalOverdue += overdueAmt
                lines.push({ claimItemId: null, category: 'OVERDUE_INTEREST', label: '迟延履行期间加倍债务利息', baseAmount: totalPrincipal, rateApplied: 0.000175, days: overdueDays, startDate: dueEvent.event_date, endDate: calcDate, interestAmount: overdueAmt, paidAmount: 0, outstanding: overdueAmt, sortOrder: 999 })
              }
            }
          }
          const grandTotal = totalPrincipal + totalInterest + totalOverdue + totalFees + totalOtherMoney - totalPaid
          const runId = 'CR-' + genId('CR')
          await c.query(`INSERT INTO tenant_app.case_interest_calc_runs (id,tenant_id,case_id,rule_set_id,calc_date,status,total_principal,total_interest,total_overdue,total_fees,total_paid,grand_total,created_by) VALUES ($1,$2,$3,$4,$5,'PREVIEW',$6,$7,$8,$9,$10,$11,$12)`,
            [runId, tenantId, caseId, body.ruleSetId||null, calcDate, totalPrincipal, totalInterest, totalOverdue, totalFees, totalPaid, grandTotal, 'admin'])
          for (const line of lines) {
            const lineId = 'CL-' + genId('CL')
            await c.query(`INSERT INTO tenant_app.case_interest_calc_run_lines (id,tenant_id,run_id,claim_item_id,category,label,base_amount,rate_applied,days,start_date,end_date,interest_amount,paid_amount,outstanding,sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
              [lineId, tenantId, runId, line.claimItemId, line.category, line.label, line.baseAmount, line.rateApplied, line.days, line.startDate, line.endDate, line.interestAmount, line.paidAmount, line.outstanding, line.sortOrder])
          }
          c.release(); p.end()
          return ok(res, { id: runId, status: 'PREVIEW', totalPrincipal, totalInterest, totalOverdue, totalFees, totalOtherMoney, totalPaid, grandTotal })
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-calc-runs\/([^/]+)\/confirm$/)) && method === 'PATCH') {
      const [, caseId, runId] = m
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        await c.query(`UPDATE tenant_app.case_interest_calc_runs SET status='CONFIRMED', confirmed_by='admin', confirmed_at=NOW() WHERE id=$1`, [runId])
        c.release(); p.end()
        return ok(res, { id: runId, status: 'CONFIRMED' })
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/interest-calc-runs\/([^/]+)\/lines$/)) && method === 'GET') {
      const runId = m[2]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        await setTenantContext(c, req)
        const { rows } = await c.query(`SELECT * FROM tenant_app.case_interest_calc_run_lines WHERE run_id=$1 ORDER BY sort_order`, [runId])
        c.release(); p.end()
        return ok(res, rows.map(r => ({ id: r.id, runId: r.run_id, claimItemId: r.claim_item_id, category: r.category, label: r.label, baseAmount: parseFloat(r.base_amount), rateApplied: r.rate_applied ? parseFloat(r.rate_applied) : null, days: r.days, startDate: r.start_date, endDate: r.end_date, interestAmount: parseFloat(r.interest_amount), paidAmount: parseFloat(r.paid_amount), outstanding: parseFloat(r.outstanding), sortOrder: r.sort_order })))
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/platform/interest-rate-index (SQL) ───
    if (url.match(/^\/api\/platform\/interest-rate-index/) && method === 'GET') {
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const c = await p.connect()
        const urlObj = new URL(url, 'http://localhost')
        const code = urlObj.searchParams.get('indexCode')
        const q = code ? { text: `SELECT * FROM platform_app.interest_rate_index_entries WHERE index_code=$1 ORDER BY effective_date DESC`, values: [code] } : { text: `SELECT * FROM platform_app.interest_rate_index_entries ORDER BY effective_date DESC` }
        const { rows } = await c.query(q.text, q.values || [])
        c.release(); p.end()
        return ok(res, rows.map(r => ({ id: r.id, indexCode: r.index_code, effectiveDate: r.effective_date, rateValue: parseFloat(r.rate_value), sourceLabel: r.source_label })))
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/tasks ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/tasks$/))) {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const cc = await p.connect()
        await setTenantContext(cc, req)
        if (method === 'GET') {
          const { rows } = await cc.query(`SELECT * FROM tenant_app.case_tasks WHERE case_id=$1 ORDER BY CASE WHEN status='PENDING' THEN 0 WHEN status='IN_PROGRESS' THEN 1 ELSE 2 END, created_at DESC`, [caseId])
          cc.release(); p.end()
          return ok(res, rows.map(r => ({ taskId: r.id, caseId: r.case_id, title: r.title, taskType: r.task_type, status: r.status, priority: r.priority, assigneeId: r.assignee_id, assigneeName: r.assignee_name, dueAt: r.due_at?.toISOString(), completedAt: r.completed_at?.toISOString(), note: r.note, source: r.source, createdBy: r.created_by, createdAt: r.created_at?.toISOString(), updatedAt: r.updated_at?.toISOString() })))
        }
        if (method === 'POST') {
          const body = await readBody(req)
          const { rows: caseRows } = await cc.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [caseId])
          const tenantId = caseRows[0]?.tenant_id || 'unknown'
          const id = 'TK-' + genId('TK')
          await cc.query(`INSERT INTO tenant_app.case_tasks (id,tenant_id,case_id,title,task_type,status,priority,assignee_id,assignee_name,due_at,note,source,created_by) VALUES ($1,$2,$3,$4,$5,'PENDING',$6,$7,$8,$9,$10,$11,$12)`,
            [id, tenantId, caseId, body.title, body.taskType||'follow_up', body.priority||'NORMAL', body.assigneeId||null, body.assigneeName||null, body.dueAt||null, body.note||null, body.source||'manual', 'admin'])
          cc.release(); p.end()
          return ok(res, { taskId: id })
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/tasks/:taskId ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/tasks\/([^/]+)$/)) && method === 'PATCH') {
      const taskId = m[2]
      try {
        const body = await readBody(req)
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const cc = await p.connect()
        await setTenantContext(cc, req)
        const sets = []; const vals = [taskId]; let i = 2
        if (body.status) { sets.push(`status=$${i++}`); vals.push(body.status); if (body.status === 'DONE') sets.push('completed_at=NOW()') }
        if (body.priority) { sets.push(`priority=$${i++}`); vals.push(body.priority) }
        if (body.note !== undefined) { sets.push(`note=$${i++}`); vals.push(body.note||null) }
        sets.push('updated_at=NOW()')
        await cc.query(`UPDATE tenant_app.case_tasks SET ${sets.join(',')} WHERE id=$1`, vals)
        cc.release(); p.end()
        return ok(res, { taskId })
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/alerts ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/alerts$/))) {
      const caseId = m[1]
      try {
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const cc = await p.connect()
        await setTenantContext(cc, req)
        if (method === 'GET') {
          const { rows } = await cc.query(`SELECT * FROM tenant_app.case_alerts WHERE case_id=$1 AND status='ACTIVE' ORDER BY CASE severity WHEN 'HIGH' THEN 0 WHEN 'MEDIUM' THEN 1 ELSE 2 END, triggered_at DESC`, [caseId])
          cc.release(); p.end()
          return ok(res, rows.map(r => ({ alertId: r.id, caseId: r.case_id, alertType: r.alert_type, severity: r.severity, title: r.title, message: r.message, sourceType: r.source_type, sourceId: r.source_id, triggeredAt: r.triggered_at?.toISOString(), status: r.status, createdAt: r.created_at?.toISOString() })))
        }
        if (method === 'POST') {
          const body = await readBody(req)
          const { rows: caseRows } = await cc.query(`SELECT tenant_id FROM tenant_app.cases WHERE id=$1`, [caseId])
          const tenantId = caseRows[0]?.tenant_id || 'unknown'
          const id = 'AL-' + genId('AL')
          await cc.query(`INSERT INTO tenant_app.case_alerts (id,tenant_id,case_id,alert_type,severity,title,message,source_type,source_id,status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'ACTIVE')`,
            [id, tenantId, caseId, body.alertType||'custom', body.severity||'MEDIUM', body.title, body.message||null, body.sourceType||null, body.sourceId||null])
          cc.release(); p.end()
          return ok(res, { alertId: id })
        }
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // ─── Route: /api/tenant/cases/:caseId/alerts/:alertId (dismiss) ───
    if ((m = url.match(/^\/api\/tenant\/cases\/([^/]+)\/alerts\/([^/]+)$/)) && method === 'PATCH') {
      const alertId = m[2]
      try {
        const body = await readBody(req)
        const pg = await import('pg')
        const p = new pg.default.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'})
        const cc = await p.connect()
        await setTenantContext(cc, req)
        if (body.status === 'DISMISSED') {
          await cc.query(`UPDATE tenant_app.case_alerts SET status='DISMISSED', dismissed_by='admin', dismissed_at=NOW() WHERE id=$1`, [alertId])
        }
        cc.release(); p.end()
        return ok(res, { alertId })
      } catch(e) { res.writeHead(500,{'Content-Type':'application/json'}); res.end(JSON.stringify({code:'ERROR',message:e.message})); return }
    }

    // Not handled → pass to next middleware
    next()
  })
}

// ── Helper: auto-add timeline event ──
function addTimeline(caseId, type, title, sourceType, sourceId) {
  const ev = {
    eventId: genId('TL'), caseId, type, title, summary: title,
    sourceType, sourceId, operatorId: 'admin', operatorName: '管理员',
    occurredAt: now(), sensitive: false, extra: null
  };
  (timelineStore[caseId] = timelineStore[caseId] || []).unshift(ev)
}

// ── Default seed data ──
function getDefaultTimeline(caseId) {
  if (timelineStore[caseId]) return timelineStore[caseId]
  timelineStore[caseId] = [
    { eventId: 'TL-SEED-1', caseId, type: 'CASE_CREATED', title: '案件创建', summary: '案件已创建并进入收案阶段', sourceType: 'CASE', sourceId: caseId, operatorId: 'admin', operatorName: '管理员', occurredAt: '2026-03-17T10:00:00Z', sensitive: false, extra: null },
    { eventId: 'TL-SEED-2', caseId, type: 'STATUS_CHANGE', title: '状态变更', summary: '案件进入执行阶段', sourceType: 'CASE', sourceId: caseId, operatorId: 'admin', operatorName: '管理员', occurredAt: '2026-03-17T14:30:00Z', sensitive: false, extra: null },
  ]
  return timelineStore[caseId]
}

function getDefaultAuditEvents(caseId) {
  if (auditStore[caseId]) return auditStore[caseId]
  auditStore[caseId] = [
    { auditId: 'AU-SEED-1', caseId, actionCode: 'CASE_CREATE', targetType: 'CASE', targetId: caseId, operatorId: 'admin', operatorName: '管理员', resultCode: 'OK', requestId: 'REQ-001', createdAt: '2026-03-17T10:00:00Z', summary: '创建案件' },
    { auditId: 'AU-SEED-2', caseId, actionCode: 'CASE_UPDATE', targetType: 'CASE', targetId: caseId, operatorId: 'admin', operatorName: '管理员', resultCode: 'OK', requestId: 'REQ-002', createdAt: '2026-03-17T14:30:00Z', summary: '更新案件信息' },
  ]
  return auditStore[caseId]
}
