// v4: 单字图标清理后的截图核对（home / checkin / admin / index / agenda / material / pass / signup）
const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const shot = async (mp, name) => { await sleep(900); await mp.screenshot({ path: __dirname + '/v4-' + name + '.png' }) }
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    const route = async () => mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; return { route: vm.route, conf: vm.conf && vm.conf.name, role: vm.myRole || '' } })
    // 先确保当前会议 id 存在（此前测试留下的 1145）
    const cur = await mp.evaluate(function () { return wx.getStorageSync('hw_current_conf') || '' })
    console.log('current conf id', JSON.stringify(cur))
    if (!cur) {
      // 从首页列表点进第一场会议
      await mp.reLaunch('/pages/index/index'); await sleep(2500)
      const idx = await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; const c = (vm.list || [])[0]; return c ? c._id : '' })
      console.log('pick from list', JSON.stringify(idx))
      if (idx) await mp.evaluate(function (id) { wx.setStorageSync('hw_current_conf', id); return true }, idx)
    }
    await mp.reLaunch('/pages/home/home'); await sleep(2600)
    console.log('home', JSON.stringify(await route()))
    await shot(mp, 'home')

    // 首页顶部（滚动到顶）与滚动后
    await mp.pageScrollTo(0); await sleep(600)

    await mp.switchTab('/pages/checkin/checkin'); await sleep(2600)
    console.log('checkin', JSON.stringify(await route()))
    await shot(mp, 'checkin')

    await mp.switchTab('/pages/agenda/agenda'); await sleep(2600)
    console.log('agenda', JSON.stringify(await route()))
    await shot(mp, 'agenda')

    await mp.switchTab('/pages/material/material'); await sleep(2600)
    console.log('material', JSON.stringify(await route()))
    await shot(mp, 'material')

    await mp.switchTab('/pages/index/index'); await sleep(2600)
    console.log('index', JSON.stringify(await route()))
    await shot(mp, 'index')

    await mp.navigateTo('/pages/admin/admin'); await sleep(3000)
    console.log('admin', JSON.stringify(await route()))
    await shot(mp, 'admin')

    await mp.navigateTo('/pages/pass/pass'); await sleep(2600)
    console.log('pass', JSON.stringify(await route()))
    await shot(mp, 'pass')

    await mp.navigateTo('/pages/signup/signup'); await sleep(2600)
    console.log('signup', JSON.stringify(await route()))
    await shot(mp, 'signup')

    // 回到首页，停在干净状态
    await mp.reLaunch('/pages/index/index'); await sleep(2500)
    console.log('final', JSON.stringify(await route()))
  } catch (e) { console.log('ERR', String(e && e.stack || e)) } finally { await mp.disconnect() }
})()
