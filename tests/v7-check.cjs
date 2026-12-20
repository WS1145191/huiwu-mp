// v7: 交互与真实数据复查（只读云端，不写任何数据）
// 1) 口令签到按钮 busy 态文案  2) 搜索加入无结果/有结果  3) 报名提交按钮禁用态
// 4) 管理端议程/资料/成员 tab 有数据时排布（必要时走真实新建弹层但只填不提交）
const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const shot = async (mp, name) => { await sleep(1000); await mp.screenshot({ path: __dirname + '/v7-check-' + name + '.png' }) }
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    // ---------- 1) 口令签到：busy 态 ----------
    await mp.reLaunch('/pages/checkin/checkin'); await sleep(2600)
    console.log('checkin busy', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      if (vm.mySignup) vm.mySignup.status = 'signed'
      vm.sessionState = 'active'
      vm.manualCode = '123456'
      vm.busy = true
      return { busy: vm.busy, session: vm.sessionState }
    })))
    await mp.pageScrollTo(520); await sleep(900); await shot(mp, 'checkin-busy')
    await mp.reLaunch('/pages/index/index'); await sleep(2200)

    // ---------- 2) 加入会议：真实搜索接口（只读）----------
    await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.openJoin(); vm.joinKeyword = '914485'; return vm.joinKeyword })
    await sleep(600)
    console.log('join search', JSON.stringify(await mp.evaluate(async function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      await vm.searchConf()
      return { msg: vm.joinMsg, hits: vm.joinHits.length, first: vm.joinHits[0] && vm.joinHits[0].name, joined: vm.joinHits[0] && vm.joinHits[0].joined }
    })))
    await shot(mp, 'join-hit')
    await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.joinKeyword = '不存在的会议关键字zzz'; return vm.joinKeyword })
    await sleep(400)
    console.log('join none', JSON.stringify(await mp.evaluate(async function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      await vm.searchConf()
      return { msg: vm.joinMsg, hits: vm.joinHits.length }
    })))
    await shot(mp, 'join-none')
    await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.joinShow = false; return true })
    await sleep(500)

    // ---------- 3) 报名表单：只填运行时 form，不提交 ----------
    await mp.reLaunch('/pages/signup/signup'); await sleep(2600)
    console.log('signup filled', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      vm.done = false; vm.pending = false
      vm.form.name = '张三'; vm.form.org = '计算机科学与技术学院 · 人工智能研究院 · 智慧医疗联合实验室'; vm.form.phone = '13800138000'
      return { canSubmit: !!vm.canSubmit, submitting: vm.submitting }
    })))
    await shot(mp, 'signup-filled')
    console.log('signup submitting', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      vm.submitting = true
      return { submitting: vm.submitting }
    })))
    await shot(mp, 'signup-submitting')

    // ---------- 4) 管理端：用真实数据 + 弹层检查长表单（只打开不保存） ----------
    await mp.navigateTo('/pages/admin/admin'); await sleep(2800)
    console.log('admin edit agenda form', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      vm.tab = 'agenda'; vm.editAgenda(null)
      return { show: vm.agendaFormShow, kinds: vm.kinds.length }
    })))
    await sleep(1300); await shot(mp, 'admin-agenda-form')
    await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.agendaFormShow = false; vm.openCodeConfig && vm.openCodeConfig(); return vm.codeFormShow })
    await sleep(1300); await shot(mp, 'admin-code-form')
    await mp.evaluate(function () { const vm = getCurrentPages().slice(-1)[0].$vm; vm.codeFormShow = false; return true })
    await sleep(600)

    // 回到首页
    await mp.reLaunch('/pages/index/index'); await sleep(2200)
    console.log('final', JSON.stringify(await mp.evaluate(function () { return getCurrentPages().map((p) => p.route) })))
  } catch (e) { console.log('ERR', String(e && e.stack || e)) } finally { await mp.disconnect() }
})()
