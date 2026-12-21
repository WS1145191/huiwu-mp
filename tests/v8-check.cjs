// v8 检查：分享卡片路径、从分享进入自动弹「加入会议」、待审核角标（均只读或改运行时内存，不写云端）
const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const shot = async (mp, name) => { await sleep(900); await mp.screenshot({ path: __dirname + '/v8-check-' + name + '.png' }) }
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    // 1) 首页：分享卡片
    await mp.reLaunch('/pages/index/index'); await sleep(2600)
    console.log('index share', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      const r = vm.onShareAppMessage()
      const t = vm.onShareTimeline ? vm.onShareTimeline() : null
      return { title: r && r.title, path: r && r.path, timelineQuery: t && t.query }
    })))

    // 2) 首页：待审核角标（只改运行时 list[0].pendingCount）
    console.log('index badge', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      vm.list[0].pendingCount = 2
      return { pendingCount: vm.list[0].pendingCount, hasManaged: vm.hasManaged }
    })))
    await shot(mp, 'index-pending-badge')

    // 3) 从好友分享卡片进入：reLaunch 带 joinNo / joinName
    await mp.reLaunch('/pages/index/index?joinNo=914485&joinName=' + encodeURIComponent('人工智能与大数据学术研讨会')); await sleep(2800)
    console.log('share-enter', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      return { joinShow: vm.joinShow, joinKeyword: vm.joinKeyword, joinMsg: vm.joinMsg, joinHits: vm.joinHits.length, joinName: vm.pendingJoinName }
    })))
    await shot(mp, 'index-share-enter')

    // 4) 首页：分享卡片 + 会议号/简介去重后的实拍
    await mp.reLaunch('/pages/home/home'); await sleep(2600)
    console.log('home share', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      const r = vm.onShareAppMessage()
      return { conf: vm.conf && vm.conf.name, title: r && r.title, path: r && r.path }
    })))
    await mp.pageScrollTo(560); await sleep(900); await shot(mp, 'home-bottom-dedup')

    // 5) 管理端：待审核角标（运行时内存）
    await mp.navigateTo('/pages/admin/admin'); await sleep(2800)
    console.log('admin badge', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      vm.pendingBadge = 2
      return { pendingBadge: vm.pendingBadge, pendingCount: vm.pendingCount, tabCount: 6 }
    })))
    await shot(mp, 'admin-badge')

    // 回到首页，恢复干净状态
    await mp.reLaunch('/pages/index/index'); await sleep(2500)
    console.log('final', JSON.stringify(await mp.evaluate(function () { return getCurrentPages().map((p) => p.route) })))
  } catch (e) { console.log('ERR', String(e && e.stack || e)) } finally { await mp.disconnect() }
})()
