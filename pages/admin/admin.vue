<template>
  <view class="page">
    <!-- 无可管理会议 -->
    <view v-if="!loading && !conf" class="card">
      <view class="empty">
        <view class="empty-title">还没有可管理的会议</view>
        <view class="empty-desc">你在自己创建的会议里是主办者，在被指定为管理员的会议里是管理员；普通参与者看不到这个管理端。</view>
      </view>
      <view class="btn btn-primary mb16" hover-class="btn-hover" @tap="goMine">前往我的会议</view>
    </view>

    <block v-else-if="conf">
      <!-- 顶部信息 -->
      <view class="admin-head">
        <view class="row between">
          <view class="flex1">
            <view class="admin-title">会务控制台</view>
            <view class="admin-sub ellipsis">{{ conf.name }}</view>
          </view>
          <view class="role-pill" :class="'r-' + myRole">{{ roleLabel }}</view>
        </view>
        <view class="row between mt16">
          <view class="head-no">会议号 <text class="head-no-num">{{ conf.confNo }}</text></view>
          <view class="row">
            <view class="head-btn" @tap="copyNo">复制会议号</view>
            <view class="head-btn" @tap="openSwitch">切换会议</view>
          </view>
        </view>
        <!-- v8：六个标签改为两行三列全部露出，不再靠横滑，成员 / 会议设置一眼可见 -->
        <view class="tabs">
          <view class="tab" :class="{ active: tab === 'board' }" @tap="tab = 'board'">签到码与大屏</view>
          <view class="tab" :class="{ active: tab === 'signups' }" @tap="tab = 'signups'">报名与签到<text v-if="pendingCount" class="tab-dot">{{ pendingCount }}</text></view>
          <view class="tab" :class="{ active: tab === 'agenda' }" @tap="tab = 'agenda'">议程</view>
          <view class="tab" :class="{ active: tab === 'material' }" @tap="tab = 'material'">资料</view>
          <view class="tab" :class="{ active: tab === 'members' }" @tap="tab = 'members'">成员</view>
          <view class="tab" :class="{ active: tab === 'conf' }" @tap="tab = 'conf'">会议设置</view>
        </view>
      </view>

      <view v-if="loading" class="empty">
        <view class="empty-title">正在加载会务数据</view>
      </view>

      <!-- ============ 签到码与大屏 ============ -->
      <block v-else-if="tab === 'board'">
        <!-- 未生成 -->
        <view v-if="sessionState === 'none'" class="card code-card">
          <view class="card-title"><view class="left"><view class="bar"></view>现场签到码</view><view class="tag tag-gray">尚未生成</view></view>
          <view class="empty" style="padding: 50rpx 20rpx 40rpx">
            <view class="empty-title">还没有生成签到码</view>
            <view class="empty-desc">生成时可以选择二维码刷新间隔，以及到期自动截止或手动截止。</view>
          </view>
          <view class="btn btn-gold" hover-class="btn-hover" @tap="openCodeConfig">生成签到码</view>
        </view>

        <!-- 已截止 / 已过期 -->
        <view v-else-if="sessionState === 'closed' || sessionState === 'expired'" class="card code-card">
          <view class="card-title"><view class="left"><view class="bar"></view>现场签到码</view><view class="tag tag-gray">已截止</view></view>
          <view class="empty" style="padding: 50rpx 20rpx 40rpx">
            <view class="empty-title">签到已截止</view>
            <view class="empty-desc">{{ endedText }}　截止后旧二维码和口令都不能再签到。需要重新开放时，可生成新一轮签到码（旧码全部作废）。</view>
          </view>
          <view class="btn btn-gold" hover-class="btn-hover" @tap="openCodeConfig">重新生成签到码</view>
        </view>

        <!-- 进行中：管理卡片里的二维码。投屏时整张卡片卸载，页面里只保留投屏层那一份二维码 -->
        <view v-else-if="sessionState === 'active' && !boardMode" class="card code-card">
          <view class="card-title"><view class="left"><view class="bar"></view>动态签到码</view><view class="tag tag-gold">每 {{ session.refreshSeconds }} 秒刷新</view></view>
          <!-- 非全屏的码：520rpx + 纯黑模块，对比度更高、模块更大；点一下还能再放大到 640rpx -->
          <view class="code-wrap" @tap="openZoom">
            <!-- 属性全部用静态字符串：uni-app 编译后动态 :px 绑定会与 kebab-case 属性错位，导致组件拿不到尺寸/颜色 -->
            <qr-code v-if="payload" :text="payload" px="520" color="#000000" />
          </view>
          <view class="zoom-hint" @tap="openZoom">点二维码可放大，方便用另一台手机扫码</view>
          <view class="count-row">
            <view class="count-label">刷新倒计时</view>
            <view class="count-num" :class="{ urgent: remain <= 5 }">{{ remain }}s</view>
          </view>
          <view class="progress"><view class="progress-in" :style="{ width: remainPct + '%' }" :class="{ urgent: remain <= 5 }"></view></view>
          <view class="code-meta">
            <view class="row between"><text class="muted">6 位备用口令（扫码失败时输入）</text><text class="manual-code">{{ manualCode }}</text></view>
            <view class="row between mt16"><text class="muted">签到日期</text><text class="sub">{{ conf.date }}（{{ todayOk ? '今天，可签到' : '非今天，签到会被拒绝' }}）</text></view>
            <view class="row between mt16"><text class="muted">截止方式</text><text class="sub">{{ deadlineText }}</text></view>
          </view>
          <view class="row mt24">
            <view class="btn btn-primary btn-sm flex1" hover-class="btn-hover" @tap="showBoard">全屏展示</view>
            <view class="btn btn-danger-plain btn-sm flex1" style="margin-left: 16rpx" hover-class="btn-hover" @tap="stopCode">截止签到</view>
          </view>
          <view class="muted mt16">重新生成会结束本轮签到码并开启新一轮，旧码立即失效。</view>
        </view>

        <!-- 现场投屏（全屏遮罩） -->
        <view v-if="boardMode && sessionState === 'active'" class="board-mask" @tap="hideBoard">
          <view class="board" @tap.stop>
            <view class="board-eyebrow">会务通 · 现场签到</view>
            <view class="board-conf">{{ conf.name }}</view>
            <view class="board-qr">
              <!-- 投屏层自己的大码：纯 view 色块渲染，不涉及原生画布，底层卡片此时已卸载 -->
              <qr-code v-if="payload" :text="payload" px="500" color="#000000" />
            </view>
            <view class="board-code">备用口令 <text class="board-code-num">{{ manualCode }}</text></view>
            <view class="board-count">{{ remain }} 秒后刷新</view>
            <view class="board-dash">
              <view class="board-stat"><view class="board-stat-num">{{ checkedCount }}</view><view class="board-stat-l">已签到</view></view>
              <view class="board-stat"><view class="board-stat-num">{{ totalCount }}</view><view class="board-stat-l">已报名</view></view>
              <view class="board-stat"><view class="board-stat-num">{{ rate }}%</view><view class="board-stat-l">到会率</view></view>
            </view>
            <view class="board-close">点击任意位置返回管理端</view>
          </view>
        </view>

        <!-- 放大查看（非全屏）：卡片里的码再放大一档，不进入全屏投屏也能扫 -->
        <view v-if="zoomMode && sessionState === 'active' && !boardMode" class="zoom-mask" @tap="closeZoom">
          <view class="zoom-box" @tap.stop>
            <view class="zoom-title">签到码（放大）</view>
            <qr-code v-if="payload" :text="payload" px="640" color="#000000" />
            <view class="zoom-tip">{{ remain }} 秒后刷新 · 点击空白处返回</view>
          </view>
        </view>

        <!-- 实时统计 -->
        <view class="card">
          <view class="card-title"><view class="left"><view class="bar"></view>实时签到数据</view><view class="muted">自动刷新</view></view>
          <view class="dash">
            <view class="dash-main">
              <view class="dash-big">{{ checkedCount }}</view>
              <view class="dash-big-label">已签到人数</view>
            </view>
            <view class="dash-side">
              <view class="dash-cell"><view class="dash-num">{{ totalCount }}</view><view class="dash-l">已通过报名</view></view>
              <view class="dash-cell"><view class="dash-num">{{ totalCount - checkedCount }}</view><view class="dash-l">未签到</view></view>
              <view class="dash-cell"><view class="dash-num">{{ rate }}%</view><view class="dash-l">到会率</view></view>
            </view>
          </view>
          <view class="progress big"><view class="progress-in green" :style="{ width: rate + '%' }"></view></view>
          <view class="row between mt16" v-if="pendingCount" @tap="tab = 'signups'">
            <view class="muted">另有 {{ pendingCount }} 条报名待审核</view>
            <view class="link-btn">去审核 →</view>
          </view>
          <view class="recent-title">最近签到</view>
          <view v-if="!checkedList.length" class="muted" style="padding: 20rpx 0">还没有人签到。</view>
          <view class="recent-item" v-for="s in checkedList.slice(0, 5)" :key="s._id">
            <view class="avatar-sm">{{ s.name.slice(0, 1) }}</view>
            <view class="flex1">
              <view class="bold">{{ s.name }} <text class="muted">{{ s.no }}</text></view>
              <view class="muted ellipsis">{{ s.org }}</view>
            </view>
            <view class="col" style="align-items: flex-end">
              <view class="sub">{{ (s.checkinAt || '').slice(11) }}</view>
              <view class="muted">{{ methodLabel(s.checkinMethod) }}</view>
            </view>
          </view>
        </view>

        <!-- 生成签到码配置弹层 -->
        <view v-if="codeFormShow" class="mask" @tap="codeFormShow = false">
          <view class="sheet" @tap.stop>
            <scroll-view scroll-y class="sheet-scroll">
            <view class="sheet-title">生成签到码</view>
            <view class="field">
              <view class="field-label">二维码刷新间隔</view>
              <view class="chip-row">
                <view class="chip" v-for="p in presets" :key="p" :class="{ active: codeForm.refreshSeconds === p }" @tap="codeForm.refreshSeconds = p">{{ p }} 秒</view>
              </view>
              <view class="row mt8">
                <input class="field-input flex1" type="number" v-model="codeForm.customRefresh" placeholder="或自定义秒数（10–600）" placeholder-class="placeholder" @input="onCustomRefresh" />
              </view>
            </view>
            <view class="field">
              <view class="field-label">截止方式</view>
              <view class="chip-row">
                <view class="chip" :class="{ active: codeForm.mode === 'manual' }" @tap="codeForm.mode = 'manual'">手动截止</view>
                <view class="chip" :class="{ active: codeForm.mode === 'deadline' }" @tap="codeForm.mode = 'deadline'">定时自动截止</view>
              </view>
            </view>
            <block v-if="codeForm.mode === 'deadline'">
              <view class="row">
                <view class="field flex1">
                  <view class="field-label">截止日期</view>
                  <picker mode="date" :value="codeForm.expireDate" @change="codeForm.expireDate = $event.detail.value"><view class="field-picker"><text>{{ codeForm.expireDate }}</text><text class="muted">▾</text></view></picker>
                </view>
                <view style="width: 20rpx"></view>
                <view class="field flex1">
                  <view class="field-label">截止时间</view>
                  <picker mode="time" :value="codeForm.expireTime" @change="codeForm.expireTime = $event.detail.value"><view class="field-picker"><text>{{ codeForm.expireTime }}</text><text class="muted">▾</text></view></picker>
                </view>
              </view>
              <view class="muted mb16">到截止时间后二维码与口令自动失效，需要重新生成才能继续签到。</view>
            </block>
            <view class="muted mb16" v-else>生成后一直有效，直到你点击「截止签到」。</view>
            <view class="btn btn-primary" hover-class="btn-hover" @tap="submitCode">{{ sessionState === 'active' ? '重新生成（旧码立即失效）' : '确认生成' }}</view>
            <view class="sheet-close" @tap="codeFormShow = false">取消</view>
            </scroll-view>
          </view>
        </view>
      </block>

      <!-- ============ 报名与签到 ============ -->
      <block v-else-if="tab === 'signups'">
        <!-- 待审核 -->
        <view class="card" v-if="pendingList.length">
          <view class="card-title"><view class="left"><view class="bar"></view>待审核报名</view><view class="tag tag-gold">{{ pendingList.length }} 条</view></view>
          <view class="sign-row" v-for="s in pendingList" :key="s._id">
            <view class="row between">
              <view class="row flex1">
                <view class="avatar-sm gold">{{ s.name.slice(0, 1) }}</view>
                <view class="flex1">
                  <view class="bold">{{ s.name }} <text class="muted">{{ s.no }}</text></view>
                  <view class="muted ellipsis">{{ s.org }} · {{ s.phone }}</view>
                </view>
              </view>
              <view class="tag tag-gold">待审核</view>
            </view>
            <view class="row between mt16">
              <view class="muted">申请于 {{ formatTs(s.createdAt) }}</view>
              <view class="row">
                <view class="mini-btn danger" @tap="rejectSignup(s)">拒绝</view>
                <view class="mini-btn primary" @tap="approveSignup(s)">通过</view>
              </view>
            </view>
          </view>
        </view>

        <!-- 签到接待 -->
        <view class="card">
          <view class="card-title"><view class="left"><view class="bar"></view>签到接待</view><view class="tag">工作人员操作</view></view>
          <view class="row">
            <input class="field-input flex1" v-model="staffKeyword" placeholder="输入编号 / 姓名 / 手机号补签" placeholder-class="placeholder" @confirm="manualCheckin" />
            <view class="btn btn-primary btn-sm" style="margin-left: 16rpx; height: 92rpx" hover-class="btn-hover" @tap="manualCheckin">补签</view>
          </view>
          <view class="divider"></view>
          <view class="btn btn-gold" hover-class="btn-hover" @tap="scanPass">扫描参会证二维码核验签到</view>
          <view class="muted mt16">参会者打开「我的参会证」出示二维码，工作人员扫码即可完成签到。仅本会议主办者/管理员可操作，且需签到码进行中。</view>
        </view>

        <!-- 名单 -->
        <view class="card">
          <view class="card-title"><view class="left"><view class="bar"></view>报名名单</view><view class="muted">已通过 {{ totalCount }} 人</view></view>
          <view class="row filter-row">
            <view class="chip" :class="{ active: listFilter === 'all' }" @tap="listFilter = 'all'">全部 {{ signups.length }}</view>
            <view class="chip" :class="{ active: listFilter === 'pending' }" @tap="listFilter = 'pending'">待审核 {{ pendingCount }}</view>
            <view class="chip" :class="{ active: listFilter === 'checked' }" @tap="listFilter = 'checked'">已签到 {{ checkedCount }}</view>
            <view class="chip" :class="{ active: listFilter === 'signed' }" @tap="listFilter = 'signed'">未签到 {{ totalCount - checkedCount }}</view>
            <view class="chip" :class="{ active: listFilter === 'rejected' }" @tap="listFilter = 'rejected'">已拒绝 {{ rejectedCount }}</view>
          </view>
          <view class="row search-row">
            <input class="field-input flex1" v-model="searchKw" placeholder="搜索姓名 / 单位 / 编号 / 手机号" placeholder-class="placeholder" />
            <view class="btn btn-plain btn-sm" style="margin-left: 16rpx; height: 92rpx" hover-class="btn-hover" @tap="exportCsv">导出 CSV</view>
          </view>
          <view v-if="!filteredSignups.length" class="empty" style="padding: 60rpx 0">
            <view class="empty-title">没有符合条件的记录</view>
          </view>
          <view class="sign-row" v-for="s in filteredSignups" :key="s._id">
            <view class="row between">
              <view class="row flex1">
                <view class="avatar-sm" :class="{ green: s.status === 'checked', gold: s.status === 'pending' }">{{ s.name.slice(0, 1) }}</view>
                <view class="flex1">
                  <view class="bold">{{ s.name }} <text class="muted">{{ s.no }}</text></view>
                  <view class="muted ellipsis">{{ s.org }} · {{ s.phone }}</view>
                </view>
              </view>
              <view class="tag" :class="statusTagClass(s)">{{ statusLabel(s) }}</view>
            </view>
            <view class="row between mt16" v-if="s.status === 'signed'">
              <view class="muted">报名于 {{ formatTs(s.createdAt) }}</view>
              <view class="row">
                <view class="link-btn" @tap="manualCheckinBy(s)">现场补签</view>
              </view>
            </view>
            <view class="muted mt16" v-else-if="s.status === 'checked'">签到于 {{ s.checkinAt }} · {{ methodLabel(s.checkinMethod) }}</view>
            <view class="row between mt16" v-else-if="s.status === 'pending'">
              <view class="muted">申请于 {{ formatTs(s.createdAt) }}</view>
              <view class="row">
                <view class="mini-btn danger" @tap="rejectSignup(s)">拒绝</view>
                <view class="mini-btn primary" @tap="approveSignup(s)">通过</view>
              </view>
            </view>
            <view class="muted mt16" v-else-if="s.status === 'rejected'">已拒绝于 {{ formatTs(s.reviewedAt) }}，该微信号可重新报名</view>
          </view>
        </view>
      </block>

      <!-- ============ 议程管理 ============ -->
      <block v-else-if="tab === 'agenda'">
        <view class="card">
          <view class="card-title"><view class="left"><view class="bar"></view>议程列表</view><view class="tag">{{ agenda.length }} 个环节</view></view>
          <view v-if="!agenda.length" class="muted" style="padding: 20rpx 0">还没有议程，点下方按钮添加，或一键生成示例议程。</view>
          <view class="agenda-row" v-for="a in agenda" :key="a._id">
            <view class="flex1">
              <view class="bold">{{ a.startTime }}–{{ a.endTime }} <text class="tag" style="margin-left: 8rpx">{{ a.kind }}</text></view>
              <view class="sub mt8">{{ a.title }}</view>
              <view class="muted mt8">{{ a.day }} · {{ a.venue || '地点待定' }}<text v-if="a.speaker"> · {{ a.speaker }}</text></view>
            </view>
            <view class="row" style="margin-left: 16rpx">
              <view class="mini-btn" @tap="editAgenda(a)">编辑</view>
              <view class="mini-btn danger" @tap="removeAgenda(a)">删除</view>
            </view>
          </view>
        </view>
        <view class="btn btn-primary" hover-class="btn-hover" @tap="editAgenda(null)">+ 添加议程</view>
        <view v-if="!agenda.length" class="btn btn-plain mt16" hover-class="btn-hover" @tap="seedAgenda">一键生成示例议程（8 个环节）</view>
      </block>

      <!-- ============ 资料管理 ============ -->
      <block v-else-if="tab === 'material'">
        <view class="card">
          <view class="card-title"><view class="left"><view class="bar"></view>已上传资料</view><view class="tag">{{ materials.length }} 份</view></view>
          <view v-if="!materials.length" class="muted" style="padding: 20rpx 0">还没有资料，点下方按钮上传文件或添加链接。</view>
          <view class="agenda-row" v-for="m in materials" :key="m._id">
            <view class="flex1">
              <view class="bold ellipsis">{{ m.name }}</view>
              <view class="muted mt8">{{ agendaName(m.agendaId) }}<text v-if="m.size"> · {{ formatSize(m.size) }}</text><text v-if="m.fileId"> · 云存储文件</text><text v-else> · 外部链接</text></view>
            </view>
            <view class="mini-btn danger" @tap="removeMaterial(m)">删除</view>
          </view>
        </view>
        <view class="btn btn-primary" hover-class="btn-hover" @tap="openMaterialForm">+ 添加资料</view>
        <view class="muted mt16" style="text-align: center">资料对本会议所有已加入成员可见；参与者可在「资料」页查看。</view>
      </block>

      <!-- ============ 成员管理 ============ -->
      <block v-else-if="tab === 'members'">
        <view class="card">
          <view class="card-title"><view class="left"><view class="bar"></view>会议成员</view><view class="tag">{{ members.length }} 人</view></view>
          <view class="muted mb16">主办者可把成员设为管理员，管理员可管理议程、资料、报名审核与签到；参与者只能查看和参会。</view>
          <view class="member-row" v-for="m in members" :key="m.openid">
            <view class="avatar-sm" :class="{ gold: m.role === 'owner' }">{{ memberName(m).slice(0, 1) }}</view>
            <view class="flex1">
              <view class="bold">{{ memberName(m) }} <text class="muted">{{ shortId(m.openid) }}</text></view>
              <view class="muted">{{ m.role === 'owner' ? '创建者，拥有全部权限' : (m.role === 'admin' ? '被主办者授权的管理员' : '普通参与者') }}</view>
            </view>
            <view class="role-tag" :class="'role-' + m.role">{{ roleLabelOf(m.role) }}</view>
            <view v-if="myRole === 'owner' && m.role !== 'owner'" class="mini-btn" :class="{ danger: m.role === 'admin' }" style="margin-left: 12rpx" @tap="toggleAdmin(m)">{{ m.role === 'admin' ? '取消管理员' : '设为管理员' }}</view>
          </view>
        </view>
      </block>

      <!-- ============ 会议设置 ============ -->
      <block v-else-if="tab === 'conf'">
        <view class="card">
          <view class="card-title"><view class="left"><view class="bar"></view>{{ myRole === 'owner' ? '会议信息' : '会议信息（只读）' }}</view><view class="tag">{{ roleLabel }}</view></view>
          <view class="field"><view class="field-label">会议名称<text class="req">*</text></view><input class="field-input" v-model="confForm.name" :disabled="myRole !== 'owner'" placeholder="会议名称" placeholder-class="placeholder" maxlength="80" /></view>
          <view class="field"><view class="field-label">会议日期<text class="req">*</text></view><picker mode="date" :value="confForm.date" :disabled="myRole !== 'owner'" @change="confForm.date = $event.detail.value"><view class="field-picker"><text>{{ confForm.date }}</text><text class="muted">▾</text></view></picker></view>
          <view class="field"><view class="field-label">会议地点<text class="req">*</text></view><input class="field-input" v-model="confForm.venue" :disabled="myRole !== 'owner'" placeholder="如：图书馆报告厅" placeholder-class="placeholder" maxlength="100" /></view>
          <view class="field"><view class="field-label">主办单位</view><input class="field-input" v-model="confForm.organizer" :disabled="myRole !== 'owner'" placeholder="选填" placeholder-class="placeholder" maxlength="80" /></view>
          <view class="field"><view class="field-label">会议简介</view><textarea class="field-textarea" v-model="confForm.intro" :disabled="myRole !== 'owner'" placeholder="选填" placeholder-class="placeholder" maxlength="1000" /></view>
          <view class="row between conf-no-row">
            <text class="muted">会议号</text>
            <text class="conf-no-big">{{ conf.confNo }}</text>
          </view>
          <view v-if="myRole === 'owner'" class="btn btn-primary" hover-class="btn-hover" @tap="saveConf">保存会议信息</view>
          <view v-else class="muted mt16">只有主办者可以修改会议信息。</view>
        </view>

        <view class="card">
          <view class="card-title"><view class="left"><view class="bar"></view>报名审核</view><view class="tag" :class="conf.needAudit ? 'tag-gold' : 'tag-gray'">{{ conf.needAudit ? '已开启' : '未开启' }}</view></view>
          <view class="muted mb16">开启后，参会者提交报名先进入「待审核」，主办者或管理员在「报名与签到」里通过后才生成参会证并可签到。</view>
          <view v-if="myRole === 'owner'" class="btn btn-plain" hover-class="btn-hover" @tap="toggleAudit">{{ conf.needAudit ? '关闭报名审核' : '开启报名审核' }}</view>
          <view v-else class="muted">只有主办者可以修改审核开关。</view>
        </view>

        <view v-if="myRole === 'owner'" class="card">
          <view class="card-title"><view class="left"><view class="bar"></view>会议管理</view></view>
          <view class="muted mb16">归档后会议从列表隐藏、不再接受报名和签到，可随时恢复；删除会永久清除本会议的议程、资料（含云存储文件）、报名与签到记录，不可恢复。</view>
          <view class="btn btn-plain mb16" hover-class="btn-hover" @tap="archiveConf">{{ conf.status === 'archived' ? '恢复会议' : '归档会议' }}</view>
          <view class="btn btn-danger-plain" hover-class="btn-hover" @tap="deleteConf">删除会议</view>
        </view>
      </block>
    </block>

    <!-- 切换会议弹层 -->
    <view v-if="switchShow" class="mask" @tap="switchShow = false">
      <view class="sheet" @tap.stop>
        <scroll-view scroll-y class="sheet-scroll">
        <view class="sheet-title">切换管理的会议</view>
        <view v-if="!managedConfs.length" class="muted mb16" style="text-align: center">没有其他可管理的会议</view>
        <view class="switch-item" v-for="c in managedConfs" :key="c._id" @tap="switchTo(c)">
          <view class="flex1">
            <view class="bold ellipsis">{{ c.name }}</view>
            <view class="muted mt8">{{ dateLabel(c.date) }} · {{ c.venue }} · 会议号 {{ c.confNo }}</view>
          </view>
          <view class="role-tag" :class="'role-' + c.role">{{ roleLabelOf(c.role) }}</view>
        </view>
        <view class="btn btn-plain mt16" hover-class="btn-hover" @tap="goMine">前往我的会议（创建 / 加入）</view>
        <view class="sheet-close" @tap="switchShow = false">关闭</view>
        </scroll-view>
      </view>
    </view>

    <!-- 议程编辑弹层 -->
    <view v-if="agendaFormShow" class="mask" @tap="agendaFormShow = false">
      <view class="sheet" @tap.stop>
        <scroll-view scroll-y class="sheet-scroll">
        <view class="sheet-title">{{ agendaForm._id ? '编辑议程' : '添加议程' }}</view>
        <view class="field"><view class="field-label">标题<text class="req">*</text></view><input class="field-input" v-model="agendaForm.title" placeholder="如：专题报告" placeholder-class="placeholder" /></view>
        <view class="field"><view class="field-label">类型</view><view class="chip-row"><view class="chip" v-for="k in kinds" :key="k" :class="{ active: agendaForm.kind === k }" @tap="agendaForm.kind = k">{{ k }}</view></view></view>
        <view class="row">
          <view class="field flex1"><view class="field-label">日期<text class="req">*</text></view><picker mode="date" :value="agendaForm.day" @change="agendaForm.day = $event.detail.value"><view class="field-picker"><text>{{ agendaForm.day }}</text></view></picker></view>
          <view style="width: 20rpx"></view>
          <view class="field flex1"><view class="field-label">地点</view><input class="field-input" v-model="agendaForm.venue" placeholder="如：报告厅" placeholder-class="placeholder" /></view>
        </view>
        <view class="row">
          <view class="field flex1"><view class="field-label">开始时间<text class="req">*</text></view><picker mode="time" :value="agendaForm.startTime" @change="agendaForm.startTime = $event.detail.value"><view class="field-picker"><text>{{ agendaForm.startTime || '选择' }}</text></view></picker></view>
          <view style="width: 20rpx"></view>
          <view class="field flex1"><view class="field-label">结束时间<text class="req">*</text></view><picker mode="time" :value="agendaForm.endTime" @change="agendaForm.endTime = $event.detail.value"><view class="field-picker"><text>{{ agendaForm.endTime || '选择' }}</text></view></picker></view>
        </view>
        <view class="field"><view class="field-label">报告人 / 嘉宾</view><input class="field-input" v-model="agendaForm.speaker" placeholder="选填" placeholder-class="placeholder" /></view>
        <view class="field"><view class="field-label">报告人单位</view><input class="field-input" v-model="agendaForm.affiliation" placeholder="选填" placeholder-class="placeholder" /></view>
        <view class="btn btn-primary" hover-class="btn-hover" @tap="saveAgenda">保存议程</view>
        <view class="sheet-close" @tap="agendaFormShow = false">取消</view>
        </scroll-view>
      </view>
    </view>

    <!-- 资料添加弹层 -->
    <view v-if="materialFormShow" class="mask" @tap="materialFormShow = false">
      <view class="sheet" @tap.stop>
        <scroll-view scroll-y class="sheet-scroll">
        <view class="sheet-title">添加会议资料</view>
        <view class="field"><view class="field-label">资料名称<text class="req">*</text></view><input class="field-input" v-model="materialForm.name" placeholder="如：会议手册 / 专家报告 PPT" placeholder-class="placeholder" /></view>
        <view class="field"><view class="field-label">所属议程场次</view><picker mode="selector" :range="agendaPicker" :value="materialForm.agendaIdx" @change="materialForm.agendaIdx = Number($event.detail.value)"><view class="field-picker"><text>{{ agendaPicker[materialForm.agendaIdx] }}</text><text class="muted">▾</text></view></picker></view>
        <view class="field">
          <view class="field-label">上传文件（PDF / Word / PPT / Excel，≤ 20MB）</view>
          <view class="btn btn-plain" hover-class="btn-hover" @tap="chooseFile">{{ materialForm.fileName ? '已选：' + materialForm.fileName : '选择文件' }}</view>
          <view class="muted mt8" v-if="materialForm.fileId">文件已上传至云存储，保存后生效</view>
        </view>
        <view class="field"><view class="field-label">或填写外部链接（没有文件时使用）</view><input class="field-input" v-model="materialForm.link" placeholder="https://…" placeholder-class="placeholder" /></view>
        <view class="btn btn-primary" hover-class="btn-hover" @tap="saveMaterial">保存资料</view>
        <view class="sheet-close" @tap="materialFormShow = false">取消</view>
        </scroll-view>
      </view>
    </view>
  </view>
</template>

<script>
import { api, toast, okToast, formatSize, cnDateStr, cnHM, pad, getCurrentConfId, setCurrentConfId, clearCurrentConfId, confirmModal, dateLabel, randName } from '../../common/api.js'
import { MATERIAL_DIR, ROLE_LABEL, REFRESH_PRESETS, MIN_REFRESH, MAX_REFRESH } from '../../common/config.js'
import QrCode from '../../components/qr-code.vue'

function emptyAgenda(conf) {
  const today = conf ? conf.date : cnDateStr()
  return { _id: '', title: '', kind: '报告', day: today, startTime: '09:00', endTime: '10:00', venue: conf ? conf.venue : '', speaker: '', affiliation: '' }
}

export default {
  components: { QrCode },
  data() {
    return {
      loading: true,
      tab: 'board',
      conf: null,
      myRole: '',
      agenda: [],
      signups: [],
      materials: [],
      members: [],
      managedConfs: [],
      session: { status: 'none' },
      offset: 0,
      now: Date.now(),
      timer: null,
      lastFetch: 0,
      staffKeyword: '',
      listFilter: 'all',
      searchKw: '',
      confForm: { name: '', date: '', venue: '', organizer: '', intro: '' },
      confFormTouched: false,
      agendaFormShow: false,
      agendaForm: emptyAgenda(null),
      kinds: ['报告', '圆桌', '开幕', '闭幕', '签到', '茶歇'],
      materialFormShow: false,
      materialForm: { name: '', agendaIdx: 0, fileId: '', link: '', size: 0, fileName: '' },
      busy: false,
      boardMode: false,
      keepOn: false,
      zoomMode: false,
      switchShow: false,
      codeFormShow: false,
      codeForm: { refreshSeconds: 60, customRefresh: '', mode: 'manual', expireDate: '', expireTime: '' },
      presets: REFRESH_PRESETS
    }
  },
  computed: {
    roleLabel() { return ROLE_LABEL[this.myRole] || '' },
    sessionState() { return (this.session && this.session.status) || 'none' },
    payload() {
      const c = this.session && this.session.code
      if (!c || this.sessionState !== 'active') return ''
      return `M|${c.confId}|${c.round}|${c.slot}|${c.nonce}|${c.sig}`
    },
    remain() {
      const c = this.session && this.session.code
      if (!c) return 0
      return Math.max(0, Math.ceil((c.exp - this.now) / 1000))
    },
    remainPct() {
      const c = this.session && this.session.code
      if (!c || !this.session.refreshSeconds) return 0
      return Math.max(0, Math.min(100, ((c.exp - this.now) / (this.session.refreshSeconds * 1000)) * 100))
    },
    manualCode() {
      return (this.session && this.session.manualCode) || '------'
    },
    todayOk() {
      return this.conf && this.conf.date === cnDateStr(this.now + this.offset)
    },
    deadlineText() {
      if (this.session.mode === 'deadline' && this.session.expiresAt) {
        const d = new Date(this.session.expiresAt + 8 * 3600 * 1000)
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} 自动截止`
      }
      return '手动截止'
    },
    endedText() {
      if (this.session.expiresAt && this.session.status === 'expired') {
        const d = new Date(this.session.expiresAt + 8 * 3600 * 1000)
        return `已于 ${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} 到期。`
      }
      if (this.session.endedAt) {
        const d = new Date(this.session.endedAt + 8 * 3600 * 1000)
        return `已于 ${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} 手动截止。`
      }
      return ''
    },
    activeSignups() {
      return this.signups.filter((s) => s.status !== 'cancelled')
    },
    approvedSignups() {
      return this.signups.filter((s) => s.status === 'signed' || s.status === 'checked')
    },
    pendingList() {
      return this.signups.filter((s) => s.status === 'pending').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    },
    pendingCount() { return this.pendingList.length },
    rejectedCount() { return this.signups.filter((s) => s.status === 'rejected').length },
    totalCount() { return this.approvedSignups.length },
    checkedList() {
      return this.approvedSignups.filter((s) => s.status === 'checked').sort((a, b) => (b.checkinAt || '').localeCompare(a.checkinAt || ''))
    },
    checkedCount() { return this.checkedList.length },
    rate() {
      if (!this.totalCount) return 0
      return Math.round((this.checkedCount / this.totalCount) * 100)
    },
    filteredSignups() {
      const kw = this.searchKw.trim().toLowerCase()
      return this.signups.filter((s) => {
        if (this.listFilter === 'checked' && s.status !== 'checked') return false
        if (this.listFilter === 'signed' && s.status !== 'signed') return false
        if (this.listFilter === 'pending' && s.status !== 'pending') return false
        if (this.listFilter === 'rejected' && s.status !== 'rejected') return false
        if (!kw) return true
        return (s.name + ' ' + s.org + ' ' + s.no + ' ' + s.phone).toLowerCase().indexOf(kw) !== -1
      })
    },
    agendaPicker() {
      return ['通用资料（不绑定场次）'].concat(this.agenda.map((a) => `${a.day.slice(5)} ${a.startTime} ${a.title}`))
    }
  },
  onShow() {
    this.refresh()
  },
  onHide() {
    this.stopTimer()
    this.closeBoard()
  },
  onUnload() {
    this.stopTimer()
    this.closeBoard()
  },
  methods: {
    formatSize,
    dateLabel,
    roleLabelOf(r) { return ROLE_LABEL[r] || r },
    methodLabel(m) {
      return { code: '扫码', manual: '口令', staff: '扫参会证', pass: '参会证核验', manualStaff: '补签', manualManual: '补签' }[m] || (m ? '签到' : '')
    },
    statusLabel(s) {
      if (s.status === 'checked') return '已签到'
      if (s.status === 'pending') return '待审核'
      if (s.status === 'rejected') return '已拒绝'
      if (s.status === 'cancelled') return '已取消'
      return '待签到'
    },
    statusTagClass(s) {
      if (s.status === 'checked') return 'tag-green'
      if (s.status === 'pending') return 'tag-gold'
      if (s.status === 'rejected' || s.status === 'cancelled') return 'tag-gray'
      return 'tag-gold'
    },
    formatTs(ts) {
      if (!ts) return '—'
      const d = new Date(ts)
      return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    },
    shortId(id) { return id ? '…' + String(id).slice(-6) : '' },
    memberName(m) {
      const s = this.signups.find((x) => x.openid === m.openid && x.status !== 'rejected' && x.status !== 'cancelled')
      if (s) return s.name
      if (m.role === 'owner') return '主办者'
      return '成员 ' + this.shortId(m.openid)
    },
    agendaName(id) {
      if (!id) return '通用资料'
      const a = this.agenda.find((x) => x._id === id)
      return a ? `${a.startTime} ${a.title}` : '通用资料'
    },
    // ---------- 生命周期 / 拉数据 ----------
    async refresh() {
      const confId = getCurrentConfId()
      if (!confId) {
        this.loading = false
        this.conf = null
        return
      }
      this.loading = true
      await this.loadAdminData(false)
      this.loading = false
      if (this.conf) this.startTimer()
      // 待审核角标直接由 adminData 返回的 signups 计算（pendingCount），不再额外调 listMine（会按会议数放大读次数）
    },
    async loadAdminData(silent) {
      const confId = getCurrentConfId()
      if (!confId) return
      const res = await api('adminData', { confId })
      if (!res.ok) {
        if (!silent) toast(res.msg || '加载失败')
        if (res.code === 'FORBIDDEN' || res.code === 'NOT_FOUND') {
          this.stopTimer()
          this.closeBoard()
          this.conf = null
        }
        return
      }
      const d = res.data
      this.conf = d.conf
      this.myRole = d.myRole || ''
      this.agenda = d.agenda || []
      this.signups = d.signups || []
      this.materials = d.materials || []
      this.session = d.session || { status: 'none' }
      // 以服务端时间为基准校正本地时钟
      this.offset = (d.serverNow || Date.now()) - Date.now()
      this.now = Date.now() + this.offset
      if (!this.confFormTouched && this.conf) {
        this.confForm = { name: this.conf.name, date: this.conf.date, venue: this.conf.venue, organizer: this.conf.organizer || '', intro: this.conf.intro || '' }
      }
      // 全屏投屏 / 放大查看中若会话已截止，自动退出
      if (this.boardMode && this.sessionState !== 'active') {
        this.boardMode = false
        this.setKeepOn(false)
      }
      if (this.zoomMode && this.sessionState !== 'active') {
        this.zoomMode = false
      }
    },
    startTimer() {
      this.stopTimer()
      this.timer = setInterval(() => {
        this.now = Date.now() + this.offset
        // 只有「签到码与大屏」标签需要定时轮询（二维码每 3 秒刷新、倒计时到期换码）；
        // 报名/议程/资料/成员/设置这些标签由操作后或切回时刷新，不在这里空转，避免每 3 秒一次全量读。
        if (this.tab !== 'board') return
        const active = this.sessionState === 'active'
        // 倒计时归零：立即拉取新码（正常情况下 3 秒轮询也会拿到）
        if (active && this.remain <= 0) {
          this.lastFetch = Date.now()
          this.loadAdminData(true)
          return
        }
        // 进行中 3 秒一次；未开始/已截止/已过期时没人操作就不会变，放宽到 15 秒（仍能感知其他管理员新开的码）
        const interval = active ? 3000 : 15000
        if (!this.lastFetch || Date.now() - this.lastFetch > interval) {
          this.lastFetch = Date.now()
          this.loadAdminData(true)
        }
      }, 1000)
    },
    stopTimer() {
      if (this.timer) {
        clearInterval(this.timer)
        this.timer = null
      }
    },
    // ---------- 顶部 ----------
    copyNo() {
      // #ifdef MP-WEIXIN
      wx.setClipboardData({ data: this.conf.confNo, success: () => okToast('会议号已复制') })
      // #endif
    },
    goMine() {
      // #ifdef MP-WEIXIN
      wx.switchTab({ url: '/pages/index/index' })
      // #endif
    },
    async openSwitch() {
      const res = await api('listMine')
      if (!res.ok) {
        toast(res.msg || '加载失败')
        return
      }
      this.managedConfs = (res.data.list || []).filter((c) => c.role === 'owner' || c.role === 'admin')
      this.switchShow = true
    },
    async switchTo(c) {
      this.switchShow = false
      if (c._id === getCurrentConfId()) return
      this.stopTimer()
      setCurrentConfId(c._id)
      this.confFormTouched = false
      this.listFilter = 'all'
      this.searchKw = ''
      this.tab = 'board'
      await this.refresh()
    },
    // ---------- 投屏 ----------
    openZoom() {
      if (this.sessionState !== 'active') {
        toast('签到码未在进行中')
        return
      }
      this.zoomMode = true
    },
    closeZoom() {
      this.zoomMode = false
    },
    showBoard() {
      if (this.sessionState !== 'active') {
        toast('签到码未在进行中')
        return
      }
      this.zoomMode = false
      this.boardMode = true
      this.setKeepOn(true)
    },
    hideBoard() {
      this.boardMode = false
      this.closeBoard()
    },
    setKeepOn(on) {
      // #ifdef MP-WEIXIN
      if (this.keepOn === on) return
      this.keepOn = on
      try {
        wx.setKeepScreenOn({ keepScreenOn: on })
      } catch (e) {}
      // #endif
    },
    closeBoard() {
      this.setKeepOn(false)
      this.zoomMode = false
    },
    // ---------- 签到码 ----------
    openCodeConfig() {
      const t = Date.now() + this.offset
      const d = new Date(t + 8 * 3600 * 1000)
      this.codeForm = {
        refreshSeconds: 60,
        customRefresh: '',
        mode: 'manual',
        expireDate: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
        expireTime: cnHM(t + 3600 * 1000)
      }
      this.codeFormShow = true
    },
    onCustomRefresh(e) {
      const v = String((e && e.detail && e.detail.value) || '').trim()
      this.codeForm.customRefresh = v
      if (v === '') return
      const n = Number(v)
      if (Number.isFinite(n) && n > 0) this.codeForm.refreshSeconds = Math.round(n)
    },
    async submitCode() {
      if (this.busy) return
      const f = this.codeForm
      const n = Number(f.refreshSeconds)
      if (!Number.isFinite(n) || n < MIN_REFRESH || n > MAX_REFRESH) {
        toast(`刷新间隔需在 ${MIN_REFRESH}–${MAX_REFRESH} 秒之间`)
        return
      }
      const payload = { confId: this.conf._id, refreshSeconds: Math.round(n), mode: f.mode }
      if (f.mode === 'deadline') {
        payload.expireDate = f.expireDate
        payload.expireTime = f.expireTime
      }
      this.busy = true
      const res = await api('startCode', payload)
      this.busy = false
      if (!res.ok) {
        toast(res.msg || '生成失败')
        return
      }
      this.codeFormShow = false
      okToast('签到码已生成')
      this.lastFetch = Date.now()
      await this.loadAdminData(true)
    },
    async stopCode() {
      const yes = await confirmModal('截止签到', '截止后大屏二维码和口令立即失效，参会者不能再签到。确定截止本轮签到吗？')
      if (!yes) return
      const res = await api('stopCode', { confId: this.conf._id })
      if (!res.ok) {
        toast(res.msg || '操作失败')
        return
      }
      this.boardMode = false
      this.setKeepOn(false)
      okToast('签到已截止')
      await this.loadAdminData(true)
    },
    // ---------- 报名审核 ----------
    async approveSignup(s) {
      const res = await api('reviewSignup', { confId: this.conf._id, signupId: s._id, decision: 'approve' })
      if (!res.ok) {
        toast(res.msg || '操作失败')
        this.loadAdminData(true)
        return
      }
      okToast(`已通过 ${s.name}`)
      this.loadAdminData(true)
    },
    async rejectSignup(s) {
      const yes = await confirmModal('拒绝报名', `确定拒绝「${s.name}」的报名申请吗？拒绝后对方可以重新提交报名。`)
      if (!yes) return
      const res = await api('reviewSignup', { confId: this.conf._id, signupId: s._id, decision: 'reject' })
      if (!res.ok) {
        toast(res.msg || '操作失败')
        this.loadAdminData(true)
        return
      }
      okToast('已拒绝')
      this.loadAdminData(true)
    },
    // ---------- 补签 / 扫参会证 ----------
    async manualCheckin() {
      const kw = this.staffKeyword.trim()
      if (!kw) {
        toast('请输入编号、姓名或手机号')
        return
      }
      const res = await api('staffManualCheckin', { confId: this.conf._id, keyword: kw })
      if (!res.ok) {
        toast(res.msg || '补签失败')
        return
      }
      okToast(`${res.data.name} 补签成功`)
      this.staffKeyword = ''
      this.loadAdminData(true)
    },
    async manualCheckinBy(s) {
      const res = await api('staffManualCheckin', { confId: this.conf._id, keyword: s.no })
      if (!res.ok) {
        toast(res.msg || '补签失败')
        return
      }
      okToast(`${res.data.name} 补签成功`)
      this.loadAdminData(true)
    },
    scanPass() {
      // #ifdef MP-WEIXIN
      wx.scanCode({
        onlyFromCamera: false,
        scanType: ['qrCode'],
        success: async (r) => {
          const res = await api('staffCheckin', { payload: r.result })
          if (!res.ok) {
            toast(res.msg || '核验失败')
            return
          }
          wx.showModal({ title: '核验通过', content: `${res.data.name}（${res.data.no}）\n${res.data.org}\n签到时间 ${res.data.at}`, showCancel: false })
          this.loadAdminData(true)
        }
      })
      // #endif
    },
    exportCsv() {
      const rows = [['参会编号', '姓名', '单位', '手机号', '报名状态', '签到时间', '签到方式']]
      const label = (s) => (s.status === 'checked' ? '已签到' : s.status === 'signed' ? '已通过·未签到' : s.status === 'pending' ? '待审核' : s.status === 'rejected' ? '已拒绝' : '已取消')
      for (const s of this.activeSignups) {
        rows.push([s.no, s.name, s.org, s.phone, label(s), s.checkinAt || '', this.methodLabel(s.checkinMethod)])
      }
      const csv = '\ufeff' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n')
      // #ifdef MP-WEIXIN
      const fs = wx.getFileSystemManager()
      const filePath = `${wx.env.USER_DATA_PATH}/参会名单_${Date.now()}.csv`
      const fallback = () => wx.setClipboardData({ data: csv.replace(/^\ufeff/, ''), success: () => toast('已复制 CSV 内容到剪贴板') })
      try {
        fs.writeFileSync(filePath, csv, 'utf8')
        wx.openDocument({ filePath, fileType: 'csv', showMenu: true, fail: fallback })
      } catch (e) {
        fallback()
      }
      // #endif
    },
    // ---------- 议程 ----------
    editAgenda(a) {
      this.agendaForm = a ? { ...a } : emptyAgenda(this.conf)
      this.agendaFormShow = true
    },
    async saveAgenda() {
      if (this.busy) return
      if (!this.agendaForm.title || !this.agendaForm.startTime || !this.agendaForm.endTime) {
        toast('请填写标题与起止时间')
        return
      }
      const id = this.agendaForm._id
      const payload = { confId: this.conf._id, form: this.agendaForm }
      if (id) payload.id = id
      this.busy = true
      const res = await api('saveAgenda', payload)
      this.busy = false
      if (!res.ok) {
        toast(res.msg || '保存失败')
        return
      }
      this.agendaFormShow = false
      okToast('已保存')
      this.loadAdminData(true)
    },
    async removeAgenda(a) {
      const yes = await confirmModal('删除议程', `确定删除「${a.title}」？该场次下的资料会一并删除。`)
      if (!yes) return
      const res = await api('deleteAgenda', { id: a._id })
      if (!res.ok) {
        toast(res.msg || '删除失败')
        return
      }
      okToast('已删除')
      this.loadAdminData(true)
    },
    async seedAgenda() {
      const yes = await confirmModal('生成示例议程', '将为本场会议生成 8 个示例议程环节（不影响其他会议）。确定生成吗？')
      if (!yes) return
      const res = await api('seed', { confId: this.conf._id })
      if (!res.ok) {
        toast(res.msg || '生成失败')
        return
      }
      okToast('示例议程已生成')
      this.loadAdminData(true)
    },
    // ---------- 资料 ----------
    openMaterialForm() {
      this.materialForm = { name: '', agendaIdx: 0, fileId: '', link: '', size: 0, fileName: '' }
      this.materialFormShow = true
    },
    chooseFile() {
      // #ifdef MP-WEIXIN
      wx.chooseMessageFile({
        count: 1,
        type: 'file',
        extension: ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'zip'],
        success: async (r) => {
          const file = r.tempFiles && r.tempFiles[0]
          if (!file) return
          if (file.size > 20 * 1024 * 1024) {
            toast('文件超过 20MB，请压缩后再上传')
            return
          }
          wx.showLoading({ title: '上传中' })
          try {
            const ext = (file.name.split('.').pop() || '').toLowerCase()
            const cloudPath = `${MATERIAL_DIR}${randName()}.${ext}`
            const up = await wx.cloud.uploadFile({ cloudPath, filePath: file.path })
            wx.hideLoading()
            if (!up.fileID) {
              toast('上传失败')
              return
            }
            this.materialForm.fileId = up.fileID
            this.materialForm.size = file.size
            this.materialForm.fileName = file.name
            if (!this.materialForm.name) this.materialForm.name = file.name
          } catch (e) {
            wx.hideLoading()
            console.error(e)
            toast('上传失败：' + ((e && e.errMsg) || '请检查云存储权限'))
          }
        }
      })
      // #endif
    },
    async saveMaterial() {
      if (this.busy) return
      if (!this.materialForm.name.trim()) {
        toast('请填写资料名称')
        return
      }
      if (!this.materialForm.fileId && !this.materialForm.link.trim()) {
        toast('请选择文件或填写链接')
        return
      }
      const agenda = this.materialForm.agendaIdx > 0 ? this.agenda[this.materialForm.agendaIdx - 1] : null
      this.busy = true
      const res = await api('saveMaterial', {
        confId: this.conf._id,
        form: {
          name: this.materialForm.name,
          agendaId: agenda ? agenda._id : '',
          fileId: this.materialForm.fileId,
          link: this.materialForm.link,
          size: this.materialForm.size
        }
      })
      this.busy = false
      if (!res.ok) {
        toast(res.msg || '保存失败')
        return
      }
      this.materialFormShow = false
      okToast('资料已发布')
      this.loadAdminData(true)
    },
    async removeMaterial(m) {
      const yes = await confirmModal('删除资料', `确定删除「${m.name}」？`)
      if (!yes) return
      const res = await api('deleteMaterial', { id: m._id })
      if (!res.ok) {
        toast(res.msg || '删除失败')
        return
      }
      okToast('已删除')
      this.loadAdminData(true)
    },
    // ---------- 成员 ----------
    async loadMembers() {
      const res = await api('memberList', { confId: this.conf._id })
      if (res.ok) this.members = res.data.members || []
    },
    async toggleAdmin(m) {
      const makeAdmin = m.role !== 'admin'
      const yes = await confirmModal(makeAdmin ? '设为管理员' : '取消管理员', makeAdmin ? '管理员可以管理议程、资料、报名审核与签到，确定授权吗？' : '取消后该成员恢复为普通参与者，确定吗？')
      if (!yes) return
      const res = await api('setMemberRole', { confId: this.conf._id, openid: m.openid, role: makeAdmin ? 'admin' : 'participant' })
      if (!res.ok) {
        toast(res.msg || '操作失败')
        return
      }
      okToast(makeAdmin ? '已设为管理员' : '已取消管理员')
      await this.loadMembers()
      await this.loadAdminData(true)
    },
    // ---------- 会议设置 ----------
    async saveConf() {
      if (this.busy) return
      if (!this.confForm.name || !this.confForm.date || !this.confForm.venue) {
        toast('请填写会议名称、日期、地点')
        return
      }
      this.busy = true
      const res = await api('saveConf', { id: this.conf._id, form: this.confForm })
      this.busy = false
      if (!res.ok) {
        toast(res.msg || '保存失败')
        return
      }
      okToast('会议信息已保存')
      this.confFormTouched = true
      this.loadAdminData(true)
    },
    async toggleAudit() {
      const next = !this.conf.needAudit
      const yes = await confirmModal(next ? '开启报名审核' : '关闭报名审核', next ? '开启后，新提交的报名需要主办者或管理员审核通过才能签到；已有报名不受影响。' : '关闭后，新提交的报名将直接通过，无需审核。')
      if (!yes) return
      const res = await api('setAudit', { confId: this.conf._id, needAudit: next })
      if (!res.ok) {
        toast(res.msg || '操作失败')
        return
      }
      okToast(next ? '已开启报名审核' : '已关闭报名审核')
      this.loadAdminData(true)
    },
    async archiveConf() {
      const archiving = this.conf.status !== 'archived'
      const yes = await confirmModal(archiving ? '归档会议' : '恢复会议', archiving ? '归档后会议从列表隐藏、不再接受报名和签到，可随时恢复。确定归档吗？' : '恢复后会议重新出现在列表并接受报名和签到。确定恢复吗？')
      if (!yes) return
      const res = await api(archiving ? 'archiveConf' : 'restoreConf', { confId: this.conf._id })
      if (!res.ok) {
        toast(res.msg || '操作失败')
        return
      }
      okToast(archiving ? '会议已归档' : '会议已恢复')
      this.loadAdminData(true)
    },
    async deleteConf() {
      const yes = await confirmModal('删除会议', `将永久删除「${this.conf.name}」的全部议程、资料、报名与签到记录，不可恢复。确定删除吗？`)
      if (!yes) return
      const yes2 = await confirmModal('再次确认', '删除后无法恢复，确定继续吗？')
      if (!yes2) return
      const res = await api('deleteConf', { confId: this.conf._id })
      if (!res.ok) {
        toast(res.msg || '删除失败')
        return
      }
      okToast('会议已删除')
      this.stopTimer()
      this.closeBoard()
      clearCurrentConfId()
      this.conf = null
    }
  },
  watch: {
    tab(val) {
      if (val === 'members' && this.conf) this.loadMembers()
      // 切回需要最新数据的标签时立即刷新一次（轮询只在签到码标签进行）
      if ((val === 'board' || val === 'signups') && this.conf) {
        this.lastFetch = Date.now()
        this.loadAdminData(true)
      }
    }
  }
}
</script>

<style scoped>
/* v6：管理端页头统一为浅蓝渐变 + 深蓝字，标签胶囊 / 按钮改为白色或中蓝 */
.admin-head { border-radius: var(--radius-lg); padding: 28rpx 28rpx 24rpx; margin-bottom: 24rpx; color: #123258; background: linear-gradient(150deg, var(--hero-from) 0%, var(--hero-via) 52%, var(--hero-to) 100%); border: 2rpx solid var(--blue-line); box-shadow: 0 10rpx 28rpx rgba(56, 120, 205, 0.18); }
.admin-title { font-size: 36rpx; font-weight: 700; }
.admin-sub { font-size: 24rpx; color: rgba(18, 50, 88, 0.82); margin-top: 6rpx; }
.role-pill { font-size: 22rpx; padding: 6rpx 20rpx; border-radius: 999rpx; flex-shrink: 0; margin-left: 16rpx; color: #184E96; background: rgba(255, 255, 255, 0.66); border: 2rpx solid rgba(42, 114, 206, 0.24); }
.role-pill.r-owner { background: #F3D9A4; color: #6B4A12; border-color: rgba(150, 105, 31, 0.28); font-weight: 600; }
.role-pill.r-admin { background: #FFFFFF; color: #123258; font-weight: 600; }
.head-no { font-size: 23rpx; color: rgba(18, 50, 88, 0.82); }
.head-no-num { font-size: 28rpx; font-weight: 700; letter-spacing: 3rpx; color: #123258; margin-left: 6rpx; font-variant-numeric: tabular-nums; }
.head-btn { font-size: 22rpx; padding: 8rpx 20rpx; border-radius: 999rpx; color: #184E96; background: rgba(255, 255, 255, 0.66); border: 2rpx solid rgba(42, 114, 206, 0.22); margin-left: 12rpx; }
.tabs { width: 100%; margin-top: 20rpx; display: flex; flex-wrap: wrap; justify-content: space-between; }
.tab { position: relative; width: 32%; height: 64rpx; line-height: 64rpx; text-align: center; font-size: 25rpx; border-radius: 999rpx; margin-bottom: 12rpx; color: #184E96; background: rgba(255, 255, 255, 0.50); white-space: nowrap; overflow: hidden; }
.tab.active { background: #2A72CE; color: #FFFFFF; font-weight: 600; box-shadow: 0 4rpx 12rpx rgba(42, 114, 206, 0.28); }
.tab-dot { display: inline-block; min-width: 30rpx; height: 30rpx; line-height: 30rpx; text-align: center; border-radius: 999rpx; background: #E2B45F; color: #123258; font-size: 19rpx; font-weight: 700; margin-left: 6rpx; padding: 0 5rpx; vertical-align: middle; }

.code-card { text-align: center; }
.code-wrap { display: flex; justify-content: center; padding: 16rpx 0 8rpx; }
.zoom-hint { font-size: 22rpx; color: var(--ink-3); margin-bottom: 18rpx; }
.zoom-mask { position: fixed; left: 0; right: 0; top: 0; bottom: 0; z-index: 1000; background: rgba(18, 50, 88, 0.55); display: flex; align-items: center; justify-content: center; }
.zoom-box { background: #FFFFFF; border-radius: 32rpx; padding: 28rpx 28rpx 22rpx; display: flex; flex-direction: column; align-items: center; box-shadow: 0 20rpx 60rpx rgba(0, 0, 0, 0.35); }
.zoom-title { font-size: 30rpx; font-weight: 700; color: var(--ink); margin-bottom: 20rpx; }
.zoom-tip { font-size: 24rpx; color: var(--ink-3); margin-top: 18rpx; }
.count-row { display: flex; align-items: baseline; justify-content: center; margin-bottom: 12rpx; }
.count-label { font-size: 24rpx; color: var(--ink-3); margin-right: 12rpx; }
.count-num { font-size: 44rpx; font-weight: 700; color: #123258; font-variant-numeric: tabular-nums; }
.count-num.urgent { color: var(--red); }
.progress { height: 14rpx; border-radius: 999rpx; background: #D6E9FF; overflow: hidden; }
.progress.big { height: 18rpx; margin-top: 24rpx; }
.progress-in { height: 100%; border-radius: 999rpx; background: linear-gradient(90deg, #6FAEF0, #2A72CE); transition: width 0.3s linear; }
.progress-in.urgent { background: linear-gradient(90deg, #E57368, #C0392B); }
.progress-in.green { background: linear-gradient(90deg, #22A06B, #147A50); }
.code-meta { margin-top: 26rpx; padding-top: 22rpx; border-top: 2rpx solid var(--line); text-align: left; }
.manual-code { font-size: 40rpx; font-weight: 700; color: var(--gold); letter-spacing: 6rpx; font-variant-numeric: tabular-nums; }

.dash { display: flex; align-items: center; }
.dash-main { width: 230rpx; text-align: center; padding-right: 20rpx; border-right: 2rpx solid var(--line); }
.dash-big { font-size: 96rpx; font-weight: 700; color: #123258; line-height: 1.1; font-variant-numeric: tabular-nums; }
.dash-big-label { font-size: 24rpx; color: var(--ink-3); margin-top: 6rpx; }
.dash-side { flex: 1; display: flex; justify-content: space-around; }
.dash-cell { text-align: center; }
.dash-num { font-size: 40rpx; font-weight: 700; color: var(--ink); font-variant-numeric: tabular-nums; }
.dash-l { font-size: 22rpx; color: var(--ink-3); margin-top: 4rpx; }
.recent-title { font-size: 26rpx; font-weight: 600; color: var(--ink-2); margin: 30rpx 0 10rpx; }
.recent-item { display: flex; align-items: center; padding: 18rpx 0; border-bottom: 2rpx solid var(--line); }
.recent-item:last-child { border-bottom: none; }
.avatar-sm { width: 68rpx; height: 68rpx; border-radius: 50%; margin-right: 18rpx; flex-shrink: 0; background: var(--blue-soft); color: var(--blue-ink); font-weight: 600; font-size: 28rpx; display: flex; align-items: center; justify-content: center; }
.avatar-sm.green { background: var(--green-soft); color: var(--green); }
.avatar-sm.gold { background: var(--gold-soft); color: #A4762A; }

.filter-row { flex-wrap: wrap; margin-bottom: 20rpx; }
.chip { padding: 10rpx 24rpx; border-radius: 999rpx; font-size: 24rpx; background: #EEF4FC; color: var(--ink-2); margin: 0 14rpx 12rpx 0; }
.chip.active { background: var(--blue); color: #FFFFFF; font-weight: 600; }
.chip-row { display: flex; flex-wrap: wrap; }
.search-row { margin-bottom: 20rpx; }
.sign-row { padding: 24rpx 0; border-bottom: 2rpx solid var(--line); }
.sign-row:last-child { border-bottom: none; }
.link-btn { font-size: 26rpx; color: var(--blue-ink); font-weight: 600; padding: 8rpx 20rpx; border-radius: 999rpx; background: var(--blue-soft); }

.agenda-row { display: flex; align-items: flex-start; padding: 22rpx 0; border-bottom: 2rpx solid var(--line); }
.agenda-row:last-child { border-bottom: none; }
.member-row { display: flex; align-items: center; padding: 22rpx 0; border-bottom: 2rpx solid var(--line); }
.member-row:last-child { border-bottom: none; }
.role-tag { font-size: 22rpx; padding: 4rpx 16rpx; border-radius: 999rpx; flex-shrink: 0; }
.role-tag.role-owner { background: var(--gold-soft); color: #A4762A; }
.role-tag.role-admin { background: #E7E9F5; color: #4B4FA6; }
.role-tag.role-participant { background: var(--blue-soft); color: var(--blue-ink); }
.conf-no-row { padding: 12rpx 0 24rpx; }
.conf-no-big { font-size: 32rpx; font-weight: 700; color: var(--ink); letter-spacing: 4rpx; font-variant-numeric: tabular-nums; }

.mini-btn { font-size: 24rpx; padding: 10rpx 22rpx; border-radius: 12rpx; background: var(--blue-soft); color: var(--blue-ink); margin-left: 12rpx; flex-shrink: 0; }
.mini-btn.danger { background: var(--red-soft); color: var(--red); }
.mini-btn.primary { background: var(--blue); color: #FFFFFF; }
.switch-item { display: flex; align-items: center; padding: 22rpx 0; border-bottom: 2rpx solid var(--line); }

/* v6：全屏投屏层同步为浅蓝渐变 + 深蓝字；二维码仍是白底纯黑模块，保证扫码对比度 */
.board-mask { position: fixed; left: 0; right: 0; top: 0; bottom: 0; z-index: 999; background: linear-gradient(160deg, var(--hero-from) 0%, var(--hero-via) 52%, var(--hero-to) 100%); display: flex; align-items: center; justify-content: center; }
.board { width: 100%; text-align: center; color: #123258; padding: 40rpx 36rpx; }
.board-eyebrow { font-size: 24rpx; letter-spacing: 8rpx; color: #184E96; font-weight: 500; }
.board-conf { font-size: 36rpx; font-weight: 700; margin-top: 16rpx; line-height: 1.45; padding: 0 20rpx; }
.board-qr { display: inline-flex; align-items: center; justify-content: center; margin-top: 36rpx; padding: 24rpx; background: #FFFFFF; border-radius: 32rpx; box-shadow: 0 20rpx 50rpx rgba(56, 120, 205, 0.24); }
.board-code { font-size: 28rpx; margin-top: 30rpx; color: #123258; }
.board-code-num { font-size: 56rpx; font-weight: 700; color: #123258; letter-spacing: 10rpx; margin-left: 12rpx; font-variant-numeric: tabular-nums; }
.board-count { font-size: 26rpx; color: rgba(18, 50, 88, 0.78); margin-top: 10rpx; }
.board-dash { display: flex; justify-content: center; margin-top: 32rpx; }
.board-stat { flex: 1; }
.board-stat-num { font-size: 60rpx; font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums; }
.board-stat-l { font-size: 24rpx; color: rgba(18, 50, 88, 0.76); margin-top: 4rpx; }
.board-close { font-size: 23rpx; color: rgba(18, 50, 88, 0.66); margin-top: 40rpx; }
</style>
