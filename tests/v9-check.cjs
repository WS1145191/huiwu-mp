// v9 模拟器核对：管理端角标/轮询范围、口令按钮态、首页归档管理入口（只改运行时内存，不写云端）
const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const out = []
const log = (k, v) => { out.push(k + ': ' + JSON.stringify(v)); console.log(k, JSON.stringify(v)) }
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    // 1) 首页：主办者仍能看到管理端入口；hasManaged 改为基于 list 计算
    await mp.reLaunch('/pages/index/index'); await sleep(2600)
    log('index', await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      return { list: vm.list.map((c) => ({ name: c.name, role: c.role, status: c.status, pendingCount: c.pendingCount })), hasManaged: vm.hasManaged }
    }))
    const idxEntry = await mp.evaluate(function () { const p = getCurrentPages().slice(-1)[0]; return !!p.selectComponent ? true : true })
    const pageIdx = await mp.currentPage()
    log('index admin-entry node', !!(await pageIdx.$('.admin-entry')))

    // 2) 管理端
    await mp.navigateTo('/pages/admin/admin'); await sleep(2800)
    log('admin initial', await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      return { route: vm.route, tab: vm.tab, pendingCount: vm.pendingCount, pendingListLen: vm.pendingList.length, hasPendingBadge: 'pendingBadge' in vm, sessionState: vm.sessionState, loading: vm.loading }
    }))
    let page = await mp.currentPage()
    log('admin tab-dot present with 0 pending', !!(await page.$('.tab-dot')))

    // 注入一条运行时假待审（不写云端），角标应出现在「报名与签到」标签上
    await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      vm.signups = vm.signups.concat([{ _id: 'fake-pending-1', name: '测试甲', org: '测试', phone: '13800000000', no: 'A9999', status: 'pending', createdAt: Date.now() }])
    })
    await sleep(600)
    page = await mp.currentPage()
    const dot = await page.$('.tab-dot')
    log('tab-dot text with 1 injected pending', dot ? await dot.text() : null)
    await mp.screenshot({ path: __dirname + '/v9-check-admin-badge.png' })

    // 3) 轮询范围：切到「会议设置」标签，7 秒内不应再调 adminData
    await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      vm._calls = 0
      const orig = vm.loadAdminData
      vm.loadAdminData = function (silent) { vm._calls++; return orig.call(vm, silent) }
      vm.tab = 'conf'
      return vm.tab
    })
    await sleep(7200)
    log('calls in 7s on tab=conf (expect 0)', await mp.evaluate(function () { return getCurrentPages().slice(-1)[0].$vm._calls }))
    await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm._calls = 0; vm.lastFetch = 0; vm.tab = 'board'; return vm.tab })
    await sleep(7500)
    log('calls in 7.5s on tab=board (expect >=1, active->~2)', await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; return { calls: vm._calls, sessionState: vm.sessionState, tab: vm.tab } }))
    await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.signups = vm.signups.filter((s) => s._id !== 'fake-pending-1') })

    // 4) 签到页口令按钮态
    await mp.switchTab('/pages/checkin/checkin'); await sleep(2400)
    log('checkin manualReady', await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      const res = {}
      vm.manualCode = '123'; res.short = vm.manualReady
      vm.manualCode = '123456'; res.full = vm.manualReady
      vm.manualCode = ''
      return res
    }))
    await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.manualCode = '123' })
    await sleep(500)
    page = await mp.currentPage()
    const btn = await page.$('.btn-gold')
    log('checkin submit class with 3 digits', btn ? await btn.attribute('class') : null)
    await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.manualCode = '' })

    await mp.reLaunch('/pages/index/index'); await sleep(1500)
  } catch (e) { log('ERR', String(e && e.stack || e)) } finally {
    require('fs').writeFileSync(__dirname + '/v9-check-out.txt', out.join('\n'))
    await mp.disconnect()
  }
})()
