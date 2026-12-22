// 新版云函数本地逻辑测试（内存版 wx-server-sdk 桩件；真实云端另测）
// 运行: node v2-test.cjs
const path = require('path')
process.env.SIGN_CODE_SECRET = 'test-secret-v2'
process.env.NODE_PATH = path.join(__dirname, 'node_modules')
require('module').Module._initPaths()
const assert = require('assert')
const sdk = require('wx-server-sdk')
const api = require(path.join(__dirname, '..', 'cloudfunctions', 'huiwu-api', 'index.js'))
const store = sdk.__store
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let passed = 0
let failed = 0
async function test(name, fn) {
  try {
    await fn()
    passed++
    console.log('PASS', name)
  } catch (e) {
    failed++
    console.log('FAIL', name, '->', e && e.message)
    process.exitCode = 1
  }
}
async function call(openid, event) {
  store.openid = openid
  return api.main(event, {})
}
const crypto = require('crypto')
function sign(confId, round, slot, nonce) {
  return crypto.createHmac('sha256', 'test-secret-v2').update(`CODE|${confId}|${round}|${slot}|${nonce}`).digest('hex').slice(0, 10).toUpperCase()
}
function todayCN() {
  const d = new Date(Date.now() + 8 * 3600 * 1000)
  const p = (n) => (n < 10 ? '0' + n : '' + n)
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`
}
async function createConf(openid, name, date) {
  const r = await call(openid, { action: 'saveConf', form: { name, date: date || todayCN(), venue: '报告厅', organizer: '学院', intro: '简介' } })
  assert.equal(r.ok, true, JSON.stringify(r))
  return r.data
}

;(async () => {
  // 模拟云端控制台已手动建好的集合
  const db0 = sdk.database()
  for (const c of ['users', 'conferences', 'agenda', 'signups', 'checkins', 'materials', 'checkin_sessions']) {
    await db0.createCollection(c)
  }
  // ===== 账号 / 会议 / 角色 =====
  await test('空环境：listMine 为空', async () => {
    const r = await call('uA', { action: 'listMine' })
    assert.equal(r.ok, true)
    assert.deepEqual(r.data.list, [])
  })

  let confA
  await test('任何用户都能创建会议，自动成为主办者并拿到 6 位会议号', async () => {
    confA = await createConf('uA', '会议甲')
    assert.match(confA.confNo, /^\d{6}$/)
    const r = await call('uA', { action: 'listMine' })
    assert.equal(r.data.list.length, 1)
    assert.equal(r.data.list[0].role, 'owner')
    assert.equal(r.data.list[0].confNo, confA.confNo)
  })

  await test('未加入的用户不能读取会议内容，也看不到资料/议程', async () => {
    let r = await call('uB', { action: 'getHome', confId: confA.id })
    assert.equal(r.code, 'NOT_MEMBER')
    r = await call('uB', { action: 'listMaterials', confId: confA.id })
    assert.equal(r.code, 'NOT_MEMBER')
    r = await call('uB', { action: 'adminData', confId: confA.id })
    assert.equal(r.code, 'FORBIDDEN')
  })

  await test('未加入者不能报名', async () => {
    const r = await call('uB', { action: 'signup', confId: confA.id, form: { name: '李四', org: '数据系', phone: '13900139000' } })
    assert.equal(r.code, 'NOT_MEMBER')
  })

  await test('错误会议号加入失败', async () => {
    const r = await call('uB', { action: 'joinConf', confNo: '000000' })
    assert.equal(r.code, 'NOT_FOUND')
  })

  await test('凭会议号搜索并加入会议，成为参与者', async () => {
    let r = await call('uB', { action: 'searchConf', keyword: confA.confNo })
    assert.equal(r.ok, true)
    assert.equal(r.data.list.length, 1)
    assert.equal(r.data.list[0].name, '会议甲')
    assert.equal(r.data.list[0].joined, false)
    r = await call('uB', { action: 'joinConf', confNo: confA.confNo })
    assert.equal(r.ok, true)
    assert.equal(r.data.role, 'participant')
    r = await call('uB', { action: 'getHome', confId: confA.id })
    assert.equal(r.ok, true)
    assert.equal(r.data.myRole, 'participant')
  })

  await test('按名称关键字搜索会议', async () => {
    const r = await call('uC', { action: 'searchConf', keyword: '会议甲' })
    assert.equal(r.ok, true)
    assert.equal(r.data.list.length, 1)
  })

  await test('参与者无管理权限：不能看 adminData、改会议、设管理员、生成签到码、写议程、写资料', async () => {
    const tries = [
      { action: 'adminData', confId: confA.id },
      { action: 'saveConf', id: confA.id, form: { name: 'x', date: todayCN(), venue: 'y' } },
      { action: 'saveAgenda', confId: confA.id, form: { title: 't', day: todayCN(), startTime: '09:00', endTime: '10:00' } },
      { action: 'saveMaterial', confId: confA.id, form: { name: 'm', link: 'https://x' } },
      { action: 'startCode', confId: confA.id, refreshSeconds: 30, mode: 'manual' },
      { action: 'stopCode', confId: confA.id },
      { action: 'reviewSignup', confId: confA.id, signupId: 'x', decision: 'approve' },
      { action: 'setAudit', confId: confA.id, needAudit: true },
      { action: 'setMemberRole', confId: confA.id, openid: 'uB', role: 'admin' },
      { action: 'archiveConf', confId: confA.id },
      { action: 'deleteConf', confId: confA.id },
      { action: 'staffManualCheckin', confId: confA.id, keyword: 'A0001' },
      { action: 'seed', confId: confA.id }
    ]
    for (const t of tries) {
      const r = await call('uB', t)
      assert.equal(r.ok, false, 'should reject ' + t.action)
      assert.equal(r.code, 'FORBIDDEN', t.action + ' -> ' + r.code)
    }
  })

  await test('伪造 openid 参数无效（身份只认微信注入的 OPENID）', async () => {
    const r = await call('uB', { action: 'adminData', confId: confA.id, openid: 'uA' })
    assert.equal(r.code, 'FORBIDDEN')
  })

  let seedRes
  await test('seed 只为指定会议生成 8 个示例议程；重复调用跳过', async () => {
    seedRes = await call('uA', { action: 'seed', confId: confA.id })
    assert.equal(seedRes.ok, true, JSON.stringify(seedRes))
    assert.equal(seedRes.data.agendaCount, 8)
    const again = await call('uA', { action: 'seed', confId: confA.id })
    assert.equal(again.data.skipped, true)
    assert.equal(again.data.agendaCount, 8)
    const h = await call('uB', { action: 'getHome', confId: confA.id })
    assert.equal(h.data.agenda.length, 8)
  })

  // ===== 报名审核 =====
  let signB
  await test('未开启审核时报名直接通过，编号 A0001', async () => {
    const r = await call('uB', { action: 'signup', confId: confA.id, form: { name: '李四', org: '数据系', phone: '13900139000' } })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.no, 'A0001')
    assert.equal(r.data.status, 'signed')
    signB = r.data
    const p = await call('uB', { action: 'passInfo', confId: confA.id })
    assert.equal(p.ok, true)
    assert.equal(p.data.pass.no, 'A0001')
  })

  await test('主办者开启报名审核后，新报名进入 pending，不生成参会证、不计入已报名', async () => {
    let r = await call('uA', { action: 'setAudit', confId: confA.id, needAudit: true })
    assert.equal(r.ok, true)
    await call('uC', { action: 'joinConf', confNo: confA.confNo })
    r = await call('uC', { action: 'signup', confId: confA.id, form: { name: '王五', org: '教育学院', phone: '13700137000' } })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.status, 'pending')
    assert.equal(r.data.no, 'A0002')
    const pass = await call('uC', { action: 'passInfo', confId: confA.id })
    assert.equal(pass.data.pass, null)
    const home = await call('uC', { action: 'getHome', confId: confA.id })
    assert.equal(home.data.mySignup.status, 'pending')
    assert.equal(home.data.stats.total, 1) // 只算已通过的
    assert.equal(home.data.stats.pending, 1)
    const dup = await call('uC', { action: 'signup', confId: confA.id, form: { name: '王五', org: '教育学院', phone: '13700137000' } })
    assert.equal(dup.code, 'ALREADY')
  })

  await test('待审核用户不能签到，也不能被补签', async () => {
    // 先开签到码
    let r = await call('uA', { action: 'startCode', confId: confA.id, refreshSeconds: 30, mode: 'manual' })
    assert.equal(r.ok, true, JSON.stringify(r))
    r = await call('uC', { action: 'checkin', confId: confA.id, manualCode: r.data.manualCode })
    assert.equal(r.code, 'NOT_APPROVED')
    r = await call('uA', { action: 'staffManualCheckin', confId: confA.id, keyword: 'A0002' })
    assert.equal(r.code, 'NOT_APPROVED')
  })

  await test('管理员审核：通过后生成参会证、计入已报名，可签到', async () => {
    // 主办者把 uB 设为管理员
    let r = await call('uA', { action: 'setMemberRole', confId: confA.id, openid: 'uB', role: 'admin' })
    assert.equal(r.ok, true, JSON.stringify(r))
    r = await call('uB', { action: 'listMine' })
    const a = r.data.list.find((c) => c._id === confA.id)
    assert.equal(a.role, 'admin')
    r = await call('uB', { action: 'adminData', confId: confA.id })
    assert.equal(r.ok, true)
    assert.equal(r.data.myRole, 'admin')
    const pend = r.data.signups.find((s) => s.status === 'pending')
    assert.ok(pend)
    // 参与者 uC 自己不能审核
    r = await call('uC', { action: 'reviewSignup', confId: confA.id, signupId: pend._id, decision: 'approve' })
    assert.equal(r.code, 'FORBIDDEN')
    // 管理员 uB 通过
    r = await call('uB', { action: 'reviewSignup', confId: confA.id, signupId: pend._id, decision: 'approve' })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.status, 'signed')
    // 重复审核被拒
    r = await call('uA', { action: 'reviewSignup', confId: confA.id, signupId: pend._id, decision: 'reject' })
    assert.equal(r.code, 'ALREADY_REVIEWED')
    // 参会证可生成
    r = await call('uC', { action: 'passInfo', confId: confA.id })
    assert.equal(r.data.pass.no, 'A0002')
    const home = await call('uC', { action: 'getHome', confId: confA.id })
    assert.equal(home.data.stats.total, 2)
    assert.equal(home.data.stats.pending, 0)
  })

  await test('管理员不能改会议信息/设管理员/删除会议；主办者可以取消管理员', async () => {
    let r = await call('uB', { action: 'saveConf', id: confA.id, form: { name: '改名', date: todayCN(), venue: 'v' } })
    assert.equal(r.code, 'FORBIDDEN')
    r = await call('uB', { action: 'setMemberRole', confId: confA.id, openid: 'uC', role: 'admin' })
    assert.equal(r.code, 'FORBIDDEN')
    r = await call('uB', { action: 'deleteConf', confId: confA.id })
    assert.equal(r.code, 'FORBIDDEN')
    r = await call('uA', { action: 'setMemberRole', confId: confA.id, openid: 'uA', role: 'admin' })
    assert.equal(r.code, 'BAD_PARAM')
    // 取消管理员
    r = await call('uA', { action: 'setMemberRole', confId: confA.id, openid: 'uB', role: 'participant' })
    assert.equal(r.ok, true)
    r = await call('uB', { action: 'adminData', confId: confA.id })
    assert.equal(r.code, 'FORBIDDEN')
    // 恢复管理员供后续使用
    r = await call('uA', { action: 'setMemberRole', confId: confA.id, openid: 'uB', role: 'admin' })
    assert.equal(r.ok, true)
  })

  await test('拒绝报名：不生成参会证、不计入统计、拒绝后可重新报名', async () => {
    await call('uD', { action: 'joinConf', confNo: confA.confNo })
    let r = await call('uD', { action: 'signup', confId: confA.id, form: { name: '赵六', org: '研究院', phone: '13600136000' } })
    assert.equal(r.data.status, 'pending')
    const no1 = r.data.no
    r = await call('uA', { action: 'reviewSignup', confId: confA.id, signupId: r.data.id, decision: 'reject' })
    assert.equal(r.ok, true)
    r = await call('uD', { action: 'getHome', confId: confA.id })
    assert.equal(r.data.mySignup, null)
    assert.equal(r.data.stats.total, 2)
    r = await call('uD', { action: 'passInfo', confId: confA.id })
    assert.equal(r.data.pass, null)
    // 重新报名：新编号不复用旧号
    r = await call('uD', { action: 'signup', confId: confA.id, form: { name: '赵六', org: '研究院', phone: '13600136000' } })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.notEqual(r.data.no, no1)
  })

  // ===== 签到码会话 =====
  let sess
  await test('签到码：刷新间隔校验（10–600 秒）与截止时间校验', async () => {
    let r = await call('uA', { action: 'startCode', confId: confA.id, refreshSeconds: 5, mode: 'manual' })
    assert.equal(r.code, 'BAD_PARAM')
    r = await call('uA', { action: 'startCode', confId: confA.id, refreshSeconds: 601, mode: 'manual' })
    assert.equal(r.code, 'BAD_PARAM')
    r = await call('uA', { action: 'startCode', confId: confA.id, refreshSeconds: 30, mode: 'deadline', expireDate: todayCN(), expireTime: '00:00' })
    assert.equal(r.code, 'BAD_PARAM')
    r = await call('uA', { action: 'startCode', confId: confA.id, refreshSeconds: 30, mode: 'deadline' })
    assert.equal(r.code, 'BAD_PARAM')
  })

  await test('生成新会话后 adminData 返回会话与码，旧会话被关闭', async () => {
    const before = await call('uA', { action: 'adminData', confId: confA.id })
    assert.equal(before.data.session.status, 'active')
    const oldRound = before.data.session.round
    let r = await call('uA', { action: 'startCode', confId: confA.id, refreshSeconds: 20, mode: 'manual' })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.round, oldRound + 1)
    assert.equal(r.data.refreshSeconds, 20)
    assert.equal(r.data.mode, 'manual')
    const d = await call('uA', { action: 'adminData', confId: confA.id })
    sess = d.data.session
    assert.equal(sess.status, 'active')
    assert.equal(sess.refreshSeconds, 20)
    assert.match(sess.code.sig, /^[A-F0-9]{10}$/)
    assert.match(sess.manualCode, /^\d{6}$/)
    const activeCount = store.data.checkin_sessions.filter((s) => s.confId === confA.id && s.status === 'active').length
    assert.equal(activeCount, 1)
  })

  await test('二维码按会话配置的间隔刷新（20 秒槽位），口令与二维码同源', async () => {
    assert.equal(sess.code.slot, Math.floor((sess.code.now - sess.startedAt) / 20000))
    assert.equal(sess.code.exp, sess.startedAt + (sess.code.slot + 1) * 20000)
    // 旧轮次的码被拒（用上一轮 round 构造合法签名）
    const payloadOld = `M|${confA.id}|${sess.round - 1}|0|ABCDEF12|${sign(confA.id, sess.round - 1, 0, 'ABCDEF12')}`
    let r = await call('uC', { action: 'checkin', confId: confA.id, payload: payloadOld })
    assert.equal(r.code, 'BAD_CODE')
    assert.match(r.msg, /失效/)
    // 伪造签名
    r = await call('uC', { action: 'checkin', confId: confA.id, payload: `M|${confA.id}|${sess.round}|${sess.code.slot}|ABCDEF12|AAAAAAAAAA` })
    assert.equal(r.code, 'BAD_CODE')
    // 错误口令
    r = await call('uC', { action: 'checkin', confId: confA.id, manualCode: '000000' === sess.manualCode ? '111111' : '000000' })
    assert.equal(r.code, 'BAD_CODE')
  })

  await test('管理员（uB）用口令签到成功；重复签到被拒', async () => {
    // uB 尚未签到
    let r = await call('uB', { action: 'checkin', confId: confA.id, manualCode: sess.manualCode })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.method, 'manual')
    r = await call('uB', { action: 'checkin', confId: confA.id, manualCode: sess.manualCode })
    assert.equal(r.code, 'ALREADY_CHECKED')
  })

  await test('扫码载荷签到（uC 用当前二维码）', async () => {
    const d = await call('uC', { action: 'getHome', confId: confA.id })
    assert.equal(d.data.session.status, 'active')
    const c = d.data.session.code
    const payload = `M|${c.confId}|${c.round}|${c.slot}|${c.nonce}|${c.sig}`
    let r = await call('uC', { action: 'checkin', confId: confA.id, payload })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.method, 'code')
  })

  await test('手动截止：立即失效，之后二维码/口令/补签/扫参会证都被拒', async () => {
    // 先让 uD 通过审核（待签到）：uD 此前重新提交的报名仍是 pending
    let r = await call('uA', { action: 'setAudit', confId: confA.id, needAudit: false })
    assert.equal(r.ok, true)
    const adm0 = await call('uA', { action: 'adminData', confId: confA.id })
    const pendD = adm0.data.signups.find((s) => s.openid === 'uD' && s.status === 'pending')
    assert.ok(pendD)
    r = await call('uA', { action: 'reviewSignup', confId: confA.id, signupId: pendD._id, decision: 'approve' })
    assert.equal(r.ok, true)
    const noD = pendD.no
    // 截止前 uD 能拿到口令
    const before = await call('uD', { action: 'getHome', confId: confA.id })
    const manual = before.data.session.manualCode
    const c = before.data.session.code
    r = await call('uA', { action: 'stopCode', confId: confA.id })
    assert.equal(r.ok, true)
    assert.equal(r.data.status, 'closed')
    r = await call('uD', { action: 'checkin', confId: confA.id, manualCode: manual })
    assert.equal(r.code, 'CODE_CLOSED')
    r = await call('uD', { action: 'checkin', confId: confA.id, payload: `M|${c.confId}|${c.round}|${c.slot}|${c.nonce}|${c.sig}` })
    assert.equal(r.code, 'CODE_CLOSED')
    r = await call('uA', { action: 'staffManualCheckin', confId: confA.id, keyword: noD })
    assert.equal(r.code, 'CODE_CLOSED')
    const pass = await call('uD', { action: 'passInfo', confId: confA.id })
    r = await call('uA', { action: 'staffCheckin', payload: `P|${pass.data.pass.signupId}|${pass.data.pass.token}` })
    assert.equal(r.code, 'CODE_CLOSED')
    const home = await call('uD', { action: 'getHome', confId: confA.id })
    assert.equal(home.data.session.status, 'closed')
  })

  await test('未生成签到码时（新会议）签到被拒 CODE_NOT_STARTED', async () => {
    const c2 = await createConf('uA', '会议乙')
    // 同一用户 uA 加入自己的另一场会并直接报名
    let r = await call('uA', { action: 'signup', confId: c2.id, form: { name: '甲本人', org: '学院', phone: '13800138000' } })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.no, 'A0001') // 新会议独立编号
    r = await call('uA', { action: 'checkin', confId: c2.id, manualCode: '123456' })
    assert.equal(r.code, 'CODE_NOT_STARTED')
    r = await call('uA', { action: 'adminData', confId: c2.id })
    assert.equal(r.data.session.status, 'none')
    assert.equal(r.data.conf.confNo.length, 6)
    assert.notEqual(r.data.conf.confNo, confA.confNo)
  })

  await test('定时自动截止：到期后状态变 expired，签到被拒 CODE_EXPIRED', async () => {
    // 截止时间以分钟为单位（HH:mm），取一个距现在至少 3 秒的整分钟边界
    const p = (n) => (n < 10 ? '0' + n : '' + n)
    let boundary = (Math.floor(Date.now() / 60000) + 1) * 60000
    if (boundary - Date.now() < 3000) boundary += 60000
    const d = new Date(boundary + 8 * 3600 * 1000)
    const date = `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`
    const time = `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
    const r = await call('uA', { action: 'startCode', confId: confA.id, refreshSeconds: 15, mode: 'deadline', expireDate: date, expireTime: time })
    assert.equal(r.ok, true, JSON.stringify(r))
    const liveView = r.data
    assert.ok(liveView.manualCode)
    assert.equal(liveView.expiresAt, boundary)
    assert.equal(r.data.mode, 'deadline')
    assert.ok(r.data.expiresAt > Date.now())
    // 等待到 expiresAt 之后
    await sleep(Math.max(0, r.data.expiresAt - Date.now()) + 200)
    const s = await call('uA', { action: 'adminData', confId: confA.id })
    assert.equal(s.data.session.status, 'expired')
    const before = { manualCode: liveView.manualCode, code: liveView.code }
    const home = await call('uD', { action: 'getHome', confId: confA.id })
    assert.equal(home.data.session.status, 'expired')
    const r2 = await call('uD', { action: 'checkin', confId: confA.id, manualCode: before.manualCode })
    assert.equal(r2.code, 'CODE_EXPIRED')
  })

  // ===== 多会议隔离 =====
  await test('两场会议数据隔离：会议乙为空议程、无报名串入', async () => {
    const a = await call('uA', { action: 'adminData', confId: confA.id })
    const b = await call('uA', { action: 'adminData', confId: (await call('uA', { action: 'listMine' })).data.list.find((c) => c.name === '会议乙')._id })
    assert.equal(a.data.signups.length > 0, true)
    assert.equal(b.data.signups.length, 1)
    assert.equal(b.data.agenda.length, 0)
    assert.equal(b.data.session.status, 'none')
  })

  let confB
  await test('同一用户报名多场会议：各自独立编号与签到状态', async () => {
    const list = (await call('uA', { action: 'listMine' })).data.list
    confB = list.find((c) => c.name === '会议乙')
    // 同一微信号 uA 在会议甲（已通过审核、尚未报名）和会议乙都报名
    let r = await call('uA', { action: 'signup', confId: confA.id, form: { name: '甲本人', org: '学院', phone: '13800138000' } })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.no, 'A0005')
    assert.equal(r.data.status, 'signed') // 前一个用例已关闭会议甲的审核
    const mine = await call('uA', { action: 'listMine' })
    const cardB = mine.data.list.find((c) => c._id === confB._id)
    assert.equal(cardB.mySignup.no, 'A0001')
    assert.equal(cardB.mySignup.status, 'signed')
    const cardA = mine.data.list.find((c) => c._id === confA.id)
    assert.equal(cardA.mySignup.no, 'A0005')
    assert.equal(cardA.mySignup.status, 'signed')
    // 会议甲审核仍开着 → uA 在甲是 pending；乙未开审核 → signed；两场各自独立
    // 两场的参会证都指向各自会议
    const passB = await call('uA', { action: 'passInfo', confId: confB._id })
    assert.equal(passB.data.pass.confName, '会议乙')
    const passA = await call('uA', { action: 'passInfo', confId: confA.id })
    assert.equal(passA.data.pass.confName, '会议甲')
    assert.notEqual(passA.data.pass.signupId, passB.data.pass.signupId)
  })

  await test('跨会议越权：管理员 uB 不能操作会议乙的议程/资料/签到码', async () => {
    let r = await call('uB', { action: 'adminData', confId: confB._id })
    assert.equal(r.code, 'FORBIDDEN')
    r = await call('uB', { action: 'startCode', confId: confB._id, refreshSeconds: 30, mode: 'manual' })
    assert.equal(r.code, 'FORBIDDEN')
    r = await call('uB', { action: 'listMaterials', confId: confB._id })
    assert.equal(r.code, 'NOT_MEMBER')
  })

  await test('资料：管理员可上传，会议成员可见，未加入者不可见；跨会议删除被拒', async () => {
    let r = await call('uB', { action: 'saveMaterial', confId: confA.id, form: { name: '手册.pdf', fileId: 'cloud://x/manual.pdf', size: 1234 } })
    assert.equal(r.ok, true, JSON.stringify(r))
    const mid = r.data.id
    r = await call('uC', { action: 'listMaterials', confId: confA.id })
    assert.equal(r.data.materials.length, 1)
    assert.equal(r.data.materials[0].url, 'https://mock/' + encodeURIComponent('cloud://x/manual.pdf'))
    r = await call('uE', { action: 'listMaterials', confId: confA.id })
    assert.equal(r.code, 'NOT_MEMBER')
    // uB 是会议甲管理员，但不能删会议乙的资料
    let r2 = await call('uA', { action: 'saveMaterial', confId: confB._id, form: { name: '乙资料', link: 'https://b.example' } })
    assert.equal(r2.ok, true)
    const midB = r2.data.id
    r = await call('uB', { action: 'deleteMaterial', id: midB })
    assert.equal(r.code, 'FORBIDDEN')
    // uA 删除甲资料成功
    r = await call('uA', { action: 'deleteMaterial', id: mid })
    assert.equal(r.ok, true)
    r = await call('uC', { action: 'listMaterials', confId: confA.id })
    assert.equal(r.data.materials.length, 0)
    // 乙资料仍在
    r = await call('uA', { action: 'listMaterials', confId: confB._id })
    assert.equal(r.data.materials.length, 1)
  })

  await test('议程：管理员可增删改；不能改其他会议的议程；删议程连带删资料', async () => {
    let r = await call('uB', { action: 'saveAgenda', confId: confA.id, form: { title: '新增议程', day: todayCN(), startTime: '16:00', endTime: '17:00' } })
    assert.equal(r.ok, true, JSON.stringify(r))
    const aid = r.data.id
    r = await call('uB', { action: 'saveAgenda', id: aid, confId: confA.id, form: { title: '新增议程-改', day: todayCN(), startTime: '16:00', endTime: '17:10' } })
    assert.equal(r.ok, true)
    // uB 试图把会议乙的议程当成本会议的来改
    const bAgenda = await call('uA', { action: 'saveAgenda', confId: confB._id, form: { title: '乙议程', day: todayCN(), startTime: '09:00', endTime: '10:00' } })
    r = await call('uB', { action: 'saveAgenda', id: bAgenda.data.id, confId: confA.id, form: { title: '篡改', day: todayCN(), startTime: '09:00', endTime: '10:00' } })
    assert.equal(r.code, 'NOT_FOUND')
    r = await call('uB', { action: 'deleteAgenda', id: bAgenda.data.id })
    assert.equal(r.code, 'FORBIDDEN')
    // 给 aid 挂资料，再删议程
    r = await call('uB', { action: 'saveMaterial', confId: confA.id, form: { name: '场次资料', link: 'https://x', agendaId: aid } })
    assert.equal(r.ok, true)
    r = await call('uB', { action: 'deleteAgenda', id: aid })
    assert.equal(r.ok, true)
    // 删除采用「追加删除标记、读取时过滤」的 RLS 友好方式：可见资料应为 0，且存在对应删除标记
    const vis = await call('uA', { action: 'listMaterials', confId: confA.id })
    assert.equal(vis.ok, true)
    assert.equal(vis.data.materials.filter((m) => m.agendaId === aid).length, 0)
    assert.ok(store.data.materials.some((m) => m.kind === 'deletion' && m.targetId))
    const a = await call('uA', { action: 'adminData', confId: confA.id })
    assert.equal(a.data.agenda.length, 8)
  })

  await test('归档会议：从列表隐藏、拒绝新报名与新成员加入，主办者可恢复', async () => {
    let r = await call('uA', { action: 'archiveConf', confId: confB._id })
    assert.equal(r.ok, true)
    const list = (await call('uA', { action: 'listMine' })).data.list
    assert.equal(list.find((c) => c._id === confB._id).status, 'archived')
    r = await call('uF', { action: 'joinConf', confNo: confB.confNo })
    assert.equal(r.code, 'ARCHIVED')
    r = await call('uA', { action: 'restoreConf', confId: confB._id })
    assert.equal(r.ok, true)
    r = await call('uF', { action: 'joinConf', confNo: confB.confNo })
    assert.equal(r.ok, true)
    r = await call('uF', { action: 'searchConf', keyword: '会议乙' })
    assert.equal(r.data.list.length, 1)
  })

  await test('删除会议：仅主办者；级联清理该会议全部数据，其他会议不受影响', async () => {
    // 再建一场会议丙用于删除
    const c3 = await createConf('uF', '会议丙')
    await call('uF', { action: 'seed', confId: c3.id })
    await call('uF', { action: 'signup', confId: c3.id, form: { name: '丙参会', org: '学院', phone: '13800138001' } })
    await call('uF', { action: 'startCode', confId: c3.id, refreshSeconds: 30, mode: 'manual' })
    await call('uF', { action: 'saveMaterial', confId: c3.id, form: { name: '丙资料', fileId: 'cloud://c/3.pdf' } })
    let r = await call('uA', { action: 'deleteConf', confId: c3.id })
    assert.equal(r.code, 'FORBIDDEN')
    r = await call('uF', { action: 'deleteConf', confId: c3.id })
    assert.equal(r.ok, true, JSON.stringify(r))
    for (const col of ['agenda', 'signups', 'checkins', 'materials', 'checkin_sessions']) {
      assert.equal((store.data[col] || []).filter((x) => x.confId === c3.id).length, 0, col + ' 未清理')
    }
    assert.equal(store.deletedFiles.indexOf('cloud://c/3.pdf') !== -1, true)
    const after = (await call('uF', { action: 'listMine' })).data.list
    assert.equal(after.some((c) => c._id === c3.id), false)
    assert.equal(after.length, 1) // uF 之前加入的会议乙仍在
    // 会议甲仍完整
    const a = await call('uA', { action: 'adminData', confId: confA.id })
    assert.equal(a.ok, true)
    assert.equal(a.data.agenda.length, 8)
    assert.ok(a.data.signups.length >= 4)
  })

  await test('退出会议：参与者可退出，退出后失去访问权；主办者不能退出', async () => {
    const list = (await call('uB', { action: 'listMine' })).data.list
    // uB 在会议甲是管理员，退出会议甲
    let r = await call('uB', { action: 'leaveConf', confId: confA.id })
    assert.equal(r.ok, true)
    r = await call('uA', { action: 'getHome', confId: confA.id })
    assert.equal(r.ok, true)
    r = await call('uB', { action: 'getHome', confId: confA.id })
    assert.equal(r.code, 'NOT_MEMBER')
    r = await call('uB', { action: 'passInfo', confId: confA.id })
    assert.equal(r.code, 'NOT_MEMBER')
    r = await call('uB', { action: 'mySignup', confId: confA.id })
    assert.equal(r.code, 'NOT_MEMBER')
    r = await call('uB', { action: 'codeStatus', confId: confA.id })
    assert.equal(r.code, 'NOT_MEMBER')
    r = await call('uA', { action: 'leaveConf', confId: confA.id })
    assert.equal(r.code, 'FORBIDDEN')
  })

  // ===== v9：针对代码审查发现的问题补回归 =====
  await test('v9 连续指定多个管理员不会把之前的管理员降级', async () => {
    const c = await createConf('uG', '授权测试会')
    for (const u of ['uH', 'uI', 'uJ']) {
      const j = await call(u, { action: 'joinConf', confNo: c.confNo })
      assert.equal(j.ok, true, JSON.stringify(j))
    }
    let r = await call('uG', { action: 'setMemberRole', confId: c.id, openid: 'uH', role: 'admin' })
    assert.equal(r.ok, true)
    r = await call('uG', { action: 'setMemberRole', confId: c.id, openid: 'uI', role: 'admin' })
    assert.equal(r.ok, true)
    r = await call('uG', { action: 'setMemberRole', confId: c.id, openid: 'uJ', role: 'admin' })
    assert.equal(r.ok, true)
    for (const u of ['uH', 'uI', 'uJ']) {
      const h = await call(u, { action: 'getHome', confId: c.id })
      assert.equal(h.ok, true)
      assert.equal(h.data.myRole, 'admin', u + ' 应为 admin，实际 ' + h.data.myRole)
    }
    // 原始会议文档里的成员条目仍保留各自的 updatedAt
    const raw = store.data.conferences.find((x) => x._id === c.id)
    for (const u of ['uH', 'uI', 'uJ']) {
      assert.ok(raw.members.find((m) => m.openid === u).updatedAt > 0, u + ' 丢了 updatedAt')
    }
    // 取消其中一个，其余仍保持 admin
    r = await call('uG', { action: 'setMemberRole', confId: c.id, openid: 'uI', role: 'participant' })
    assert.equal(r.ok, true)
    assert.equal((await call('uI', { action: 'getHome', confId: c.id })).data.myRole, 'participant')
    assert.equal((await call('uH', { action: 'getHome', confId: c.id })).data.myRole, 'admin')
    assert.equal((await call('uJ', { action: 'getHome', confId: c.id })).data.myRole, 'admin')
    // 再授权回来
    r = await call('uG', { action: 'setMemberRole', confId: c.id, openid: 'uI', role: 'admin' })
    assert.equal(r.ok, true)
    assert.equal((await call('uI', { action: 'getHome', confId: c.id })).data.myRole, 'admin')
    assert.equal((await call('uH', { action: 'getHome', confId: c.id })).data.myRole, 'admin')
  })

  await test('v9 管理员编辑议程时修改类型 kind 能生效，且兼容 v8 旧修订记录', async () => {
    const c = await createConf('uK', '议程类型会')
    await call('uL', { action: 'joinConf', confNo: c.confNo })
    await call('uK', { action: 'setMemberRole', confId: c.id, openid: 'uL', role: 'admin' })
    let r = await call('uK', { action: 'saveAgenda', confId: c.id, form: { title: '原报告', kind: '报告', day: todayCN(), startTime: '09:00', endTime: '10:00' } })
    assert.equal(r.ok, true)
    const aid = r.data.id
    // 管理员 uL 编辑别人创建的议程并改类型
    r = await call('uL', { action: 'saveAgenda', confId: c.id, id: aid, form: { title: '改成圆桌', kind: '圆桌', day: todayCN(), startTime: '09:30', endTime: '10:30' } })
    assert.equal(r.ok, true, JSON.stringify(r))
    let h = await call('uK', { action: 'getHome', confId: c.id })
    let a = h.data.agenda.find((x) => x._id === aid)
    assert.equal(a.title, '改成圆桌')
    assert.equal(a.kind, '圆桌')
    assert.equal(a.startTime, '09:30')
    // 修订记录用 event 标记，kind 保留业务类型
    const rev = store.data.agenda.find((x) => x.targetId === aid && x.event === 'revision')
    assert.ok(rev)
    assert.equal(rev.kind, '圆桌')
    // 模拟 v8 旧数据：没有 event 字段、kind 被写成 'revision'，业务类型丢失
    const raw = store.data.agenda.find((x) => x._id === aid)
    raw.kind = '报告'
    const oldRev = store.data.agenda.filter((x) => x.event === 'revision')
    for (const x of oldRev) { delete x.event; x.kind = 'revision' }
    h = await call('uK', { action: 'getHome', confId: c.id })
    a = h.data.agenda.find((x) => x._id === aid)
    assert.equal(a.title, '改成圆桌')
    assert.equal(a.kind, '报告', 'v8 旧修订不含业务类型，应保留原类型而不是 revision')
    // 旧数据上再编辑一次（v9 修订），类型恢复可改
    r = await call('uK', { action: 'saveAgenda', confId: c.id, id: aid, form: { title: '改回报告', kind: '报告', day: todayCN(), startTime: '09:30', endTime: '10:30' } })
    assert.equal(r.ok, true)
    h = await call('uK', { action: 'getHome', confId: c.id })
    a = h.data.agenda.find((x) => x._id === aid)
    assert.equal(a.title, '改回报告')
    assert.equal(a.kind, '报告')
    // 删除：v9 用 event='deletion'，旧 v8 的 kind='deletion' 也要能识别
    r = await call('uL', { action: 'deleteAgenda', id: aid })
    assert.equal(r.ok, true)
    h = await call('uK', { action: 'getHome', confId: c.id })
    assert.equal(h.data.agenda.some((x) => x._id === aid), false)
  })

  await test('v9 并发双击：同一用户同时报名只成功一次、只占一个编号', async () => {
    const c = await createConf('uM', '并发报名会')
    await call('uN', { action: 'joinConf', confNo: c.confNo })
    const form = { name: '并发者', org: '测试系', phone: '13800138002' }
    const pair = await Promise.all([
      call('uN', { action: 'signup', confId: c.id, form }),
      call('uN', { action: 'signup', confId: c.id, form })
    ])
    assert.equal(pair.filter((x) => x.ok).length, 1, JSON.stringify(pair))
    assert.equal(pair.find((x) => !x.ok).code, 'ALREADY')
    const rows = store.data.signups.filter((s) => s.confId === c.id && s.openid === 'uN')
    assert.equal(rows.length, 1)
  })

  await test('v9 并发双击：同一用户同时签到只成功一次、只写一条签到事件', async () => {
    const c = await createConf('uO', '并发签到会')
    await call('uP', { action: 'joinConf', confNo: c.confNo })
    await call('uP', { action: 'signup', confId: c.id, form: { name: '并发签到', org: '测试系', phone: '13800138003' } })
    const s = await call('uO', { action: 'startCode', confId: c.id, refreshSeconds: 60, mode: 'manual' })
    assert.equal(s.ok, true)
    const code = s.data.manualCode
    const pair = await Promise.all([
      call('uP', { action: 'checkin', confId: c.id, manualCode: code }),
      call('uP', { action: 'checkin', confId: c.id, manualCode: code })
    ])
    assert.equal(pair.filter((x) => x.ok).length, 1, JSON.stringify(pair))
    assert.equal(pair.find((x) => !x.ok).code, 'ALREADY_CHECKED')
    const events = store.data.users.filter((u) => u.kind === 'checkin' && u.signupId === store.data.signups.find((x) => x.confId === c.id).id || (u.kind === 'checkin' && u.confId === c.id))
    assert.equal(events.length, 1, '签到事件条数 ' + events.length)
    assert.equal(store.data.checkins.filter((x) => x.confId === c.id).length, 1)
  })

  await test('v9 并发审核：两个管理员同时点通过只生效一次、只写一条审核事件', async () => {
    const c = await createConf('uQ', '并发审核会')
    await call('uR', { action: 'joinConf', confNo: c.confNo })
    await call('uS', { action: 'joinConf', confNo: c.confNo })
    await call('uQ', { action: 'setAudit', confId: c.id, needAudit: true })
    await call('uQ', { action: 'setMemberRole', confId: c.id, openid: 'uR', role: 'admin' })
    const sg = await call('uS', { action: 'signup', confId: c.id, form: { name: '待审者', org: '测试系', phone: '13800138004' } })
    assert.equal(sg.ok, true, JSON.stringify(sg))
    const pair = await Promise.all([
      call('uQ', { action: 'reviewSignup', confId: c.id, signupId: sg.data.id, decision: 'approve' }),
      call('uR', { action: 'reviewSignup', confId: c.id, signupId: sg.data.id, decision: 'approve' })
    ])
    assert.equal(pair.filter((x) => x.ok).length, 1, JSON.stringify(pair))
    assert.equal(pair.find((x) => !x.ok).code, 'ALREADY_REVIEWED')
    assert.equal(store.data.users.filter((u) => u.kind === 'review' && u.confId === c.id).length, 1)
    const h = await call('uQ', { action: 'getHome', confId: c.id })
    assert.equal(h.data.stats.total, 1)
    assert.equal(h.data.stats.pending, 0)
  })

  await test('v9 签到状态接口：非成员被拒；普通成员拿不到口令和二维码载荷，管理员可以', async () => {
    const c = await createConf('uT', '状态接口会')
    await call('uU', { action: 'joinConf', confNo: c.confNo })
    await call('uT', { action: 'startCode', confId: c.id, refreshSeconds: 60, mode: 'manual' })
    // 非成员
    let r = await call('uV', { action: 'codeStatus', confId: c.id })
    assert.equal(r.code, 'NOT_MEMBER')
    // 普通成员：只有状态，无口令/载荷
    r = await call('uU', { action: 'codeStatus', confId: c.id })
    assert.equal(r.ok, true)
    assert.equal(r.data.session.status, 'active')
    assert.equal(r.data.session.manualCode, undefined)
    assert.equal(r.data.session.code, undefined)
    // 管理员/主办者：完整数据
    r = await call('uT', { action: 'codeStatus', confId: c.id })
    assert.equal(r.ok, true)
    assert.match(r.data.session.manualCode, /^\d{6}$/)
    assert.ok(r.data.session.code && r.data.session.code.sig)
    // 非成员其它入口
    r = await call('uV', { action: 'mySignup', confId: c.id })
    assert.equal(r.code, 'NOT_MEMBER')
    r = await call('uV', { action: 'passInfo', confId: c.id })
    assert.equal(r.code, 'NOT_MEMBER')
  })

  // ===== v13：参与者取消（删除）自己的报名记录 =====
  await test('v13 已报名未签到：本人可取消，列表/首页/参会证都消失、不计统计，可重新报名拿到新编号', async () => {
    const c = await createConf('uV1', '取消报名测试会')
    await call('uP1', { action: 'joinConf', confNo: c.confNo })
    const form = { name: '甲同学', org: '软实', phone: '13800138005' }
    let r = await call('uP1', { action: 'signup', confId: c.id, form })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.no, 'A0001')
    const oldId = r.data.id
    assert.equal((await call('uP1', { action: 'getHome', confId: c.id })).data.stats.total, 1)
    // 取消
    r = await call('uP1', { action: 'cancelSignup', confId: c.id })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.status, 'cancelled')
    assert.equal(r.data.id, oldId)
    assert.equal(r.data.no, 'A0001')
    // 参与者自己的各个入口都不再显示
    const mine = await call('uP1', { action: 'listMine' })
    const row = mine.data.list.find((x) => x._id === c.id)
    assert.equal(row.mySignup, null)
    const h = await call('uP1', { action: 'getHome', confId: c.id })
    assert.equal(h.data.mySignup, null)
    assert.equal(h.data.stats.total, 0)
    assert.equal(h.data.stats.checked, 0)
    assert.equal(h.data.stats.pending, 0)
    assert.equal(h.data.pendingCount, 0)
    assert.equal((await call('uP1', { action: 'mySignup', confId: c.id })).data.signup, null)
    assert.equal((await call('uP1', { action: 'passInfo', confId: c.id })).data.pass, null)
    // 主办者端保留历史记录，状态为已取消，不计入已报名/到会率
    let ad = await call('uV1', { action: 'adminData', confId: c.id })
    let rec = ad.data.signups.find((s) => s._id === oldId)
    assert.ok(rec)
    assert.equal(rec.status, 'cancelled')
    assert.ok(rec.cancelledAt > 0)
    assert.equal(ad.data.signups.filter((s) => s.status === 'signed' || s.status === 'checked').length, 0)
    // 重复取消：当前已经没有可取消的记录
    r = await call('uP1', { action: 'cancelSignup', confId: c.id })
    assert.equal(r.code, 'NOT_FOUND')
    // 可重新报名：新记录、新编号；历史取消记录还在
    r = await call('uP1', { action: 'signup', confId: c.id, form })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.notEqual(r.data.id, oldId)
    assert.equal(r.data.no, 'A0002')
    assert.equal(r.data.status, 'signed')
    const h2 = await call('uP1', { action: 'getHome', confId: c.id })
    assert.equal(h2.data.mySignup._id, r.data.id)
    assert.equal(h2.data.stats.total, 1)
    assert.equal((await call('uP1', { action: 'passInfo', confId: c.id })).data.pass.no, 'A0002')
    ad = await call('uV1', { action: 'adminData', confId: c.id })
    assert.equal(ad.data.signups.filter((s) => s.status === 'cancelled').length, 1)
    assert.equal(ad.data.signups.filter((s) => s.status === 'signed').length, 1)
    assert.equal(ad.data.signups.find((s) => s._id === oldId).status, 'cancelled')
    // 已重新报名后不能重复报名
    r = await call('uP1', { action: 'signup', confId: c.id, form })
    assert.equal(r.code, 'ALREADY')
    // 发给自己的报名事件记在本人名下，原报名文档保持原样（只读历史）
    assert.equal(store.data.signups.find((s) => s._id === oldId).status, 'signed')
  })

  await test('v13 待审核可取消：待审角标清零、不能再被审核；取消后可重新报名再审核通过', async () => {
    const c = await createConf('uV2', '待审取消测试会')
    await call('uP2', { action: 'joinConf', confNo: c.confNo })
    await call('uP3', { action: 'joinConf', confNo: c.confNo })
    await call('uV2', { action: 'setAudit', confId: c.id, needAudit: true })
    const form = { name: '乙同学', org: '软实', phone: '13800138006' }
    let r = await call('uP2', { action: 'signup', confId: c.id, form })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.status, 'pending')
    const pendingId = r.data.id
    let ad = await call('uV2', { action: 'adminData', confId: c.id })
    assert.equal(ad.data.signups.filter((s) => s.status === 'pending').length, 1)
    r = await call('uP2', { action: 'cancelSignup', confId: c.id })
    assert.equal(r.ok, true, JSON.stringify(r))
    ad = await call('uV2', { action: 'adminData', confId: c.id })
    assert.equal(ad.data.signups.filter((s) => s.status === 'pending').length, 0)
    assert.equal(ad.data.signups.find((s) => s._id === pendingId).status, 'cancelled')
    const h = await call('uV2', { action: 'getHome', confId: c.id })
    assert.equal(h.data.stats.pending, 0)
    assert.equal(h.data.pendingCount, 0)
    assert.equal((await call('uP3', { action: 'getHome', confId: c.id })).data.stats.pending, 0)
    // 已取消的报名不能再被通过或拒绝（不会生成参会证）
    r = await call('uV2', { action: 'reviewSignup', confId: c.id, signupId: pendingId, decision: 'approve' })
    assert.equal(r.ok, false)
    assert.equal(r.code, 'ALREADY_REVIEWED')
    assert.equal((await call('uP3', { action: 'getHome', confId: c.id })).data.stats.pending, 0)
    assert.equal((await call('uP2', { action: 'passInfo', confId: c.id })).data.pass, null)
    // 重新报名 → 新编号 A0002、待审核；审核通过后可正常参会与签到
    r = await call('uP2', { action: 'signup', confId: c.id, form })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.no, 'A0002')
    assert.notEqual(r.data.id, pendingId)
    r = await call('uV2', { action: 'reviewSignup', confId: c.id, signupId: r.data.id, decision: 'approve' })
    assert.equal(r.ok, true)
    assert.equal((await call('uP2', { action: 'passInfo', confId: c.id })).data.pass.no, 'A0002')
  })

  await test('v13 只有本人能取消：非成员/未登录被拒；他人伪造 signupId、openid、confId 均无效', async () => {
    const c = await createConf('uV3', '越权取消测试会')
    const other = await createConf('uV4', '另一场会')
    for (const u of ['uP4', 'uP5']) await call(u, { action: 'joinConf', confNo: c.confNo })
    await call('uP5', { action: 'joinConf', confNo: other.confNo })
    let r = await call('uP4', { action: 'signup', confId: c.id, form: { name: '丙同学', org: '软实', phone: '13800138007' } })
    assert.equal(r.ok, true, JSON.stringify(r))
    const mineId = r.data.id
    const before = store.data.users.filter((u) => u.kind === 'cancel').length
    // 同会议另一参与者：没有自己的报名 → NOT_FOUND，即使伪造了别人的 signupId/openid
    r = await call('uP5', { action: 'cancelSignup', confId: c.id, signupId: mineId, openid: 'uP4', targetOpenid: 'uP4', id: mineId })
    assert.equal(r.code, 'NOT_FOUND')
    // 拿别的会议 confId 调也不能动本人这场会议的记录
    r = await call('uP5', { action: 'cancelSignup', confId: other.id, signupId: mineId, openid: 'uP4' })
    assert.equal(r.code, 'NOT_FOUND')
    // 主办者调用该接口只会作用于自己（没报名 → NOT_FOUND），不能借此删除参与者的报名
    r = await call('uV3', { action: 'cancelSignup', confId: c.id, signupId: mineId, openid: 'uP4' })
    assert.equal(r.code, 'NOT_FOUND')
    // 非成员、未登录、缺会议 ID
    r = await call('uOutsider', { action: 'cancelSignup', confId: c.id, signupId: mineId })
    assert.equal(r.code, 'NOT_MEMBER')
    r = await call('', { action: 'cancelSignup', confId: c.id })
    assert.equal(r.code, 'NO_LOGIN')
    r = await call('uP4', { action: 'cancelSignup' })
    assert.equal(r.code, 'BAD_PARAM')
    // 本人记录毫发无损，也没有多出取消事件
    assert.equal(store.data.users.filter((u) => u.kind === 'cancel').length, before)
    assert.equal((await call('uP4', { action: 'getHome', confId: c.id })).data.mySignup._id, mineId)
    // 同一用户在不同会议各自独立：uP5 在会议 others 的报名取消不影响 uP4
    r = await call('uP5', { action: 'signup', confId: other.id, form: { name: '丁同学', org: '软实', phone: '13800138008' } })
    assert.equal(r.ok, true, JSON.stringify(r))
    const oId = r.data.id
    r = await call('uP5', { action: 'cancelSignup', confId: c.id })
    assert.equal(r.code, 'NOT_FOUND')
    assert.equal((await call('uP5', { action: 'getHome', confId: other.id })).data.mySignup._id, oId)
    assert.equal((await call('uP4', { action: 'getHome', confId: c.id })).data.mySignup._id, mineId)
  })

  await test('v13 已签到不能取消：保留签到记录与到会率；取消后的旧记录不能签到、不能被补签或核验', async () => {
    const c = await createConf('uV5', '签到后取消测试会')
    for (const u of ['uP6', 'uP7']) await call(u, { action: 'joinConf', confNo: c.confNo })
    const form = (name, phone) => ({ name, org: '软实', phone })
    let r = await call('uP6', { action: 'signup', confId: c.id, form: form('戊同学', '13800138009') })
    assert.equal(r.ok, true)
    const checkedId = r.data.id
    r = await call('uP7', { action: 'signup', confId: c.id, form: form('己同学', '13800138010') })
    assert.equal(r.ok, true)
    const cancelledId = r.data.id
    let sess = await call('uV5', { action: 'startCode', confId: c.id, refreshSeconds: 60, mode: 'manual' })
    assert.equal(sess.ok, true, JSON.stringify(sess))
    r = await call('uP6', { action: 'checkin', confId: c.id, manualCode: sess.data.manualCode })
    assert.equal(r.ok, true, JSON.stringify(r))
    const passBefore = (await call('uP6', { action: 'passInfo', confId: c.id })).data.pass
    assert.ok(passBefore)
    // 已签到：拒绝取消，仍为已签到并生成参会证
    r = await call('uP6', { action: 'cancelSignup', confId: c.id })
    assert.equal(r.ok, false)
    assert.equal(r.code, 'ALREADY_CHECKED')
    let h = await call('uP6', { action: 'getHome', confId: c.id })
    assert.equal(h.data.mySignup.status, 'checked')
    assert.equal(h.data.stats.total, 2)
    assert.equal(h.data.stats.checked, 1)
    assert.equal((await call('uP6', { action: 'passInfo', confId: c.id })).data.pass.token, passBefore.token)
    // uP7 取消后不能再签到、不能被补签、旧参会证二维码不能被工作人员核验
    const pass7 = (await call('uP7', { action: 'passInfo', confId: c.id })).data.pass
    r = await call('uP7', { action: 'cancelSignup', confId: c.id })
    assert.equal(r.ok, true, JSON.stringify(r))
    r = await call('uP7', { action: 'checkin', confId: c.id, manualCode: sess.data.manualCode })
    assert.equal(r.ok, false)
    assert.equal(r.code, 'NOT_SIGNED')
    r = await call('uP7', { action: 'checkin', confId: c.id, token: pass7.token, mode: 'pass' })
    assert.equal(r.code, 'NOT_SIGNED')
    r = await call('uV5', { action: 'staffManualCheckin', confId: c.id, keyword: 'A0002' })
    assert.equal(r.code, 'NOT_FOUND')
    r = await call('uV5', { action: 'staffCheckin', payload: `P|${cancelledId}|${pass7.token}` })
    assert.equal(r.code, 'BAD_PASS')
    assert.equal(store.data.users.filter((u) => u.kind === 'checkin' && u.signupId === cancelledId).length, 0)
    // 已签到的那条仍可工作人员补签查询到（已签到提示），数据未受影响
    r = await call('uV5', { action: 'staffManualCheckin', confId: c.id, keyword: 'A0001' })
    assert.equal(r.code, 'ALREADY_CHECKED')
    // 主办者统计与列表：1 条已签到 + 1 条已取消
    const ad = await call('uV5', { action: 'adminData', confId: c.id })
    assert.equal(ad.data.signups.find((s) => s._id === checkedId).status, 'checked')
    assert.equal(ad.data.signups.find((s) => s._id === cancelledId).status, 'cancelled')
    h = await call('uV5', { action: 'getHome', confId: c.id })
    assert.equal(h.data.stats.total, 1)
    assert.equal(h.data.stats.checked, 1)
    // 已签到者再次报名被拒，编号不回收
    r = await call('uP6', { action: 'signup', confId: c.id, form: form('戊同学', '13800138009') })
    assert.equal(r.code, 'ALREADY')
    r = await call('uP7', { action: 'signup', confId: c.id, form: form('己同学', '13800138010') })
    assert.equal(r.ok, true, JSON.stringify(r))
    assert.equal(r.data.no, 'A0003')
  })

  await test('v13 并发：同一报名连续点两次取消只成功一次；取消与签到同时到达只有一个生效', async () => {
    const c = await createConf('uV6', '并发取消失败测试会')
    for (const u of ['uP8', 'uP9']) await call(u, { action: 'joinConf', confNo: c.confNo })
    await call('uV6', { action: 'startCode', confId: c.id, refreshSeconds: 60, mode: 'manual' })
    const code = (await call('uV6', { action: 'codeStatus', confId: c.id })).data.session.manualCode
    const form = (name, phone) => ({ name, org: '软实', phone })
    // 1) 两次取消并发
    let r = await call('uP8', { action: 'signup', confId: c.id, form: form('庚同学', '13800138011') })
    assert.equal(r.ok, true)
    const id8 = r.data.id
    const pair = await Promise.all([
      call('uP8', { action: 'cancelSignup', confId: c.id }),
      call('uP8', { action: 'cancelSignup', confId: c.id })
    ])
    assert.equal(pair.filter((x) => x.ok).length, 1, JSON.stringify(pair))
    assert.equal(pair.find((x) => !x.ok).code, 'NOT_FOUND')
    assert.equal(store.data.users.filter((u) => u.kind === 'cancel' && u.signupId === id8).length, 1)
    assert.equal((await call('uP8', { action: 'getHome', confId: c.id })).data.mySignup, null)
    // 2) 取消与签到并发：无论谁先拿到锁，最终状态都与唯一成功的那次操作一致
    for (const round of [0, 1]) {
      const u = 'uRace' + round
      await call(u, { action: 'joinConf', confNo: c.confNo })
      r = await call(u, { action: 'signup', confId: c.id, form: form('并发者' + round, '1380013801' + (2 + round)) })
      assert.equal(r.ok, true, JSON.stringify(r))
      const sid = r.data.id
      const [a, b] = await Promise.all([
        call(u, { action: 'cancelSignup', confId: c.id }),
        call(u, { action: 'checkin', confId: c.id, manualCode: code })
      ])
      assert.equal([a, b].filter((x) => x.ok).length, 1, JSON.stringify({ round, a, b }))
      // 取消成功时 getHome 的 mySignup 为 null；签到成功时为 checked
      const mine = (await call(u, { action: 'getHome', confId: c.id })).data.mySignup
      const cancelEvents = store.data.users.filter((x) => x.kind === 'cancel' && x.signupId === sid).length
      const checkEvents = store.data.users.filter((x) => x.kind === 'checkin' && x.signupId === sid).length
      if (a.ok) {
        assert.equal(b.code, 'NOT_SIGNED')
        assert.equal(mine, null)
        assert.equal(cancelEvents, 1)
        assert.equal(checkEvents, 0)
      } else {
        assert.equal(a.code, 'ALREADY_CHECKED')
        assert.equal(b.ok, true)
        assert.equal(mine.status, 'checked')
        assert.equal(cancelEvents, 0)
        assert.equal(checkEvents, 1)
      }
    }
  })

  await test('非法 action 返回 NO_ACTION；无 OPENID 拒绝登录类操作', async () => {
    let r = await call('uA', { action: 'nope' })
    assert.equal(r.code, 'NO_ACTION')
    r = await call('', { action: 'listMine' })
    assert.equal(r.code, 'NO_LOGIN')
  })

  console.log(`\n${passed} passed, ${failed} failed`)
})().catch((e) => { console.error('SUITE ERROR', e); process.exitCode = 1 })
