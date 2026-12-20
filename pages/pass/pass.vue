<template>
  <view class="page">
    <view v-if="loading" class="empty">
      <view class="empty-title">正在生成参会证</view>
    </view>

    <view v-else-if="!pass" class="card">
      <view class="empty">
        <view class="empty-title">{{ pending ? '报名审核中' : (errMsg || '你还没有报名') }}</view>
        <view class="empty-desc">{{ pending ? '审核通过后才会生成电子参会证，请耐心等待。' : (errMsg ? '请先在「我的会议」里选择一场会议。' : '完成报名并通过审核后即可领取专属电子参会证。') }}</view>
      </view>
      <view v-if="!pending && conf" class="btn btn-primary" hover-class="btn-hover" @tap="goSignup">立即报名</view>
      <view v-else class="btn btn-plain" hover-class="btn-hover" @tap="goMine">前往我的会议</view>
    </view>

    <block v-else>
      <!-- 参会证主体 -->
      <view class="badge">
        <view class="badge-top">
          <view class="badge-org">会务通 · 电子参会证</view>
          <view class="badge-status" :class="pass.status === 'checked' ? 'on' : ''">
            {{ pass.status === 'checked' ? '已签到' : '待签到' }}
          </view>
        </view>
        <view class="badge-conf">{{ pass.confName }}</view>
        <view class="badge-date">{{ pass.date }} · {{ pass.venue }}</view>
        <view class="badge-body">
          <view class="badge-info">
            <view class="badge-name">{{ pass.name }}</view>
            <view class="badge-orgname">{{ pass.org }}</view>
            <view class="badge-no-label">参会编号</view>
            <view class="badge-no">{{ pass.no }}</view>
            <view class="badge-time" v-if="pass.status === 'checked'">签到时间 {{ pass.checkinAt }}</view>
          </view>
          <view class="badge-qr">
            <!-- 纯黑模块提高对比度；尺寸从 300rpx 提到 320rpx，仍放得进参会证右侧 -->
            <qr-code :text="qrText" px="320" color="#000000" />
            <view class="badge-qr-tip">工作人员扫码核验</view>
          </view>
        </view>
        <view class="badge-foot">
          <view class="hole"></view>
          <view class="hole right"></view>
          <text>凭此证可入场参会、领取会议资料；请勿转发他人使用</text>
        </view>
      </view>

      <view class="btn btn-primary mt24" hover-class="btn-hover" @tap="refresh">刷新状态</view>
      <view class="btn btn-plain mt16" hover-class="btn-hover" @tap="goCheckin">前往签到页</view>
      <view class="hint muted mt24">如果现场签到遇到问题，可向工作人员出示上方二维码，由工作人员用管理端扫码为你签到。</view>
    </block>
  </view>
</template>

<script>
import { api, getCurrentConfId, clearCurrentConfId } from '../../common/api.js'
import QrCode from '../../components/qr-code.vue'

export default {
  components: { QrCode },
  data() {
    return {
      loading: true,
      pass: null,
      pending: false,
      errMsg: '',
      conf: null
    }
  },
  computed: {
    qrText() {
      if (!this.pass) return ''
      return 'P|' + this.pass.signupId + '|' + this.pass.token
    }
  },
  onShow() {
    this.load()
  },
  methods: {
    async load() {
      const confId = getCurrentConfId()
      if (!confId) {
        this.loading = false
        this.pass = null
        this.conf = null
        this.errMsg = '还没有选择会议'
        return
      }
      const res = await api('passInfo', { confId })
      this.loading = false
      if (!res.ok) {
        if (res.code === 'NOT_MEMBER' || res.code === 'NOT_FOUND') {
          clearCurrentConfId()
          this.conf = null
          this.errMsg = res.code === 'NOT_FOUND' ? '这场会议不存在或已被删除' : '你还不是这场会议的成员'
        } else {
          this.errMsg = res.msg || '加载失败'
        }
        this.pass = null
        return
      }
      this.errMsg = ''
      this.pass = res.data.pass
      if (!this.pass) {
        const h = await api('getHome', { confId })
        if (h.ok) {
          this.conf = h.data.conf
          this.pending = !!(h.data.mySignup && h.data.mySignup.status === 'pending')
        }
      } else {
        this.conf = { _id: confId }
      }
    },
    goMine() {
      // #ifdef MP-WEIXIN
      wx.switchTab({ url: '/pages/index/index' })
      // #endif
    },
    async refresh() {
      await this.load()
      // #ifdef MP-WEIXIN
      wx.showToast({ title: '已刷新', icon: 'none' })
      // #endif
    },
    goSignup() {
      // #ifdef MP-WEIXIN
      wx.redirectTo({ url: '/pages/signup/signup' })
      // #endif
    },
    goCheckin() {
      // #ifdef MP-WEIXIN
      wx.switchTab({ url: '/pages/checkin/checkin' })
      // #endif
    }
  }
}
</script>

<style scoped>
.badge {
  position: relative;
  border-radius: 32rpx;
  padding: 36rpx 34rpx 30rpx;
  /* v6：参会证正面同步为浅蓝渐变 + 深蓝字，原来的金色元素改为中蓝 */
  color: #123258;
  background: linear-gradient(155deg, var(--hero-from) 0%, var(--hero-via) 48%, var(--hero-to) 100%);
  border: 2rpx solid var(--blue-line);
  box-shadow: 0 16rpx 40rpx rgba(56, 120, 205, 0.24);
  overflow: hidden;
}
.badge::before {
  content: '';
  position: absolute;
  width: 420rpx; height: 420rpx; border-radius: 50%;
  right: -170rpx; top: -180rpx;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0));
}
.badge-top { position: relative; display: flex; justify-content: space-between; align-items: center; }
.badge-org { font-size: 23rpx; letter-spacing: 4rpx; color: #184E96; }
.badge-status {
  font-size: 22rpx; padding: 6rpx 20rpx; border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.66); color: #184E96; border: 2rpx solid rgba(42, 114, 206, 0.30);
}
.badge-status.on { background: rgba(23, 122, 80, 0.12); color: #146B48; border-color: rgba(23, 122, 80, 0.30); }
.badge-conf { position: relative; font-size: 36rpx; font-weight: 700; line-height: 1.4; margin-top: 24rpx; }
.badge-date { position: relative; font-size: 23rpx; color: rgba(18, 50, 88, 0.78); margin-top: 10rpx; }
.badge-body { position: relative; display: flex; align-items: flex-end; justify-content: space-between; margin-top: 34rpx; }
.badge-info { flex: 1; min-width: 0; padding-right: 20rpx; }
.badge-name { font-size: 54rpx; font-weight: 700; letter-spacing: 4rpx; line-height: 1.25; }
.badge-orgname { font-size: 26rpx; color: rgba(18, 50, 88, 0.88); margin-top: 10rpx; line-height: 1.5; }
.badge-no-label { font-size: 21rpx; color: rgba(18, 50, 88, 0.68); margin-top: 30rpx; letter-spacing: 2rpx; }
.badge-no { font-size: 40rpx; font-weight: 700; letter-spacing: 4rpx; color: #123258; font-variant-numeric: tabular-nums; }
.badge-time { font-size: 22rpx; color: rgba(18, 50, 88, 0.82); margin-top: 12rpx; }
.badge-qr { background: #FFFFFF; border-radius: 20rpx; padding: 12rpx 12rpx 8rpx; flex-shrink: 0; }
.badge-qr-tip { text-align: center; font-size: 20rpx; color: #4A586C; margin-top: 6rpx; padding-bottom: 4rpx; }
.badge-foot {
  position: relative; margin-top: 30rpx; padding-top: 22rpx;
  border-top: 2rpx dashed rgba(27, 75, 138, 0.26);
  font-size: 22rpx; color: rgba(18, 50, 88, 0.74); line-height: 1.6;
}
.hole { position: absolute; top: -36rpx; left: -48rpx; width: 36rpx; height: 36rpx; border-radius: 50%; background: var(--bg); }
.hole.right { left: auto; right: -48rpx; }
.hint { text-align: center; line-height: 1.8; padding: 0 20rpx; }
</style>
