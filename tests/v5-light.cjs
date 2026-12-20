// v5: 浅蓝试验截图——我的会议（主页）与会议首页
const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    await mp.reLaunch('/pages/index/index'); await sleep(2800)
    const s1 = await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; return { route: vm.route, list: (vm.list || []).map((c) => c.name) } })
    console.log('index', JSON.stringify(s1))
    await mp.screenshot({ path: __dirname + '/v5-index-light.png' })

    const cur = await mp.evaluate(function () { return wx.getStorageSync('hw_current_conf') || '' })
    console.log('current conf', JSON.stringify(cur))
    if (cur) {
      await mp.navigateTo('/pages/home/home'); await sleep(2800)
      const s2 = await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; return { route: vm.route, conf: vm.conf && vm.conf.name, role: vm.myRole } })
      console.log('home', JSON.stringify(s2))
      await mp.screenshot({ path: __dirname + '/v5-home-light.png' })
      // 滚到底看看下半部分卡片
      await mp.pageScrollTo(400); await sleep(800)
      await mp.screenshot({ path: __dirname + '/v5-home-light-scrolled.png' })
    }
    await mp.reLaunch('/pages/index/index'); await sleep(2200)
    console.log('back at index')
  } catch (e) { console.log('ERR', String(e && e.stack || e)) } finally { await mp.disconnect() }
})()
