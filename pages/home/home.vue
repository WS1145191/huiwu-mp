<template>
  <view class="page">
    <!-- 当前会议条 -->
    <view class="switch-bar row between" v-if="conf">
      <view class="row flex1" @tap="goMine">
        <view class="switch-arrow">‹</view>
        <view class="ellipsis switch-name">我的会议</view>
      </view>
      <view class="switch-role" :class="'r-' + myRole">{{ roleLabel }}</view>
    </view>

    <!-- 顶部主视觉 -->
    <view class="hero" v-if="conf">
      <view class="hero-deco d1"></view>
      <view class="hero-deco d2"></view>
      <view class="hero-eyebrow">学术会议 · 在线会务</view>
      <view class="hero-title">{{ conf.name }}</view>
      <view class="hero-meta">
        <view class="hero-meta-item">{{ dateLabel(conf.date) }}</view>
        <view class="hero-meta-item">{{ conf.venue }}</view>
      </view>
      <view class="hero-stats" v-if="stats">
        <view class="hero-stat">
          <view class="hero-stat-num">{{ stats.total }}</view>
          <view class="hero-stat-label">已通过报名</view>
        </view>
        <view class="hero-stat-line"></view>
        <view class="hero-stat">
          <view class="hero-stat-num">{{ stats.checked }}</view>
          <view class="hero-stat-label">已签到</view>
        </view>
        <view class="hero-stat-line"></view>
        <view class="hero-stat">
          <view class="hero-stat-num">{{ rate }}%</view>
          <view class="hero-stat-label">到会率</view>
        </view>
      </view>
    </view>

    <view v-if="loading" class="empty">
      <view class="empty-title">正在加载会议信息</view>
    </view>

    <view v-else-if="needJoin" class="card">
      <view class="empty">
        <view class="empty-title">{{ errMsg || '请选择一场会议' }}</view>
        <view class="empty-desc">先在「我的会议」里创建或加入一场会议。</view>
      </view>
      <view class="btn btn-primary" hover-class="btn-hover" @tap="goMine">前往我的会议</view>
    </view>

    <block v-else-if="conf">
      <!-- 我的参会状态 -->
      <view class="card status-card" v-if="mySignup">
        <view class="row between">
          <view class="row">
            <view class="avatar">{{ mySignup.name.slice(0, 1) }}</view>
            <view class="col">
              <view class="bold">{{ mySignup.name }} <text class="muted">· {{ mySignup.no }}</text></view>
              <view class="muted">{{ mySignup.org }}</view>
            </view>
          </view>
          <view class="tag" :class="mySignup.status === 'checked' ? 'tag-green' : (mySignup.status === 'pending' ? 'tag-gold' : 'tag-gold')">
            {{ mySignup.status === 'checked' ? '已签到 ' + mySignup.checkinAt.slice(11) : (mySignup.status === 'pending' ? '报名审核中' : '已报名 · 待签到') }}
          </view>
        </view>
        <view class="divider"></view>
        <view v-if="mySignup.status === 'pending'" class="muted">报名已提交，等待主办者或管理员审核。审核通过后会生成参会证并可以签到。</view>
        <view class="row between" v-else>
          <view class="btn btn-plain btn-sm flex1" hover-class="btn-hover" @tap="goPass">查看参会证</view>
          <view style="width: 20rpx"></view>
          <view v-if="mySignup.status !== 'checked'" class="btn btn-primary btn-sm flex1" hover-class="btn-hover" @tap="goCheckin">去现场签到</view>
          <view v-else class="btn btn-plain btn-sm flex1" hover-class="btn-hover" @tap="goAgenda">查看议程</view>
        </view>
      </view>

      <!-- 未报名：报名入口 -->
      <view class="card signup-cta" v-else @tap="goSignup">
        <view class="row between">
          <view class="col">
            <view class="bold" style="font-size: 32rpx">立即报名参会</view>
            <view class="muted mt8">{{ conf.needAudit ? '填写姓名、单位、手机号，提交后等待审核' : '填写姓名、单位、手机号，30 秒完成注册' }}</view>
          </view>
          <view class="cta-arrow">→</view>
        </view>
      </view>

      <!-- 管理入口（仅主办者/管理员可见） -->
      <view class="card admin-cta" v-if="isManager" hover-class="btn-hover" @tap="goAdmin">
        <view class="row between">
          <view class="col flex1">
            <view class="admin-title">{{ myRole === 'owner' ? '会务管理端（主办者）' : '会务管理端（管理员）' }}</view>
            <view class="muted mt8" v-if="pendingCount">有 {{ pendingCount }} 条报名待审核</view>
            <view class="muted mt8" v-else>{{ sessionText }}</view>
          </view>
          <view class="cta-arrow">→</view>
        </view>
      </view>

      <!-- 快捷入口：标题本身就是色块图标（淡色底 + 彩色标题），不再另放单字方块 -->
      <view class="quick">
        <view class="quick-item qi-blue" hover-class="btn-hover" @tap="goAgenda">
          <view class="quick-name">会议议程</view>
          <view class="quick-desc">{{ agenda.length }} 个环节</view>
        </view>
        <view class="quick-item qi-gold" hover-class="btn-hover" @tap="goMaterial">
          <view class="quick-name">会议资料</view>
          <view class="quick-desc">按场次领取</view>
        </view>
        <view class="quick-item qi-green" hover-class="btn-hover" @tap="goCheckin">
          <view class="quick-name">现场签到</view>
          <view class="quick-desc">{{ sessionShort }}</view>
        </view>
        <view class="quick-item qi-navy" hover-class="btn-hover" @tap="goPass">
          <view class="quick-name">我的参会证</view>
          <view class="quick-desc">出示核验</view>
        </view>
      </view>

      <!-- 会议简介 -->
      <view class="card" v-if="conf.intro">
        <view class="card-title"><view class="left"><view class="bar"></view>会议简介</view></view>
        <view class="intro-text">{{ conf.intro }}</view>
        <view class="divider"></view>
        <view class="info-row"><text class="info-k">主办</text><text class="info-v">{{ conf.organizer || '—' }}</text></view>
        <view class="info-row"><text class="info-k">会议号</text><text class="info-v">{{ conf.confNo }}</text></view>
      </view>

      <!-- 今日日程预览 -->
      <view class="card" v-if="agenda.length">
        <view class="card-title">
          <view class="left"><view class="bar"></view>日程速览</view>
          <view class="more" @tap="goAgenda">全部议程 →</view>
        </view>
        <view class="mini-agenda" v-for="(a, i) in agenda.slice(0, 4)" :key="a._id">
          <view class="mini-time">
            <view class="bold">{{ a.startTime }}</view>
            <view class="muted">{{ a.endTime }}</view>
          </view>
          <view class="mini-dot" :class="'k' + (i % 4)"></view>
          <view class="flex1">
            <view class="bold ellipsis">{{ a.title }}</view>
            <view class="muted ellipsis">{{ a.kind }}<text v-if="a.speaker"> · {{ a.speaker }}</text><text v-if="a.venue"> · {{ a.venue }}</text></view>
          </view>
        </view>
      </view>
    </block>
  </view>
</template>

<script>
import { api, dateLabel, weekOf, getCurrentConfId, clearCurrentConfId } from '../../common/api.js'
import { ROLE_LABEL } from '../../common/config.js'

export default {
  data() {
    return {
      loading: true,
      conf: null,
      agenda: [],
      stats: null,
      mySignup: null,
      myRole: '',
      session: { status: 'none' },
      needJoin: false,
      errMsg: ''
    }
  },
  computed: {
    roleLabel() { return ROLE_LABEL[this.myRole] || '参与者' },
    isManager() { return this.myRole === 'owner' || this.myRole === 'admin' },
    rate() {
      if (!this.stats || !this.stats.total) return 0
      return Math.round((this.stats.checked / this.stats.total) * 100)
    },
    pendingCount() { return (this.stats && this.stats.pending) || 0 },
    sessionShort() {
      const s = this.session && this.session.status
      if (s === 'active') return '签到进行中'
      if (s === 'closed') return '已截止'
      if (s === 'expired') return '已截止'
      return '未开始'
    },
    sessionText() {
      return '签到状态：' + this.sessionShort
    }
  },
  onShow() {
    this.load()
  },
  onPullDownRefresh() {
    this.load().then(() => {
      // #ifdef MP-WEIXIN
      wx.stopPullDownRefresh()
      // #endif
    })
  },
  methods: {
    dateLabel,
    weekOf,
    async load() {
      const confId = getCurrentConfId()
      if (!confId) {
        this.loading = false
        this.needJoin = true
        this.conf = null
        return
      }
      const res = await api('getHome', { confId })
      this.loading = false
      if (!res.ok) {
        if (res.code === 'NOT_FOUND') {
          clearCurrentConfId()
          this.needJoin = true
          this.conf = null
          this.errMsg = '这场会议不存在或已被删除'
          return
        }
        if (res.code === 'NOT_MEMBER') {
          // 成员关系可能刚写入（或本人已退出）：重新拉一次「我的会议」，还不在列表里才提示不是成员
          const mine = await api('listMine')
          const inList = mine.ok && (mine.data.list || []).some((c) => c._id === confId)
          if (inList) {
            const again = await api('getHome', { confId })
            if (again.ok) {
              this.needJoin = false
              this.conf = again.data.conf
              this.myRole = again.data.myRole || 'participant'
              this.agenda = again.data.agenda || []
              this.stats = again.data.stats
              this.mySignup = again.data.mySignup
              this.session = again.data.session || { status: 'none' }
              return
            }
          }
          clearCurrentConfId()
          this.needJoin = true
          this.conf = null
          this.errMsg = '你还不是这场会议的成员'
          return
        }
        this.needJoin = true
        this.errMsg = res.msg || '加载失败'
        return
      }
      this.needJoin = false
      this.conf = res.data.conf
      this.myRole = res.data.myRole || 'participant'
      this.agenda = res.data.agenda || []
      this.stats = res.data.stats
      this.mySignup = res.data.mySignup
      this.session = res.data.session || { status: 'none' }
      // #ifdef MP-WEIXIN
      wx.setNavigationBarTitle({ title: this.conf.name || '会议首页' })
      // #endif
    },
    goMine() {
      // #ifdef MP-WEIXIN
      wx.switchTab({ url: '/pages/index/index' })
      // #endif
    },
    goSignup() {
      // #ifdef MP-WEIXIN
      wx.navigateTo({ url: '/pages/signup/signup' })
      // #endif
    },
    goPass() {
      // #ifdef MP-WEIXIN
      wx.navigateTo({ url: '/pages/pass/pass' })
      // #endif
    },
    goAgenda() {
      // #ifdef MP-WEIXIN
      wx.switchTab({ url: '/pages/agenda/agenda' })
      // #endif
    },
    goMaterial() {
      // #ifdef MP-WEIXIN
      wx.switchTab({ url: '/pages/material/material' })
      // #endif
    },
    goCheckin() {
      // #ifdef MP-WEIXIN
      wx.switchTab({ url: '/pages/checkin/checkin' })
      // #endif
    },
    goAdmin() {
      // #ifdef MP-WEIXIN
      wx.navigateTo({ url: '/pages/admin/admin' })
      // #endif
    },
    // v8：转发会议（右上角「…」→ 转发给朋友），好友点开自动弹出加入会议
    onShareAppMessage() {
      if (this.conf) {
        return { title: `邀请你参加「${this.conf.name}」`, path: `/pages/index/index?joinNo=${this.conf.confNo}&joinName=${encodeURIComponent(this.conf.name)}` }
      }
      return { title: '智会 · 会务通 — 学术会议会务服务', path: '/pages/index/index' }
    },
    onShareTimeline() {
      if (this.conf) return { title: `邀请你参加「${this.conf.name}」`, query: `joinNo=${this.conf.confNo}&joinName=${encodeURIComponent(this.conf.name)}` }
      return { title: '智会 · 会务通' }
    }
  }
}
</script>

<style scoped>
.switch-bar { padding: 0 6rpx 16rpx; }
.switch-arrow { font-size: 40rpx; color: var(--blue-ink); line-height: 1; margin-right: 8rpx; }
.switch-name { font-size: 27rpx; color: var(--blue-ink); font-weight: 600; }
.switch-role { font-size: 22rpx; padding: 4rpx 18rpx; border-radius: 999rpx; flex-shrink: 0; }
.r-owner { background: var(--gold-soft); color: #A4762A; }
.r-admin { background: #E7E9F5; color: #4B4FA6; }
.r-participant { background: var(--blue-soft); color: var(--blue-ink); }

.hero {
  position: relative; overflow: hidden; border-radius: var(--radius-lg); padding: 28rpx; margin-bottom: 24rpx;
  /* v6：会议首页同步主页的定稿「浅蓝加深」——天蓝渐变 + 深蓝文字 */
  background: linear-gradient(150deg, var(--hero-from) 0%, var(--hero-via) 52%, var(--hero-to) 100%); color: #123258;
  border: 2rpx solid var(--blue-line);
  box-shadow: 0 10rpx 28rpx rgba(56, 120, 205, 0.20);
}
.hero-deco { position: absolute; border-radius: 50%; border: 2rpx solid rgba(255, 255, 255, 0.55); }
.hero-deco.d1 { width: 380rpx; height: 380rpx; right: -130rpx; top: -120rpx; background: rgba(255, 255, 255, 0.24); }
.hero-deco.d2 { width: 240rpx; height: 240rpx; right: 60rpx; bottom: -150rpx; background: rgba(90, 150, 230, 0.12); border-color: rgba(255, 255, 255, 0.5); }
.hero-eyebrow { position: relative; z-index: 2; font-size: 22rpx; color: #184E96; letter-spacing: 3rpx; margin-bottom: 8rpx; font-weight: 500; }
.hero-title { position: relative; z-index: 2; font-size: 36rpx; font-weight: 700; line-height: 1.4; letter-spacing: 1rpx; color: #0C2342; }
.hero-meta { position: relative; z-index: 2; margin-top: 16rpx; }
.hero-meta-item { display: flex; align-items: center; font-size: 26rpx; color: rgba(18, 50, 88, 0.84); margin-top: 8rpx; }
.hero-stats { position: relative; z-index: 2; display: flex; align-items: center; margin-top: 24rpx; padding-top: 20rpx; border-top: 2rpx solid rgba(22, 66, 122, 0.16); }
.hero-stat { flex: 1; text-align: center; }
.hero-stat-num { font-size: 46rpx; font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums; color: #123258; }
.hero-stat-label { font-size: 22rpx; color: rgba(18, 50, 88, 0.70); margin-top: 4rpx; }
.hero-stat-line { width: 2rpx; height: 52rpx; background: rgba(22, 66, 122, 0.18); }
.hero-no { position: relative; z-index: 2; margin-top: 16rpx; font-size: 23rpx; color: rgba(18, 50, 88, 0.72); text-align: center; letter-spacing: 2rpx; }

.status-card .avatar { width: 78rpx; height: 78rpx; border-radius: 50%; margin-right: 20rpx; background: linear-gradient(135deg, #6FAEF0, #2A72CE); color: #FFFFFF; font-size: 32rpx; font-weight: 600; display: flex; align-items: center; justify-content: center; }
.signup-cta { background: linear-gradient(135deg, #FFFDF8, #FBF3E2); border: 2rpx solid #F0DFC0; }
.cta-arrow { font-size: 44rpx; color: var(--gold); font-weight: 300; }
.admin-cta { background: linear-gradient(135deg, #F1F7FF, #E3F0FF); border: 2rpx solid #C9E0FC; }
.admin-title { font-size: 31rpx; font-weight: 700; color: var(--ink); letter-spacing: 1rpx; }

.quick { display: flex; flex-wrap: wrap; justify-content: space-between; margin-bottom: 24rpx; }
.quick-item { width: 48.5%; border-radius: var(--radius); padding: 28rpx; margin-bottom: 20rpx; }
.qi-blue { background: var(--blue-soft); color: var(--blue-ink); }
.qi-gold { background: var(--gold-soft); color: #96691F; }
.qi-green { background: var(--green-soft); color: #177A50; }
.qi-navy { background: #E7E9F5; color: #44489A; }
.quick-name { font-size: 30rpx; font-weight: 700; letter-spacing: 1rpx; line-height: 1.4; }
.quick-desc { font-size: 22rpx; margin-top: 6rpx; opacity: 0.72; }
.intro-text { font-size: 27rpx; color: var(--ink-2); line-height: 1.75; }
.info-row { display: flex; padding: 8rpx 0; font-size: 26rpx; }
.info-k { width: 110rpx; color: var(--ink-3); flex-shrink: 0; }
.info-v { flex: 1; color: var(--ink); }
.more { font-size: 24rpx; color: var(--blue-ink); font-weight: 500; }
.mini-agenda { display: flex; align-items: flex-start; padding: 14rpx 0; }
.mini-time { width: 96rpx; text-align: right; margin-right: 20rpx; flex-shrink: 0; font-size: 28rpx; }
.mini-dot { width: 14rpx; height: 14rpx; border-radius: 50%; margin: 14rpx 20rpx 0 0; flex-shrink: 0; }
.mini-dot.k0 { background: #C8963E; }
.mini-dot.k1 { background: #2A72CE; }
.mini-dot.k2 { background: #1F8A5B; }
.mini-dot.k3 { background: #6B5DD3; }
</style>
