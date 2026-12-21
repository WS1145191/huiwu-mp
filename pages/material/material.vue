<template>
  <!-- v10：底部标签页左右滑屏切换（左滑去签到，右滑回议程） -->
  <view class="page" @touchstart="onTabTouchStart" @touchend="onTabTouchEnd" @touchcancel="onTabTouchCancel">
    <!-- 顶部说明 -->
    <view class="head">
      <view class="head-title">会议资料</view>
      <view class="head-sub" v-if="conf">{{ conf.name }}</view>
    </view>

    <!-- 场次筛选 -->
    <scroll-view scroll-x class="filter">
      <view class="filter-item" :class="{ active: filterId === '' }" @tap="setFilter('')">全部资料</view>
      <view
        v-for="a in withMaterials"
        :key="a._id"
        class="filter-item"
        :class="{ active: filterId === a._id }"
        @tap="setFilter(a._id)"
      >{{ a.startTime }} {{ a.title }}</view>
    </scroll-view>

    <view v-if="loading" class="empty">
      <view class="empty-title">正在加载资料</view>
    </view>

    <view v-else-if="!shown.length" class="card">
      <view class="empty">
        <view class="empty-title">{{ errMsg ? errMsg : (filterId ? '该场次暂未上传资料' : '暂未发布会议资料') }}</view>
        <view class="empty-desc">{{ emptyDesc || '会务组上传后，这里会按议程场次展示可领取的讲义与手册。' }}</view>
      </view>
      <view v-if="filterId" class="btn btn-plain" hover-class="btn-hover" @tap="setFilter('')">查看全部资料</view>
      <view v-if="!conf" class="btn btn-primary" hover-class="btn-hover" @tap="goMine">前往我的会议</view>
    </view>

    <block v-else>
      <view class="mat-card" v-for="m in shown" :key="m._id">
        <view class="row">
          <view class="mat-icon" :class="fileClass(m)">{{ fileExt(m) }}</view>
          <view class="flex1" style="margin-left: 22rpx">
            <view class="mat-name ellipsis2">{{ m.name }}</view>
            <view class="muted mt8">
              <text v-if="m.size">{{ formatSize(m.size) }} · </text>
              <text>{{ agendaLabel(m) }}</text>
            </view>
          </view>
        </view>
        <view class="row mt24">
          <view class="btn btn-primary btn-sm flex1" hover-class="btn-hover" @tap="open(m)">{{ m.fileId ? '打开文件' : '打开链接' }}</view>
          <view class="btn btn-plain btn-sm flex1" style="margin-left: 18rpx" hover-class="btn-hover" @tap="copyLink(m)">复制链接</view>
        </view>
      </view>
      <view class="muted" style="text-align: center; padding: 10rpx 0 20rpx">共 {{ shown.length }} 份资料</view>
    </block>
  </view>
</template>

<script>
import { api, toast, formatSize, getCurrentConfId, clearCurrentConfId } from '../../common/api.js'
import { MATERIAL_FILTER_KEY } from '../../common/config.js'

// v10 底部标签页左右滑屏的相邻页：我的会议 ←→ 议程 ←→ 资料 ←→ 签到
const SWIPE_PREV = '/pages/agenda/agenda'
const SWIPE_NEXT = '/pages/checkin/checkin'

export default {
  data() {
    return {
      loading: true,
      conf: null,
      agenda: [],
      materials: [],
      filterId: '',
      errMsg: '',
      emptyDesc: ''
    }
  },
  computed: {
    withMaterials() {
      const ids = this.materials.map((m) => m.agendaId)
      return this.agenda.filter((a) => ids.indexOf(a._id) !== -1)
    },
    shown() {
      if (!this.filterId) return this.materials
      return this.materials.filter((m) => m.agendaId === this.filterId)
    }
  },
  onShow() {
    const preset = ''
    // #ifdef MP-WEIXIN
    const f = wx.getStorageSync(MATERIAL_FILTER_KEY)
    if (f) {
      this.filterId = f
      wx.removeStorageSync(MATERIAL_FILTER_KEY)
    }
    // #endif
    this.load()
  },
  onUnload() {
    // 离开时清掉上一次的场次筛选，避免带到别的会议
    // #ifdef MP-WEIXIN
    wx.removeStorageSync(MATERIAL_FILTER_KEY)
    // #endif
  },
  onPullDownRefresh() {
    this.load().then(() => {
      // #ifdef MP-WEIXIN
      wx.stopPullDownRefresh()
      // #endif
    })
  },
  methods: {
    formatSize,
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
      // 左滑去下一个标签（签到），右滑回上一个标签（议程）
      const url = dx < 0 ? SWIPE_NEXT : SWIPE_PREV
      if (!url) return
      // #ifdef MP-WEIXIN
      wx.switchTab({ url })
      // #endif
    },
    onTabTouchCancel() {
      this.tabSwipe = null
    },
    setFilter(id) {
      this.filterId = id
    },
    goMine() {
      // #ifdef MP-WEIXIN
      wx.switchTab({ url: '/pages/index/index' })
      // #endif
    },
    fileExt(m) {
      const name = (m.name || '').toLowerCase()
      if (name.endsWith('.pdf')) return 'PDF'
      if (name.endsWith('.ppt') || name.endsWith('.pptx')) return 'PPT'
      if (name.endsWith('.doc') || name.endsWith('.docx')) return 'DOC'
      if (name.endsWith('.xls') || name.endsWith('.xlsx')) return 'XLS'
      return m.fileId ? 'FILE' : 'LINK'
    },
    fileClass(m) {
      const ext = this.fileExt(m)
      if (ext === 'PDF') return 'red'
      if (ext === 'PPT') return 'gold'
      if (ext === 'LINK') return 'green'
      return 'blue'
    },
    agendaLabel(m) {
      if (!m.agendaId) return '通用资料'
      const a = this.agenda.find((x) => x._id === m.agendaId)
      return a ? `${a.startTime} ${a.title}` : '通用资料'
    },
    async load() {
      const confId = getCurrentConfId()
      if (!confId) {
        this.loading = false
        this.conf = null
        this.materials = []
        this.errMsg = '还没有选择会议'
        this.emptyDesc = '在「我的会议」里创建或加入一场会议后，这里会展示该会议的资料。'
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
        this.materials = []
        this.emptyDesc = '返回「我的会议」重新选择一场会议。'
        return
      }
      this.errMsg = ''
      this.conf = res.data.conf
      this.agenda = res.data.agenda || []
      const mres = await api('listMaterials', { confId })
      if (mres.ok) this.materials = mres.data.materials || []
      if (this.filterId && !this.withMaterials.some((a) => a._id === this.filterId)) this.filterId = ''
    },
    open(m) {
      if (!m.url) {
        toast('资料地址暂不可用')
        return
      }
      // #ifdef MP-WEIXIN
      if (m.fileId) {
        wx.showLoading({ title: '正在打开' })
        // 云存储文件用 wx.cloud.downloadFile 下载，走云开发通道，不涉及 downloadFile 合法域名
        wx.cloud.downloadFile({
          fileID: m.fileId,
          success: (res) => {
            wx.hideLoading()
            if (!res.tempFilePath) {
              toast('下载失败，请稍后再试')
              return
            }
            wx.openDocument({
              filePath: res.tempFilePath,
              showMenu: true,
              fail: () => toast('该格式暂不支持预览，请复制链接在浏览器打开')
            })
          },
          fail: () => {
            wx.hideLoading()
            toast('下载失败，请检查网络')
          }
        })
      } else {
        wx.setClipboardData({
          data: m.url,
          success: () => toast('链接已复制，请粘贴到浏览器打开')
        })
      }
      // #endif
    },
    copyLink(m) {
      if (!m.url) {
        toast('资料地址暂不可用')
        return
      }
      // #ifdef MP-WEIXIN
      wx.setClipboardData({
        data: m.url,
        success: () => toast('链接已复制')
      })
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
.head-title { font-size: 36rpx; font-weight: 700; }
.head-sub { font-size: 25rpx; color: rgba(18, 50, 88, 0.82); margin-top: 8rpx; }

.filter { white-space: nowrap; margin-bottom: 24rpx; }
.filter-item {
  display: inline-block; padding: 12rpx 26rpx; margin-right: 14rpx; font-size: 25rpx;
  background: #FFFFFF; color: var(--ink-2); border-radius: 999rpx; border: 2rpx solid var(--line);
  max-width: 420rpx; overflow: hidden; text-overflow: ellipsis; vertical-align: middle;
}
.filter-item.active { background: var(--blue); color: #FFFFFF; border-color: var(--blue); font-weight: 600; }

.mat-card {
  background: #FFFFFF; border-radius: var(--radius); padding: 28rpx; margin-bottom: 24rpx;
  box-shadow: 0 6rpx 24rpx rgba(42, 114, 206, 0.07);
}
.mat-icon {
  width: 92rpx; height: 92rpx; border-radius: 20rpx; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  font-size: 24rpx; font-weight: 700; letter-spacing: 1rpx;
}
.mat-icon.red { background: var(--red-soft); color: var(--red); }
.mat-icon.gold { background: var(--gold-soft); color: #A4762A; }
.mat-icon.green { background: var(--green-soft); color: var(--green); }
.mat-icon.blue { background: var(--blue-soft); color: var(--blue-ink); }
.mat-name { font-size: 30rpx; font-weight: 600; color: var(--ink); line-height: 1.45; }
</style>
