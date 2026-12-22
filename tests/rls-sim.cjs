// 模拟真实云端「只能修改本人创建的文档」的 RLS：找出跨账号会失败的写路径。
// 运行: RLS_SIM=1 node rls-sim.cjs
process.env.RLS_SIM = '1'
process.env.SIGN_CODE_SECRET = 'test-secret-v2'
const path = require('path')
process.env.NODE_PATH = path.join(__dirname, 'node_modules')
require('module').Module._initPaths()
const sdk = require('./node_modules/wx-server-sdk')
const api = require('../cloudfunctions/huiwu-api/index.js')
const store = sdk.__store
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function call(openid, event) { store.openid = openid; return api.main(event, {}) }
const crypto = require('crypto')
function sign(confId, round, slot, nonce) { return crypto.createHmac('sha256', 'test-secret-v2').update(`CODE|${confId}|${round}|${slot}|${nonce}`).digest('hex').slice(0, 10).toUpperCase() }
function todayCN() { const d = new Date(Date.now() + 8 * 3600 * 1000); const p = (n) => (n < 10 ? '0' : '') + n; return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}` }
const results = []
function check(name, ok, detail) { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'OK   ' : 'FAIL ') + name + (ok ? '' : '  -> ' + JSON.stringify(detail))) }
;(async () => {
  const db0 = sdk.database()
  for (const c of ['users', 'conferences', 'agenda', 'signups', 'checkins', 'materials', 'checkin_sessions']) await db0.createCollection(c)

  // A 主办者建会
  let r = await call('uA', { action: 'saveConf', form: { name: '会议甲', date: todayCN(), venue: '报告厅' } })
  const confA = r.data
  // B 加入
  r = await call('uB', { action: 'joinConf', confNo: confA.confNo })
  check('B 加入会议（改 A 的会议文档 members）', r.ok, r)
  r = await call('uB', { action: 'getHome', confId: confA.id })
  check('B 加入后能读首页', r.ok, r)

  // A 开审核、B 报名
  await call('uA', { action: 'setAudit', confId: confA.id, needAudit: true })
  r = await call('uB', { action: 'signup', confId: confA.id, form: { name: '李四', org: '数据系', phone: '13900139000' } })
  check('B 报名（写 B 自己的文档）', r.ok, r)
  const signB = r.data
  // A 审核 B 的报名
  r = await call('uA', { action: 'reviewSignup', confId: confA.id, signupId: signB.id, decision: 'approve' })
  check('A 审核 B 的报名（改 B 的文档）', r.ok, r)
  // A 生成签到码（写 A 自己的文档）
  r = await call('uA', { action: 'startCode', confId: confA.id, refreshSeconds: 60, mode: 'manual' })
  check('A 生成签到码（改/写 A 自己的文档）', r.ok, r)
  const sess = r.data
  // B 签到（改 B 自己的报名文档 + 写签到流水）
  r = await call('uB', { action: 'checkin', confId: confA.id, manualCode: sess.manualCode })
  check('B 用口令签到（改 B 自己的文档）', r.ok, r)
  // B 报名签到后再看
  r = await call('uB', { action: 'getHome', confId: confA.id })
  check('B 签到后首页显示已签到', r.ok && r.data.mySignup && r.data.mySignup.status === 'checked', r.ok ? r.data.mySignup : r)

  // A 把 B 设为管理员（改 A 自己的会议文档，但改的是 members 数组）
  r = await call('uA', { action: 'setMemberRole', confId: confA.id, openid: 'uB', role: 'admin' })
  check('A 指定 B 为管理员（改 A 自己的会议文档）', r.ok, r)
  r = await call('uB', { action: 'listMine' })
  check('B 看到自己是管理员', r.ok && r.data.list.find((c) => c._id === confA.id).role === 'admin', r)

  // 管理员 B 审核 C 的报名
  await call('uC', { action: 'joinConf', confNo: confA.confNo })
  r = await call('uC', { action: 'signup', confId: confA.id, form: { name: '王五', org: '教育系', phone: '13700137000' } })
  const signC = r.data
  r = await call('uB', { action: 'reviewSignup', confId: confA.id, signupId: signC.id, decision: 'approve' })
  check('管理员 B 审核 C 的报名（改 C 的文档）', r.ok, r)
  // 管理员 B 给 C 补签
  r = await call('uB', { action: 'staffManualCheckin', confId: confA.id, keyword: signC.no })
  check('管理员 B 给 C 补签（改 C 的文档）', r.ok, r)
  // B 生成新码（写 B 自己的 session 文档）
  r = await call('uB', { action: 'startCode', confId: confA.id, refreshSeconds: 60, mode: 'manual' })
  check('管理员 B 生成签到码（结束 A 的旧 session + 写 B 的新 session）', r.ok, r)
  // C 签到（已被管理员 B 补签，应提示已签到）
  const sess2 = r.data
  r = await call('uC', { action: 'checkin', confId: confA.id, manualCode: sess2.manualCode })
  check('C 被补签后再签到应提示已签到', r.code === 'ALREADY_CHECKED', r)
  r = await call('uA', { action: 'adminData', confId: confA.id })
  check('主办者 A 看到 C 已签到', r.ok && r.data.signups.find((s) => s.no === signC.no).status === 'checked', r.ok ? r.data.signups.map((s) => [s.name, s.status]) : r)

  // A 保存议程（新文档，归 A）
  r = await call('uA', { action: 'saveAgenda', confId: confA.id, form: { title: '报告一', day: todayCN(), startTime: '09:00', endTime: '10:00', kind: '报告' } })
  check('A 新增议程', r.ok, r)
  const agendaA = r.data
  // 管理员 B 编辑 A 创建的议程
  r = await call('uB', { action: 'saveAgenda', confId: confA.id, id: agendaA.id, form: { title: '报告一（改）', day: todayCN(), startTime: '09:00', endTime: '10:00', kind: '报告' } })
  check('管理员 B 编辑 A 创建的议程（改 A 的文档）', r.ok, r)
  r = await call('uB', { action: 'deleteAgenda', id: agendaA.id })
  check('管理员 B 删除 A 创建的议程（删 A 的文档）', r.ok, r)
  // A 新增资料，B 删除
  r = await call('uA', { action: 'saveMaterial', confId: confA.id, form: { name: '手册', link: 'https://example.invalid/handbook.pdf' } })
  check('A 新增资料', r.ok, r)
  const matA = r.data
  r = await call('uB', { action: 'deleteMaterial', id: matA.id })
  check('管理员 B 删除 A 上传的资料（删 A 的文档）', r.ok, r)
  // B 退出会议（改 A 的会议文档 members）
  r = await call('uB', { action: 'leaveConf', confId: confA.id })
  check('B 退出会议（改 A 的会议文档 members）', r.ok, r)

  // v13：取消（删除）本人的报名记录，只追加取消事件到本人名下，不修改原报名文档
  await call('uD', { action: 'joinConf', confNo: confA.confNo })
  await call('uD', { action: 'signup', confId: confA.id, form: { name: '赵六', org: '测试系', phone: '13600136000' } })
  r = await call('uD', { action: 'cancelSignup', confId: confA.id })
  check('D 取消本人的报名（追加本人名下的取消事件）', r.ok && r.data.status === 'cancelled', r)
  r = await call('uD', { action: 'getHome', confId: confA.id })
  check('D 取消后首页 mySignup 为 null、不计入已报名', r.ok && r.data.mySignup === null && r.data.stats.total === 2, r.ok ? [r.data.mySignup, r.data.stats] : r)
  r = await call('uD', { action: 'signup', confId: confA.id, form: { name: '赵六', org: '测试系', phone: '13600136000' } })
  check('D 取消后可重新报名（新编号，不占旧号）', r.ok && r.data.no === 'A0004', r)
  r = await call('uD', { action: 'cancelSignup', confId: confA.id, signupId: signC.id, openid: 'uC' })
  check('D 伪造 signupId/openid 只能取消自己的报名，不影响 C', r.ok && r.data.no === 'A0004' && store.data.signups.find((s) => s._id === signC.id).status !== 'cancelled', r)
  r = await call('uE', { action: 'joinConf', confNo: confA.confNo })
  r = await call('uE', { action: 'signup', confId: confA.id, form: { name: '钱七', org: '测试系', phone: '13600136001' } })
  r = await call('uD', { action: 'cancelSignup', confId: confA.id })
  check('D 取消后重复调用返回 NOT_FOUND', r.code === 'NOT_FOUND', r)

  console.log('\nSUMMARY passed=' + results.filter((x) => x.ok).length + ' failed=' + results.filter((x) => !x.ok).length)
})().catch((e) => { console.error('ERR', e); process.exitCode = 1 })
