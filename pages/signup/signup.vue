<template>
  <view class="page">
    <view v-if="done" class="card success">
      <view class="success-mark" :class="{ wait: pending }">
        <view class="tick tick-a" v-if="!pending"></view>
        <view class="tick tick-b" v-if="!pending"></view>
      </view>
      <view class="success-title">{{ pending ? '报名已提交，等待审核' : '报名成功' }}</view>
      <view class="success-desc" v-if="pending">主办者或管理员审核通过后，即可查看参会证并签到。</view>
      <view class="success-desc" v-else>参会编号 <text class="no">{{ no }}</text>，请保存并出示参会证</view>
      <view v-if="!pending" class="btn btn-primary mt24" hover-class="btn-hover" @tap="goPass">查看我的参会证</view>
      <view class="btn btn-plain mt16" hover-class="btn-hover" @tap="goHome">返回会议首页</view>
    </view>

    <block v-else>
      <view class="banner">
        <view class="banner-title">{{ conf ? conf.name : '参会报名' }}</view>
        <view class="banner-desc" v-if="conf">{{ dateLabel(conf.date) }} · {{ conf.venue }}</view>
      </view>

      <view v-if="!conf" class="card">
        <view class="empty">
          <view class="empty-title">{{ errMsg || '还没有选择会议' }}</view>
          <view class="empty-desc">请先加入一场会议，再提交报名。</view>
        </view>
        <view class="btn btn-primary" hover-class="btn-hover" @tap="goMine">前往我的会议</view>
      </view>

      <block v-else>
        <view class="card">
          <view class="card-title"><view class="left"><view class="bar"></view>填写报名信息</view></view>
          <view class="field">
            <view class="field-label">姓名<text class="req">*</text></view>
            <input class="field-input" v-model="form.name" placeholder="请输入真实姓名" placeholder-class="placeholder" maxlength="30" />
          </view>
          <view class="field">
            <view class="field-label">单位<text class="req">*</text></view>
            <input class="field-input" v-model="form.org" placeholder="学校 / 学院 / 部门 / 公司" placeholder-class="placeholder" maxlength="60" />
          </view>
          <view class="field">
            <view class="field-label">手机号<text class="req">*</text></view>
            <input class="field-input" type="number" v-model="form.phone" placeholder="用于现场签到核对" placeholder-class="placeholder" maxlength="11" />
          </view>
          <view class="tips">
            <view class="tips-title">报名须知</view>
            <view class="tips-line">· 每个微信号在每场会议仅需报名一次，报名成功后可获得专属参会证</view>
            <view class="tips-line" v-if="conf.needAudit">· 本场会议开启报名审核，提交后需等待主办者或管理员通过</view>
            <view class="tips-line">· 现场凭参会证二维码签到，或扫描现场签到码签到</view>
          </view>
        </view>

        <view class="btn btn-primary" :class="{ 'btn-disabled': submitting || !canSubmit }" hover-class="btn-hover" @tap="submit">
          {{ submitting ? '提交中…' : (conf.needAudit ? '提交报名申请' : '提交报名') }}
        </view>
      </block>
    </block>
  </view>
</template>

<script>
import { api, toast, dateLabel, getCurrentConfId, clearCurrentConfId } from '../../common/api.js'

export default {
  data() {
    return {
      conf: null,
      form: { name: '', org: '', phone: '' },
      submitting: false,
      done: false,
      pending: false,
      no: '',
      errMsg: ''
    }
  },
  computed: {
    canSubmit() {
      return this.form.name.trim() && this.form.org.trim() && /^1[3-9]\d{9}$/.test(this.form.phone.trim())
    }
  },
  async onLoad() {
    const confId = getCurrentConfId()
    if (!confId) {
      this.errMsg = '还没有选择会议'
      return
    }
    const res = await api('getHome', { confId })
    if (!res.ok) {
      if (res.code === 'NOT_MEMBER' || res.code === 'NOT_FOUND') {
        clearCurrentConfId()
        this.errMsg = res.code === 'NOT_FOUND' ? '这场会议不存在或已被删除' : '你还不是这场会议的成员'
      } else {
        this.errMsg = res.msg || '加载失败'
      }
      return
    }
    this.conf = res.data.conf
    if (res.data.mySignup) {
      this.done = true
      this.pending = res.data.mySignup.status === 'pending'
      this.no = res.data.mySignup.no
    }
  },
  methods: {
    dateLabel,
    async submit() {
      if (this.submitting) return
      if (!this.canSubmit) {
        toast('请完整填写姓名、单位及 11 位手机号')
        return
      }
      const confId = getCurrentConfId()
      if (!confId) return
      this.submitting = true
      const res = await api('signup', { confId, form: this.form })
      this.submitting = false
      if (!res.ok) {
        toast(res.msg || '报名失败')
        if (res.code === 'ALREADY') {
          // 已有报名（例如上次提交成功但页面没来得及跳转）：回填真实状态与编号，而不是只显示一个没有编号的成功页
          const cur = await api('mySignup', { confId })
          if (cur.ok && cur.data.signup) {
            this.no = cur.data.signup.no || ''
            this.pending = cur.data.signup.status === 'pending'
          } else {
            this.pending = res.msg.indexOf('审核') !== -1
          }
          this.done = true
        }
        return
      }
      this.no = res.data.no
      this.pending = res.data.status === 'pending'
      this.done = true
    },
    goPass() {
      // #ifdef MP-WEIXIN
      wx.redirectTo({ url: '/pages/pass/pass' })
      // #endif
    },
    goHome() {
      // #ifdef MP-WEIXIN
      wx.redirectTo({ url: '/pages/home/home' })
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
/* v6：报名页头同步为浅蓝渐变 + 深蓝字 */
.banner { border-radius: var(--radius-lg); padding: 32rpx; margin-bottom: 24rpx; color: #123258; background: linear-gradient(150deg, var(--hero-from) 0%, var(--hero-via) 52%, var(--hero-to) 100%); border: 2rpx solid var(--blue-line); box-shadow: 0 10rpx 28rpx rgba(56, 120, 205, 0.18); }
.banner-title { font-size: 32rpx; font-weight: 700; line-height: 1.45; }
.banner-desc { font-size: 24rpx; color: rgba(18, 50, 88, 0.82); margin-top: 10rpx; }
.tips { background: #F5F7FB; border-radius: var(--radius-sm); padding: 24rpx; margin-top: 8rpx; }
.tips-title { font-size: 25rpx; font-weight: 600; color: var(--ink-2); margin-bottom: 8rpx; }
.tips-line { font-size: 23rpx; color: var(--ink-3); line-height: 1.8; }
.success { text-align: center; padding: 70rpx 40rpx 50rpx; }
.success-mark { position: relative; width: 112rpx; height: 112rpx; border-radius: 50%; margin: 0 auto 26rpx; background: var(--green-soft); }
.success-mark.wait { background: var(--gold-soft); }
.tick { position: absolute; background: var(--green); border-radius: 6rpx; }
.tick-a { width: 15rpx; height: 42rpx; left: 31rpx; top: 40rpx; transform: rotate(-45deg); }
.tick-b { width: 15rpx; height: 76rpx; left: 68rpx; top: 20rpx; transform: rotate(45deg); }
.success-title { font-size: 40rpx; font-weight: 700; color: var(--ink); }
.success-desc { font-size: 27rpx; color: var(--ink-2); margin-top: 14rpx; }
.success-desc .no { color: #123258; font-weight: 700; font-size: 32rpx; letter-spacing: 2rpx; }
</style>
