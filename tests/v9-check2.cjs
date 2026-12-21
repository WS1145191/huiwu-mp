// v9 follow-up: render checkin manual-code state in runtime memory to verify disabled class on the submit button
const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    await mp.switchTab('/pages/checkin/checkin'); await sleep(2200)
    console.log('before', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      return { signup: vm.mySignup && vm.mySignup.status, session: vm.sessionState }
    })))
    // runtime-only: pretend signed + active session so the manual code card renders (no cloud write)
    await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      if (vm.mySignup) { vm.mySignup.status = 'signed'; vm.mySignup.checkinMethod = ''; vm.mySignup.checkinAt = '' }
      vm.sessionState = 'active'; vm.refreshSeconds = 60; vm.manualCode = '123'
    })
    await sleep(700)
    let page = await mp.currentPage()
    const b1 = await page.$('.btn-gold')
    console.log('3 digits class', b1 ? await b1.attribute('class') : null)
    await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.manualCode = '123456' })
    await sleep(500)
    page = await mp.currentPage()
    const b2 = await page.$('.btn-gold')
    console.log('6 digits class', b2 ? await b2.attribute('class') : null)
    await mp.screenshot({ path: __dirname + '/v9-check-checkin-manual.png' })
    await mp.reLaunch('/pages/index/index'); await sleep(1500)
  } catch (e) { console.log('ERR', String(e && e.stack || e)) } finally { await mp.disconnect() }
})()
