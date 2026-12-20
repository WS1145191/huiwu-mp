// v6: 全站统一「浅蓝加深」后的逐页截图核对（home / checkin / admin / index / agenda / material / pass / signup）
// 只读页面状态与截图，不改任何云端数据
const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const shot = async (mp, name) => { await sleep(900); await mp.screenshot({ path: __dirname + '/v6-' + name + '.png' }) }
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    const route = async () => mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; return { route: vm.route, conf: vm.conf && vm.conf.name, role: vm.myRole || '', tab: vm.tab || '' } })
    const cur = await mp.evaluate(function () { return wx.getStorageSync('hw_current_conf') || '' })
    console.log('current conf id', JSON.stringify(cur))

    await mp.reLaunch('/pages/index/index'); await sleep(2800)
    console.log('index', JSON.stringify(await route()))
    await shot(mp, 'index')

    await mp.reLaunch('/pages/home/home'); await sleep(2800)
    console.log('home', JSON.stringify(await route()))
    await shot(mp, 'home')

    await mp.switchTab('/pages/agenda/agenda'); await sleep(2600)
    console.log('agenda', JSON.stringify(await route()))
    await shot(mp, 'agenda')

    await mp.switchTab('/pages/material/material'); await sleep(2600)
    console.log('material', JSON.stringify(await route()))
    await shot(mp, 'material')

    await mp.switchTab('/pages/checkin/checkin'); await sleep(2600)
    console.log('checkin', JSON.stringify(await route()))
    await shot(mp, 'checkin')

    await mp.switchTab('/pages/index/index'); await sleep(2600)
    console.log('index again', JSON.stringify(await route()))

    // 管理端（含报名名单）可能显示真实参会人姓名与手机号，默认不截图；确需截图时加 --with-admin 自行保管
    if (process.argv.includes('--with-admin')) {
      await mp.navigateTo('/pages/admin/admin'); await sleep(3000)
      console.log('admin', JSON.stringify(await route()))
      await shot(mp, 'admin')
      await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.tab = 'signups'; return vm.tab })
      await sleep(1500)
      console.log('admin signups', JSON.stringify(await route()))
      await shot(mp, 'admin-signups')
    }

    // 参会证截图含核验二维码，默认不落盘；确需截图时加 --with-pass
    if (process.argv.includes('--with-pass')) {
      await mp.navigateTo('/pages/pass/pass'); await sleep(2800)
      console.log('pass', JSON.stringify(await route()))
      await shot(mp, 'pass')
    }

    if (process.argv.includes('--with-signup')) {
      await mp.navigateTo('/pages/signup/signup'); await sleep(2800)
      console.log('signup', JSON.stringify(await route()))
      await shot(mp, 'signup')
    }

    // 回到首页，停在干净状态
    await mp.reLaunch('/pages/index/index'); await sleep(2500)
    console.log('final', JSON.stringify(await route()))
  } catch (e) { console.log('ERR', String(e && e.stack || e)) } finally { await mp.disconnect() }
})()
