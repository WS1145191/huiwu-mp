// 云函数调用封装
import { CLOUD_FUNCTION, CURRENT_CONF_KEY } from './config.js'

// 调用业务云函数。身份由微信自动注入 openid，前端不再携带任何口令。
export async function api(action, payload = {}) {
  // #ifdef MP-WEIXIN
  try {
    const res = await wx.cloud.callFunction({
      name: CLOUD_FUNCTION,
      data: { action, ...payload }
    })
    const result = res && res.result
    if (!result) return { ok: false, code: 'EMPTY', msg: '服务无返回，请确认云函数已部署' }
    return result
  } catch (e) {
    console.error('[api]', action, e)
    const msg = (e && (e.errMsg || e.message)) || '网络异常'
    return { ok: false, code: 'CALL_FAIL', msg: '云服务调用失败：' + msg }
  }
  // #endif
  return { ok: false, code: 'ENV', msg: '请在微信小程序环境运行' }
}

// ---------- 当前会议（本地只记 id） ----------
export function getCurrentConfId() {
  // #ifdef MP-WEIXIN
  try {
    return wx.getStorageSync(CURRENT_CONF_KEY) || ''
  } catch (e) {}
  // #endif
  return ''
}

export function setCurrentConfId(id) {
  // #ifdef MP-WEIXIN
  try {
    if (id) wx.setStorageSync(CURRENT_CONF_KEY, id)
    else wx.removeStorageSync(CURRENT_CONF_KEY)
  } catch (e) {}
  // #endif
}

export function clearCurrentConfId() {
  setCurrentConfId('')
}

// ---------- 提示 ----------
export function toast(msg) {
  // #ifdef MP-WEIXIN
  wx.showToast({ title: String(msg || '操作失败').slice(0, 40), icon: 'none', duration: 2200 })
  // #endif
}

export function okToast(msg) {
  // #ifdef MP-WEIXIN
  wx.showToast({ title: msg, icon: 'success', duration: 1800 })
  // #endif
}

export function confirmModal(title, content) {
  // #ifdef MP-WEIXIN
  return new Promise((resolve) => {
    wx.showModal({ title, content, success: (r) => resolve(!!r.confirm), fail: () => resolve(false) })
  })
  // #endif
  return Promise.resolve(false)
}

// ---------- 日期工具 ----------
export function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

// 北京时间的 YYYY-MM-DD
export function cnDateStr(ts = Date.now()) {
  const d = new Date(ts + 8 * 3600 * 1000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

// 北京时间的 HH:mm
export function cnHM(ts = Date.now()) {
  const d = new Date(ts + 8 * 3600 * 1000)
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

export function weekOf(dateStr) {
  const d = new Date(String(dateStr).replace(/-/g, '/') + ' 00:00:00')
  if (isNaN(d.getTime())) return ''
  return '星期' + '日一二三四五六'[d.getDay()]
}

// 会议日期显示：今天/明天/后天 或 日期
export function dateLabel(dateStr) {
  const today = cnDateStr()
  const tomorrow = cnDateStr(Date.now() + 86400000)
  const after = cnDateStr(Date.now() + 2 * 86400000)
  let prefix = ''
  if (dateStr === today) prefix = '今天 · '
  else if (dateStr === tomorrow) prefix = '明天 · '
  else if (dateStr === after) prefix = '后天 · '
  return prefix + String(dateStr).slice(5).replace('-', '月') + '日 ' + weekOf(dateStr)
}

export function formatSize(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return n + ' B'
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
  return (n / 1024 / 1024).toFixed(1) + ' MB'
}

// 生成随机短码（用于云存储文件名，避免中文与冲突）
export function randName() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}
