// v13：底部标签页「整页跟手」滑屏 + 滑出 / 滑入过渡
// 背景：uni-app Vue3 运行时不合并页面选项里的 mixins（v10 踩坑），所以这里用工厂函数把
// computed / methods 展开进各页，而不是注册全局 mixin；页面版式与业务逻辑保持不变。
//
// 交互：
//   - 手指按下后先判方向：横向位移超过死区且横向为主 → 进入拖动；竖向为主 → 放弃，把滚动交还原生。
//   - 拖动过程中根节点跟手 translate3d；首尾页（无相邻页）使用橡皮筋阻尼，松手必回弹。
//   - 松手：拖过屏宽 20% 或快速轻扫（速度超过阈值且方向一致）→ 当前页滑出后 switchTab，
//     相邻页 onShow 时从另一侧滑入；否则回弹。
//   - 弹层打开（locked 返回 true）、多指触摸、横向 scroll-view 内部（子节点 catchtouchstart）不参与。
const NAV_TTL = 900

const state = {
  navDir: 0, // 上一页滑出方向：-1 向左滑出（去下一页）；+1 向右滑出（回上一页）
  navAt: 0,
  timers: new WeakMap(),
  drags: new WeakMap()
}

const EXIT_MS = 170
const ENTER_MS = 230
const SPRING_MS = 250
const EASE_OUT = 'cubic-bezier(0.22, 0.61, 0.36, 1)'
const EASE_IN = 'cubic-bezier(0.32, 0.72, 0.35, 1)'
const HORIZONTAL_SLOP = 9 // 横向死区（px）
const VELOCITY_SWITCH = 0.35 // 快速轻扫切换速度（px/ms）
const DISTANCE_RATIO = 0.2 // 拖过屏宽 20% 即切换
const EDGE_FACTOR = 0.24 // 首尾边界橡皮筋阻尼
const EDGE_MAX_RATIO = 0.16 // 边界最多拖出的屏宽比例

function windowWidth() {
  let w = 0
  // #ifdef MP-WEIXIN
  try {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    w = info && info.windowWidth
  } catch (e) {}
  // #endif
  return w || 375
}

function initial() {
  return { x: 0, anim: false, ms: 0, ease: '' }
}

// 页面 data() 里用：tabSwipe: tabSwipeState()
export function tabSwipeState() {
  return initial()
}

function clearTimer(vm) {
  const t = state.timers.get(vm)
  if (t) {
    clearTimeout(t)
    state.timers.delete(vm)
  }
}

function setTimer(vm, fn, ms) {
  clearTimer(vm)
  state.timers.set(vm, setTimeout(() => {
    state.timers.delete(vm)
    fn()
  }, ms))
}

function pointOf(t) {
  return { x: t.clientX != null ? t.clientX : t.pageX, y: t.clientY != null ? t.clientY : t.pageY }
}

export function createTabSwipe(opts) {
  const PREV = (opts && opts.prev) || ''
  const NEXT = (opts && opts.next) || ''
  const locked = opts && opts.locked

  function reset(vm) {
    clearTimer(vm)
    state.drags.delete(vm)
    vm._tabLock = false
    vm.tabSwipe = initial()
  }

  // 从当前位移过渡到 target；done 为空则结束后复位
  function animateTo(vm, target, ms, ease, done) {
    clearTimer(vm)
    const cur = vm.tabSwipe || initial()
    // 先只打开 transition（位移保持不变），下一帧再改位移，保证一定从当前位置开始过渡
    vm.tabSwipe = { x: cur.x, anim: true, ms, ease }
    vm.$nextTick(() => {
      if (vm._tabLock !== 'anim') return
      vm.tabSwipe = { x: target, anim: true, ms, ease }
      setTimer(vm, () => {
        if (done) done()
        else reset(vm)
      }, ms + 40)
    })
  }

  function springBack(vm) {
    vm._tabLock = 'anim'
    animateTo(vm, 0, SPRING_MS, EASE_OUT)
  }

  // 新页面 onShow 调用：若上一页刚滑出并 switchTab 过来，则从对应一侧滑入
  function enter(vm) {
    reset(vm)
    const dir = Date.now() - state.navAt < NAV_TTL ? state.navDir : 0
    state.navDir = 0
    state.navAt = 0
    if (!dir) return
    vm._tabLock = 'enter'
    vm.tabSwipe = { x: -dir * windowWidth(), anim: false, ms: 0, ease: '' }
    // 先让页面在屏外完成一帧绘制，再开启过渡滑入，否则首帧可能直接出现在终点
    setTimer(vm, () => {
      if (vm._tabLock !== 'enter') return
      vm._tabLock = 'anim'
      animateTo(vm, 0, ENTER_MS, EASE_OUT)
    }, 30)
  }

  const computed = {
    tabSwipeStyle() {
      const s = this.tabSwipe || initial()
      if (!s.anim && s.x === 0) return ''
      const ms = s.anim ? s.ms : 0
      return 'transform: translate3d(' + s.x + 'px, 0, 0); transition: transform ' + ms + 'ms ' + (s.ease || EASE_OUT) + '; will-change: transform;'
    }
  }

  const methods = {
    // 给子节点 @touchstart.stop 用：阻止冒泡到根，不启动拖拽
    tabChildTouch() {},
    onTabTouchStart(e) {
      if (locked && locked.call(this)) return
      if (this._tabLock) return
      if (!e || !e.touches || e.touches.length !== 1) {
        // 第二根手指落下：放弃本次拖动，已拖出一段则回弹
        const old = state.drags.get(this)
        state.drags.delete(this)
        if (old && this.tabSwipe && this.tabSwipe.x !== 0) springBack(this)
        return
      }
      if (this._tabLock) return
      const p = pointOf(e.touches[0])
      state.drags.set(this, {
        sx: p.x, sy: p.y, startX: p.x, startY: p.y,
        mode: '', vx: 0, lastX: p.x, lastT: Date.now()
      })
    },
    onTabTouchMove(e) {
      const d = state.drags.get(this)
      if (!d || d.mode === 'dead' || this._tabLock) return
      if (!e || !e.touches || e.touches.length !== 1) {
        d.mode = 'dead'
        if (this.tabSwipe && this.tabSwipe.x !== 0) springBack(this)
        return
      }
      const p = pointOf(e.touches[0])
      const now = Date.now()
      const dx0 = p.x - d.sx
      const dy0 = p.y - d.sy
      if (!d.mode) {
        if (Math.abs(dx0) < HORIZONTAL_SLOP && Math.abs(dy0) < HORIZONTAL_SLOP) return
        // 起手先判方向：竖向为主直接放弃，让原生滚动接管
        if (Math.abs(dy0) >= Math.abs(dx0)) {
          d.mode = 'dead'
          return
        }
        d.mode = 'h'
        // 以越过死区时的位置为拖动起点，避免起手小抖动造成跳动
        d.startX = p.x
        d.startY = p.y
        d.lastX = p.x
        d.lastT = now
        return
      }
      const raw = p.x - d.startX
      const dir = raw < 0 ? -1 : 1
      const url = dir < 0 ? NEXT : PREV
      let x = raw
      if (!url) {
        // 首尾边界：橡皮筋阻尼，松手必回弹
        const max = windowWidth() * EDGE_MAX_RATIO
        x = raw * EDGE_FACTOR
        if (x > max) x = max
        if (x < -max) x = -max
      }
      const dt = now - d.lastT
      if (dt > 0) {
        const v = (p.x - d.lastX) / dt
        d.vx = d.vx ? d.vx * 0.6 + v * 0.4 : v
        d.lastX = p.x
        d.lastT = now
      }
      const cur = this.tabSwipe
      if (!cur || cur.x !== x) this.tabSwipe = { x, anim: false, ms: 0, ease: '' }
    },
    onTabTouchEnd(e) {
      const d = state.drags.get(this)
      state.drags.delete(this)
      if (!d || d.mode !== 'h' || this._tabLock) return
      let p = { x: d.lastX, y: d.startY }
      if (e && e.changedTouches && e.changedTouches.length) p = pointOf(e.changedTouches[0])
      const raw = p.x - d.startX
      const now = Date.now()
      const dt = now - d.lastT
      // 末速度：真机上松手点和最后一次 touchmove 常常在同一坐标，不能只看「松手点 - 最后 move 点」，
      // 否则末速度恒为 0、快速轻扫永远失效。松手点向前推进了就并入这次采样，否则沿用拖动末段的 EMA 速度。
      // 手指停住很久才松手（dt > 50ms）：速度视为 0，只看拖过的距离。
      let vx = d.vx || 0
      if (dt > 50) vx = 0
      else if (dt > 0 && p.x !== d.lastX) {
        const lastV = (p.x - d.lastX) / dt
        vx = d.vx ? d.vx * 0.6 + lastV * 0.4 : lastV
      }
      const w = windowWidth()
      const dir = raw < 0 ? -1 : 1
      const url = dir < 0 ? NEXT : PREV
      const far = Math.abs(raw) > w * DISTANCE_RATIO
      const flick = Math.abs(vx) > VELOCITY_SWITCH && vx * dir > 0 && Math.abs(raw) > 20
      if (url && (far || flick)) {
        this._tabLock = 'anim'
        animateTo(this, dir * w, EXIT_MS, EASE_IN, () => {
          state.navDir = dir
          state.navAt = Date.now()
          // #ifdef MP-WEIXIN
          wx.switchTab({
            url,
            fail: () => {
              state.navDir = 0
              state.navAt = 0
              reset(this)
            }
          })
          // #endif
        })
      } else {
        springBack(this)
      }
    },
    onTabTouchCancel() {
      const d = state.drags.get(this)
      state.drags.delete(this)
      if (!d || this._tabLock) return
      if (this.tabSwipe && this.tabSwipe.x !== 0) springBack(this)
      else reset(this)
    }
  }

  return { computed, methods, _reset: reset, _enter: enter, _springBack: springBack }
}

// 页面的 onShow 里调用：处理进场动画
export function tabSwipeShow(vm, api) {
  api._enter(vm)
}

// 页面的 onHide / onUnload 里调用：清掉定时器并复位，避免切回来时停在半屏
export function tabSwipeHide(vm, api) {
  api._reset(vm)
}
