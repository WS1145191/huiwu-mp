// v4: 签到页「等待签到 / 未签到」状态的图形核对（只在模拟器运行时改内存状态，不改源码和数据）
const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    await mp.switchTab('/pages/checkin/checkin'); await sleep(2600)
    const before = await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; return { status: vm.mySignup && vm.mySignup.status, session: vm.sessionState, stateClass: vm.stateClass, icon: vm.stateIcon } })
    console.log('before', JSON.stringify(before))
    // 仅改页面内存：把当前报名临时显示为「已通过未签到」，并保证会话进行中，用于看扫码框图形
    const patched = await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      if (vm.mySignup) vm.mySignup.status = 'signed'
      vm.sessionState = 'active'
      return { status: vm.mySignup && vm.mySignup.status, session: vm.sessionState, stateClass: vm.stateClass, icon: vm.stateIcon, title: vm.stateTitle }
    })
    console.log('patched', JSON.stringify(patched))
    await sleep(1200)
    await mp.screenshot({ path: __dirname + '/v4-checkin-scan.png' })
    // 滚到扫码区域完整可见
    await mp.pageScrollTo(260); await sleep(900)
    await mp.screenshot({ path: __dirname + '/v4-checkin-scan2.png' })
  } catch (e) { console.log('ERR', String(e && e.stack || e)) } finally { await mp.disconnect() }
})()
