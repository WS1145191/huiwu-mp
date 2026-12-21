<template>
  <!-- v10：底部标签页左右滑屏切换（左滑到头，右滑回资料） -->
  <view class="page" @touchstart="onTabTouchStart" @touchend="onTabTouchEnd" @touchcancel="onTabTouchCancel">
    <!-- 状态头部 -->
    <view class="hero" :class="stateClass">
      <view class="hero-mark" v-if="stateIcon === '✓'">
        <view class="tick tick-a"></view>
        <view class="tick tick-b"></view>
      </view>
      <view class="hero-title">{{ stateTitle }}</view>
      <view class="hero-desc">{{ stateDesc }}</view>
      <view class="hero-time" v-if="conf">会议日期：{{ dateLabel(conf.date) }}</view>
    </view>

    <!-- 已签到 -->
    <block v-if="mySignup && mySignup.status === 'checked'">
      <view class="card detail">
        <view class="detail-row"><text class="detail-k">参会人</text><text class="detail-v">{{ mySignup.name }}</text></view>
        <view class="detail-row"><text class="detail-k">单位</text><text class="detail-v">{{ mySignup.org }}</text></view>
        <view class="detail-row"><text class="detail-k">参会编号</text><text class="detail-v">{{ mySignup.no }}</text></view>
        <view class="detail-row"><text class="detail-k">签到时间</text><text class="detail-v">{{ mySignup.checkinAt }}</text></view>
        <view class="detail-row"><text class="detail-k">签到方式</text><text class="detail-v">{{ methodLabel }}</text></view>
      </view>
      <view class="btn btn-plain" hover-class="btn-hover" @tap="goAgenda">查看会议议程</view>
    </block>

    <!-- 审核中 -->
    <block v-else-if="mySignup && mySignup.status === 'pending'">
      <view class="card">
        <view class="card-title"><view class="left"><view class="bar"></view>报名审核中</view><view class="tag tag-gold">待审核</view></view>
        <view class="muted">你的报名已提交，等待主办者或管理员审核。审核通过后，这里会出现签到入口和电子参会证。</view>
      </view>
      <view class="btn btn-plain" hover-class="btn-hover" @tap="load">刷新审核状态</view>
    </block>

    <!-- 已通过审核，等待签到 -->
    <block v-else-if="mySignup">
      <!-- 签到码未生成 / 已截止 -->
      <view v-if="sessionState !== 'active'" class="card">
        <view class="card-title"><view class="left"><view class="bar"></view>现场签到</view><view class="tag" :class="sessionState === 'closed' || sessionState === 'expired' ? 'tag-gray' : 'tag-gold'">{{ sessionLabel }}</view></view>
        <view class="muted">{{ sessionHint }}</view>
      </view>

      <!-- 扫码签到 -->
      <view v-if="sessionState === 'active'" class="card">
        <view class="card-title"><view class="left"><view class="bar"></view>扫码签到</view></view>
        <view class="scan-area" hover-class="btn-hover" @tap="scan">
          <view class="scan-frame">
            <view class="corner tl"></view><view class="corner tr"></view><view class="corner bl"></view><view class="corner br"></view>
            <!-- 纯 CSS 扫码图形：四角取景框 + 中间扫描线，不再放一个「扫」字 -->
            <view class="scan-code">
              <view class="sc-line sc-top"></view>
              <view class="sc-line sc-mid"></view>
              <view class="sc-line sc-bottom"></view>
              <view class="sc-block sc-b1"></view>
              <view class="sc-block sc-b2"></view>
            </view>
          </view>
          <view class="scan-title">扫描现场大屏上的签到二维码</view>
          <view class="scan-desc">签到码每 {{ refreshSeconds }} 秒刷新一次，请在有效期内扫码</view>
        </view>
      </view>

      <!-- 口令签到 -->
      <view v-if="sessionState === 'active'" class="card">
        <view class="card-title"><view class="left"><view class="bar"></view>口令签到</view><view class="muted">扫码失败时使用</view></view>
        <view class="row">
          <input class="field-input flex1 code-input" type="number" v-model="manualCode" placeholder="输入 6 位数字口令" placeholder-class="placeholder" maxlength="6" />
          <view class="btn btn-gold btn-sm" :class="{ 'btn-disabled': busy || !manualReady }" style="margin-left: 16rpx; height: 92rpx" hover-class="btn-hover" @tap="manualSubmit">{{ busy ? '提交中…' : '提交' }}</view>
        </view>
        <view class="muted mt16">口令由主办方在大屏公布，同样每 {{ refreshSeconds }} 秒更新。</view>
      </view>

      <view class="card note">
        <view class="note-title">签到说明</view>
        <view class="note-line">1. 需先完成报名并通过审核，且主办方已开启签到码</view>
        <view class="note-line">2. 每人仅可签到一次，重复签到会被系统拒绝</view>
        <view class="note-line">3. 如手机无法扫码，请工作人员在管理端「补签」</view>
      </view>
      <view class="btn btn-plain" hover-class="btn-hover" @tap="load">刷新签到状态</view>
    </block>

    <!-- 未报名 -->
    <block v-else-if="!loading && conf">
      <view class="card">
        <view class="empty">
          <view class="empty-title">先报名，再签到</view>
          <view class="empty-desc">完成报名并通过审核后即可获得参会证，并在这里扫码签到。</view>
        </view>
        <view class="btn btn-primary" hover-class="btn-hover" @tap="goSignup">立即报名</view>
      </view>
    </block>

    <!-- 无会议 / 出错 -->
    <view v-else-if="!loading" class="card">
      <view class="empty">
        <view class="empty-title">{{ errMsg || '还没有选择会议' }}</view>
        <view class="empty-desc">在「我的会议」里创建或加入一场会议后再来签到。</view>
      </view>
      <view class="btn btn-primary" hover-class="btn-hover" @tap="goMine">前往我的会议</view>
    </view>
  </view>
</template>

<script>
import { api, toast, dateLabel, cnDateStr, getCurrentConfId, clearCurrentConfId } from '../../common/api.js'

// v10 底部标签页左右滑屏的相邻页：我的会议 ←→ 议程 ←→ 资料 ←→ 签到
const SWIPE_PREV = '/pages/material/material'
const SWIPE_NEXT = ''

const METHOD = { code: '扫码签到', manual: '口令签到', staff: '工作人员扫码核验', pass: '参会证核验', manualStaff: '补签' }

export default {
  data() {
    return {
      loading: true,
      conf: null,
      mySignup: null,
      manualCode: '',
      busy: false,
      sessionState: 'none',
      refreshSeconds: 60,
      errMsg: ''
    }
  },
  computed: {
    isToday() {
      return this.conf && this.conf.date === cnDateStr()
    },
    isBefore() {
      return this.conf && this.conf.date > cnDateStr()
    },
    sessionLabel() {
      if (this.sessionState === 'closed') return '签到已截止'
      if (this.sessionState === 'expired') return '签到已截止'
      if (this.sessionState === 'active') return '签到进行中'
      return '尚未开始'
    },
    sessionHint() {
      if (this.sessionState === 'closed' || this.sessionState === 'expired') return '主办方已截止本轮签到，请等待新的签到码生成。'
      return '主办方尚未生成签到码，请稍候刷新。'
    },
    stateClass() {
      if (this.mySignup && this.mySignup.status === 'checked') return 'green'
      if (!this.mySignup) return 'gray'
      if (this.mySignup.status === 'pending') return 'gray'
      if (this.sessionState !== 'active') return 'gray'
      return this.isToday ? '' : 'gray'
    },
    // 只有「已签到」才在顶部放一个对勾图形；其余状态用标题和说明表达，不再用单字当图标
    stateIcon() {
      if (this.mySignup && this.mySignup.status === 'checked') return '✓'
      return ''
    },
    stateTitle() {
      if (this.mySignup && this.mySignup.status === 'checked') return '签到成功'
      if (!this.mySignup) return '尚未报名'
      if (this.mySignup.status === 'pending') return '报名审核中'
      if (this.sessionState === 'active') return this.isToday ? '等待现场签到' : (this.isBefore ? '签到尚未开始' : '会议已结束')
      return this.sessionLabel
    },
    stateDesc() {
      if (this.mySignup && this.mySignup.status === 'checked') return `已于 ${this.mySignup.checkinAt} 完成签到`
      if (!this.mySignup) return '报名参会后可在这里签到'
      if (this.mySignup.status === 'pending') return '审核通过后即可签到'
      if (this.sessionState !== 'active') return this.sessionHint
      if (this.isToday) return '请扫描现场大屏签到码，或输入 6 位口令'
      if (this.isBefore) return '请在会议当天回到此页面签到'
      return '本次会议的签到已结束'
    },
    methodLabel() {
      return METHOD[this.mySignup && this.mySignup.checkinMethod] || '现场签到'
    },
    // 口令为 6 位数字：未输满时提交按钮置灰（仍需保留校验提示，避免用户不知道原因）
    manualReady() {
      return /^\d{6}$/.test(String(this.manualCode).trim())
    }
  },
  onShow() {
    this.load()
  },
  methods: {
    dateLabel,
    // v10 底部标签页左右滑屏：左滑去下一个标签，右滑回上一个
    onTabTouchStart(e) {
      if (!e || !e.touches || e.touches.length !== 1) {
        this.tabSwipe = null
        return
      }
      const t = e.touches[0]
      this.tabSwipe = { x: t.clientX != null ? t.clientX : t.pageX, y: t.clientY != null ? t.clientY : t.pageY, t: Date.now() }
    },
    onTabTouchEnd(e) {
      const s = this.tabSwipe
      this.tabSwipe = null
      if (!s || !e || !e.changedTouches || !e.changedTouches.length) return
      const t = e.changedTouches[0]
      const dx = (t.clientX != null ? t.clientX : t.pageX) - s.x
      const dy = (t.clientY != null ? t.clientY : t.pageY) - s.y
      // 位移不足 / 偏竖向 / 太慢 都不切换
      if (Date.now() - s.t > 800 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.3) return
      // 签到是最后一个标签：右滑回资料，左滑没有下一页
      const url = dx < 0 ? SWIPE_NEXT : SWIPE_PREV
      if (!url) return
      // #ifdef MP-WEIXIN
      wx.switchTab({ url })
      // #endif
    },
    onTabTouchCancel() {
      this.tabSwipe = null
    },
    async load() {
      const confId = getCurrentConfId()
      if (!confId) {
        this.loading = false
        this.conf = null
        this.mySignup = null
        return
      }
      const res = await api('getHome', { confId })
      this.loading = false
      if (!res.ok) {
        if (res.code === 'NOT_MEMBER' || res.code === 'NOT_FOUND') {
          clearCurrentConfId()
          this.errMsg = res.code === 'NOT_FOUND' ? '这场会议不存在或已被删除' : '你还不是这场会议的成员'
        } else {
          this.errMsg = res.msg || '加载失败'
        }
        this.conf = null
        this.mySignup = null
        return
      }
      this.errMsg = ''
      this.conf = res.data.conf
      this.mySignup = res.data.mySignup
      const s = res.data.session || { status: 'none' }
      this.sessionState = s.status
      this.refreshSeconds = s.refreshSeconds || 60
    },
    async scan() {
      if (this.busy) return
      // #ifdef MP-WEIXIN
      wx.scanCode({
        onlyFromCamera: false,
        scanType: ['qrCode'],
        success: (r) => {
          this.submit({ payload: r.result })
        },
        fail: (e) => {
          if (e && e.errMsg && e.errMsg.indexOf('cancel') === -1) toast('扫码失败，可尝试口令签到')
        }
      })
      // #endif
    },
    async manualSubmit() {
      const code = String(this.manualCode).trim()
      if (!/^\d{6}$/.test(code)) {
        toast('请输入 6 位数字口令')
        return
      }
      this.submit({ manualCode: code })
    },
    async submit(extra) {
      if (this.busy) return
      this.busy = true
      const confId = getCurrentConfId()
      const res = await api('checkin', { confId, ...extra })
      this.busy = false
      if (res.ok) {
        // #ifdef MP-WEIXIN
        wx.showToast({ title: '签到成功', icon: 'success' })
        // #endif
        this.manualCode = ''
        await this.load()
      } else {
        toast(res.msg || '签到失败')
        if (['ALREADY_CHECKED', 'OUT_OF_TIME', 'CODE_CLOSED', 'CODE_EXPIRED', 'CODE_NOT_STARTED', 'NOT_APPROVED'].indexOf(res.code) !== -1) this.load()
      }
    },
    goSignup() {
      // #ifdef MP-WEIXIN
      wx.navigateTo({ url: '/pages/signup/signup' })
      // #endif
    },
    goAgenda() {
      // #ifdef MP-WEIXIN
      wx.switchTab({ url: '/pages/agenda/agenda' })
      // #endif
    },
    goMine() {
      // #ifdef MP-WEIXIN
      wx.switchTab({ url: '/pages/index/index' })
      // #endif
    }
  }
}
</script>

<style scoped>
/* v6：等待签到（默认）用浅蓝渐变 + 深蓝字；已签到绿、未开始灰是状态色，保留 */
.hero { border-radius: var(--radius-lg); padding: 40rpx 32rpx 36rpx; margin-bottom: 24rpx; text-align: center; color: #123258; background: linear-gradient(150deg, var(--hero-from) 0%, var(--hero-via) 52%, var(--hero-to) 100%); border: 2rpx solid var(--blue-line); box-shadow: 0 14rpx 34rpx rgba(56, 120, 205, 0.18); }
.hero.green { background: linear-gradient(150deg, #147A50, #22A06B); box-shadow: 0 14rpx 36rpx rgba(20, 122, 80, 0.24); }
.hero.gray { background: linear-gradient(150deg, #4A5A72, #6E819D); box-shadow: 0 14rpx 36rpx rgba(74, 90, 114, 0.22); }
.hero.green, .hero.gray { color: #FFFFFF; }
.hero-mark { position: relative; width: 92rpx; height: 92rpx; border-radius: 50%; margin: 0 auto 24rpx; background: rgba(42, 114, 206, 0.14); }
.tick { position: absolute; background: #2A72CE; border-radius: 6rpx; }
.hero.green .hero-mark { background: rgba(255, 255, 255, 0.18); }
.hero.green .tick { background: #FFFFFF; }
.tick-a { width: 14rpx; height: 36rpx; left: 26rpx; top: 32rpx; transform: rotate(-45deg); }
.tick-b { width: 14rpx; height: 64rpx; left: 56rpx; top: 16rpx; transform: rotate(45deg); }
.hero-title { font-size: 40rpx; font-weight: 700; letter-spacing: 2rpx; }
.hero-desc { font-size: 26rpx; opacity: 0.88; margin-top: 12rpx; }
.hero-time { font-size: 23rpx; opacity: 0.7; margin-top: 18rpx; }
.scan-area { display: flex; flex-direction: column; align-items: center; padding: 20rpx 0 10rpx; }
.scan-frame { position: relative; width: 180rpx; height: 180rpx; border-radius: 28rpx; background: var(--blue-soft); display: flex; align-items: center; justify-content: center; margin-bottom: 24rpx; }
.scan-code { position: relative; width: 104rpx; height: 104rpx; }
.sc-line { position: absolute; left: 0; height: 14rpx; border-radius: 4rpx; background: var(--blue); }
.sc-top { top: 4rpx; width: 46rpx; }
.sc-mid { top: 44rpx; width: 104rpx; background: var(--gold); }
.sc-bottom { bottom: 4rpx; width: 70rpx; }
.sc-block { position: absolute; border-radius: 4rpx; background: var(--blue); }
.sc-b1 { top: 4rpx; right: 0; width: 44rpx; height: 14rpx; }
.sc-b2 { bottom: 4rpx; right: 0; width: 20rpx; height: 14rpx; }
.corner { position: absolute; width: 34rpx; height: 34rpx; border: 6rpx solid var(--blue); }
.corner.tl { left: -10rpx; top: -10rpx; border-right: none; border-bottom: none; border-top-left-radius: 16rpx; }
.corner.tr { right: -10rpx; top: -10rpx; border-left: none; border-bottom: none; border-top-right-radius: 16rpx; }
.corner.bl { left: -10rpx; bottom: -10rpx; border-right: none; border-top: none; border-bottom-left-radius: 16rpx; }
.corner.br { right: -10rpx; bottom: -10rpx; border-left: none; border-top: none; border-bottom-right-radius: 16rpx; }
.scan-title { font-size: 31rpx; font-weight: 600; color: var(--ink); }
.scan-desc { font-size: 24rpx; color: var(--ink-3); margin-top: 8rpx; }
.code-input { font-size: 32rpx; letter-spacing: 4rpx; }
.note { background: #F8FAFD; }
.note-title { font-size: 26rpx; font-weight: 600; color: var(--ink-2); margin-bottom: 10rpx; }
.note-line { font-size: 24rpx; color: var(--ink-3); line-height: 1.9; }
.detail { padding: 12rpx 30rpx; }
.detail-row { display: flex; justify-content: space-between; padding: 24rpx 0; border-bottom: 2rpx solid var(--line); font-size: 28rpx; }
.detail-row:last-child { border-bottom: none; }
.detail-k { color: var(--ink-3); }
.detail-v { color: var(--ink); font-weight: 500; }
</style>
