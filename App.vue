<script>
import { CLOUD_ENV } from './common/config.js'

export default {
  onLaunch() {
    // #ifdef MP-WEIXIN
    if (!wx.cloud) {
      console.error('当前微信基础库不支持云开发，请升级微信或开发者工具')
    } else {
      wx.cloud.init({
        env: CLOUD_ENV || undefined,
        traceUser: true
      })
    }
    // #endif
  }
}
</script>

<style>
/* ============ 设计变量 ============ */
page {
  /* v6 统一「浅蓝加深」主题：旧的深海军蓝 --navy 系列整体退役 */
  --blue: #2A72CE;          /* 主蓝：主按钮、选中胶囊的实心底 */
  --blue-deep: #2368C4;     /* 主蓝按下态 */
  --blue-ink: #16457F;      /* 深蓝文字：次按钮、标签等次要强调（比主蓝暗，正文不再用亮蓝） */
  --blue-link: #2A72CE;     /* 亮蓝只留给少量链接文字与选中指示 */
  --blue-soft: #E3F0FF;     /* 淡蓝底：次按钮、标签、淡色卡片 */
  --blue-mid: #D6E9FF;      /* 稍深一档的淡蓝底：区分第二个蓝色标签 */
  --blue-line: #96BFEF;     /* 浅蓝卡片描边 */
  --hero-from: #AECFF8;     /* 主视觉渐变起点（导航栏同色） */
  --hero-via: #C5E0FC;
  --hero-to: #E1F0FF;
  --gold: #C8963E;
  --gold-soft: #FBF3E2;
  --green: #1F8A5B;
  --green-soft: #E3F4EC;
  --red: #C0392B;
  --red-soft: #FBE9E7;
  --ink: #1D2735;
  --ink-2: #4A586C;
  --ink-3: #64748B;         /* v8：辅助文字调深，白底对比度约 4.8:1（原 #8592A6 仅 3.1:1） */
  --line: #E6EBF2;
  --bg: #F1F6FD;
  /* v7 全局刻度：圆角三档、间距四档（4rpx 基数），同类组件只用同一档 */
  --radius-sm: 16rpx;       /* 输入框、小按钮、小控件 */
  --radius: 22rpx;          /* 卡片、主按钮 */
  --radius-lg: 32rpx;       /* 主视觉、参会证、弹层 */
  --space-1: 8rpx;
  --space-2: 16rpx;
  --space-3: 24rpx;
  --space-4: 32rpx;

  background-color: var(--bg);
  color: var(--ink);
  font-size: 28rpx;
  line-height: 1.55;
  font-family: -apple-system, 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', sans-serif;
  box-sizing: border-box;
}

view, text, button, input, textarea, picker, scroll-view, canvas {
  box-sizing: border-box;
}

.page {
  padding: 24rpx 24rpx 60rpx;
}

/* v13：底部标签页根节点撑满整屏，页面内容较短时下半屏空白处也能接住左右滑屏触摸 */
.tab-screen {
  min-height: 100vh;
}

/* ============ 卡片 ============ */
.card {
  background: #FFFFFF;
  border-radius: var(--radius);
  padding: 32rpx;
  margin-bottom: 24rpx;
  box-shadow: 0 6rpx 24rpx rgba(42, 114, 206, 0.07);
}

.card-title {
  font-size: 32rpx;
  font-weight: 700;
  color: var(--ink);
  margin-bottom: var(--space-2);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.card-title .bar {
  display: inline-block;
  width: 8rpx;
  height: 30rpx;
  border-radius: 4rpx;
  background: var(--blue);
  margin-right: 14rpx;
}

.card-title .left {
  display: flex;
  align-items: center;
}

/* ============ 布局工具 ============ */
.row { display: flex; align-items: center; }
.between { justify-content: space-between; }
.center { justify-content: center; }
.col { display: flex; flex-direction: column; }
.flex1 { flex: 1; min-width: 0; }
.wrap { flex-wrap: wrap; }
.mt8 { margin-top: 8rpx; }
.mt16 { margin-top: 16rpx; }
.mt24 { margin-top: 24rpx; }
.mb16 { margin-bottom: 16rpx; }
.mb24 { margin-bottom: 24rpx; }
.muted { color: var(--ink-3); font-size: 24rpx; }
.sub { color: var(--ink-2); font-size: 26rpx; }
.bold { font-weight: 600; }
.ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ellipsis2 { overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }

/* ============ 按钮 ============ */
.btn {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 92rpx;
  border-radius: var(--radius);
  font-size: 30rpx;
  font-weight: 600;
  letter-spacing: 1rpx;
}
.btn-primary { background: var(--blue); color: #FFFFFF; }
.btn-primary:active { background: var(--blue-deep); }
.btn-gold { background: var(--gold); color: #FFFFFF; }
.btn-gold:active { background: #B5842F; }
.btn-ghost { background: #FFFFFF; color: var(--blue-ink); border: 2rpx solid var(--blue); }
.btn-plain { background: var(--blue-soft); color: var(--blue-ink); }
.btn-danger-plain { background: var(--red-soft); color: var(--red); }
.btn-disabled { background: #C7D0DD !important; color: #FFFFFF !important; }
.btn-sm { height: 68rpx; font-size: 26rpx; padding: 0 26rpx; border-radius: var(--radius-sm); }
.btn-hover { opacity: 0.86; }

/* ============ 标签 ============ */
.tag {
  display: inline-flex;
  align-items: center;
  padding: 4rpx 16rpx;
  border-radius: 999rpx;
  font-size: 22rpx;
  line-height: 1.6;
  background: var(--blue-soft);
  color: var(--blue-ink);
  white-space: nowrap;
}
.tag-green { background: var(--green-soft); color: var(--green); }
.tag-gold { background: var(--gold-soft); color: #A4762A; }
.tag-red { background: var(--red-soft); color: var(--red); }
.tag-gray { background: #EEF1F5; color: var(--ink-3); }

/* ============ 表单 ============ */
.field { margin-bottom: 26rpx; }
.field-label {
  font-size: 26rpx;
  color: var(--ink-2);
  margin-bottom: var(--space-1);
  display: flex;
  align-items: center;
}
.field-label .req { color: var(--red); margin-left: 6rpx; }
.field-input {
  width: 100%;
  height: 92rpx;
  line-height: 92rpx;
  background: #F5F7FB;
  border: 2rpx solid #E3E9F2;
  border-radius: var(--radius-sm);
  padding: 0 24rpx;
  font-size: 28rpx;
  color: var(--ink);
}
.field-textarea {
  width: 100%;
  min-height: 180rpx;
  background: #F5F7FB;
  border: 2rpx solid #E3E9F2;
  border-radius: var(--radius-sm);
  padding: 22rpx 24rpx;
  font-size: 28rpx;
  color: var(--ink);
}
.field-picker {
  height: 92rpx;
  line-height: 92rpx;
  background: #F5F7FB;
  border: 2rpx solid #E3E9F2;
  border-radius: var(--radius-sm);
  padding: 0 24rpx;
  font-size: 28rpx;
  color: var(--ink);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.placeholder { color: #A9B4C3; }

/* ============ 空状态 ============ */
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 88rpx 40rpx;
  color: var(--ink-3);
}
/* 空状态不再放「单字圆形图标」，只用一条短横线做视觉锚点 */
.empty::before {
  content: '';
  width: 56rpx;
  height: 8rpx;
  border-radius: 999rpx;
  background: var(--blue-line);
  margin-bottom: 26rpx;
}
.empty-title { font-size: 31rpx; color: var(--ink-2); margin-bottom: 10rpx; font-weight: 600; }
.empty-desc { font-size: 24rpx; text-align: center; line-height: 1.7; }

/* ============ 分隔线 ============ */
.divider { height: 2rpx; background: var(--line); margin: 22rpx 0; }

/* ============ 底部操作栏 ============ */
.footer-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 18rpx 28rpx calc(18rpx + env(safe-area-inset-bottom));
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 -6rpx 24rpx rgba(42, 114, 206, 0.08);
  z-index: 20;
}
.footer-space { height: 160rpx; }

/* ============ 弹层 ============ */
.mask {
  position: fixed;
  left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(15, 25, 45, 0.55);
  z-index: 100;
  display: flex;
  align-items: flex-end;
}
.sheet {
  width: 100%;
  background: #FFFFFF;
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  max-height: 86vh;
  overflow: hidden;
}
/* 弹层内容区是原生 scroll-view（scroll-y）：view + CSS overflow-y:auto 在真机上滑不动、内容会被截断。
   外层 .sheet 只负责圆角和裁切，滚动发生在 .sheet-scroll 里，滚到一半圆角也不会消失 */
.sheet-scroll {
  width: 100%;
  max-height: 86vh;
  padding: 32rpx 32rpx calc(32rpx + env(safe-area-inset-bottom));
}
/* tabBar 页面（我的会议）：原生 tabBar 始终盖在页面底部，弹层滚到底时在末尾放一个占位块，
   给 tabBar 留出高度，否则「取消 / 关闭」会被 tabBar 挡住。
   用真实节点而不是 scroll-view 的 padding-bottom：padding-bottom 不计入 scroll-view 的可滚动高度 */
.sheet-end { height: calc(164rpx + env(safe-area-inset-bottom)); }
.sheet-title {
  font-size: 32rpx;
  font-weight: 600;
  text-align: center;
  margin-bottom: 24rpx;
}
.sheet-close {
  text-align: center;
  color: var(--ink-3);
  font-size: 28rpx;
  padding: 22rpx 0 6rpx;
}

/* ============ 统计数字 ============ */
.stat-num { font-size: 52rpx; font-weight: 700; color: var(--blue-ink); line-height: 1.2; font-variant-numeric: tabular-nums; }
.stat-label { font-size: 24rpx; color: var(--ink-3); margin-top: 6rpx; }
</style>
