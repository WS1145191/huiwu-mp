// v7: 真实内容压力测试——只在模拟器运行时内存里塞入长标题/长简介/多条议程与资料，不写任何云端数据
// 每次 reLaunch 都会从云端重新加载真实数据，内存改动随即丢弃
const a = require('miniprogram-automator')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const shot = async (mp, name) => { await sleep(1000); await mp.screenshot({ path: __dirname + '/v7-content-' + name + '.png' }) }
;(async () => {
  const mp = await a.connect({ wsEndpoint: 'ws://127.0.0.1:9421', timeout: 15000 })
  try {
    // ---------- 1) 我的会议：长会议名 / 长地点 ----------
    await mp.reLaunch('/pages/index/index'); await sleep(2800)
    console.log('index long', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      const c = vm.list[0]
      if (!c) return { err: 'no conf in list' }
      c.name = '2026 年人工智能与大数据驱动下的智慧医疗与精准诊疗国际学术研讨会（第二届）'
      c.venue = '图书馆报告厅 · 学术交流中心三楼多功能厅'
      return { name: c.name, len: c.name.length }
    })))
    await shot(mp, 'index-long')

    // ---------- 2) 会议首页：长会议名 + 长简介 ----------
    await mp.reLaunch('/pages/home/home'); await sleep(2800)
    console.log('home long', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      if (!vm.conf) return { err: 'no conf' }
      vm.conf.name = '2026 年人工智能与大数据驱动下的智慧医疗与精准诊疗国际学术研讨会（第二届）'
      vm.conf.venue = '图书馆报告厅 · 学术交流中心三楼多功能厅'
      vm.conf.organizer = '计算机科学与技术学院 · 人工智能研究院 · 智慧医疗联合实验室'
      vm.conf.intro = '本次研讨会围绕人工智能在医学影像、临床辅助决策、药物研发与公共健康管理等方向的最新进展展开交流。会议邀请来自高校、科研院所与医疗机构的专家学者作主题报告，并设置圆桌讨论与青年学者论坛，欢迎从事相关研究的师生踊跃参加。参会代表请提前完成线上报名，会议当天凭电子参会证入场。'
      return { name: vm.conf.name, introLen: vm.conf.intro.length }
    })))
    await shot(mp, 'home-long')
    await mp.pageScrollTo(560); await sleep(900); await shot(mp, 'home-long-intro')

    // ---------- 3) 议程：模拟一天 5 个环节（含进行中/已结束/长标题） ----------
    await mp.reLaunch('/pages/agenda/agenda'); await sleep(2800)
    console.log('agenda data', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      const d = '2026-12-21'
      vm.agenda = [
        { _id: 'a1', day: d, startTime: '08:30', endTime: '09:00', title: '签到入场', kind: '签到', venue: '图书馆报告厅' },
        { _id: 'a2', day: d, startTime: '09:00', endTime: '09:30', title: '开幕式与领导致辞', kind: '开幕', venue: '图书馆报告厅', speaker: '李建国', affiliation: '计算机科学与技术学院院长' },
        { _id: 'a3', day: d, startTime: '09:30', endTime: '10:40', title: '面向多模态临床数据的人工智能辅助诊断关键技术研究进展', kind: '报告', venue: '图书馆报告厅', speaker: '张明远 教授', affiliation: '清华大学人工智能研究院 · 智慧医疗联合实验室' },
        { _id: 'a4', day: d, startTime: '10:40', endTime: '11:20', title: '人工智能与医疗大模型圆桌对话', kind: '圆桌', venue: '图书馆报告厅', speaker: '多位嘉宾', affiliation: '' },
        { _id: 'a5', day: d, startTime: '11:20', endTime: '11:40', title: '闭幕式', kind: '闭幕', venue: '图书馆报告厅' }
      ]
      vm.materials = [{ _id: 'm1', agendaId: 'a3' }, { _id: 'm2', agendaId: 'a3' }]
      vm.activeDay = d
      return { n: vm.agenda.length, activeDay: vm.activeDay, now: new Date(vm.now).toISOString() }
    })))
    await shot(mp, 'agenda')
    await mp.pageScrollTo(420); await sleep(900); await shot(mp, 'agenda-bottom')

    // ---------- 4) 资料：长文件名 / 多种格式 / 场次筛选 ----------
    await mp.reLaunch('/pages/material/material'); await sleep(2800)
    console.log('material data', JSON.stringify(await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      vm.agenda = [
        { _id: 'a2', day: '2026-12-21', startTime: '09:00', endTime: '09:30', title: '开幕式与领导致辞', kind: '开幕' },
        { _id: 'a3', day: '2026-12-21', startTime: '09:30', endTime: '10:40', title: '面向多模态临床数据的人工智能辅助诊断关键技术研究进展', kind: '报告' }
      ]
      vm.materials = [
        { _id: 'm1', name: '2026年人工智能与大数据驱动下的智慧医疗国际学术研讨会会议手册（最终版）.pdf', size: 5242880, agendaId: 'a2', fileId: 'cloud://demo/guide.pdf', url: 'https://example.invalid/guide.pdf' },
        { _id: 'm2', name: '张明远教授主题报告：多模态临床数据辅助诊断关键技术 PPT', size: 12582912, agendaId: 'a3', fileId: 'cloud://demo/keynote.pptx', url: 'https://example.invalid/keynote.pptx' },
        { _id: 'm3', name: '青年学者论坛报名表', size: 32768, agendaId: '', fileId: '', url: 'https://example.invalid/signup' }
      ]
      return { n: vm.shown.length, filter: vm.filterId }
    })))
    await shot(mp, 'material')

    // ---------- 5) 管理端：议程 / 资料 列表在有数据时的排布 ----------
    await mp.navigateTo('/pages/admin/admin'); await sleep(2800)
    await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      vm.agenda = [
        { _id: 'a3', day: '2026-12-21', startTime: '09:30', endTime: '10:40', title: '面向多模态临床数据的人工智能辅助诊断关键技术研究进展', kind: '报告', venue: '图书馆报告厅', speaker: '张明远 教授' },
        { _id: 'a4', day: '2026-12-21', startTime: '10:40', endTime: '11:20', title: '圆桌对话', kind: '圆桌', venue: '', speaker: '' }
      ]
      vm.tab = 'agenda'
      return vm.agenda.length
    })
    await sleep(1200); await shot(mp, 'admin-agenda')
    await mp.evaluate(function () {
      const vm = getCurrentPages().slice(-1)[0].$vm
      vm.materials = [
        { _id: 'm1', name: '2026年人工智能与大数据驱动下的智慧医疗国际学术研讨会会议手册（最终版）.pdf', size: 5242880, agendaId: 'a2', fileId: 'cloud://demo/guide.pdf' },
        { _id: 'm3', name: '青年学者论坛报名表', size: 32768, agendaId: '', fileId: '', url: 'https://example.invalid/signup' }
      ]
      vm.tab = 'material'
      return vm.materials.length
    })
    await sleep(1200); await shot(mp, 'admin-material')

    // 回到首页，重新从云端加载真实数据
    await mp.reLaunch('/pages/index/index'); await sleep(2500)
    console.log('final', JSON.stringify(await mp.evaluate(function () { return getCurrentPages().map((p) => p.route) })))
  } catch (e) { console.log('ERR', String(e && e.stack || e)) } finally { await mp.disconnect() }
})()
