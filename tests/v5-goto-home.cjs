const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    const cur = await mp.evaluate(function () { return wx.getStorageSync('hw_current_conf') || '' })
    console.log('cur', JSON.stringify(cur))
    await mp.navigateTo('/pages/home/home'); await sleep(2600)
    const s = await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; return { route: vm.route, conf: vm.conf && vm.conf.name } })
    console.log(JSON.stringify(s))
  } catch (e) { console.log('ERR', String(e && e.stack || e)) } finally { await mp.disconnect() }
})()
