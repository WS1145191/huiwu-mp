// v5b: 主页两屏配色对比截图，前缀由命令行传入（v5b-blue / v5c-cyan）
const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const prefix = process.argv[2] || 'v5b-blue'
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    await mp.reLaunch('/pages/index/index'); await sleep(3000)
    const s1 = await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; return { route: vm.route, list: (vm.list || []).map((c) => c.name) } })
    console.log('index', JSON.stringify(s1))
    await mp.screenshot({ path: __dirname + '/' + prefix + '-index.png' })

    const cur = await mp.evaluate(function () { return wx.getStorageSync('hw_current_conf') || '' })
    console.log('current conf', JSON.stringify(cur))
    if (cur) {
      await mp.navigateTo('/pages/home/home'); await sleep(3000)
      const s2 = await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; return { route: vm.route, conf: vm.conf && vm.conf.name, role: vm.myRole } })
      console.log('home', JSON.stringify(s2))
      await mp.screenshot({ path: __dirname + '/' + prefix + '-home.png' })
      // 回到主页第一屏，模拟器停在「我的会议」
      await mp.navigateBack(); await sleep(1800)
    }
    const s3 = await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; return { route: vm.route } })
    console.log('end', JSON.stringify(s3))
  } catch (e) { console.log('ERR', String(e && e.stack || e)) } finally { await mp.disconnect() }
})()
