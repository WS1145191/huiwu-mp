# 智会 · 会务通（huiwu-mp）

学术会议会务服务微信小程序：多会议管理、报名审核、议程发布、动态签到码与现场投屏、资料分发、电子参会证。

- 技术栈：uni-app（Vue 3 + Vite，HBuilderX 编译）→ 微信小程序 + 微信云开发（云函数 `huiwu-api` + 云数据库 + 云存储）
- 界面：v10「浅蓝加深 + 层级收拢 + 跨账号可用 + 左右滑屏」——在 v8/v9 的基础上，底部四个标签页（我的会议 / 议程 / 资料 / 签到）支持手指左右滑动切换；详见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) 的 v8 小节

## 目录

```
huiwu-mp/
├── App.vue / main.js / manifest.json / pages.json   小程序入口、全局设计变量、页面与 tabBar 配置
├── common/            云函数调用封装、环境配置、纯前端二维码编码器
├── components/        纯 view 色块渲染的二维码组件
├── pages/             我的会议 / 会议首页 / 议程 / 资料 / 报名 / 参会证 / 签到 / 会务管理
├── static/            tabBar 图标
├── cloudfunctions/huiwu-api/   业务云函数（Node.js，wx-server-sdk 5.0.1-beta.2）
├── dist/              HBuilderX 构建产物，可直接导入微信开发者工具
├── tests/             本地回归测试、模拟器截图脚本、界面截图
├── README.md          项目说明、部署步骤、配色变更记录与已知限制
└── PLAN.md            开发计划与进度
```

## 快速开始

1. **直接预览**：微信开发者工具 → 导入项目 → 选择本仓库 `dist` 目录（`project.config.json` 里已含 AppID 与 `cloudfunctionRoot`）。
2. **改源码**：用 HBuilderX 导入仓库根目录，运行到微信小程序模拟器；或参考 README 第五节第 6 小节用命令行编译（产物输出到 `dist`）。
3. **云函数**：把 `cloudfunctions/huiwu-api` 部署为云函数 `huiwu-api`（云端安装依赖），并在云开发控制台创建 README 第四节列出的七个集合、配置环境变量 `SIGN_CODE_SECRET`。
4. **本地回归**：`cd tests && node v2-test.cjs`，使用内存桩件验证云函数业务逻辑（当前 39 passed, 0 failed），不触碰云端数据。

> 说明：`common/config.js` 中的云环境 ID 与 `manifest.json` 中的 AppID 指向本项目当前使用的开发环境；部署到你自己的环境时替换成自己的即可。正式使用前请为云环境设置独立的 `SIGN_CODE_SECRET`，并阅读 README「尚未验证」一节的已知限制。

## 界面截图

`tests/screenshots/` 保留了各版本模拟器实拍（v4 去单字图标、v5 配色试验、v6 统一主题、v7 层级与反馈收拢、v8 跨账号修复与功能收尾）。其中 `v7-overview.png` 是 v6 原版与 v7 改后的四屏并排对照，`v7-content-overview.png` 是长会议名 / 长简介 / 5 个议程环节 / 长文件名等压力测试实拍，`v8-*.png` 是 v8 的逐页截图；管理端名单里的手机号、参会证与动态签到码在发布副本中已遮挡，仅作界面展示。

## v7 改版要点（相对 v6）

按「先定全局规则 → 页面分工 → 功能说清楚 → 概念确认 → 实操验收 → 收尾」的思路做了一轮小步改进，未改页面结构、模板逻辑与云函数：

| 层面 | v6 | v7 |
| --- | --- | --- |
| 字阶 | 卡片标题 30rpx/600，输入框 30rpx，与正文几乎同级 | 卡片标题 32rpx/700，输入框/选择器 28rpx，标题与正文拉开层级 |
| 圆角 | 页头 26 / 28 / 30rpx 不一，按钮 18rpx，输入框 16rpx | 三档：`--radius-sm 16rpx`（输入框、小按钮）/ `--radius 22rpx`（卡片、主按钮）/ `--radius-lg 32rpx`（主视觉、参会证、弹层、各页页头） |
| 间距 | 卡片内边距 30rpx，部分列表间距 20 / 22rpx 混用 | 新增 `--space-1…4`（8 / 16 / 24 / 32rpx）；卡片内边距 32rpx，卡片与筛选栏间距统一 24rpx |
| 我的会议 | 主视觉标题 40rpx，上下留白 34 / 30rpx，列表偏下 | 标题 36rpx，留白 28 / 20rpx，装饰圆环减淡，会议列表整体上移 |
| 会议首页 | 主视觉标题 40rpx，统计区上留白 30rpx | 标题 36rpx，留白收紧到 24rpx，四个快捷入口更早出现在首屏 |
| 主操作一致性 | 报名成功页「查看我的参会证」用金色按钮 | 改为中亮蓝 `btn-primary`，与其他页主按钮一致；金色仍用于口令提交、扫码核验等动作与状态 |
| 口令签到 | 提交时按钮无反馈；占位文案「输入现场大屏上的 6 位数字口令」在输入框内被截断 | 提交中显示「提交中…」并置灰；占位改为「输入 6 位数字口令」完整显示 |

验证：HBuilderX 命令行重建 `EXITCODE=0`；清缓存后微信开发者工具模拟器重新截取八页 + 弹层 / 各管理 tab / 投屏 / 等待签到等 20 余个状态；另用模拟器**运行时内存**注入 39 字会议名、135 字简介、5 个议程环节、3 份不同格式资料做真实内容压测（未写入云端），并实测加入会议搜索命中 / 无结果、报名按钮禁用与提交中文案、口令提交中状态；云函数 `huiwu-api` 未改动，本地回归 33 passed, 0 failed。

## v8 修复与建议落地（相对 v7）

### 1. 体验版「加入会议后仍提示不是成员」的根因与修复

- **现象**：体验版另一微信号凭会议号加入后跳到首页，提示「你还不是这场会议的成员」。
- **根因**：该环境（CBF 运行时）云函数以当前用户 JWT 访问数据库，集合权限是「读取全部数据，只修改本人创建的数据[READONLY]」。旧代码把新成员 push 进**主办者创建的** `conferences.members` 并整体回写：更新影响 0 行，但接口仍返回成功，造成「界面说已加入、首页读不到成员关系」。
- **修复思路（不改任何集合权限）**：改成「谁操作就写谁自己的文档，读取时合并」。
  - 成员：加入/退出写本人 `users` 集合的 `kind=membership` 记录；主办者设/取消管理员仍写自己创建的会议文档 `members`（带授权时间），读取时 `mergeMembers` 按最新一次合并。
  - 审核：主办者/管理员审核他人的报名时追加 `kind=review` 事件（记在审核人名下），读取时 `mergeReviews` 合并出 `signed/rejected`。
  - 签到/补签/扫参会证：追加 `kind=checkin` 事件，读取时 `mergeCheckins` 合并出 `checked` 与签到时间、方式；`checkins` 流水照旧。
  - 议程/资料：管理员改/删别人创建的条目改为追加 `revision`/`deletion` 标记，`loadAgenda`/`loadMaterials` 读取时合并过滤。
  - 签到码会话：只认最大 `round`；截止用 `kind=closed` 记录，管理员换人后也能截止；不再依赖修改旧会话文档。
  - `joinConf` 写入后立即回读校验成员关系，没写进去就返回 `JOIN_FAILED`，不再假成功。
- **顺带**：报名编号在云函数实例内按会议加互斥锁再取 max+1，降低并发生成同号概率（多实例极端并发仍需数据库唯一约束兜底）。
- **验证**：`rls-sim.cjs` 用模拟「只能改本人文档」桩件跑 20 项跨账号写路径全部通过；部署后用真实模拟器身份调用 `listMine/getHome/adminData/searchConf/joinConf/memberList` 全部正常。**仍待做**：用两个真实微信号在体验版完成一次「A 建会 → B 加入报名 → A 审核 → B 签到」的端到端实测。

### 2. 上一轮建议的落地情况

| 建议 | 状态 | 做法 |
| --- | --- | --- |
| 辅助文字调深 | 已改 | `--ink-3 #8592A6 → #64748B`（白底对比度约 4.8:1） |
| 管理端标签被截断 | 已改 | 6 个标签两行三列全显，不再横滑隐藏「成员 / 会议设置」；`报名与签到` 带待审核角标 |
| 会议首页信息去重 | 已改 | hero 去掉会议号行；简介卡只留主办与会议号（时间地点 hero 已有） |
| 普通参与者隐藏管理端入口 | 已改 | `hasManaged`（主办或管理任何会议）为假时不显示「管理端」按钮 |
| 转发会议卡片 | 已加 | 会议首页右上角转发：标题「邀请你参加「会议名」」，好友点开进入我的会议并自动弹出「加入会议」、预填会议号；带会议号的路径参数也会在时间线分享中使用 |
| 待审核提醒 | 已加 | 我的会议列表主办/协管卡片显示「N 条待审核」红色角标；管理端 `报名与签到` 标签同款角标；首页主视觉与「会务管理端」入口已有待审核数量 |
| 演示数据 | 未做 | 属于写云端数据的操作，留待确认后再准备一场完整演示会议 |
| 上线项（正式密钥 / 资料上传 / CSV / 真机 / 事务唯一约束） | 未做 | 见 PLAN 的 P1/P2 |

## v9 代码审查修复（相对 v8）

对 v8 的事件式实现做了一轮只读审查，用本地 RLS 模拟桩件复现出以下问题并修复；云端已重新部署 `huiwu-api`，哈希与本地源码 / 产物一致。

| 问题（v8） | 根因 | v9 修法 |
| --- | --- | --- |
| 连续指定管理员时，之前的管理员被降级 | `setMemberRole` 把 `getMember` 返回的**合并结果**写回原始 `conferences.members`，合并条目不含 `updatedAt`，下次合并时被本人 membership 的 participant 覆盖 | 改为读**原始会议文档**的 `members` 只改目标项并写 `updatedAt`；不在原始数组的成员补一条带授权时间的记录。`mergeMembers` 对旧数据里无时间戳的 admin 仍按授权处理 |
| 编辑议程时改「类型」不生效 | v8 修订记录用 `kind:'revision'` 当事件标记，与业务类型 `kind` 撞名，用户选的类型被覆盖 | 修订/删除标记改用独立字段 `event:'revision'/'deletion'`，`kind` 保留业务类型；`loadAgenda` 兼容 v8 旧记录（丢弃 `kind:'revision'`、保留原类型） |
| 同一用户并发报名产生两条报名、两个编号 | 重复检查在锁外 | 加锁后重新 `loadSignups` 复查，命中返回 `ALREADY` |
| 并发签到 / 审核产生重复事件与流水 | 「读状态 → 写事件」未串行化 | 新增按 `signupId` 的实例内互斥 `acquireKeyLock('checkin:'+id / 'review:'+id)`，`checkin` / `staffCheckin` / `staffManualCheckin` / `reviewSignup` 全部包进临界区并在锁内复查 |
| 非成员可调 `codeStatus` 拿到实时口令与二维码载荷 | 只校验会议存在，不校验成员 | 改为 `requireMember`；普通成员只返回状态/间隔，不再下发 `manualCode` 与 `code`；仅主办者/管理员拿到完整数据 |
| 退出会议后仍能读参会证 / 报名 | `passInfo` / `mySignup` 不校验成员 | 两者改为 `requireMember`，退出后返回 `NOT_MEMBER`（`passInfo` 对已删除会议仍返回 `{pass:null}`） |
| 管理端每 3 秒无差别全量轮询 | 定时器不区分标签，每次 `adminData` 约 8–10 次读 | 轮询只在「签到码与大屏」标签进行：进行中 3 秒、未开始/已截止 15 秒；切回 `board/signups` 立即刷一次。待审核角标改用 `adminData` 里的 `pendingCount`，去掉 `refresh()` 额外调 `listMine` |
| 我的会议 `hasManaged` 忽略归档会议 | 只看 `created/managed`（已过滤归档） | 改为 `list.some(role 为 owner/admin)`，只有归档会议的主办者也能进管理端恢复 |
| 报名 `ALREADY` 分支成功页没有编号 | 只设 `done/pending` 不回填 | 收到 `ALREADY` 后调 `mySignup` 回填真实编号与状态 |
| 口令提交按钮未输满也可点 | 无按钮态 | 新增 `manualReady`（6 位数字），未满时按钮置灰并保留 toast 校验 |

**验证**：`v2-test.cjs` 由 33 项扩到 **39 passed, 0 failed**（新增：连续授权三个管理员不降级、编辑议程改类型 + v8 旧修订兼容、并发报名/签到/审核各只生效一次、`codeStatus` 权限与载荷裁剪、退出后 `passInfo/mySignup/codeStatus` 被拒）；`rls-sim.cjs` **20 passed, 0 failed**；`huiwu-mp/tests` 与 `conference-mp-tests` 同步更新。重建 `EXITCODE=0`，`dist` 与最新构建逐文件哈希一致；云端回读 `index.js` SHA-256 `7CBA19D57ABE5230DC8EED6A1FBBFBBDE7A4BFA2CA43FB417D899776B9FC52E9`，与 `cloudfunctions/huiwu-api/index.js` 一致。模拟器运行时核对：管理端 `pendingBadge` 已移除、注入 1 条待审后「报名与签到」标签出现 `1` 角标、`tab=conf` 7 秒内 0 次 `adminData`、`tab=board` 7.5 秒内 2 次、口令 3 位时按钮带 `btn-disabled` / 6 位时可用。

**仍属已知限制**：并发互斥只在单个云函数实例内生效，多实例同时写仍需数据库唯一约束或事务兜底；真实两个微信号在体验版上的端到端实测、云存储上传预览、CSV 实点、真机扫码未在本轮覆盖。

## v10 左右滑屏与正式密钥（相对 v9）

| 项 | 做法 |
| --- | --- |
| 底部标签左右滑屏 | 四个 tab 页根节点绑定 `touchstart/touchend/touchcancel`：手指向左滑进入右边下一个标签、向右滑回到上一个标签，顺序为「我的会议 ⇄ 议程 ⇄ 资料 ⇄ 签到」；首尾不再越界。每个页面在自己文件内声明左右相邻页（`SWIPE_PREV/SWIPE_NEXT`）并调用 `wx.switchTab`，不拦截 `touchmove`，不引入任何依赖。 |
| 防误触规则 | 水平位移 ≥ 60px、水平位移需大于垂直位移的 1.3 倍、按下到抬起不超过 800ms 才算滑屏；多指触摸、点按、竖向滚动、慢速拖动一律不切换。首页的「创建会议 / 加入会议」弹层打开时手势锁定。 |
| 签到页口令输入 | 触摸事件挂在页面根节点，不阻止输入框聚焦与键盘输入；在口令输入框里横向划动同样会按上述阈值判定，不会误切走输入内容。 |
| 云端 `SIGN_CODE_SECRET` | 已在云开发控制台为 `huiwu-api` 配置 64 位十六进制随机值（只在云端，不写入仓库）。运行时核对：云端下发的二维码签名与 6 位备用口令都能用该密钥算出、用代码里的演示占位值算不出，两者不一致时校验失败。 |

**验证**：`conference-mp-tests/v10-swipe-check.cjs` 在微信开发者工具模拟器上对页面根节点发送真实 touch 事件，记录了 19 项：左滑 `index→agenda→material→checkin→checkin`、右滑 `checkin→material→agenda→index→index`、首尾不越界、竖向 / 斜向 / 短距离 / 慢速 / 多指 / 弹层打开 / 轻点均不切换、从议程出发左右滑正常；`v2-test.cjs` 39 passed, 0 failed，`rls-sim.cjs` 20 passed, 0 failed；重建 `EXITCODE=0`，`dist` 与最新构建产物逐文件哈希一致。

**注意**：云函数已生效新密钥，无需再操作；**小程序前端（滑屏）需在开发者工具重新上传并设为体验版**，手机上才会生效。真机上的跟手动画未做（当前是松手后直接切换页面），真机实测仍待用两台手机完成。

## v13 整页跟手滑屏与取消报名（相对 v12）

| 项 | 做法 |
| --- | --- |
| 跟手动画 | 新增 `common/tabSwipe.js` 工厂（uni-app Vue3 页面 mixin 不生效，改为在四页展开 computed/methods）。根节点在 `touchmove` 中实时写 `translate3d(x,0,0)` 跟手；向左滑去下一页、向右滑回上一页，顺序「我的会议 ⇄ 议程 ⇄ 资料 ⇄ 签到」。 |
| 切换与回弹 | 松手时拖过屏宽 20%、或末段速度超过 0.35px/ms 且方向一致（轻扫）→ 当前页 170ms 滑出到屏外，`wx.switchTab` 后新页从另一侧以 230ms 缓动滑入；未达阈值或 `touchcancel` → 250ms 缓动回弹。首尾页无相邻页时使用阻尼（×0.24，最多 16% 屏宽）并必回弹。 |
| 防误触 | 起手 9px 死区先判方向：竖向为主放弃拖动、交还原生滚动；弹层（创建/加入会议）打开时锁定；多指、`touchcancel` 不切页；资料筛选条、议程日期条两个横向 `scroll-view` 用 `@touchstart.stop` 阻止根节点抢手势。 |
| 下半屏不能滑 | 四个 tab 页根节点加 `.tab-screen { min-height: 100vh; }`，内容再短（空态）根节点也覆盖整屏空白区，能接住左右滑动触摸。 |
| 取消（删除）报名 | 参与者首页「我参加的」卡片上，未签到报名旁新增危险样式小按钮「取消报名」，点击后 `wx.showModal` 二次确认，再调云函数 `cancelSignup({ confId })`；成功提示并刷新为「未报名」，按钮消失。已签到记录不显示按钮、服务端也拒绝取消，保留到会统计。 |
| 取消的后端语义 | `cancelSignup` 只认微信注入的 `OPENID`，忽略前端传入的 `signupId/openid`；仅待审核或已通过未签到可取消，重复取消返回 `NOT_FOUND`。采用追加事件 `users.kind='cancel'`（RLS 友好，不改历史报名文档），`loadSignups` 最后合并为 `cancelled` 并回读确认；`listMine/getHome/mySignup/passInfo/checkin/staffCheckin/staffManualCheckin` 均不再把已取消当有效报名，统计不计入、待审核角标清零、旧参会证核验失效；历史编号保留不复用，取消后可重新报名取得新编号。审核/签到/取消共用同一把报名锁，避免并发交叉写入。 |

**验证**：
- `v2-test.cjs` **44 passed, 0 failed**（原 39 项 + 5 项 v13：已报名未签到取消与重报、待审核取消与重报审核、越权/伪造参数拦截、已签到不可取消及失效参会证/补签拒绝、并发双击取消与取消×签到竞态各只生效一次）；`rls-sim.cjs` **25 passed, 0 failed**（新增 5 项本人取消在 RLS 模拟下成功、不影响他人）。
- 重建 `EXITCODE=0`，`huiwu-mp/dist` 与 `conference-mp/unpackage/dist/build/mp-weixin` 逐文件哈希一致（排除 `project.private.config.json`）；`common/tabSwipe.js` 与四个页面源码同步到发布仓库。
- `conference-mp-tests/v13-swipe-check.cjs` 在微信开发者工具模拟器（390×671）发送真实 touch 事件，**25 项全通过**：中途跟手 `x=-56 anim=false` 且内联 style 已生效、未达阈值 250ms 回弹归零、来回拖反向阻尼、拖过 20% 时 170ms 滑出到 `-390` 并采到新页 `+390→0` 的 230ms 进场帧、快速轻扫 40px 切换、慢速短距离不切换、首页右拖与签到左拖阻尼限幅回弹、四页正向 `index→agenda→material→checkin` 与反向完整返回、竖向滑动不位移、资料筛选条内滑动不拖页、创建/加入弹层锁定、`touchcancel` 回弹、首页/短内容空态在窗口高度 92% 的下半屏空白也能接住跟手并切页。
- 实测中发现并修复：真机/自动化环境下松手坐标常与最后一次 `touchmove` 相同，原「松手点−最后移动点」算法使末速度恒为 0、轻扫失效；改为松手点未推进时沿用拖动末段的 EMA 速度，停住超过 50ms 才按 0 计。
- `v13-cloud-flow.cjs` 用模拟器真实调用已部署云函数：**14 项全通过**（临时会议报名 A0001 → 取消 → `listMine.mySignup=null`、首页 `stats.total=0`、参会证为空、管理端保留 `cancelled` 历史 → 重复取消 `NOT_FOUND` → 重新报名 A0002 → 再次取消成功 → `deleteConf` 清理临时会议，`listMine` 不再列出）。
- `v13-ui-check.cjs` 在模拟器运行时用内存假云端驱动真实首页：**15 项全通过**（按钮渲染与 danger 类、二次确认后才发 `cancelSignup`、点取消不发请求、成功 toast 后刷新为未报名并隐藏按钮、失败 toast 且保留按钮/复位 loading、已签到不显示按钮且方法直接调用被拦住、请求中显示取消中并忽略重复触发）。云端真实数据未被界面用例修改。
- 云端回读：`huiwu-api` 已通过开发者工具 CLI `--remote-npm-install` 重新部署；下载到 `conference-mp-tests/remote-check-v13` 的 `index.js` SHA-256 `381C722574F77C4511DF6699D0822CC32FFD35D29FC512BE40F1C3D1D2D4536E`，与源码、发布仓库云函数副本一致。真实云端调用 `cancelSignup` 已验证路由到新版本（缺 `confId` 返回 `BAD_PARAM`）。

**注意 / 仍属限制**：小程序前端需在开发者工具重新上传并设为体验版，手机端才会看到新版；本轮在开发者工具模拟器验收（390×671），真机手感、多实例并发取消/签到竞态（进程内锁不跨实例）与两个真实微信账号互测仍待完成。取消是软取消：用户界面不再显示该条报名，主办者管理端仍保留 `已取消` 历史记录与编号。

**文档同步**：本段与 `PLAN.md`、`docs/DEVELOPMENT.md` 的 v13 记录同时写入 `conference-mp/` 活跃源码副本。

## 许可

本项目为课程 / 竞赛作品，二维码编码算法源自 Kazuhiko Arase 的 MIT 开源实现，详见 README 第七节。
