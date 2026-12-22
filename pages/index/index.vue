<template>
  <!-- v13：底部标签页整页跟手滑屏（左滑去议程，右滑无上一页回弹） -->
  <view class="page tab-screen" :style="tabSwipeStyle" @touchstart="onTabTouchStart" @touchmove="onTabTouchMove" @touchend="onTabTouchEnd" @touchcancel="onTabTouchCancel">
    <!-- 顶部主视觉 -->
    <view class="hero">
      <view class="hero-deco d1"></view>
      <view class="hero-deco d2"></view>
      <view class="hero-top row" v-if="hasManaged">
        <view class="admin-entry" @tap="goAdmin">管理端</view>
      </view>
      <view class="hero-eyebrow">我的会议</view>
      <view class="hero-title">创建、加入、管理你的会议</view>
      <view class="hero-sub">报名审核 · 议程发布 · 动态签到 · 资料分发</view>
    </view>

    <!-- 操作入口 -->
    <view class="ops">
      <view class="op-card op-create" hover-class="btn-hover" @tap="openCreate">
        <view class="col flex1">
          <view class="op-title">创建会议</view>
          <view class="op-desc">成为主办者，生成会议号</view>
        </view>
        <view class="op-arrow">→</view>
      </view>
      <view class="op-card op-join" hover-class="btn-hover" @tap="openJoin">
        <view class="col flex1">
          <view class="op-title">加入会议</view>
          <view class="op-desc">输入会议号或搜索名称</view>
        </view>
        <view class="op-arrow">→</view>
      </view>
    </view>

    <view v-if="loading" class="empty">
      <view class="empty-title">正在加载我的会议</view>
    </view>

    <view v-else-if="loadError" class="card">
      <view class="empty" style="padding: 60rpx 20rpx">
        <view class="empty-title">加载失败</view>
        <view class="empty-desc">{{ loadError }}</view>
      </view>
      <view class="btn btn-primary" hover-class="btn-hover" @tap="load">重试</view>
    </view>

    <block v-else>
      <view v-if="!activeList.length && !archived.length" class="card">
        <view class="empty">
          <view class="empty-title">还没有会议</view>
          <view class="empty-desc">点上方「创建会议」发起一场新会议，或凭会议号加入别人创建的会议。</view>
        </view>
      </view>

      <!-- 已归档（仅主办者可见） -->
      <view v-if="archived.length" class="group">
        <view class="group-title"><view class="bar"></view>已归档<text class="muted">（{{ archived.length }}）</text></view>
        <view class="conf-card archived" v-for="c in archived" :key="c._id">
          <view class="row between">
            <view class="conf-name ellipsis2">{{ c.name }}</view>
        <view class="role-tag role-archived">已归档</view>
          </view>
          <view class="conf-meta">{{ dateLabel(c.date) }} · {{ c.venue }} · 会议号 {{ c.confNo }}</view>
          <view class="row between mt16">
            <view class="muted">归档后不再接受报名与签到</view>
            <view class="row">
              <view class="mini-btn danger" @tap.stop="removeConf(c)">删除</view>
              <view class="mini-btn primary" @tap.stop="restore(c)">恢复会议</view>
            </view>
          </view>
        </view>
      </view>

      <!-- 我主办的 -->
      <view v-if="created.length" class="group">
        <view class="group-title"><view class="bar"></view>我主办的<text class="muted">（{{ created.length }}）</text></view>
        <view class="conf-card" v-for="c in created" :key="c._id" @tap="enter(c)">
          <view class="row between">
            <view class="conf-name ellipsis2">{{ c.name }}</view>
            <view class="row role-tags">
              <view v-if="c.pendingCount" class="pending-badge">{{ c.pendingCount }} 条待审核</view>
              <view class="role-tag role-owner">主办者</view>
            </view>
          </view>
          <view class="conf-meta">{{ dateLabel(c.date) }} · {{ c.venue }}</view>
          <view class="row between mt16">
            <view class="conf-no">会议号 <text class="conf-no-num">{{ c.confNo }}</text></view>
            <view class="row">
              <view class="mini-btn" @tap.stop="copyNo(c)">复制</view>
              <view class="mini-btn danger" @tap.stop="removeConf(c)">删除</view>
              <view class="mini-btn primary" @tap.stop="enter(c)">进入 →</view>
            </view>
          </view>
        </view>
      </view>

      <!-- 我管理的 -->
      <view v-if="managed.length" class="group">
        <view class="group-title"><view class="bar"></view>我管理的<text class="muted">（{{ managed.length }}）</text></view>
        <view class="conf-card" v-for="c in managed" :key="c._id" @tap="enter(c)">
          <view class="row between">
            <view class="conf-name ellipsis2">{{ c.name }}</view>
            <view class="row role-tags">
              <view v-if="c.pendingCount" class="pending-badge">{{ c.pendingCount }} 条待审核</view>
              <view class="role-tag role-admin">管理员</view>
            </view>
          </view>
          <view class="conf-meta">{{ dateLabel(c.date) }} · {{ c.venue }}</view>
          <view class="row between mt16">
            <view class="conf-no">会议号 <text class="conf-no-num">{{ c.confNo }}</text></view>
            <view class="row">
              <view class="mini-btn" @tap.stop="copyNo(c)">复制</view>
              <view class="mini-btn primary" @tap.stop="enter(c)">进入 →</view>
            </view>
          </view>
        </view>
      </view>

      <!-- 我参加的 -->
      <view v-if="joined.length" class="group">
        <view class="group-title"><view class="bar"></view>我参加的<text class="muted">（{{ joined.length }}）</text></view>
        <view class="conf-card" v-for="c in joined" :key="c._id" @tap="enter(c)">
          <view class="row between">
            <view class="conf-name ellipsis2">{{ c.name }}</view>
            <view class="role-tag role-part">参与者</view>
          </view>
          <view class="conf-meta">{{ dateLabel(c.date) }} · {{ c.venue }}</view>
          <view class="row between mt16">
            <view class="conf-no">会议号 <text class="conf-no-num">{{ c.confNo }}</text></view>
            <view class="row joined-actions">
              <view class="sign-state" :class="stateClass(c.mySignup)">{{ stateText(c.mySignup) }}</view>
              <!-- v13：参与者可取消（删除）自己的报名记录；已签到的记录保留 -->
              <view
                v-if="c.mySignup && c.mySignup.status !== 'checked'"
                class="mini-btn danger joined-cancel"
                :class="{ 'is-busy': cancellingId === c._id }"
                @tap.stop="cancelSignup(c)"
              >{{ cancellingId === c._id ? '取消中…' : '取消报名' }}</view>
            </view>
          </view>
        </view>
      </view>
    </block>

    <!-- 创建会议弹层 -->
    <view v-if="createShow" class="mask" @tap="createShow = false">
      <!-- 弹层内容区用原生 scroll-view：内容超出 86vh 时可以上下滑动（view + overflow 在真机上滑不动） -->
      <view class="sheet" @tap.stop>
      <scroll-view scroll-y class="sheet-scroll">
        <view class="sheet-title">创建会议</view>
        <view class="field"><view class="field-label">会议名称<text class="req">*</text></view><input class="field-input" v-model="createForm.name" placeholder="如：人工智能与大数据学术研讨会" placeholder-class="placeholder" maxlength="80" /></view>
        <view class="field"><view class="field-label">会议日期<text class="req">*</text></view><picker mode="date" :value="createForm.date" @change="createForm.date = $event.detail.value"><view class="field-picker"><text :class="{ placeholder: !createForm.date }">{{ createForm.date || '选择日期' }}</text><text class="muted">▾</text></view></picker></view>
        <view class="field"><view class="field-label">会议地点<text class="req">*</text></view><input class="field-input" v-model="createForm.venue" placeholder="如：图书馆报告厅" placeholder-class="placeholder" maxlength="100" /></view>
        <view class="field"><view class="field-label">主办单位</view><input class="field-input" v-model="createForm.organizer" placeholder="选填" placeholder-class="placeholder" maxlength="80" /></view>
        <view class="field"><view class="field-label">会议简介</view><textarea class="field-textarea" v-model="createForm.intro" placeholder="选填，一句话介绍会议主题与特色" placeholder-class="placeholder" maxlength="1000" /></view>
        <view class="btn btn-primary" :class="{ 'btn-disabled': busy }" hover-class="btn-hover" @tap="submitCreate">{{ busy ? '创建中…' : '创建并进入会议' }}</view>
        <view class="sheet-close" @tap="createShow = false">取消</view>
        <view class="sheet-end"></view>
      </scroll-view>
      </view>
    </view>

    <!-- 加入会议弹层 -->
    <view v-if="joinShow" class="mask" @tap="joinShow = false">
      <view class="sheet" @tap.stop>
      <scroll-view scroll-y class="sheet-scroll">
        <view class="sheet-title">加入会议</view>
        <view class="field">
          <view class="field-label">会议号 / 会议名称</view>
          <view class="row">
            <input class="field-input flex1" v-model="joinKeyword" placeholder="输入 6 位会议号，或名称关键字" placeholder-class="placeholder" @confirm="searchConf" />
            <view class="btn btn-primary btn-sm" style="margin-left: 16rpx; height: 92rpx" hover-class="btn-hover" @tap="searchConf">搜索</view>
          </view>
        </view>
        <view v-if="joinMsg" class="muted mb16">{{ joinMsg }}</view>
        <view v-if="joinHits.length">
          <view class="join-hit" v-for="c in joinHits" :key="c._id">
            <view class="flex1">
              <view class="bold ellipsis">{{ c.name }}</view>
              <view class="muted mt8">{{ dateLabel(c.date) }} · {{ c.venue }}</view>
              <view class="muted mt8">会议号 {{ c.confNo }} · 主办 {{ c.organizer || '—' }}</view>
            </view>
            <view v-if="c.joined" class="mini-btn" @tap="enter(c)">已加入 · 进入</view>
            <view v-else class="mini-btn primary" :class="{ 'is-busy': joining }" @tap="joinConf(c)">{{ joining ? '加入中…' : '加入会议' }}</view>
          </view>
        </view>
        <view class="sheet-close" @tap="joinShow = false">关闭</view>
        <view class="sheet-end"></view>
      </scroll-view>
      </view>
    </view>
  </view>
</template>

<script>
import { api, toast, okToast, dateLabel, cnDateStr, getCurrentConfId, setCurrentConfId, clearCurrentConfId, confirmModal } from '../../common/api.js'
import { createTabSwipe, tabSwipeState, tabSwipeShow, tabSwipeHide } from '../../common/tabSwipe.js'

// v13 底部标签页整页跟手滑屏：我的会议 ←→ 议程 ←→ 资料 ←→ 签到；首页两个弹层打开时不响应
const tabSwipe = createTabSwipe({
  prev: '',
  next: '/pages/agenda/agenda',
  locked() { return this.createShow || this.joinShow }
})

function emptyForm() {
  return { name: '', date: cnDateStr(), venue: '', organizer: '', intro: '' }
}

export default {
  data() {
    return {
      loading: true,
      loadError: '',
      list: [],
      createShow: false,
      createForm: emptyForm(),
      joinShow: false,
      joinKeyword: '',
      joinMsg: '',
      joinHits: [],
      busy: false,
      joining: false,
      cancellingId: '',
      pendingJoinNo: '',
      pendingJoinName: '',
      tabSwipe: tabSwipeState()
    }
  },
  computed: {
    ...tabSwipe.computed,
    activeList() { return this.list.filter((c) => c.status !== 'archived') },
    archived() { return this.list.filter((c) => c.status === 'archived') },
    created() { return this.activeList.filter((c) => c.role === 'owner') },
    managed() { return this.activeList.filter((c) => c.role === 'admin') },
    joined() { return this.activeList.filter((c) => c.role === 'participant') },
    // 归档的会议里可能也有主办/管理的：管理端「切换会议」能看到已归档的主办会议并恢复，所以这里一并计入
    hasManaged() { return this.list.some((c) => c.role === 'owner' || c.role === 'admin') }
  },
  onLoad(options) {
    // 从好友分享的卡片进入：自动打开「加入会议」并预填会议号
    const o = options || {}
    if (o.joinNo) {
      this.pendingJoinNo = String(o.joinNo)
      this.pendingJoinName = o.joinName ? decodeURIComponent(o.joinName) : ''
    }
  },
  onShow() {
    tabSwipeShow(this, tabSwipe)
    this.load().then(() => {
      if (this.pendingJoinNo) {
        const no = this.pendingJoinNo
        this.pendingJoinNo = ''
        this.openJoin()
        this.joinKeyword = no
        this.joinMsg = this.pendingJoinName ? `好友邀请你参加「${this.pendingJoinName}」，点击搜索查看会议` : ''
      }
    })
  },
  onHide() {
    tabSwipeHide(this, tabSwipe)
  },
  onUnload() {
    tabSwipeHide(this, tabSwipe)
  },
  onPullDownRefresh() {
    this.load().then(() => {
      // #ifdef MP-WEIXIN
      wx.stopPullDownRefresh()
      // #endif
    })
  },
  methods: {
    ...tabSwipe.methods,
    dateLabel,
    stateText(s) {
      if (!s) return '未报名'
      if (s.status === 'pending') return '报名审核中'
      if (s.status === 'signed') return '已报名 · 待签到'
      if (s.status === 'checked') return '已签到'
      return '未报名'
    },
    stateClass(s) {
      if (!s) return 'st-none'
      if (s.status === 'pending') return 'st-pending'
      if (s.status === 'signed') return 'st-signed'
      if (s.status === 'checked') return 'st-checked'
      return 'st-none'
    },
    async load() {
      const res = await api('listMine')
      this.loading = false
      if (!res.ok) {
        this.loadError = res.msg || '加载失败'
        return
      }
      this.loadError = ''
      this.list = res.data.list || []
    },
    enter(c) {
      setCurrentConfId(c._id)
      // #ifdef MP-WEIXIN
      wx.navigateTo({ url: '/pages/home/home' })
      // #endif
    },
    copyNo(c) {
      // #ifdef MP-WEIXIN
      wx.setClipboardData({ data: c.confNo, success: () => okToast('会议号已复制') })
      // #endif
    },
    async restore(c) {
      const res = await api('restoreConf', { confId: c._id })
      if (!res.ok) {
        toast(res.msg || '恢复失败')
        return
      }
      okToast('会议已恢复')
      this.load()
    },
    // 取消（删除）自己的报名记录：软取消保留历史与编号，取消后可重新报名
    async cancelSignup(c) {
      if (this.cancellingId) return
      const checked = c.mySignup && c.mySignup.status === 'checked'
      if (checked) return
      const yes = await confirmModal('取消报名', `确定取消你在「${c.name}」的报名吗？取消后不再占名额，可以重新报名。`)
      if (!yes) return
      this.cancellingId = c._id
      let res
      try {
        res = await api('cancelSignup', { confId: c._id })
      } finally {
        this.cancellingId = ''
      }
      if (!res.ok) {
        toast(res.msg || '取消报名失败')
        this.load()
        return
      }
      okToast('已取消报名')
      this.load()
    },
    // 删除会议（仅主办者）：列表里直接可删，不必先进管理端；云函数会级联清理议程、资料、报名、签到与签到码
    async removeConf(c) {
      if (this.busy) return
      const yes = await confirmModal('删除会议', `将永久删除「${c.name}」的全部议程、资料、报名与签到记录，不可恢复。确定删除吗？`)
      if (!yes) return
      const yes2 = await confirmModal('再次确认', '删除后无法恢复，确定继续吗？')
      if (!yes2) return
      this.busy = true
      const res = await api('deleteConf', { confId: c._id })
      this.busy = false
      if (!res.ok) {
        toast(res.msg || '删除失败')
        return
      }
      if (getCurrentConfId() === c._id) clearCurrentConfId()
      okToast('会议已删除')
      this.load()
    },
    openCreate() {
      this.createForm = emptyForm()
      this.createShow = true
    },
    async submitCreate() {
      if (this.busy) return
      const f = this.createForm
      if (!f.name.trim() || !f.date || !f.venue.trim()) {
        toast('请填写会议名称、日期、地点')
        return
      }
      this.busy = true
      const res = await api('saveConf', { form: { name: f.name.trim(), date: f.date, venue: f.venue.trim(), organizer: f.organizer.trim(), intro: f.intro.trim() } })
      this.busy = false
      if (!res.ok) {
        toast(res.msg || '创建失败')
        return
      }
      this.createShow = false
      setCurrentConfId(res.data.id)
      okToast('会议已创建')
      // #ifdef MP-WEIXIN
      wx.navigateTo({ url: '/pages/admin/admin' })
      // #endif
    },
    openJoin() {
      this.joinKeyword = ''
      this.joinMsg = ''
      this.joinHits = []
      this.joinShow = true
    },
    async searchConf() {
      const kw = this.joinKeyword.trim()
      if (!kw) {
        toast('请输入会议号或会议名称')
        return
      }
      this.joinMsg = '正在搜索…'
      const res = await api('searchConf', { keyword: kw })
      if (!res.ok) {
        this.joinMsg = res.msg || '搜索失败'
        this.joinHits = []
        return
      }
      this.joinHits = res.data.list || []
      this.joinMsg = this.joinHits.length ? '' : '没有找到匹配的会议，请检查会议号或名称'
    },
    async joinConf(c) {
      if (this.joining) return
      this.joining = true
      const res = await api('joinConf', { confNo: c.confNo })
      this.joining = false
      if (!res.ok) {
        toast(res.msg || '加入失败')
        return
      }
      okToast('已加入会议')
      setCurrentConfId(c._id)
      this.joinShow = false
      // #ifdef MP-WEIXIN
      wx.navigateTo({ url: '/pages/home/home' })
      // #endif
    },
    goAdmin() {
      // #ifdef MP-WEIXIN
      wx.navigateTo({ url: '/pages/admin/admin' })
      // #endif
    },
    // 转发会议：卡片带会议名，好友点开直接进入「加入会议」
    onShareAppMessage(res) {
      const confId = getCurrentConfId()
      const c = this.list.find((x) => x._id === confId) || this.created[0] || this.managed[0] || this.joined[0]
      if (c) {
        return { title: `邀请你参加「${c.name}」`, path: `/pages/index/index?joinNo=${c.confNo}&joinName=${encodeURIComponent(c.name)}` }
      }
      return { title: '智会 · 会务通 — 学术会议会务服务', path: '/pages/index/index' }
    },
    onShareTimeline() {
      const c = this.created[0] || this.managed[0] || this.joined[0]
      return { title: c ? `邀请你参加「${c.name}」` : '智会 · 会务通', query: c ? `joinNo=${c.confNo}` : '' }
    }
  }
}
</script>

<style scoped>
.hero {
  position: relative; overflow: hidden; border-radius: var(--radius-lg); padding: 28rpx; margin-bottom: 24rpx;
  /* v6：定稿「浅蓝加深」——天蓝渐变 + 深蓝文字，不再用深蓝底白字和金色点缀 */
  background: linear-gradient(150deg, var(--hero-from) 0%, var(--hero-via) 52%, var(--hero-to) 100%); color: #123258;
  border: 2rpx solid var(--blue-line);
  box-shadow: 0 10rpx 28rpx rgba(56, 120, 205, 0.20);
}
.hero-deco { position: absolute; border-radius: 50%; border: 2rpx solid rgba(255, 255, 255, 0.55); }
.hero-deco.d1 { width: 380rpx; height: 380rpx; right: -130rpx; top: -120rpx; background: rgba(255, 255, 255, 0.24); }
.hero-deco.d2 { width: 240rpx; height: 240rpx; right: 60rpx; bottom: -150rpx; background: rgba(90, 150, 230, 0.12); border-color: rgba(255, 255, 255, 0.5); }
.hero-top { position: relative; z-index: 2; justify-content: flex-end; margin-bottom: 20rpx; }
.admin-entry { padding: 8rpx 24rpx; border-radius: 999rpx; font-size: 24rpx; color: #B8860B; background: rgba(255, 255, 255, 0.66); border: 2rpx solid rgba(42, 114, 206, 0.30); }
.hero-eyebrow { position: relative; z-index: 2; font-size: 22rpx; color: #184E96; letter-spacing: 3rpx; margin-bottom: 8rpx; font-weight: 500; }
.hero-title { position: relative; z-index: 2; font-size: 36rpx; font-weight: 700; line-height: 1.4; color: #0C2342; }
.hero-sub { position: relative; z-index: 2; font-size: 24rpx; color: rgba(18, 50, 88, 0.80); margin-top: 8rpx; }

.ops { display: flex; justify-content: space-between; margin-bottom: 24rpx; }
.op-card { width: 48.5%; display: flex; align-items: center; padding: 28rpx 24rpx 28rpx 28rpx; border-radius: var(--radius); box-shadow: 0 6rpx 24rpx rgba(42, 114, 206, 0.07); }
.op-create { background: linear-gradient(135deg, #FFFDF8, #FBF3E2); border: 2rpx solid #F0DFC0; }
.op-join { background: #FFFFFF; border: 2rpx solid #E3E9F2; }
.op-title { font-size: 30rpx; font-weight: 700; color: var(--ink); letter-spacing: 1rpx; }
.op-desc { font-size: 22rpx; color: var(--ink-3); margin-top: 4rpx; }
.op-arrow { font-size: 36rpx; font-weight: 400; color: var(--gold); margin-left: 10rpx; flex-shrink: 0; }
.op-join .op-arrow { color: var(--blue); opacity: 0.8; }

.group { margin-bottom: 10rpx; }
.group-title { display: flex; align-items: center; font-size: 27rpx; font-weight: 600; color: var(--ink-2); margin: 16rpx 4rpx 12rpx; }
.group-title .bar { width: 8rpx; height: 26rpx; border-radius: 4rpx; background: var(--blue); margin-right: 12rpx; }
.conf-card { background: #FFFFFF; border-radius: var(--radius); padding: 28rpx; margin-bottom: 20rpx; box-shadow: 0 6rpx 24rpx rgba(42, 114, 206, 0.07); }
.conf-name { font-size: 31rpx; font-weight: 600; color: var(--ink); line-height: 1.4; flex: 1; margin-right: 16rpx; }
.conf-meta { font-size: 24rpx; color: var(--ink-3); margin-top: 8rpx; }
.conf-no { font-size: 24rpx; color: var(--ink-3); }
.conf-no-num { font-size: 30rpx; font-weight: 700; color: var(--ink); letter-spacing: 3rpx; font-variant-numeric: tabular-nums; margin-left: 6rpx; }
.role-tag { font-size: 22rpx; padding: 4rpx 16rpx; border-radius: 999rpx; flex-shrink: 0; }
.role-tags { flex-shrink: 0; }
.pending-badge { font-size: 21rpx; padding: 4rpx 14rpx; border-radius: 999rpx; background: var(--red-soft); color: var(--red); font-weight: 600; margin-right: 8rpx; flex-shrink: 0; }
.role-owner { background: var(--gold-soft); color: #A4762A; }
.role-admin { background: #E7E9F5; color: #4B4FA6; }
.role-part { background: var(--blue-soft); color: var(--blue-ink); }
.role-archived { background: #EEF1F5; color: var(--ink-3); }
.conf-card.archived { opacity: 0.82; }
.sign-state { font-size: 23rpx; padding: 4rpx 16rpx; border-radius: 999rpx; }
.joined-actions { flex-shrink: 0; }
.joined-cancel { padding: 4rpx 16rpx; font-size: 22rpx; white-space: nowrap; }
.st-none { background: #EEF1F5; color: var(--ink-3); }
.st-pending { background: var(--gold-soft); color: #A4762A; }
.st-signed { background: var(--blue-soft); color: var(--blue-ink); }
.st-checked { background: var(--green-soft); color: var(--green); }
.mini-btn { font-size: 24rpx; padding: 10rpx 22rpx; border-radius: 12rpx; background: var(--blue-soft); color: var(--blue-ink); margin-left: 12rpx; flex-shrink: 0; }
.mini-btn.primary { background: var(--blue); color: #FFFFFF; }
.mini-btn.danger { background: var(--red-soft); color: var(--red); }
.mini-btn.is-busy { opacity: 0.6; }

.join-hit { display: flex; align-items: center; padding: 22rpx 0; border-bottom: 2rpx solid var(--line); }
.join-hit:last-child { border-bottom: none; }
</style>
