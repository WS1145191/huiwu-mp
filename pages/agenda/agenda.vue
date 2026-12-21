<template>
  <!-- v10：底部标签页左右滑屏切换（左滑去资料，右滑回我的会议） -->
  <view class="page" @touchstart="onTabTouchStart" @touchend="onTabTouchEnd" @touchcancel="onTabTouchCancel">
    <!-- 会议头 -->
    <view class="head" v-if="conf">
      <view class="head-title">{{ conf.name }}</view>
      <view class="head-meta">
        <view class="head-chip">{{ dateLabel(conf.date) }}</view>
        <view class="head-chip">{{ conf.venue }}</view>
      </view>
    </view>

    <view v-if="loading" class="empty">
      <view class="empty-title">正在加载议程</view>
    </view>

    <view v-else-if="!conf" class="card">
      <view class="empty">
        <view class="empty-title">{{ errMsg || '还没有选择会议' }}</view>
        <view class="empty-desc">在「我的会议」里创建或加入一场会议后，这里会展示该会议的议程。</view>
      </view>
      <view class="btn btn-primary" hover-class="btn-hover" @tap="goMine">前往我的会议</view>
    </view>

    <view v-else-if="!days.length" class="card">
      <view class="empty">
        <view class="empty-title">议程尚未发布</view>
        <view class="empty-desc">主办者或管理员发布议程后将第一时间显示。</view>
      </view>
    </view>

    <block v-else>
      <!-- 日期切换 -->
      <scroll-view v-if="days.length > 1" scroll-x class="day-tabs">
        <view
          v-for="d in days"
          :key="d"
          class="day-tab"
          :class="{ active: d === activeDay }"
          @tap="activeDay = d"
        >{{ d.slice(5) }} {{ weekOf(d) }}</view>
      </scroll-view>

      <!-- 时间轴 -->
      <view class="timeline">
        <view class="tl-item" v-for="a in dayList" :key="a._id" :class="{ live: isLive(a), done: isDone(a) }">
          <view class="tl-time">
            <view class="tl-start">{{ a.startTime }}</view>
            <view class="tl-end">{{ a.endTime }}</view>
          </view>
          <view class="tl-rail">
            <view class="tl-dot"></view>
            <view class="tl-line" v-if="a !== dayList[dayList.length - 1]"></view>
          </view>
          <view class="tl-card" @tap="openMaterials(a)">
            <view class="row between">
              <view class="tag" :class="kindClass(a.kind)">{{ a.kind }}</view>
              <view v-if="isLive(a)" class="live-badge">进行中</view>
              <view v-else-if="isDone(a)" class="done-badge">已结束</view>
            </view>
            <view class="tl-title">{{ a.title }}</view>
            <view class="tl-speaker" v-if="a.speaker || a.affiliation">
              <text class="tl-speaker-name">{{ a.speaker }}</text>
              <text v-if="a.affiliation" class="muted"> · {{ a.affiliation }}</text>
            </view>
            <view class="tl-foot row between">
              <view class="muted">地点：{{ a.venue || conf.venue }}</view>
              <view class="tl-mat" v-if="materialCount(a._id) > 0">资料 {{ materialCount(a._id) }} 份 →</view>
              <view class="tl-mat muted" v-else>查看资料 →</view>
            </view>
          </view>
        </view>
      </view>
    </block>
  </view>
</template>

<script>
import { api, dateLabel, weekOf, cnDateStr, cnHM, getCurrentConfId, clearCurrentConfId } from '../../common/api.js'
import { MATERIAL_FILTER_KEY } from '../../common/config.js'

// v10 底部标签页左右滑屏的相邻页：我的会议 ←→ 议程 ←→ 资料 ←→ 签到
const SWIPE_PREV = '/pages/index/index'
const SWIPE_NEXT = '/pages/material/material'

const KIND_CLASS = {
  '签到': 'tag-gold',
  '开幕': 'tag-gold',
  '报告': '',
  '圆桌': 'tag-green',
  '闭幕': 'tag-gold',
  '茶歇': 'tag-gray'
}

export default {
  data() {
    return {
      loading: true,
      conf: null,
      agenda: [],
      materials: [],
      activeDay: '',
      now: Date.now(),
      errMsg: ''
    }
  },
  computed: {
    days() {
      const set = []
      for (const a of this.agenda) if (set.indexOf(a.day) === -1) set.push(a.day)
      return set.sort()
    },
    dayList() {
      return this.agenda.filter((a) => a.day === this.activeDay)
    }
  },
  onShow() {
    this.now = Date.now()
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
      // 左滑去下一个标签（资料），右滑回上一个标签（我的会议）
      const url = dx < 0 ? SWIPE_NEXT : SWIPE_PREV
      if (!url) return
      // #ifdef MP-WEIXIN
      wx.switchTab({ url })
      // #endif
    },
    onTabTouchCancel() {
      this.tabSwipe = null
    },
    weekOf,
    kindClass(kind) {
      return KIND_CLASS[kind] || ''
    },
    materialCount(agendaId) {
      return this.materials.filter((m) => m.agendaId === agendaId).length
    },
    isLive(a) {
      if (a.day !== cnDateStr(this.now)) return false
      const hm = cnHM(this.now)
      return hm >= a.startTime && hm < a.endTime
    },
    isDone(a) {
      if (a.day < cnDateStr(this.now)) return true
      if (a.day > cnDateStr(this.now)) return false
      return cnHM(this.now) >= a.endTime
    },
    async load() {
      const confId = getCurrentConfId()
      if (!confId) {
        this.loading = false
        this.conf = null
        this.errMsg = '还没有选择会议'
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
        return
      }
      this.errMsg = ''
      this.conf = res.data.conf
      this.agenda = res.data.agenda || []
      const today = cnDateStr()
      if (!this.activeDay || this.days.indexOf(this.activeDay) === -1) {
        this.activeDay = this.days.indexOf(today) >= 0 ? today : this.days[0] || ''
      }
      const mres = await api('listMaterials', { confId })
      if (mres.ok) this.materials = mres.data.materials || []
    },
    openMaterials(a) {
      // #ifdef MP-WEIXIN
      wx.setStorageSync(MATERIAL_FILTER_KEY, a._id)
      wx.switchTab({ url: '/pages/material/material' })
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
.head {
  border-radius: var(--radius-lg); padding: 32rpx; margin-bottom: 24rpx;
  /* v6：页头统一为浅蓝渐变 + 深蓝字 */
  background: linear-gradient(150deg, var(--hero-from) 0%, var(--hero-via) 52%, var(--hero-to) 100%); color: #123258;
  border: 2rpx solid var(--blue-line);
  box-shadow: 0 10rpx 28rpx rgba(56, 120, 205, 0.18);
}
.head-title { font-size: 34rpx; font-weight: 700; line-height: 1.45; }
.head-meta { display: flex; flex-wrap: wrap; margin-top: 18rpx; }
.head-chip { font-size: 23rpx; padding: 6rpx 18rpx; border-radius: 999rpx; margin: 0 12rpx 8rpx 0; color: #184E96; background: rgba(255, 255, 255, 0.62); border: 2rpx solid rgba(42, 114, 206, 0.18); }

.day-tabs { white-space: nowrap; margin-bottom: 24rpx; }
.day-tab { display: inline-block; padding: 14rpx 30rpx; margin-right: 16rpx; border-radius: 999rpx; font-size: 26rpx; color: var(--ink-2); background: #FFFFFF; border: 2rpx solid var(--line); }
.day-tab.active { background: var(--blue); color: #FFFFFF; border-color: var(--blue); font-weight: 600; }

.timeline { padding-top: 4rpx; }
.tl-item { display: flex; align-items: stretch; }
.tl-time { width: 104rpx; flex-shrink: 0; text-align: right; padding-top: 22rpx; }
.tl-start { font-size: 32rpx; font-weight: 700; color: var(--ink); font-variant-numeric: tabular-nums; }
.tl-end { font-size: 22rpx; color: var(--ink-3); margin-top: 2rpx; font-variant-numeric: tabular-nums; }
.tl-rail { width: 56rpx; flex-shrink: 0; display: flex; flex-direction: column; align-items: center; padding-top: 30rpx; }
.tl-dot { width: 20rpx; height: 20rpx; border-radius: 50%; background: var(--blue); border: 6rpx solid #D6E9FF; flex-shrink: 0; }
.tl-line { width: 4rpx; flex: 1; background: #D6E9FF; margin-top: 6rpx; min-height: 40rpx; }
.tl-card { flex: 1; min-width: 0; background: #FFFFFF; border-radius: var(--radius); padding: 24rpx; margin-bottom: 24rpx; box-shadow: 0 6rpx 24rpx rgba(42, 114, 206, 0.07); border: 2rpx solid transparent; }
.tl-item.live .tl-card { border-color: var(--gold); background: linear-gradient(180deg, #FFFDF8, #FFFFFF); }
.tl-item.live .tl-dot { background: var(--gold); border-color: #F6E7C8; }
.tl-item.done .tl-dot { background: #B8C3D4; border-color: #E6EBF2; }
.tl-item.done .tl-title { color: var(--ink-2); }
.tl-title { font-size: 31rpx; font-weight: 600; color: var(--ink); margin: 14rpx 0 10rpx; line-height: 1.45; }
.tl-speaker { font-size: 26rpx; margin-bottom: 12rpx; }
.tl-speaker-name { color: var(--ink); font-weight: 600; }
.tl-foot { font-size: 23rpx; padding-top: 14rpx; border-top: 2rpx solid var(--line); }
.tl-mat { color: var(--blue-ink); font-weight: 500; flex-shrink: 0; margin-left: 12rpx; }
.live-badge { font-size: 22rpx; color: #A4762A; font-weight: 600; }
.done-badge { font-size: 22rpx; color: var(--ink-3); }
</style>
