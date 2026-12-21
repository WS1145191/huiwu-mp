// v8: 交互状态配色核对——只改模拟器运行时内存/弹层显隐，不写任何云端数据
// 覆盖：首页两个底部弹层、管理端各 tab、全屏投屏层、签到「等待签到」浅蓝头 + 扫码框、报名表单浅蓝页头
const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const shot = async (mp, name) => { await sleep(900); await mp.screenshot({ path: __dirname + '/v8-' + name + '.png' }) }
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    // ---------- 1) 首页：创建会议弹层 / 加入会议弹层 ----------
    await mp.reLaunch('/pages/index/index'); await sleep(2800)
    console.log('index pages', JSON.stringify(await mp.evaluate(function () { return getCurrentPages().map((p) => p.route) })))
    console.log('openCreate', JSON.stringify(await mp.evaluate(function () {
      const ps = getCurrentPages(); let vm = null
      for (let i = ps.length - 1; i >= 0; i--) if (ps[i].route === 'pages/index/index') { vm = ps[i].$vm; break }
      vm.openCreate(); return { show: vm.createShow, hasFn: typeof vm.openCreate }
    })))
    await sleep(900); await shot(mp, 'index-create-sheet')
    console.log('openJoin', JSON.stringify(await mp.evaluate(function () {
      const ps = getCurrentPages(); let vm = null
      for (let i = ps.length - 1; i >= 0; i--) if (ps[i].route === 'pages/index/index') { vm = ps[i].$vm; break }
      vm.createShow = false; vm.openJoin(); return { show: vm.joinShow }
    })))
    await sleep(900); await shot(mp, 'index-join-sheet')
    await mp.evaluate(function () {
      const ps = getCurrentPages(); let vm = null
      for (let i = ps.length - 1; i >= 0; i--) if (ps[i].route === 'pages/index/index') { vm = ps[i].$vm; break }
      vm.joinShow = false; return true
    })
    await sleep(500)

    // ---------- 2) 管理端：议程 / 资料 / 成员 / 会议设置 ----------
    await mp.navigateTo('/pages/admin/admin'); await sleep(2800)
    for (const tab of ['agenda', 'material', 'members', 'conf']) {
      console.log(tab, JSON.stringify(await mp.evaluate(function (t) { const vm = getCurrentPages().slice(-1)[0].$vm; vm.tab = t; return { tab: vm.tab, role: vm.myRole } }, tab)))
      await sleep(1600); await shot(mp, 'admin-' + tab)
    }
    // ---------- 3) 全屏投屏层 ----------
    await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.tab = 'board'; return vm.tab })
    await sleep(1500)
    console.log('board', JSON.stringify(await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.showBoard(); return { boardMode: vm.boardMode, session: vm.sessionState } })))
    await sleep(1400); await shot(mp, 'admin-board')
    console.log('board off', JSON.stringify(await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.hideBoard(); return { boardMode: vm.boardMode, keepOn: vm.keepOn } })))
    await sleep(800)

    // ---------- 4) 签到页「等待签到」：只改内存 ----------
    await mp.reLaunch('/pages/checkin/checkin'); await sleep(2600)
    console.log('checkin patched', JSON.stringify(await mp.evaluate(function () {
      const ps = getCurrentPages(); let vm = null
      for (let i = ps.length - 1; i >= 0; i--) if (ps[i].route === 'pages/checkin/checkin') { vm = ps[i].$vm; break }
      if (!vm) return { err: 'no checkin page', pages: ps.map((p) => p.route) }
      if (vm.mySignup) vm.mySignup.status = 'signed'
      vm.sessionState = 'active'
      return { status: vm.mySignup && vm.mySignup.status, session: vm.sessionState, stateClass: vm.stateClass, title: vm.stateTitle }
    })))
    await sleep(1200); await shot(mp, 'checkin-wait')
    await mp.pageScrollTo(300); await sleep(900); await shot(mp, 'checkin-wait-scan')

    // ---------- 5) 报名页表单：只改内存，不提交 ----------
    await mp.reLaunch('/pages/signup/signup'); await sleep(2600)
    console.log('signup form', JSON.stringify(await mp.evaluate(function () {
      const ps = getCurrentPages(); let vm = null
      for (let i = ps.length - 1; i >= 0; i--) if (ps[i].route === 'pages/signup/signup') { vm = ps[i].$vm; break }
      if (!vm) return { err: 'no signup page', pages: ps.map((p) => p.route) }
      vm.done = false; vm.pending = false; return { done: vm.done, hasConf: !!vm.conf }
    })))
    await sleep(1000); await shot(mp, 'signup-form')

    // 回到首页，停在干净状态（重新加载会从云端恢复真实状态）
    await mp.reLaunch('/pages/index/index'); await sleep(2500)
    console.log('final', JSON.stringify(await mp.evaluate(function () { return getCurrentPages().map((p) => p.route) })))
  } catch (e) { console.log('ERR', String(e && e.stack || e)) } finally { await mp.disconnect() }
})()


