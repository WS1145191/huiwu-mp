// 云函数 huiwu-api：会务系统全部服务端逻辑（多会议 + 会议号 + 角色权限 + 报名审核 + 可配置签到码）
// 部署：微信开发者工具右键 cloudfunctions/huiwu-api → 上传并部署（云端安装依赖）
const sdk = require('wx-server-sdk')
const crypto = require('crypto')

// CBF 运行时不会提供 TENCENTCLOUD_* 密钥；本次调用的身份令牌在 context.extendedContext.accessToken 里，
// 且模块加载时还拿不到。每次请求进入时用当前 context 初始化独立实例。
let cloud = sdk
let db = null

function initRuntime(context) {
  const options = { env: sdk.DYNAMIC_CURRENT_ENV }
  const accessToken = context && context.extendedContext && context.extendedContext.accessToken
  if (accessToken && !process.env.TENCENTCLOUD_SECRETID && !process.env.CLOUDBASE_APIKEY) {
    options.user = { context: { extendedContext: { accessToken } } }
  }
  cloud = sdk.createNewInstance(options)
  db = cloud.database()
}

const COL = {
  USERS: 'users',
  CONF: 'conferences',
  AGENDA: 'agenda',
  SIGNUPS: 'signups',
  CHECKINS: 'checkins',
  MATERIALS: 'materials',
  SESSIONS: 'checkin_sessions'
}

const DEFAULT_REFRESH = 60
const MIN_REFRESH = 10
const MAX_REFRESH = 600
const GRACE_MS = 8 * 1000
// 这些状态的报名不占名额、不计入统计、不生成参会证
const DEAD_STATUS = { rejected: true, cancelled: true }

function ok(data) {
  return { ok: true, data }
}

function fail(code, msg) {
  return { ok: false, code, msg }
}

function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

// 北京时间的 YYYY-MM-DD 与 HH:mm
function cnNow(ts) {
  const t = typeof ts === 'number' ? ts : Date.now()
  const d = new Date(t + 8 * 3600 * 1000)
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    hm: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
    ts: t
  }
}

function fmtCnTime(ts) {
  const c = cnNow(ts)
  return `${c.date} ${c.hm}`
}

// 把 "YYYY-MM-DD" + "HH:mm"（北京时间）转成毫秒时间戳
function cnToTs(dateStr, hmStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''))
  const t = /^(\d{1,2}):(\d{2})$/.exec(String(hmStr || ''))
  if (!m || !t) return NaN
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(t[1]) - 8, Number(t[2]), 0, 0)
}

function randomCode(len) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''
  for (let i = 0; i < len; i++) s += chars[crypto.randomInt(0, chars.length)]
  return s
}

function randomDigits(len) {
  let s = ''
  for (let i = 0; i < len; i++) s += String(crypto.randomInt(0, 10))
  return s
}

// ---------- 签到码 ----------
function signCodeSecret() {
  return process.env.SIGN_CODE_SECRET || 'change-me-in-cloud-env'
}

// 一次签到会话内的码：由 confId、会话 round、时间槽、随机数、签名组成
// 载荷 "M|confId|round|slot|nonce|sig"
function codeSignature(confId, round, slot, nonce) {
  return crypto
    .createHmac('sha256', signCodeSecret())
    .update(`CODE|${confId}|${round}|${slot}|${nonce}`)
    .digest('hex')
    .slice(0, 10)
    .toUpperCase()
}

function buildCode(session, ts) {
  const periodMs = session.refreshSeconds * 1000
  const slot = Math.floor((ts - session.startedAt) / periodMs)
  const nonce = crypto
    .createHash('sha256')
    .update(`${session.confId}|${session.round}|${slot}|${signCodeSecret()}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase()
  const exp = session.startedAt + (slot + 1) * periodMs
  return {
    confId: session.confId,
    round: session.round,
    slot,
    nonce,
    sig: codeSignature(session.confId, session.round, slot, nonce),
    exp,
    period: session.refreshSeconds
  }
}

// 6 位备用口令：由会话密钥对时间槽做 HMAC 后取 6 位数字，无法仅凭时间推算
function manualCodeOf(session, slot) {
  const h = crypto.createHmac('sha256', signCodeSecret()).update(`MANUAL|${session.confId}|${session.round}|${slot}`).digest('hex')
  return String(parseInt(h.slice(0, 10), 16) % 1000000).padStart(6, '0')
}

// 校验二维码载荷，返回 {valid, reason} 或 {valid:true, slot}
function verifyCode(session, payload, ts) {
  if (typeof payload !== 'string' || !payload.startsWith('M|')) return { valid: false, reason: '格式错误' }
  const parts = payload.split('|')
  if (parts.length !== 6) return { valid: false, reason: '格式错误' }
  const [, confId, roundStr, slotStr, nonce, sig] = parts
  const slot = Number(slotStr)
  if (!confId || !Number.isInteger(slot) || !/^[A-Za-z0-9]{6,16}$/.test(nonce) || !/^[A-F0-9]{10}$/.test(sig)) {
    return { valid: false, reason: '格式错误' }
  }
  if (confId !== session.confId) return { valid: false, reason: '签到码不属于本场会议' }
  if (Number(roundStr) !== session.round) return { valid: false, reason: '签到码已失效，请扫描现场最新签到码' }
  if (codeSignature(confId, roundStr, slot, nonce) !== sig) return { valid: false, reason: '签到码无效' }
  const nowSlot = Math.floor((ts - session.startedAt) / (session.refreshSeconds * 1000))
  if (slot > nowSlot) return { valid: false, reason: '签到码尚未生效' }
  if (nowSlot - slot > 1) return { valid: false, reason: '二维码已过期，请扫描现场最新签到码' }
  const exp = session.startedAt + (slot + 1) * session.refreshSeconds * 1000
  if (ts > exp + GRACE_MS) return { valid: false, reason: '二维码已过期，请扫描现场最新签到码' }
  return { valid: true, slot }
}

// 会话是否进行中（未截止且未过期）
function sessionLive(session, ts) {
  if (!session || session.status !== 'active') return false
  if (session.expiresAt && ts >= session.expiresAt) return false
  return true
}

// 把已到期的会话落库为 expired（首次发现时）
async function settleSession(session, ts) {
  if (session && session.status === 'active' && session.expiresAt && ts >= session.expiresAt) {
    try {
      await db.collection(COL.SESSIONS).doc(session._id).update({ data: { status: 'expired', endedAt: session.expiresAt } })
    } catch (e) {}
    return { ...session, status: 'expired', endedAt: session.expiresAt }
  }
  return session
}

// ---------- 数据库小工具 ----------
// 简单重试：pgdoc 偶发瞬时失败时再试一次
async function withRetry(fn) {
  let lastErr
  for (let i = 0; i < 3; i++) {
    try {
      return await fn()
    } catch (e) {
      lastErr = e
      await new Promise((r) => setTimeout(r, 80 + i * 120))
    }
  }
  throw lastErr
}

// 返回 { rows, error }：能区分「空」与「读取失败」
async function getAll(collection, where) {
  const out = []
  const pageSize = 100
  try {
    for (let skip = 0; skip < 5000; skip += pageSize) {
      let q = db.collection(collection)
      if (where) q = q.where(where)
      const res = await q.skip(skip).limit(pageSize).get()
      out.push(...res.data)
      if (res.data.length < pageSize) break
    }
    return { rows: out, error: null }
  } catch (e) {
    console.error(`[api] getAll ${collection} failed:`, e && e.message)
    return { rows: [], error: e }
  }
}

async function addDoc(collection, data) {
  const res = await withRetry(() => db.collection(collection).add({ data }))
  return res._id
}

async function updateDoc(collection, id, data) {
  return withRetry(() => db.collection(collection).doc(id).update({ data }))
}

async function removeDoc(collection, id) {
  return withRetry(() => db.collection(collection).doc(id).remove())
}

async function getConf(confId) {
  try {
    const res = await withRetry(() => db.collection(COL.CONF).doc(confId).get())
    return res.data
  } catch (e) {
    return null
  }
}

// 当前用户最新的一条签到会话（任意状态）
async function latestSession(confId) {
  const { rows } = await getAll(COL.SESSIONS, { confId })
  if (!rows.length) return null
  rows.sort((a, b) => (b.round || 0) - (a.round || 0) || (b.createdAt || 0) - (a.createdAt || 0))
  return rows[0]
}

// 把会话整理成前端需要的签到状态
function sessionView(session, ts) {
  if (!session) return { status: 'none' }
  const live = sessionLive(session, ts)
  const view = {
    status: live ? 'active' : session.status === 'closed' ? 'closed' : 'expired',
    round: session.round,
    refreshSeconds: session.refreshSeconds,
    startedAt: session.startedAt,
    expiresAt: session.expiresAt || 0,
    endedAt: session.endedAt || 0,
    mode: session.expiresAt ? 'deadline' : 'manual'
  }
  if (live) {
    const code = buildCode(session, ts)
    const slot = code.slot
    view.code = { ...code, now: ts }
    view.manualCode = manualCodeOf(session, slot)
    view.manualExp = code.exp
  }
  return view
}

// ---------- 用户与会议 ----------
async function touchUser(openid) {
  if (!openid) return
  const { rows } = await getAll(COL.USERS, { openid })
  if (!rows.length) {
    try {
      await addDoc(COL.USERS, { openid, createdAt: Date.now() })
    } catch (e) {}
  }
}

async function getMember(confId, openid) {
  const { rows } = await getAll(COL.CONF, { _id: confId })
  const conf = rows[0] || null
  if (!conf) return { conf: null, role: '' }
  const members = Array.isArray(conf.members) ? conf.members : []
  const m = members.find((x) => x.openid === openid)
  return { conf, role: m ? m.role : '', member: m || null }
}

function publicConf(conf) {
  return {
    _id: conf._id,
    confNo: conf.confNo,
    name: conf.name,
    date: conf.date,
    venue: conf.venue,
    organizer: conf.organizer || '',
    intro: conf.intro || '',
    status: conf.status || 'active',
    ownerOpenid: conf.ownerOpenid || '',
    createdAt: conf.createdAt || 0
  }
}

function myRole(conf, openid) {
  if (conf.ownerOpenid === openid) return 'owner'
  const m = (conf.members || []).find((x) => x.openid === openid)
  return m ? m.role : ''
}

async function listMyConfs(openid) {
  const { rows } = await getAll(COL.CONF)
  // 已归档的会议只让主办者看到（用于恢复）
  const mine = rows.filter((c) => {
    const r = myRole(c, openid)
    if (!r) return false
    if (c.status === 'archived') return r === 'owner'
    return true
  })
  mine.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  const out = []
  for (const c of mine) {
    const role = myRole(c, openid)
    const sres = await getAll(COL.SIGNUPS, { confId: c._id, openid })
    const mineSignup = sres.rows.find((s) => !DEAD_STATUS[s.status]) || null
    out.push({ ...publicConf(c), role, mySignup: mineSignup ? { no: mineSignup.no, status: mineSignup.status, name: mineSignup.name } : null })
  }
  return out
}

// 生成唯一会议号：6 位数字，避开已有会议号
async function genConfNo() {
  for (let i = 0; i < 8; i++) {
    const no = randomDigits(6)
    const { rows } = await getAll(COL.CONF, { confNo: no })
    if (!rows.length) return no
  }
  return randomDigits(8)
}

// ---------- 权限 ----------
function requireLogin(openid) {
  if (!openid) return fail('NO_LOGIN', '未获取到微信身份，请在小程序内使用')
  return null
}

// 会议管理动作：必须是主办者(owner)或管理员(admin)
async function requireManager(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return { err: loginErr }
  if (!event.confId) return { err: fail('BAD_PARAM', '缺少会议 ID') }
  const { conf, role } = await getMember(event.confId, openid)
  if (!conf) return { err: fail('NOT_FOUND', '会议不存在') }
  if (role !== 'owner' && role !== 'admin') return { err: fail('FORBIDDEN', '只有主办者或管理员可以执行该操作') }
  return { conf, role }
}

// 会议成员动作：已加入的主办者/管理员/参与者
async function requireMember(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return { err: loginErr }
  if (!event.confId) return { err: fail('BAD_PARAM', '缺少会议 ID') }
  const { conf, role } = await getMember(event.confId, openid)
  if (!conf) return { err: fail('NOT_FOUND', '会议不存在') }
  if (!role) return { err: fail('NOT_MEMBER', '你还没有加入这场会议') }
  return { conf, role }
}

// ---------- 首页 / 我的会议 ----------
async function getHome(event, openid) {
  if (!event.confId) return ok({ conf: null, mySignup: null, stats: null, agenda: [], myRole: '', session: { status: 'none' } })
  const { conf, role } = await getMember(event.confId, openid)
  if (!conf) return fail('NOT_FOUND', '会议不存在')
  if (!role) return fail('NOT_MEMBER', '你还没有加入这场会议')
  const ares = await getAll(COL.AGENDA, { confId: conf._id })
  const agenda = ares.rows.sort((a, b) => (a.day + a.startTime).localeCompare(b.day + b.startTime))
  const sres = await getAll(COL.SIGNUPS, { confId: conf._id })
  const signups = sres.rows
  const mySignup = signups.find((s) => s.openid === openid && !DEAD_STATUS[s.status]) || null
  const ts = Date.now()
  const sess = await settleSession(await latestSession(conf._id), ts)
  return ok({
    conf: publicConf(conf),
    myRole: role,
    agenda,
    mySignup,
    stats: {
      // 已通过审核的报名（待签到 + 已签到）才计入已报名与到会率；待审核单独统计
      total: signups.filter((s) => s.status === 'signed' || s.status === 'checked').length,
      checked: signups.filter((s) => s.status === 'checked').length,
      pending: signups.filter((s) => s.status === 'pending').length
    },
    session: sessionView(sess, ts)
  })
}

async function listMine(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  await touchUser(openid)
  return ok({ list: await listMyConfs(openid) })
}

// ---------- 创建 / 编辑 / 归档 / 删除会议 ----------
async function saveConf(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  await touchUser(openid)
  const f = event.form || {}
  if (!f.name || !f.date || !f.venue) return fail('BAD_PARAM', '会议名称、日期、地点为必填')
  const data = {
    name: String(f.name).trim().slice(0, 80),
    date: String(f.date).trim(),
    venue: String(f.venue).trim().slice(0, 100),
    organizer: String(f.organizer || '').trim().slice(0, 80),
    intro: String(f.intro || '').trim().slice(0, 1000),
    updatedAt: Date.now()
  }
  if (event.id) {
    // 修改会议：仅主办者
    const { conf, role } = await getMember(event.id, openid)
    if (!conf) return fail('NOT_FOUND', '会议不存在')
    if (role !== 'owner') return fail('FORBIDDEN', '只有主办者可以修改会议信息')
    if (conf.status === 'archived') return fail('ARCHIVED', '会议已归档，不能修改')
    await updateDoc(COL.CONF, event.id, data)
    return ok({ id: event.id, confNo: conf.confNo })
  }
  // 新建会议：任何登录用户都可以，创建者成为主办者
  const confNo = await genConfNo()
  const id = await addDoc(COL.CONF, {
    ...data,
    confNo,
    ownerOpenid: openid,
    status: 'active',
    members: [{ openid, role: 'owner', joinedAt: Date.now() }],
    createdAt: Date.now()
  })
  return ok({ id, confNo })
}

async function archiveConf(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  const { conf, role } = await getMember(event.confId, openid)
  if (!conf) return fail('NOT_FOUND', '会议不存在')
  if (role !== 'owner') return fail('FORBIDDEN', '只有主办者可以归档会议')
  await updateDoc(COL.CONF, conf._id, { status: 'archived', archivedAt: Date.now() })
  return ok({ id: conf._id })
}

async function restoreConf(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  const { conf, role } = await getMember(event.confId, openid)
  if (!conf) return fail('NOT_FOUND', '会议不存在')
  if (role !== 'owner') return fail('FORBIDDEN', '只有主办者可以恢复会议')
  await updateDoc(COL.CONF, conf._id, { status: 'active', archivedAt: 0 })
  return ok({ id: conf._id })
}

// 删除会议：仅主办者；级联清理该会议下全部数据
async function deleteConf(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  const { conf, role } = await getMember(event.confId, openid)
  if (!conf) return fail('NOT_FOUND', '会议不存在')
  if (role !== 'owner') return fail('FORBIDDEN', '只有主办者可以删除会议')
  const confId = conf._id
  const mats = (await getAll(COL.MATERIALS, { confId })).rows
  for (const m of mats) {
    if (m.fileId) {
      try {
        await cloud.deleteFile({ fileList: [m.fileId] })
      } catch (e) {}
    }
    try { await removeDoc(COL.MATERIALS, m._id) } catch (e) {}
  }
  for (const col of [COL.AGENDA, COL.SIGNUPS, COL.CHECKINS, COL.SESSIONS]) {
    const rows = (await getAll(col, { confId })).rows
    for (const r of rows) {
      try { await removeDoc(col, r._id) } catch (e) {}
    }
  }
  await removeDoc(COL.CONF, confId)
  return ok({ id: confId })
}

// ---------- 加入会议 / 搜索 / 成员管理 ----------
async function joinConf(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  await touchUser(openid)
  const confNo = String(event.confNo || '').trim()
  if (!/^\d{6,8}$/.test(confNo)) return fail('BAD_PARAM', '请输入 6 位会议号')
  const { rows } = await getAll(COL.CONF, { confNo })
  const conf = rows[0]
  if (!conf) return fail('NOT_FOUND', '没有找到这个会议号对应的会议')
  if (conf.status === 'archived') return fail('ARCHIVED', '这场会议已归档')
  const members = Array.isArray(conf.members) ? conf.members.slice() : []
  if (myRole(conf, openid)) return ok({ conf: publicConf(conf), role: myRole(conf, openid), already: true })
  members.push({ openid, role: 'participant', joinedAt: Date.now() })
  await updateDoc(COL.CONF, conf._id, { members })
  return ok({ conf: publicConf(conf), role: 'participant', already: false })
}

async function searchConf(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  const kw = String(event.keyword || '').trim()
  if (!kw) return fail('BAD_PARAM', '请输入会议号或会议名称关键字')
  const { rows } = await getAll(COL.CONF)
  const active = rows.filter((c) => c.status !== 'archived')
  let hits = active.filter((c) => c.confNo === kw)
  if (!hits.length) hits = active.filter((c) => (c.name || '').indexOf(kw) !== -1).slice(0, 20)
  return ok({
    list: hits.map((c) => ({ ...publicConf(c), joined: !!myRole(c, openid) }))
  })
}

// 会议成员列表（主办者/管理员可看，用于指定管理员）
async function memberList(event, openid) {
  const gate = await requireManager(event, openid)
  if (gate.err) return gate.err
  const { conf, role } = gate
  const members = (conf.members || []).slice().sort((a, b) => {
    const rank = { owner: 0, admin: 1, participant: 2 }
    return (rank[a.role] || 9) - (rank[b.role] || 9) || (a.joinedAt || 0) - (b.joinedAt || 0)
  })
  return ok({ members, myRole: role, ownerOpenid: conf.ownerOpenid || '' })
}

// 指定 / 取消管理员：仅主办者
async function setMemberRole(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  const { conf, role } = await getMember(event.confId, openid)
  if (!conf) return fail('NOT_FOUND', '会议不存在')
  if (role !== 'owner') return fail('FORBIDDEN', '只有主办者可以设置管理员')
  const target = String(event.openid || '')
  const newRole = event.role === 'admin' ? 'admin' : 'participant'
  if (!target) return fail('BAD_PARAM', '缺少成员标识')
  if (target === conf.ownerOpenid) return fail('BAD_PARAM', '不能修改主办者身份')
  const members = Array.isArray(conf.members) ? conf.members.slice() : []
  const idx = members.findIndex((m) => m.openid === target)
  if (idx === -1) return fail('NOT_FOUND', '该用户不是会议成员')
  members[idx] = { ...members[idx], role: newRole, updatedAt: Date.now() }
  await updateDoc(COL.CONF, conf._id, { members })
  return ok({ openid: target, role: newRole })
}

// 退出会议：非主办者可以退出（主办者需先归档/删除）
async function leaveConf(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  const { conf, role } = await getMember(event.confId, openid)
  if (!conf) return fail('NOT_FOUND', '会议不存在')
  if (role === 'owner') return fail('FORBIDDEN', '主办者不能退出自己的会议，可选择归档或删除')
  if (!role) return fail('NOT_MEMBER', '你还没有加入这场会议')
  const members = (conf.members || []).filter((m) => m.openid !== openid)
  await updateDoc(COL.CONF, conf._id, { members })
  return ok({ confId: conf._id })
}

// ---------- 议程 ----------
async function saveAgenda(event, openid) {
  const gate = await requireManager(event, openid)
  if (gate.err) return gate.err
  const f = event.form || {}
  if (!f.title || !f.day || !f.startTime || !f.endTime) return fail('BAD_PARAM', '标题、日期、起止时间为必填')
  if (f.endTime <= f.startTime) return fail('BAD_PARAM', '结束时间需晚于开始时间')
  // 只更新业务字段，忽略表单对象里夹带的 _id / confId 等
  const data = {
    title: String(f.title).trim(),
    speaker: String(f.speaker || '').trim(),
    affiliation: String(f.affiliation || '').trim(),
    day: String(f.day).trim(),
    startTime: String(f.startTime).trim(),
    endTime: String(f.endTime).trim(),
    venue: String(f.venue || '').trim(),
    kind: String(f.kind || '报告').trim(),
    updatedAt: Date.now()
  }
  if (event.id) {
    // 只能改本会议的议程
    const old = (await getAll(COL.AGENDA, { _id: event.id })).rows[0]
    if (!old || old.confId !== gate.conf._id) return fail('NOT_FOUND', '议程不存在')
    await updateDoc(COL.AGENDA, event.id, data)
    return ok({ id: event.id })
  }
  const id = await addDoc(COL.AGENDA, { ...data, confId: gate.conf._id, createdAt: Date.now() })
  return ok({ id })
}

async function deleteAgenda(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  if (!event.id) return fail('BAD_PARAM', '缺少议程 ID')
  const old = (await getAll(COL.AGENDA, { _id: event.id })).rows[0]
  if (!old) return fail('NOT_FOUND', '议程不存在')
  const { conf, role } = await getMember(old.confId, openid)
  if (!conf || (role !== 'owner' && role !== 'admin')) return fail('FORBIDDEN', '只有主办者或管理员可以删除议程')
  await removeDoc(COL.AGENDA, event.id)
  // 该场次下的资料一并删除
  const mats = (await getAll(COL.MATERIALS, { agendaId: event.id })).rows
  for (const m of mats) {
    try {
      if (m.fileId) await cloud.deleteFile({ fileList: [m.fileId] })
    } catch (e) {}
    try { await removeDoc(COL.MATERIALS, m._id) } catch (e) {}
  }
  return ok({ id: event.id })
}

// ---------- 报名（含审核） ----------
async function signup(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  await touchUser(openid)
  const { conf, role } = await getMember(event.confId, openid)
  if (!conf) return fail('NOT_FOUND', '会议不存在')
  if (!role) return fail('NOT_MEMBER', '请先加入会议再报名')
  if (conf.status === 'archived') return fail('ARCHIVED', '会议已归档，不能报名')
  const f = event.form || {}
  const name = String(f.name || '').trim()
  const org = String(f.org || '').trim()
  const phone = String(f.phone || '').trim()
  if (!name || name.length > 30) return fail('BAD_PARAM', '请填写姓名')
  if (!org || org.length > 60) return fail('BAD_PARAM', '请填写单位')
  if (!/^1[3-9]\d{9}$/.test(phone)) return fail('BAD_PARAM', '手机号格式不正确')
  const all = (await getAll(COL.SIGNUPS, { confId: conf._id })).rows
  const existing = all.find((s) => s.openid === openid && !DEAD_STATUS[s.status])
  if (existing) return fail('ALREADY', existing.status === 'pending' ? '你的报名正在等待审核' : '你已报名，无需重复提交')
  const used = all.filter((s) => !DEAD_STATUS[s.status]).length
  // 编号：取历史最大编号 + 1，避免取消/拒绝后重报撞号
  let maxNo = used
  for (const s of all) {
    const m = /^A(\d+)$/.exec(s.no || '')
    if (m) maxNo = Math.max(maxNo, Number(m[1]))
  }
  const needAudit = !!conf.needAudit
  const data = {
    confId: conf._id,
    openid,
    name,
    org,
    phone,
    no: 'A' + String(maxNo + 1).padStart(4, '0'),
    status: needAudit ? 'pending' : 'signed',
    checkinAt: '',
    checkinMethod: '',
    createdAt: Date.now(),
    reviewedAt: 0,
    reviewedBy: ''
  }
  const id = await addDoc(COL.SIGNUPS, data)
  return ok({ id, no: data.no, status: data.status, needAudit })
}

async function mySignup(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  if (!event.confId) return ok({ signup: null })
  const { rows } = await getAll(COL.SIGNUPS, { confId: event.confId, openid })
  const signup = rows.find((s) => !DEAD_STATUS[s.status]) || null
  return ok({ signup })
}

// 参会证：仅审核通过（signed/checked）后才有
async function passInfo(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  if (!event.confId) return ok({ pass: null })
  const conf = await getConf(event.confId)
  if (!conf) return ok({ pass: null })
  const { rows } = await getAll(COL.SIGNUPS, { confId: event.confId, openid })
  const signup = rows.find((s) => s.status === 'signed' || s.status === 'checked')
  if (!signup) return ok({ pass: null })
  const token = crypto.createHmac('sha256', signCodeSecret()).update(`PASS|${signup._id}|${signup.no}`).digest('hex').slice(0, 10).toUpperCase()
  return ok({
    pass: {
      confId: conf._id,
      confName: conf.name,
      date: conf.date,
      venue: conf.venue,
      name: signup.name,
      org: signup.org,
      no: signup.no,
      status: signup.status,
      checkinAt: signup.checkinAt || '',
      token,
      signupId: signup._id
    }
  })
}

// 审核报名：主办者 / 管理员
async function reviewSignup(event, openid) {
  const gate = await requireManager(event, openid)
  if (gate.err) return gate.err
  const id = String(event.signupId || '')
  const decision = event.decision === 'approve' ? 'approve' : event.decision === 'reject' ? 'reject' : ''
  if (!id || !decision) return fail('BAD_PARAM', '缺少报名记录或审核结果')
  const target = (await getAll(COL.SIGNUPS, { _id: id })).rows[0]
  if (!target || target.confId !== gate.conf._id) return fail('NOT_FOUND', '报名记录不存在')
  if (target.status !== 'pending') return fail('ALREADY_REVIEWED', '这条报名已经处理过了')
  const now = Date.now()
  const newStatus = decision === 'approve' ? 'signed' : 'rejected'
  const updated = await withRetry(() => db.collection(COL.SIGNUPS).where({ _id: id, status: 'pending' }).update({
    data: { status: newStatus, reviewedAt: now, reviewedBy: openid }
  }))
  if (!updated.stats.updated) return fail('ALREADY_REVIEWED', '这条报名已经处理过了')
  return ok({ id, status: newStatus, name: target.name, no: target.no })
}

// 修改报名审核开关：仅主办者
async function setAudit(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  const { conf, role } = await getMember(event.confId, openid)
  if (!conf) return fail('NOT_FOUND', '会议不存在')
  if (role !== 'owner') return fail('FORBIDDEN', '只有主办者可以修改报名审核设置')
  await updateDoc(COL.CONF, conf._id, { needAudit: !!event.needAudit, updatedAt: Date.now() })
  return ok({ needAudit: !!event.needAudit })
}

// ---------- 签到码会话 ----------
async function startCode(event, openid) {
  const gate = await requireManager(event, openid)
  if (gate.err) return gate.err
  const conf = gate.conf
  const ts = Date.now()
  const refreshSeconds = Math.round(Number(event.refreshSeconds))
  if (!Number.isFinite(refreshSeconds) || refreshSeconds < MIN_REFRESH || refreshSeconds > MAX_REFRESH) {
    return fail('BAD_PARAM', `刷新间隔需在 ${MIN_REFRESH}–${MAX_REFRESH} 秒之间`)
  }
  let expiresAt = 0
  if (event.mode === 'deadline') {
    if (!event.expireDate || !event.expireTime) return fail('BAD_PARAM', '请设置截止日期和时间')
    expiresAt = cnToTs(event.expireDate, event.expireTime)
    if (!Number.isFinite(expiresAt)) return fail('BAD_PARAM', '截止时间格式不正确')
    if (expiresAt <= ts + 2000) return fail('BAD_PARAM', '截止时间需晚于当前时间')
  }
  // 结束此前的活动会话，保证同一会议只有一个有效码
  const prev = (await getAll(COL.SESSIONS, { confId: conf._id, status: 'active' })).rows
  for (const p of prev) {
    try { await updateDoc(COL.SESSIONS, p._id, { status: 'closed', endedAt: ts }) } catch (e) {}
  }
  const round = (await getAll(COL.SESSIONS, { confId: conf._id })).rows.reduce((m, s) => Math.max(m, s.round || 0), 0) + 1
  const session = {
    confId: conf._id,
    round,
    refreshSeconds,
    startedAt: ts,
    expiresAt: expiresAt || 0,
    mode: expiresAt ? 'deadline' : 'manual',
    status: 'active',
    createdBy: openid,
    createdAt: ts
  }
  const id = await addDoc(COL.SESSIONS, session)
  return ok({ id, ...sessionView({ ...session, _id: id }, ts) })
}

async function stopCode(event, openid) {
  const gate = await requireManager(event, openid)
  if (gate.err) return gate.err
  const ts = Date.now()
  const active = (await getAll(COL.SESSIONS, { confId: gate.conf._id, status: 'active' })).rows
  for (const s of active) {
    await updateDoc(COL.SESSIONS, s._id, { status: 'closed', endedAt: ts })
  }
  const latest = await latestSession(gate.conf._id)
  return ok(sessionView(latest, ts))
}

// 参会者查看当前签到码状态（是否已开始 / 已截止）
async function codeStatus(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  if (!event.confId) return ok({ session: { status: 'none' } })
  const { conf } = await getMember(event.confId, openid)
  if (!conf) return fail('NOT_FOUND', '会议不存在')
  const ts = Date.now()
  const sess = await settleSession(await latestSession(conf._id), ts)
  return ok({ session: sessionView(sess, ts) })
}

// ---------- 签到 ----------
async function checkin(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  const ts = Date.now()
  const now = cnNow(ts)
  const { conf, role } = await getMember(event.confId, openid)
  if (!conf) return fail('NOT_FOUND', '会议不存在')
  if (!role) return fail('NOT_MEMBER', '你还没有加入这场会议')
  const list = (await getAll(COL.SIGNUPS, { confId: conf._id, openid })).rows
  const signup = list.find((s) => s.status === 'signed' || s.status === 'checked')
  if (!signup) {
    const pending = list.find((s) => s.status === 'pending')
    if (pending) return fail('NOT_APPROVED', '你的报名正在等待审核，通过后才能签到')
    return fail('NOT_SIGNED', '请先完成报名再签到')
  }
  if (signup.status === 'checked') return fail('ALREADY_CHECKED', `你已完成签到（${signup.checkinAt}），无需重复操作`)

  // 签到会话：未生成 / 已截止 / 已过期 都拒绝
  const sess = await settleSession(await latestSession(conf._id), ts)
  if (!sess || sess.status === 'none') return fail('CODE_NOT_STARTED', '主办方尚未生成签到码，请稍候')
  if (sess.status === 'closed') return fail('CODE_CLOSED', '签到已截止')
  if (sess.status === 'expired' || !sessionLive(sess, ts)) return fail('CODE_EXPIRED', '签到已截止')

  let method = 'code'
  let codeInfo = null
  if (event.mode === 'pass') {
    if (!event.token || event.token !== crypto.createHmac('sha256', signCodeSecret()).update(`PASS|${signup._id}|${signup.no}`).digest('hex').slice(0, 10).toUpperCase()) {
      return fail('BAD_PASS', '参会证无效')
    }
    method = 'pass'
  } else if (event.payload) {
    const v = verifyCode(sess, String(event.payload).trim(), ts)
    if (!v.valid) return fail('BAD_CODE', v.reason)
    codeInfo = { slot: v.slot }
  } else if (event.manualCode) {
    const manual = String(event.manualCode).trim()
    if (!/^\d{6}$/.test(manual)) return fail('BAD_CODE', '口令格式不正确')
    const curSlot = Math.floor((ts - sess.startedAt) / (sess.refreshSeconds * 1000))
    const validSlots = [curSlot, curSlot - 1].filter((s) => {
      if (s < 0) return false
      // 上一槽只在宽限时间内有效
      if (s === curSlot - 1 && ts > sess.startedAt + (s + 1) * sess.refreshSeconds * 1000 + GRACE_MS) return false
      return true
    })
    const matched = validSlots.some((s) => manualCodeOf(sess, s) === manual)
    if (!matched) return fail('BAD_CODE', '签到口令不正确或已过期')
    method = 'manual'
    codeInfo = { slot: curSlot }
  } else {
    return fail('BAD_PARAM', '缺少签到凭证')
  }

  // 日期窗口：仍限制在会议当天（北京时间）
  if (conf.date !== now.date) {
    return fail('OUT_OF_TIME', `当前不在会议签到时间（会议日期 ${conf.date}）`)
  }

  const updated = await withRetry(() => db.collection(COL.SIGNUPS)
    .where({ _id: signup._id, status: 'signed' })
    .update({ data: { status: 'checked', checkinAt: `${now.date} ${now.hm}`, checkinMethod: method } }))
  if (updated.stats.updated === 0) return fail('ALREADY_CHECKED', '你已完成签到，无需重复操作')
  await addDoc(COL.CHECKINS, {
    signupId: signup._id, confId: conf._id, openid, name: signup.name, no: signup.no,
    method, at: `${now.date} ${now.hm}`, createdAt: ts, slot: codeInfo ? codeInfo.slot : null,
    round: sess.round
  })
  return ok({ at: `${now.date} ${now.hm}`, method })
}

// 工作人员扫参会者参会证二维码：载荷 "P|signupId|token"
async function staffCheckin(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  const payload = String(event.payload || '')
  if (!payload.startsWith('P|')) return fail('BAD_PASS', '不是有效的参会证二维码')
  const [, signupId, token] = payload.split('|')
  const signup = (await getAll(COL.SIGNUPS, { _id: signupId })).rows[0]
  if (!signup) return fail('BAD_PASS', '参会证不存在')
  // 必须是该会议的主办者/管理员
  const { conf, role } = await getMember(signup.confId, openid)
  if (!conf || (role !== 'owner' && role !== 'admin')) return fail('FORBIDDEN', '只有该会议的主办者或管理员可以核验参会证')
  const expect = crypto.createHmac('sha256', signCodeSecret()).update(`PASS|${signup._id}|${signup.no}`).digest('hex').slice(0, 10).toUpperCase()
  if (token !== expect) return fail('BAD_PASS', '参会证无效')
  if (signup.status === 'cancelled' || signup.status === 'rejected') return fail('BAD_PASS', '该报名未通过审核')
  if (signup.status === 'pending') return fail('NOT_APPROVED', '该报名尚未通过审核')
  if (signup.status === 'checked') return fail('ALREADY_CHECKED', `${signup.name} 已于 ${signup.checkinAt} 签到`)
  const ts = Date.now()
  const now = cnNow(ts)
  const sess = await settleSession(await latestSession(conf._id), ts)
  if (!sessionLive(sess, ts)) return fail('CODE_CLOSED', '签到已截止')
  const updated = await withRetry(() => db.collection(COL.SIGNUPS).where({ _id: signupId, status: 'signed' }).update({
    data: { status: 'checked', checkinAt: `${now.date} ${now.hm}`, checkinMethod: 'staff' }
  }))
  if (updated.stats.updated === 0) return fail('ALREADY_CHECKED', `${signup.name} 已完成签到`)
  await addDoc(COL.CHECKINS, { signupId, confId: signup.confId, openid: signup.openid, name: signup.name, no: signup.no, method: 'staff', at: `${now.date} ${now.hm}`, createdAt: ts, round: sess.round })
  return ok({ name: signup.name, org: signup.org, no: signup.no, at: `${now.date} ${now.hm}` })
}

// 工作人员手动补签：按编号 / 姓名 / 手机号，仅限本会议已通过审核的报名
async function staffManualCheckin(event, openid) {
  const gate = await requireManager(event, openid)
  if (gate.err) return gate.err
  const kw = String(event.keyword || '').trim()
  if (!kw) return fail('BAD_PARAM', '请输入编号、姓名或手机号')
  const list = (await getAll(COL.SIGNUPS, { confId: gate.conf._id })).rows
  const hits = list.filter((s) => !DEAD_STATUS[s.status] && s.status !== 'pending' && (s.no.toLowerCase() === kw.toLowerCase() || s.name === kw || s.phone === kw))
  if (hits.length === 0) {
    const pendingHit = list.find((s) => s.status === 'pending' && (s.no.toLowerCase() === kw.toLowerCase() || s.name === kw || s.phone === kw))
    if (pendingHit) return fail('NOT_APPROVED', '该报名尚未通过审核，请先审核')
    return fail('NOT_FOUND', `未找到「${kw}」的报名记录`)
  }
  if (hits.length > 1) return fail('MULTI', `「${kw}」匹配到多条记录，请改用参会编号`)
  const s = hits[0]
  if (s.status === 'checked') return fail('ALREADY_CHECKED', `${s.name} 已于 ${s.checkinAt} 签到`)
  const ts = Date.now()
  const sess = await settleSession(await latestSession(gate.conf._id), ts)
  if (!sessionLive(sess, ts)) return fail('CODE_CLOSED', '签到已截止')
  const now = cnNow(ts)
  await updateDoc(COL.SIGNUPS, s._id, { status: 'checked', checkinAt: `${now.date} ${now.hm}`, checkinMethod: 'manual' })
  await addDoc(COL.CHECKINS, { signupId: s._id, confId: gate.conf._id, openid: s.openid, name: s.name, no: s.no, method: 'manual', at: `${now.date} ${now.hm}`, createdAt: ts, round: sess.round })
  return ok({ name: s.name, org: s.org, no: s.no, at: `${now.date} ${now.hm}` })
}

// ---------- 管理端数据 ----------
async function adminData(event, openid) {
  const gate = await requireManager(event, openid)
  if (gate.err) return gate.err
  const { conf, role } = gate
  const ts = Date.now()
  const agenda = (await getAll(COL.AGENDA, { confId: conf._id })).rows.sort((a, b) => (a.day + a.startTime).localeCompare(b.day + b.startTime))
  const signups = (await getAll(COL.SIGNUPS, { confId: conf._id })).rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  const materials = (await getAll(COL.MATERIALS, { confId: conf._id })).rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  const sess = await settleSession(await latestSession(conf._id), ts)
  const now = cnNow(ts)
  return ok({
    conf: { ...publicConf(conf), needAudit: !!conf.needAudit },
    myRole: role,
    agenda,
    signups,
    materials,
    session: sessionView(sess, ts),
    serverNow: ts,
    cnDate: now.date,
    cnTime: now.hm
  })
}

// ---------- 资料 ----------
async function saveMaterial(event, openid) {
  const gate = await requireManager(event, openid)
  if (gate.err) return gate.err
  const f = event.form || {}
  if (!f.name) return fail('BAD_PARAM', '请填写资料名称')
  if (!f.fileId && !f.link) return fail('BAD_PARAM', '请上传文件或填写链接')
  if (f.agendaId) {
    const a = (await getAll(COL.AGENDA, { _id: f.agendaId })).rows[0]
    if (!a || a.confId !== gate.conf._id) return fail('BAD_PARAM', '所属议程不属于本场会议')
  }
  const data = {
    confId: gate.conf._id,
    agendaId: f.agendaId || '',
    name: String(f.name).trim(),
    fileId: f.fileId || '',
    link: String(f.link || '').trim(),
    size: Number(f.size) || 0,
    createdAt: Date.now()
  }
  const id = await addDoc(COL.MATERIALS, data)
  return ok({ id })
}

async function deleteMaterial(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  if (!event.id) return fail('BAD_PARAM', '缺少资料 ID')
  const mat = (await getAll(COL.MATERIALS, { _id: event.id })).rows[0]
  if (!mat) return fail('NOT_FOUND', '资料不存在')
  const { conf, role } = await getMember(mat.confId, openid)
  if (!conf || (role !== 'owner' && role !== 'admin')) return fail('FORBIDDEN', '只有主办者或管理员可以删除资料')
  if (mat.fileId) {
    try {
      await cloud.deleteFile({ fileList: [mat.fileId] })
    } catch (e) {}
  }
  await removeDoc(COL.MATERIALS, event.id)
  return ok({ id: event.id })
}

// 资料列表（参会者端）：仅会议成员可见
async function listMaterials(event, openid) {
  const gate = await requireMember(event, openid)
  if (gate.err) return gate.err
  const materials = (await getAll(COL.MATERIALS, { confId: gate.conf._id })).rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  const fileIds = materials.filter((m) => m.fileId).map((m) => m.fileId)
  let urlMap = {}
  if (fileIds.length) {
    try {
      const res = await cloud.getTempFileURL({ fileList: fileIds })
      for (const item of res.fileList) if (item.tempFileURL) urlMap[item.fileID] = item.tempFileURL
    } catch (e) {}
  }
  return ok({ materials: materials.map((m) => ({ ...m, url: m.fileId ? (urlMap[m.fileId] || '') : m.link })) })
}

// ---------- 示例数据 ----------
// 给「某一场会议」生成示例议程（不创建新会议）；已有议程则跳过
async function seed(event, openid) {
  const loginErr = requireLogin(openid)
  if (loginErr) return loginErr
  await touchUser(openid)
  let conf = null
  if (event.confId) {
    const m = await getMember(event.confId, openid)
    if (!m.conf) return fail('NOT_FOUND', '会议不存在')
    if (m.role !== 'owner' && m.role !== 'admin') return fail('FORBIDDEN', '只有主办者或管理员可以生成示例议程')
    conf = m.conf
  } else {
    // 没有指定会议：没有任何会议时新建一场示例会议；否则为当前用户自己主办的第一场会议补议程
    const all = (await getAll(COL.CONF)).rows
    if (!all.length) {
      const confNo = await genConfNo()
      const d = cnNow().date
      const id = await addDoc(COL.CONF, {
        confNo, name: '莆田学院首届人工智能与大数据学术研讨会', date: d, venue: '莆田学院 紫霄校区 图书馆报告厅',
        organizer: '莆田学院计算机与大数据学院',
        intro: '围绕人工智能、大数据与智慧校园建设开展学术交流，设有特邀报告、专题报告与圆桌论坛。本会议为教学演示示例数据。',
        ownerOpenid: openid, status: 'active', members: [{ openid, role: 'owner', joinedAt: Date.now() }], createdAt: Date.now()
      })
      conf = await getConf(id)
    } else {
      conf = all.find((c) => c.ownerOpenid === openid && c.status !== 'archived') || null
      if (!conf) return fail('NO_CONF', '请先创建或加入一场会议')
    }
  }
  const existing = (await getAll(COL.AGENDA, { confId: conf._id })).rows
  if (existing.length) return ok({ skipped: true, msg: '本场会议已有议程，未重复生成', confId: conf._id, agendaCount: existing.length })
  const d = conf.date || cnNow().date
  const agenda = [
    { kind: '签到', title: '参会签到', speaker: '', affiliation: '', day: d, startTime: '08:30', endTime: '09:00', venue: '图书馆报告厅 签到处' },
    { kind: '开幕', title: '开幕式与致辞', speaker: '会务组', affiliation: '莆田学院', day: d, startTime: '09:00', endTime: '09:20', venue: '图书馆报告厅' },
    { kind: '报告', title: '大模型时代的软件工程新范式', speaker: '陈志远', affiliation: '计算机与大数据学院', day: d, startTime: '09:20', endTime: '10:00', venue: '图书馆报告厅' },
    { kind: '报告', title: '面向智慧校园的时空数据分析', speaker: '林晓慧', affiliation: '数据科学系', day: d, startTime: '10:00', endTime: '10:40', venue: '图书馆报告厅' },
    { kind: '报告', title: '产教融合背景下的人工智能人才培养', speaker: '黄文博', affiliation: '合作企业研究院', day: d, startTime: '10:40', endTime: '11:20', venue: '图书馆报告厅' },
    { kind: '圆桌', title: '圆桌论坛：AI 赋能校园服务', speaker: '全体嘉宾', affiliation: '', day: d, startTime: '11:20', endTime: '12:00', venue: '图书馆报告厅' },
    { kind: '报告', title: '人工智能驱动的智慧教育应用实践', speaker: '周明轩', affiliation: '教育学院', day: d, startTime: '14:00', endTime: '14:40', venue: '图书馆报告厅' },
    { kind: '闭幕', title: '闭幕式与优秀论文颁奖', speaker: '会务组', affiliation: '莆田学院', day: d, startTime: '14:40', endTime: '15:00', venue: '图书馆报告厅' }
  ]
  for (const a of agenda) {
    await addDoc(COL.AGENDA, { ...a, confId: conf._id, createdAt: Date.now() })
  }
  return ok({ confId: conf._id, agendaCount: agenda.length })
}

// ---------- 入口 ----------
const handlers = {
  getHome,
  listMine,
  saveConf,
  archiveConf,
  restoreConf,
  deleteConf,
  joinConf,
  searchConf,
  memberList,
  setMemberRole,
  leaveConf,
  saveAgenda,
  deleteAgenda,
  signup,
  mySignup,
  passInfo,
  reviewSignup,
  setAudit,
  startCode,
  stopCode,
  codeStatus,
  checkin,
  staffCheckin,
  staffManualCheckin,
  adminData,
  saveMaterial,
  deleteMaterial,
  listMaterials,
  seed
}

exports.main = async (event, context) => {
  const action = event && event.action
  try {
    initRuntime(context)
    // 身份只认微信注入的 OPENID，绝不接受前端传入的 openid
    const wxContext = cloud.getWXContext()
    const openid = wxContext.OPENID || ''
    const fn = handlers[action]
    if (!fn) return fail('NO_ACTION', `未知操作：${action}`)
    return await fn(event || {}, openid)
  } catch (e) {
    console.error(`[api] ${action} error`, e)
    return fail('SERVER_ERROR', '服务暂时不可用，请稍后再试')
  }
}
