# 智会 · 会务通 —— 学术会议会务服务系统（微信小程序）

> 莆田学院计算机与大数据学院 · 首届 AI+软件开发创新竞赛参赛作品
> 主题方向：AI+校园服务 → 学术会议会务服务系统
> 作品类型：微信小程序（数据走微信云开发，**不需要任何域名**）

> **部署状态（2026-12-20 21:20 更新，v2 多会议版）**：`huiwu-api` 已部署到云环境 `enormous-whitefish-d2cw58cfd0f46`（微信体验版，PostgreSQL 模式），云端回读的 `index.js` 与正式源码、构建产物副本三者 SHA-256 一致：`011B70186E0C063A95B942E2DCABB2F3A31C45218770685EAC58E980D407AC45`；`package.json` 仍为 `wx-server-sdk 5.0.1-beta.2`（SHA-256 `ECD0EBE925EFEF37D54FC5848E8AF9771164934125C71D7427B537F050969DF5`），临时诊断代码已全部移除。
>
> **v2 云端实测通过的核心链路（同一测试微信号）**：创建会议并生成 6 位会议号 → 同号可创建/管理多场 → 开启报名审核后报名为 `pending`（不生成参会证、不计入已报名）→ 审核通过变 `signed` 并生成参会证 → 同一微信号在两场会议各自独立报名、各自编号 → 生成签到码（可选 10–600 秒刷新间隔、手动截止或定时截止）→ 动态码签到成功、重复签到被拦 → 手动截止后口令签到返回 `CODE_CLOSED` → 定时到期后返回 `CODE_EXPIRED`。管理端界面、投屏大屏、参会证页已在模拟器逐屏截图核对；投屏二维码残影问题已修复（详见第五节）。
>
> **未验收项**：跨真实微信账号的多用户权限（仅本地桩件覆盖）、云存储资料上传预览、真机扫码、多人并发，详见第五节「尚未验证」。（正式 `SIGN_CODE_SECRET` 已在 v10 配置到云端。）

---

## 一、选题与主题的对应关系

学校承办学术会议时，报名靠群接龙、议程靠群公告、签到靠纸质表、资料靠临时拉群发送，信息分散、统计困难、纸质签到无法防代签。本作品用**一套小程序**把「创建/加入会议 → 报名审核 → 议程发布 → 现场签到 → 资料分发 → 接待统计」串成线上闭环：任何微信用户都能创建自己的会议、凭会议号加入别人的会议；每场会议的报名、签到、议程、资料互相隔离；会务组按角色进入管理端，全流程掌控。

| 赛题环节 | 本作品对应功能 |
| --- | --- |
| 多会议 | 「我的会议」页创建会议（自动成为主办者，生成 6 位会议号）、按会议号或名称搜索加入、切换当前会议、归档/恢复/删除（仅主办者，级联清理） |
| 报名注册 | 会议首页一键报名；主办者可开启报名审核，待审核 / 已通过 / 已拒绝状态清晰；通过后自动生成参会编号与电子参会证 |
| 议程发布 | 按日期分组的时间轴议程，主办者/管理员可增删改，可一键生成示例议程 |
| 签到接待 | **先点「生成签到码」才出码**：可选刷新间隔（10–600 秒，预设 15/30/60/120）与截止方式（手动截止或定时到分钟自动截止）；动态二维码 + 6 位备用口令 + 工作人员扫参会证核验 + 手动补签 |
| 资料分发 | 按议程场次绑定资料，支持上传 PDF/PPT/Word 等文件或外部链接，已加入的参会者按场次领取 |
| 会务统计 | 实时签到人数、到会率、最近签到、名单筛选搜索与 CSV 导出 |
| 现场投屏 | 管理端一键全屏展示大号动态签到码、备用口令、倒计时与实时人数 |

## 二、功能结构

```
huiwu-mp/
├── App.vue                     全局样式（设计变量、卡片、按钮、标签、表单、弹层）
├── main.js / manifest.json / pages.json
├── common/
│   ├── config.js               环境 ID、云函数名、当前会议存储键、刷新间隔范围等配置（无任何口令）
│   ├── api.js                  云函数调用封装（不带任何管理口令）、当前会议 id 读写、提示、日期工具
│   └── qr.js                   纯前端二维码编码器（字节模式，EC Level L）
├── components/
│   └── qr-code.vue             纯 view 色块渲染的二维码组件（不用 canvas，无第三方包）
├── pages/
│   ├── index/index.vue         「我的会议」：创建会议 / 加入会议 / 我主办的 / 我管理的 / 我参加的 / 已归档
│   ├── home/home.vue           当前会议首页：我的报名状态（含待审核）、到会率、管理端入口、日程速览
│   ├── agenda/agenda.vue       会议议程：按日期切换的时间轴，进行中高亮，场次资料入口
│   ├── material/material.vue   会议资料：按场次筛选、打开文件/链接、复制链接
│   ├── signup/signup.vue       参会报名：姓名、单位、手机号；提交后按是否开启审核显示待审核或成功
│   ├── pass/pass.vue           我的参会证：深蓝金边电子参会证 + 核验二维码；待审核/被拒有对应提示
│   ├── checkin/checkin.vue     现场签到：扫码签到、6 位口令签到；未生成/已截止/审核中分别提示
│   └── admin/admin.vue         会务管理端（按微信身份，无口令登录）：签到码与大屏 / 报名与签到 / 议程 / 资料 / 成员 / 会议设置
├── cloudfunctions/
│   └── huiwu-api/              业务云函数：全部服务端逻辑（Node.js），index.js + package.json
├── static/                     tabBar 图标（8 张 PNG）
├── dist/                       HBuilderX 构建产物（可直接导入微信开发者工具）
├── tests/                      回归测试、模拟器截图脚本、界面截图（screenshots/）
└── README.md / PLAN.md         项目说明与进度记录
```

### 角色与权限模型

- **身份来源**：云函数只信任 `cloud.getWXContext().OPENID`，前端传什么 openid 都不认；首次调用时在 `users` 集合登记。
- **主办者 `owner`**：创建会议的人。可编辑会议信息、管理议程/资料/报名/签到码、开关报名审核、指定或取消管理员、归档/恢复/删除会议。
- **管理员 `admin`**：由主办者指定的成员。可管理议程、资料、报名审核、补签、核验、生成/截止签到码；不能改会议设置、不能动主办者。
- **参与者 `participant`**：通过会议号或名称加入的人。可看本会议议程/资料、报名、签到、出示参会证，看不到管理端。
- **隔离**：每场会议一个 `confId`，议程、资料、报名、签到、签到码会话全部按 `confId` 过滤；跨会议的管理请求在服务端逐个接口校验角色并拒绝。
- **多会议**：同一个微信号可在多场会议里各有自己的角色、报名编号、参会证与签到状态，互不影响；管理端顶部「切换会议」只列出自己主办或管理的会议。

### 差异化亮点

1. **动态签到码防截图转发**：载荷 `M|会议ID|轮次|时间槽|随机数|签名`，按会话设定的刷新间隔换码；云函数 HMAC-SHA256 验签，校验时间槽（当前或上一槽，上一槽仅 8 秒宽限），截图转发大概率已过期。重新生成会开启新一轮（`round+1`），旧轮次立即作废。
2. **签到码会话可控**：进入管理端不再直接出码；生成时选刷新间隔（10–600 秒）和截止方式（手动 / 定时到分钟），随时可手动截止；到期或截止后旧码、口令全部失效，参会者端与投屏层同步显示截止状态。
3. **报名审核**：主办者可开关审核；待审核报名不生成参会证、不占已通过名额；通过/拒绝后状态即时回写，拒绝后可重新提交。
4. **不可预测的 6 位备用口令**：`HMAC(secret, MANUAL|confId|round|slot)` 取模 1000000，不由时间直接推算，与二维码同槽过期。
5. **双通道签到**：参会者扫大屏码或输入口令；工作人员在管理端扫参会证二维码核验或按姓名/编号手动补签，覆盖扫码失败等场景。
6. **现场投屏模式**：管理端一键进入全屏遮罩，大号签到码、备用口令、倒计时与实时人数随刷新自动更新。
7. **纯 view 二维码**：`qr-code.vue` 把二维码矩阵的每个深色连续段渲染成一个绝对定位 `view` 色块，不依赖原生 canvas 或图片导出，彻底规避画布叠影/残影/导出失败问题；约 280 个节点，15 秒级刷新无压力。
8. **零第三方依赖**：二维码编码器为自研纯 JS（算法源自 Kazuhiko Arase 的 MIT 开源 QRCode 实现并改写）。

## 三、技术栈

| 层 | 技术 |
| --- | --- |
| 小程序框架 | uni-app（Vue 3 + Vite，HBuilderX 5.24 内置编译器） |
| 运行平台 | 微信小程序，基础库 3.x（云开发） |
| 后端 | 微信云开发：业务云函数 `huiwu-api`（`common/config.js` 的 `CLOUD_FUNCTION`）+ 7 个云数据库集合 + 云存储 |
| 二维码 | 自研 `common/qr.js` + `components/qr-code.vue`（纯 view 色块渲染） |
| 服务端依赖 | `wx-server-sdk 5.0.1-beta.2`（`cloudfunctions/huiwu-api/package.json`，云端安装依赖已实测）、Node.js 内置 `crypto` |

**不需要**：自购服务器、备案域名、HTTPS 证书、任何 npm 前端依赖。

## 四、云数据库集合

| 集合 | 用途 | 主要字段 |
| --- | --- | --- |
| `conferences` | 会议 | name, date, venue, organizer, intro, confNo(6 位数字), ownerOpenid, status(active/archived), members[{openid, role, joinedAt}], needAudit, createdAt |
| `agenda` | 议程场次 | confId, kind, title, speaker, affiliation, day, startTime, endTime, venue |
| `signups` | 报名记录 | confId, openid, name, org, phone, no(A0001…), status(pending/signed/checked/rejected/cancelled), reviewedAt, reviewedBy, checkinAt, checkinMethod |
| `checkins` | 签到流水 | signupId, confId, openid, name, no, method, at, slot |
| `materials` | 会议资料 | confId, agendaId, name, fileId, link, size |
| `users` | 用户登记 | openid, createdAt, lastSeenAt |
| `checkin_sessions` | 签到码会话 | confId, round, refreshSeconds, mode(manual/deadline), startedAt, expiresAt, endedAt, status(active/closed/expired), startedBy |

> 所有读写都通过云函数 `huiwu-api` 完成，小程序端不直接操作数据库。**实际环境是 PostgreSQL 模式（无文档型数据库实例）**：已在云开发控制台「数据库 → Document 插件」开通 `pgdoc`，文档集合存放在 PostgreSQL 的 `pgdoc_data` schema 中，`db.collection(...)` 调用方式不变。`users` 与 `checkin_sessions` 是 v2 新增集合，已通过控制台手动创建。
>
> **重要实测结论**：在该体验版环境（CBF 运行时）里，云函数是以**当前请求的用户身份**（JWT `role: authenticated`）访问数据库的，并非管理员身份。因此：
> - 集合权限设为「无权限[ADMINONLY]」时，云函数读写会报 `-502003 database permission denied`；当前七个集合均为「读取全部数据，修改本人数据[READONLY]」（控制台 → 数据库 → 集合 → 权限设置）。`db.createCollection` 在 pgdoc 下返回 `-502003 admin only`，不能依赖自动建集合。
> - 该权限下，云函数写入的文档 `_openid` 为当前微信用户；实测同一测试用户可正常完成创建会议、报名、审核、签到、管理端所有写操作。
> - **限制**：上述角色校验都在云函数里按 openid 执行，但数据库行级权限仍是「只能修改本人创建的数据」。所以真实多账号场景下，主办者 A 审核/补签由参与者 B 创建的报名记录、或给别人的记录写回签到状态，可能被数据库 RLS 拒绝。正式上线前应采用「自定义安全规则」或不受 RLS 限制的服务端管理员运行环境；当前体验版验收只用同一测试用户完成全链路。

## 五、部署与运行步骤

### 0. 前置条件

- 安装 HBuilderX 5.24+ 与微信开发者工具（下文用 `<HBuilderX>`、`<DevTools>` 代表各自的安装目录）。
- 微信公众平台已有小程序 AppID（当前 `manifest.json` 与产物 `project.config.json` 中为 `wx3b53eed88b9f4d3a`）。

### 1. 填写 AppID

打开 `manifest.json` → `mp-weixin.appid`（HBuilderX 可视化界面：manifest.json → 微信小程序配置 → 微信小程序 AppID）。

### 2. 开通云开发并拿到环境 ID

1. 微信开发者工具打开本项目（见第 4 步）后，点工具栏「云开发」按钮。
2. 开通云开发并创建环境（如 `huiwu-prod`）。
3. 在云开发控制台 → 设置 → 环境设置中复制 **环境 ID**。
4. 打开 `common/config.js`，把 `CLOUD_ENV` 填成该环境 ID（留空则使用账号默认环境）。

### 3. 部署云函数 `huiwu-api` 与集合

1. 确认 `common/config.js` 中 `CLOUD_ENV`、`CLOUD_FUNCTION` 与云环境、`cloudfunctions/huiwu-api` 一致。当前分别是 `enormous-whitefish-d2cw58cfd0f46` 和 `huiwu-api`。
2. 部署 `cloudfunctions/huiwu-api`，不要部署旧的 `cloudfunctions/api` 来替代它。HBuilderX 每次重新编译会清掉产物目录里的 `cloudfunctions`，构建后需把源码复制到 `unpackage/dist/build/mp-weixin/cloudfunctions/huiwu-api`（`index.js` 与 `package.json` 两个文件）再部署。
3. 在云开发控制台手动创建七个集合：`conferences`、`agenda`、`signups`、`checkins`、`materials`、`users`、`checkin_sessions`，权限均为「读取全部数据，修改本人数据」。
4. 部署后必须回读验证：从云端下载的 `index.js` 与源码哈希一致，并在小程序运行时调用云函数得到业务响应 `{ ok: true, data: … }`，而不是 `{ hello: 'world' }`。控制台显示「已部署」或命令行退出成功都不足以证明业务已上线。
5. 在云端配置环境变量（v10 起已配置）：
   - `SIGN_CODE_SECRET`：签到码、备用口令与参会证 token 的 HMAC 签名密钥。**当前 `huiwu-api` 已在云开发控制台配置 64 位十六进制随机值**（只存云端，不写入仓库和文档）；未配置的环境会回退到演示占位值 `change-me-in-cloud-env`，只适合本地演示。更换密钥会让已下发的参会证 token 与当前签到码失效（需要时可重新生成签到码）。
   - 管理端口令 `ADMIN_PASSCODE` 已在 v2 中**彻底移除**，云端无需再配置。
6. 云存储无需手动建目录，业务代码上传资料时使用 `materials/` 前缀。真实上传、预览权限和文件大小限制尚未验收。

### 4. 编译并在微信开发者工具运行

**方式 A（直接用已编译产物）**：微信开发者工具 → 导入项目 → 选择本仓库的 `dist` 目录 → 填入 AppID。

**方式 B（用 HBuilderX 打开源码）**：HBuilderX → 导入本仓库根目录 → 运行到小程序模拟器 → 微信开发者工具（构建输出目录设为 `dist`）。

> 产物目录里的 `project.config.json` 中 `cloudfunctionRoot` 是相对路径。若重新编译后模拟器仍显示旧页面，关闭项目窗口后用 `cli.bat open --project <产物目录>` 重新打开，再 `cli.bat auto --project <产物目录> --auto-port 9421` 开启自动化端口。

### 补充：部署进度、实测证据与已知限制

#### 已经完成并核实（v2，2026-12-20）

- **云函数重写并部署**：`cloudfunctions/huiwu-api/index.js` 全量重写（约 1040 行），源码、构建产物副本、云端回读 `conference-mp-tests/v2-remote-final/index.js` 三者 SHA-256 一致（`011B7018…AC45`）。请求级 `initRuntime` + `sdk.createNewInstance` 机制保留，身份只认 `getWXContext().OPENID`。
- **本地业务逻辑回归**：`conference-mp-tests/v2-test.cjs` 用内存版 `wx-server-sdk` 桩件直接加载当前 `index.js`，**33 passed, 0 failed**。覆盖：创建/加入/搜索/角色指定/越权与伪造 openid 拒绝/审核通过、拒绝与重新提交/签到码生成与校验/手动截止/定时到期/跨会议隔离/同一用户多场报名/资料与议程权限/归档恢复/删除级联/退出会议等。该测试替代了云数据库和运行上下文，不是对线上环境的验证。
- **云端真实验收（同一测试微信号，经 miniprogram-automator 在模拟器运行时调云函数）**：
  - 创建两场会议「云端验收会议A / B」，分别得到会议号 `159824`、`004952`，`listMine` 两场均为主办者。
  - A 开启审核后：报名返回 `pending`，`passInfo` 为 null，首页统计 `{total:0, checked:0, pending:1}`；审核通过变 `signed`，`passInfo` 返回参会证；重复审核返回 `ALREADY_REVIEWED`。B 未开审核直接 `signed`。
  - 同一 openid 在 A、B 两场各有独立报名记录与编号 `A0001`，状态互不影响。
  - A：`startCode` 15 秒/手动 → 用管理端载荷签到成功 → `getHome` 显示已签到、统计 `{total:1, checked:1, pending:0}` → 重复签到 `ALREADY_CHECKED`。证据 `v2-cloud-flow.json`。
  - B：`startCode` 30 秒/手动 → `stopCode` → 口令签到返回 `CODE_CLOSED`；`startCode` 20 秒/定时截止（下一整分钟）→ 到期前 active，到期后签到 `CODE_EXPIRED`，`getHome/adminData` 会话状态 `expired`。
  - 未生成签到码时签到返回 `CODE_NOT_STARTED`。
- **模拟器界面逐屏核对（CUA 窗口截图，2560×1528）**：我的会议首页、创建会议弹层、管理端未生成签到码状态、生成配置弹层（15 秒 + 定时截止）、生成后的动态码主界面、全屏投屏、投屏刷新后、退出投屏回到主界面、参会证页二维码，全部显示正常。
- **投屏二维码残影 bug 已定位并修复**：
  - 现象：全屏投屏时大码下方多出一条由二维码模块组成的深色横带，像画布旧内容残留。
  - 根因有两层：① 早期用原生 canvas 2D 绘制，模拟器里画布图层会残留旧内容；② 改为 view 渲染后，uni-app 编译产物中动态绑定 `:px="440"` 与 kebab-case 属性 `canvas-id` 错位，组件把尺寸读成了字符串默认值，色块坐标全为 `undefined`。改用静态属性 `px="440"` / `px="500"` 并在组件里把 `px` 转为数字后解决。
  - 现状：`qr-code.vue` 纯 view 色块渲染，管理卡片与投屏层各自持有自己的二维码组件、投屏时主卡片卸载；不再使用 canvas、图片导出或组件事件。
  - 验证：`v2-verify-qr-render.cjs` 从渲染后的 WXML 反推色块矩阵与 `encodeQR(payload)` 逐模块比对，刷新前后两次均 `mismatch: 0`（543/543、557/557 个深色模块），payload 与备用口令随 15 秒槽变化；`v2-fixed-check5.py` 对两张不同刷新周期的投屏截图做像素核对：白卡 319×319px，模块区 260×260px，四边留白 29–30px，模块下方无任何深色残留（仅白卡自身圆角像素）。
  - 证据：`v2-fixed-board-1.png`、`v2-fixed-board-2.png`、`v2-fixed-after-hide.png`、`v2-fixed-pass.png`（修复后）；`v2-cua-board-a.png`、`v2-ui-26-board.png`（修复前对照）。

### v3 体验修复（2026-12-20 深夜）

- **非全屏签到码扫不出来 → 加大 + 提高对比度 + 点按放大**
  - 诊断：模拟器截图里卡片二维码的色块矩阵与 `encodeQR(payload)` 逐模块一致（module-center mismatch 0），用微信自家的 `wechat_qrcode` 引擎能解出正确载荷；问题出在 440rpx（约 228px）对摄像头取景偏小、深蓝 `#12284C` 对比度不足。全屏投屏 500rpx 之所以没问题，是因为码更大。
  - 改动：管理卡片里的码 `px="440"` → `px="520"`，投屏层仍为 500，颜色统一改为纯黑 `#000000`；卡片下方加「点二维码可放大」提示，点击二维码弹出 **640rpx 放大层**（`zoomMode`，倒计时/口令仍走同一份 `payload`，会话截止时自动关闭），点空白处返回，不必进全屏投屏。参会证二维码 `300` → `320` 也改纯黑。
  - 验证：模拟器截图 `v3-final-card.png`（520rpx，270px）、`v3-final-zoom.png`（640rpx，332px）、`v3-final-board.png`（500rpx）均被 `wechat_qrcode` 解出同一正确载荷；放大层与投屏层也被 OpenCV `QRCodeDetector` 原图直出解出。点按放大/点遮罩关闭、放大时进入投屏、退出投屏 `zoomMode/boardMode/keepOn` 状态均核对通过（`v3-final2.cjs`）。真机摄像头识别仍未实测。
- **滑屏问题 → 把用 CSS overflow 模拟滚动的地方全部换成原生 `scroll-view`**
  - 根因：微信小程序里普通 `view` 的 `overflow-y:auto` / `overflow-x:auto` 不可靠（WebView 不产生惯性滚动），页面本身的纵向滚动在模拟器里是正常的（`wx.pageScrollTo` 与手指拖拽都能滚，实测 scrollTop 261）；真正滑不动的是管理端顶部标签栏（「成员」「会议设置」被裁掉）和底部弹层（创建会议、加入会议、生成签到码、添加议程、添加资料，按钮和「取消」在屏幕外）。
  - 改动：管理端标签栏 `<view class="tabs">` → `<scroll-view scroll-x>`；全局弹层改为外层 `.sheet`（圆角+`overflow:hidden`）+ 内层 `<scroll-view scroll-y class="sheet-scroll">`，去掉 `.sheet` 的 `overflow-y:auto` 与 `.join-hits` 的 CSS 滚动；首页两个 tabBar 页面弹层在末尾加 `.sheet-end` 占位块（164rpx+安全区）避免「取消/关闭」被原生 tabBar 盖住。共 6 个弹层（首页 2 + 管理端 4）全部改完。
  - 验证：管理端标签栏在模拟器里真实鼠标拖动后从「签到码与大屏…成员」滚到「报名与签到…会议设置」；创建会议弹层 `scroll-view` scrollHeight 772 / 视口 577，滚到底后「创建并进入会议」按钮 top 486、「取消」top 533，都在 tabBar 之上，点「取消」后 `createShow=false`；管理端生成签到码（含定时截止字段，scrollHeight 449）、添加议程（624）、添加资料（464）三个弹层内容未超过视口（647），本来就不会产生滚动，只验证了各自点「取消」均正常关闭；切换会议弹层未单独截图。模拟器触屏手势（CUA drag/滚轮）与 automator `scrollTo` 的差异见「尚未验证」。
- **删除会议入口**：原先只在管理端「会议设置」最底部（需要先滑到标签栏最右再滚到页面底），首页列表没有入口，用户找不到。现在「我的会议」列表中，自己主办的每张会议卡片都有红色「删除」按钮（已归档卡片也有），点按后**两次确认**（「删除会议」说明级联删除范围 → 「再次确认」不可恢复），调用主办者专属 `deleteConf`，成功后清掉本地当前会议 id 并刷新列表。
  - 验证：用云 API 新建临时会议「删除功能验收-临时会议」（会议号 407635），在模拟器里真实点击首页「删除」按钮并 mock 两次确认弹窗（记录到两次文案：`删除会议` / `再次确认`），列表从 2 场变回只剩原有「1145」；随后云端 `listMine` 只剩 1145、`searchConf 删除功能验收` 返回空、`adminData` 该会议返回 `NOT_FOUND`，原有会议 1145 的签到码会话仍 active 未受影响。证据 `v3-del-list.png`、`v3-del-after2.png`、`v3-del-after-report.json`。本地逻辑回归 `v2-test.cjs` 重跑 **33 passed, 0 failed**。
- **模拟器缓存坑**：用 HBuilderX CLI 重新编译产物后，已打开的开发者工具窗口会继续跑旧代码（`vm.$options.methods` 里没有新方法）；`cli close` 重开仍不够，需要 `cli.bat cache --clean compile --project <产物目录>` 清编译缓存再 `auto` 连接，新代码才生效。后续验收如发现页面行为与产物源码不一致，先清编译缓存。

### v4 去「单字图标」（2026-12-21 凌晨）

- **问题**：首页快捷入口用「单字方块」（程 / 料 / 签 / 证）当图标，管理端入口用「主 / 管」字块，各页空状态用圆圈单字，签到页顶部用「扫 / 审 / 时 / 签」字，整体像 AI 模板拼出来的。
- **改动（只动样式与模板，不动任何业务逻辑）**：
  - 首页四个快捷入口：删掉 `.quick-icon` 单字方块，改为**整块淡色底 + 彩色标题**的色块卡片（会议议程=淡蓝底深蓝字、会议资料=淡金底棕金字、现场签到=淡绿底深绿字、我的参会证=淡紫底靛蓝字），副标题同色系降透明度；每块仍有明确的点击区域（`@tap` 不变）。
  - 首页「会务管理端（主办者/管理员）」：删掉「主 / 管」方块，标题改为深蓝加粗的 `.admin-title`；顶部主视觉里「日 / 地」两个小字方块一并删掉，日期和地点直接显示；参会人圆形头像保留（那是真实姓名首字，不是图标）。
  - 首页品牌「会」金块删除，只留「智会 · 会务通」文字；「创建会议 / 加入会议」两个卡片里的「＋」「#」小方块删掉，标题改为深蓝加粗，右侧各放一个 → 箭头。
  - 全站空状态（首页、议程、资料、参会证、报名、签到、管理端）去掉 `.empty-icon` 圆圈单字（管 / 码 / 止 / 程 / 料 / 证 / 签 / 会 / … / !），改为标题上方一条短横线（`App.vue` 里 `.empty::before`），标题略加粗；各页里的 `<view class="empty-icon">…</view>` 已全部删除。
  - 签到页顶部不再显示「扫 / 审 / 时 / 签」单字：只有「已签到」时显示一个纯 CSS 对勾 `.hero-mark`，其余状态由标题和说明文字表达（`stateIcon` 只对已签到返回 `✓`）。
  - 签到页扫码框里的「扫」字换成纯 CSS 的扫码图形 `.scan-code`（三条深蓝短线 + 一条金色扫描线），外圈四角取景框保留。
  - 报名成功页的对勾 / 等待图形改为纯 CSS 绘制（`.success-mark` + `.tick`，等待审核时是淡金色圆底、不显示对勾）。
- **未改**：底部 tabBar 的四个 PNG 图标本来就是图形；资料列表的 `.mat-icon`（PDF / DOC / PPT 等扩展名）是文件类型标签，保留；管理端报名列表里的小圆头像（真实姓名首字）保留。
- **验证**：HBuilderX CLI 重新构建 `EXITCODE=0`；`cli.bat cache --clean compile` 清缓存后 `auto` 连接模拟器，逐页截图：`v4-home.png`（首页色块快捷入口、管理端入口无字块）、`v4-index.png`（品牌与创建/加入卡片）、`v4-checkin.png`（已签到对勾）、`v4-checkin-scan2.png`（等待签到状态下的 CSS 扫码图形，仅在模拟器内存里临时把当前报名显示为待签到，未改云端数据）、`v4-admin.png`、`v4-agenda.png`、`v4-material.png`、`v4-pass.png`、`v4-signup.png`。源码与产物里已搜不到 `empty-icon / quick-icon / op-icon / avatar-admin / brand-mark / scan-glyph / hero-icon` 旧类名。云函数未改，产物里的云函数副本哈希仍与源码一致。

### v5 浅蓝试验（2026-12-21 凌晨，只动两处主页）

- **范围**：只把「我的会议」（`pages/index/index.vue`，小程序第一屏）和「会议首页」（`pages/home/home.vue`，进入某场会议后的首页）顶部的主视觉大卡片从深蓝渐变 + 白字改成**淡天蓝渐变 + 深蓝字**；其余页面（议程、资料、签到、参会证、报名、管理端）以及按钮、tabBar 选中色、角色标签等一律保持原样，方便对比取舍。
- **色值**：大卡片 `linear-gradient(150deg, #CBE2FF 0%, #DCEDFF 52%, #EEF7FF 100%)`，描边 `#B9D7FA`，主标题 `#102B4E`，正文 `#14365F`，小标签 / eyebrow `#2F6DB5`；原来深色卡片上的金色点缀改为同色系的中蓝（`#2F6DB5`）或半透明深蓝分隔线；装饰圆圈从低透明度白色改为半透明白 + 淡蓝。两页的页面级导航栏同步为 `navigationBarBackgroundColor: #CBE2FF`、`navigationBarTextStyle: black`（只写在 `pages.json` 的这两个页面里，全局仍是深蓝导航栏）。
- **回退**：改动集中在 `index.vue` / `home.vue` 的 `.hero*` 样式块与 `pages.json` 两处页面配置；想恢复深蓝，把这几行换回 `linear-gradient(150deg, #1B3A6B 0%, #234C8A 55%, #2E62AA 100%)` + 白字、删掉页面级导航栏两项即可。
- **验证**：重建 `EXITCODE=0`，清缓存后模拟器截图 `v5-index-light.png` / `v5-home-light.png`（automator，小图）与 `v5-cua-index-light2.png` / `v5-cua-home-light2.png`（CUA 窗口截图，导航栏与大卡片均为浅蓝、文字深蓝清晰可读）；模拟器回到「我的会议」页。

#### v5b 浅蓝加深一档（2026-12-21 01:40 前后）

- **色值**：同样只改 `index.vue` / `home.vue` 的 `.hero*` 与 `pages.json` 两处页面级导航栏。大卡片 `linear-gradient(150deg, #AECFF8 0%, #C5E0FC 52%, #E1F0FF 100%)`，描边 `#96BFEF`，阴影 `rgba(56,120,205,0.20)`；主标题 `#0C2342`，正文/统计数字 `#123258`，说明文字用同色降透明度，eyebrow 与首页品牌名小标签 `#2560A8`；装饰圆圈第二层 `rgba(90,150,230,0.18)`；导航栏 `#AECFF8` + 黑字。
- **验证**：重建 `EXITCODE=0`，清缓存后截图 `v5b-cua-index-blue.png`、`v5b-cua-home-blue.png`（CUA 窗口截图）与 `v5b-blue-index.png`、`v5b-blue-home.png`（automator）；云函数未改，产物副本哈希与源码一致。

#### v5c 青色试验（2026-12-21 01:41 前后，已被 v6 定稿取代）

- **色值**：同一组位置换成青绿渐变。大卡片 `linear-gradient(150deg, #9AE3DA 0%, #B4EEE6 52%, #D6F8F2 100%)`，描边 `#7ED2C6`，阴影 `rgba(32,140,130,0.20)`；主标题 `#0B3B3C`，正文/统计数字 `#0F4A4A`，eyebrow 与首页品牌名小标签 `#11786E`，分隔线 `rgba(15,90,86,0.16~0.18)`；装饰圆圈第二层 `rgba(60,170,160,0.18)`；导航栏 `#9AE3DA` + 黑字。`我的会议`页右上角「管理端」小胶囊与首页的深蓝头像、金色/淡紫/淡绿等快捷入口未动（仍属旧色系）。
- **验证**：重建 `EXITCODE=0`，清缓存后截图 `v5c-cua-index-cyan.png`、`v5c-cua-home-cyan.png`（CUA 窗口截图）与 `v5c-cyan-index.png`、`v5c-cyan-home.png`（automator）；模拟器停在会议首页。云函数未改，不用重新部署。
- **对比图**：`conference-mp-tests/v5-compare-blue-vs-cyan.png`（左列 v5b 蓝、右列 v5c 青；上排我的会议、下排会议首页），由 `v5-compare-sheet.py` 从四张 CUA 截图裁出手机屏等比放大拼接，截图脚本 `v5b-shots.cjs <前缀>`。
- **回退**：要回到 v5b 蓝，把这两页的色值换回上一小节；要回到 v5 最初的淡蓝，见上一小节。当前产物是青色版，选定后重新上传即可生效。

### v6 全站统一「浅蓝加深」定稿（2026-12-21 02:15 前后，当前源码与产物状态）

- **用户决定**：v5b「浅蓝加深」胜出，推广到全部页面；可以有蓝色，但不再保留旧深海军蓝（`#1B3A6B / #12284C / #2A569A / #2E62AA / #2B5BA3`）的实心按钮、深蓝页头与深蓝底白字大块。随后追加「蓝色字体太多，减少一部分换成黑色或深蓝」——只收一部分亮蓝字，保留少量蓝色强调。
- **设计变量（`App.vue` 的 `page`）**：旧的 `--navy / --navy-deep / --navy-soft` 全部退役，改为 `--blue: #2A72CE`（主蓝：主按钮、选中胶囊、时间轴圆点）、`--blue-deep: #2368C4`（按下态）、`--blue-ink: #16457F`（深蓝文字：次按钮 / 标签 / 淡底图标字）、`--blue-link: #2A72CE`（少量链接）、`--blue-soft: #E3F0FF`、`--blue-mid: #D6E9FF`、`--blue-line: #96BFEF`、`--hero-from: #AECFF8`、`--hero-via: #C5E0FC`、`--hero-to: #E1F0FF`；页面底色 `--bg: #F1F6FD`。全局 `.btn-primary` 由深蓝底改为 `#2A72CE` 白字（白字对比度 4.78），`.btn-plain` / `.tag` 改淡蓝底 + `#16457F` 深蓝字，`.btn-ghost` 白底中蓝描边。
- **`pages.json`**：全局导航栏改为浅蓝 `#AECFF8` + 黑字（删除两页单独的页面级覆盖），`tabBar.selectedColor` 改为 `#2A72CE`，全局背景色 `#F1F6FD`。四个底部选中图标 `static/tab-*-on.png` 的深蓝像素重着色为 `#2A72CE`（未选中图标仍是灰蓝）。
- **各页改动**：
  - `pages/index/index.vue`（我的会议）：主视觉回到 v5b 渐变；`.op-title`、`.conf-no-num`、`.op-join .op-arrow` 等文字改近黑/深蓝或中蓝，`.mini-btn.primary`「进入 →」改中亮蓝底白字，`.group-title .bar` 改中蓝。
  - `pages/home/home.vue`（会议首页）：主视觉回到 v5b 渐变；头像渐变改 `#6FAEF0 → #2A72CE`；管理端入口、`qi-blue`、`more` 链接、时间轴圆点改新蓝系；`.admin-title` 改近黑。
  - `pages/agenda/agenda.vue`（议程）：页头改浅蓝渐变 + 深蓝字，日期胶囊改半透明白底中蓝字；选中的日期 tab 改中亮蓝底白字；时间轴圆点、讲者名、资料链接改新蓝系（讲者名近黑）。
  - `pages/material/material.vue`（资料）：页头改浅蓝渐变 + 深蓝字；选中的筛选胶囊改中亮蓝底白字；蓝色文件类型标签改淡蓝底 + 深蓝字。
  - `pages/checkin/checkin.vue`（签到）：等待签到的默认头改浅蓝渐变 + 深蓝字（对勾改中蓝），扫码框角标/线条改中蓝；**已签到绿头、未开始灰头是状态色，原样保留**。
  - `pages/pass/pass.vue`（参会证）：正面改浅蓝渐变 + 深蓝字，原金色小字/编号改深蓝 `#123258`，已签到状态胶囊改浅绿底深绿字；二维码仍白底纯黑。
  - `pages/signup/signup.vue`（报名）：页头改浅蓝渐变 + 深蓝字；参会编号改深蓝；成功对勾绿色、金色按钮保留。
  - `pages/admin/admin.vue`（会务管理）：控制台页头改浅蓝渐变 + 深蓝字，角色胶囊/复制会议号/切换会议改白底或淡金底深色字，标签页未选中改半透明白底中蓝字、选中改 `#2A72CE` 底白字；计时数字、大屏统计数字、会议号改深蓝；大屏倒计时进度条改浅蓝→中蓝；审核按钮等 `.mini-btn.primary` 改中亮蓝底白字；全屏投屏层改浅蓝渐变 + 深蓝字（二维码仍白底黑码）。
- **保留未动**：全部业务逻辑、模板结构、云函数 `huiwu-api`（未部署，不用重新部署）；金色按钮（`btn-gold`：口令签到提交、查看参会证等）、绿色成功态/已签到、红色删除、淡金/淡绿/淡紫快捷入口等状态色与多色卡片。
- **验证**：重建 `EXITCODE=0`，清编译缓存后 `cli.bat auto --auto-port 9421`，`v6-shots.cjs` 截主页两屏 + 议程/资料/签到/管理端/参会证/报名共 10 张；`v6-states.cjs` 只改模拟器内存/本地状态补截 12 个状态：创建/加入弹层、管理端议程/资料/成员/设置四个 tab、全屏投屏层、签到等待状态头 + 扫码框、报名表单；`v6-sheet.py` 拼出 `v6-overview.png`。截图里不再出现旧深蓝实心按钮或深蓝页头。源码与产物里已搜不到 `--navy` 变量与旧深蓝色值。

### v7 按「六步流程」做小步改版（2026-12-21 02:55 前后，当前源码与产物状态）

依据用户提供的《同样用 AI 做页面，为什么你的像作业，别人的像产品？》六步建议，在 v6 上只做不改筋骨的收拢：不改页面结构、模板逻辑与云函数，重点是把已经在 App.vue 集中的设计变量补齐，并修正层级、留白、主操作一致性与两处反馈。

- **第 1 步 全局规则**：`App.vue` 新增 `--radius-sm: 16rpx`、`--radius-lg: 32rpx`、`--space-1…4: 8/16/24/32rpx`；`.card-title` 30rpx/600 → 32rpx/700；`.card` 内边距 30 → 32rpx；`.btn` 圆角 18 → 22rpx、`.btn-sm` 14 → 16rpx；`.field-input / .field-textarea / .field-picker` 字号 30 → 28rpx、内边距 26 → 24rpx、圆角走 `--radius-sm`。规范预览页见 `tests/v7-tokens-preview.html`（仅核对用，不进小程序包）。
- **第 2 步 页面结构与留白**：`index.vue` 主视觉 padding 34/34/38 → 28rpx、`.hero-top` 下边距 30 → 20rpx、标题 40 → 36rpx、副题 25 → 24rpx、圆环透明度 0.34/0.18 → 0.24/0.12，`.group-title` 18/14 → 16/12rpx、`.conf-card` 26/28 → 28rpx；`home.vue` 主视觉 padding 34 → 28rpx、眉题下边距 12 → 8rpx、meta 上边距 22 → 16rpx、统计区 30/26 → 24/20rpx、会议号 22 → 16rpx、标题 40 → 36rpx，`.quick-item` padding 28/26 → 28rpx、`.quick-name` 32 → 30rpx、`.quick-desc` 23 → 22rpx、`.more` 链接改深蓝 `--blue-ink`；`agenda / material / checkin / pass / signup / admin` 页头统一圆角 `--radius-lg` 并改用 32rpx 内边距，卡片间距 22 → 24rpx。
- **第 3 步 功能反馈（逻辑不动）**：`checkin.vue` 口令提交按钮 busy 时显示「提交中…」并加 `btn-disabled`；占位文案改「输入 6 位数字口令」，避免 6 位口令提示被输入框截断。`signup.vue` 成功页主按钮由 `btn-gold` 改 `btn-primary`（中亮蓝）。其余主流程经走查：`api()` 永远 resolve、`loading` 不会卡死；报名表单未填完按钮置灰且点击有 toast、提交中显示「提交中…」、失败保留已填内容；加入会议搜索有「正在搜索…」与无结果文案；参会证刷新有 toast；首页加载失败显示错误与前往入口。
- **第 4/5 步 验收**：重建 `EXITCODE=0`，云函数产物哈希与源码一致（云函数未改）；清缓存后 `cli.bat auto --auto-port 9421`；`v7-shots.cjs` 截八页与报名/管理端名单共 10 张；`v7-states.cjs` 补截弹层 / 各管理 tab / 投屏 / 等待签到 / 报名表单；`v7-content.cjs` 在模拟器运行时内存注入 39 字会议名、长地点、135 字简介、5 个议程环节、3 份不同格式资料做真实内容压测（未写云端），长标题自动换行、角色标签与按钮未被挤走；`v7-check.cjs` 验证口令提交中、真实搜索命中与无结果、报名禁用/可提交/提交中文案、管理端添加议程弹层（只打开不保存）。`v7-sheet.py` 生成 `v7-overview.png`（v6 原版与 v7 改后四屏并排）与 `v7-content-overview.png`（长内容实拍）。
- **第 6 步 收尾**：未引入外部插画或图片资产（小程序包体与风格协调成本高，本轮跳过）；发布副本 `huiwu-mp` 的截图经 `v7-publish-shots.py` 遮挡管理端 / 投屏 / 参会证二维码与名单手机号后再提交；本地 `tests` 原图保持不动。本地回归 33 passed, 0 failed。
### v8 跨账号修复与建议落地（2026-12-21 18:40 前后，当前源码、产物与云端状态）

- **触发器**：用户在体验版用另一微信号加入会议后，首页提示「你还不是这场会议的成员」。云函数回读哈希与本地一致，确认不是旧部署。
- **根因**：模拟器账号与云端测试账号同属一个测试 openid，跨账号路径从未真实验证。该环境集合权限为「读取全部数据，修改本人数据[READONLY]」，CBF 云函数以请求用户身份访问数据库：旧 `joinConf` 往主办者创建的 `conferences.members` push 并写回，更新 0 行仍返回成功 → 前端跳首页，但 `getMember` 找不到该成员。
- **方案**：不改集合权限，改为「谁操作写谁的文档、读取时合并」。`users` 集合新增 `kind=membership/review/checkin` 事件；`agenda/materials` 增加 `revision/deletion` 标记；`checkin_sessions` 以最大 round 为准并允许 `kind=closed` 关闭记录；`joinConf` 写入后回读校验，失败返回 `JOIN_FAILED`；`saveAgenda/deleteAgenda/deleteMaterial/reviewSignup/staffCheckin/staffManualCheckin/stopCode` 均改为事件式。报名编号加实例内互斥锁。
- **建议落地**：`--ink-3` 调深为 `#64748B`；管理端 6 个标签两行三列；首页 hero 去会议号、简介卡去重复时间地点；普通参与者隐藏首页「管理端」入口；首页/管理端转发卡片带 `joinNo&joinName`，我的会议 `onLoad` 自动弹出加入；会议列表和管理端标签加待审核角标。
- **验证**：`v2-test.cjs` 33 passed, 0 failed；`rls-sim.cjs` 20 passed, 0 failed（模拟只能改本人文档）；重建 `EXITCODE=0`；云函数部署回读 SHA-256 `43FF3042B310E4BD44EDB0F05D49439B9D4A18069FF094C50E97610390C41C31` 与本地一致；模拟器云调用 `listMine/getHome/adminData/searchConf/joinConf/memberList` 正常；`v8-shots/v8-states/v8-check.cjs` 截取八页、弹层、全屏投屏、等待签到、待审核角标、分享进入弹层。**仍待做**：两个真实微信号在体验版完成跨账号端到端实测。

### v9 代码审查修复（2026-12-21 21:35 前后，当前源码、产物与云端状态）

- **审查方式**：只读检查 v8 源码 + 在本地 `RLS_SIM=1` 桩件上对云函数做行为探测（`.tmp/hw-opt-probe*.cjs`，临时脚本未入库），复现出：连续 `setMemberRole` 会把先前管理员降级；编辑议程改 `kind` 不生效；同用户并发 `signup` 产生两条报名；并发 `checkin`/`reviewSignup` 各写两条事件；非成员 `codeStatus` 可拿实时口令与二维码载荷；退出后 `passInfo/mySignup` 仍返回数据。
- **云函数修复**：`setMemberRole` 改基于原始 `conferences.members` 并写 `updatedAt`（`mergeMembers` 兼容无时间戳的旧 admin）；议程修订/删除改用 `event` 字段，`kind` 留给业务类型，`loadAgenda` 兼容 v8 旧 `kind:'revision'`；`signup` 锁内复查；新增 `acquireKeyLock/releaseKeyLock` 按 `signupId` 串行化 `checkin/staffCheckin/staffManualCheckin/reviewSignup`；`codeStatus/mySignup/passInfo` 改 `requireMember`，`codeStatus` 对普通成员不下发口令/载荷。
- **前端修复**：`admin.vue` 去掉 `pendingBadge` 与 `refresh()` 里的 `listMine`，角标直接用 `pendingCount`；`startTimer` 只在 `tab==='board'` 轮询（active 3s / 非 active 15s），`watch.tab` 切回 `board/signups` 立即刷新；`index.vue` `hasManaged` 改为 `list.some(role 为 owner/admin)`；`signup.vue` 收到 `ALREADY` 调 `mySignup` 回填编号；`checkin.vue` 新增 `manualReady` 让按钮 6 位才可用。
- **验证**：`v2-test.cjs` **39 passed, 0 failed**（33 项旧回归 + 6 项 v9 新用例）；`rls-sim.cjs` 20 passed, 0 failed；重建 `EXITCODE=0`；`huiwu-mp/dist` 与 `conference-mp/unpackage/dist/build/mp-weixin` 逐文件哈希一致（排除 `project.private.config.json`）；云函数部署后回读 `conference-mp-tests/remote-check-v9/huiwu-api/index.js` SHA-256 `7CBA19D57ABE5230DC8EED6A1FBBFBBDE7A4BFA2CA43FB417D899776B9FC52E9`，与本地源码/产物一致。模拟器运行时核对（`conference-mp-tests/v9-check.cjs`、`v9-check2.cjs`，仅改内存）：`pendingBadge` 已无、注入 1 条待审后标签显示 `1`、`tab=conf` 7 秒内 0 次 `adminData`、`tab=board` 7.5 秒内 2 次、口令 3 位按钮带 `btn-disabled` / 6 位不带。
- **仍属限制**：互斥只在单个云函数实例内生效，多实例并发需数据库唯一约束/事务；真实两个微信号体验版端到端实测、云存储上传预览、CSV 实点、真机扫码仍未覆盖。

### v10 左右滑屏 + 云端正式密钥（2026-12-21 23:30 前后，前端产物已更新，待重新上传体验版）

- **左右滑屏**：底部四个标签页（我的会议 / 议程 / 资料 / 签到）的根节点绑定 `@touchstart/@touchend/@touchcancel`。手指向左滑进入右边下一个标签，向右滑回到上一个标签；首尾页不越界。实现写在各自页面内（`onTabTouchStart/onTabTouchEnd/onTabTouchCancel` + 常量 `SWIPE_PREV/SWIPE_NEXT`），松手后调用 `wx.switchTab`；不读 `this.route`（实测 uni-app Vue 3 的页面实例上该属性为空），不拦截 `touchmove`，不需要新依赖或 `pages.json` 改动。签到页的输入框仍可正常聚焦输入。
- **防误触**：|dx| ≥ 60px、|dx| > |dy| × 1.3、按下到抬起 ≤ 800ms 三者同时满足才切换；多指触摸、轻点、竖向滚动、慢速拖动都不切换；首页「创建会议 / 加入会议」弹层打开时不响应滑屏。
- **额外尝试过但已移除的方案**：最初写成 `common/swipe.js` 共享模块 + `mixins`，开发者工具模拟器（uni-app Vue 3 编译）对 mixin 方法的注入不生效（`vm.$options.mixins` 丢失、调用报 `swipeTouchStart is not a function`），改为各页内联后正常；发布副本 `dist/common/` 中不应存在 `swipe.js`。
- **云端 `SIGN_CODE_SECRET`**：通过开发者工具内置的「云开发控制台 → 云函数 → huiwu-api → 版本与配置 → 配置」界面，在「高级配置 → 环境变量」新增 `SIGN_CODE_SECRET` 并保存；值为 64 位十六进制随机数，只保存在云端，未写入仓库、日志或文档。保存后配置页回显该键。运行时通过 `codeStatus` 取回当前会话：`manualCode` 与 `code.sig` 都只能用新密钥复算成功、用源码里的占位值复算失败。
- **验证**：`conference-mp-tests/v10-swipe-check.cjs`（模拟器真实 touch 事件）19 项全部符合预期：左滑 `index→agenda→material→checkin→checkin`，右滑 `checkin→material→agenda→index→index`，首尾不越界，竖向 / 斜向 / 短距离 / 慢速 / 多指 / 弹层打开 / 轻点均不切换，从议程出发左右滑正常；`v2-test.cjs` 39 passed, 0 failed；`rls-sim.cjs` 20 passed, 0 failed；重建 `EXITCODE=0`，`huiwu-mp/dist` 与 `conference-mp/unpackage/dist/build/mp-weixin` 逐文件哈希一致；changed 的 4 个页面源码与发布副本一致。
- **注意**：云函数侧（含新密钥）无需再操作；小程序前端改动需在开发者工具重新上传并设为体验版后才在手机生效。滑屏是松手即切换（无跟手拖拽动画）；真机上的手感与微信手势冲突（如 iOS 边缘返回）仍待两台手机实测。

#### 部署通道实测记录

- **当前成功路径：`cli.bat cloud functions deploy --names huiwu-api --remote-npm-install`**（开发者工具 `2.02.2612182 Nightly`，项目指向 `unpackage/dist/build/mp-weixin`），回读至 `conference-mp-tests/v2-remote-final` 核对哈希。
- **SDK 兼容性（关键，勿回退）**：必须使用 `wx-server-sdk 5.0.1-beta.2`（走网关的 `@cloudbase/node-sdk 4.2.x`），并在每次请求进入 `exports.main` 时用 `context.extendedContext.accessToken` 创建请求级实例：`options.user = { context: { extendedContext: { accessToken } } }`，`cloud = sdk.createNewInstance(options); db = cloud.database()`。模块顶层不调用 `cloud.init`。4.0.3 及以下会走旧接口报 token 错误。
- **环境性质**：该环境为 CloudBase PG 模式（`postgres-a22k4wru` + pgdoc 插件）。
- **独立 CloudBase CLI 未跑通**，实际部署未使用它；`conference-mp-tests/deploy/` 为历史离线副本，非上传来源。
- **测试数据清理**：验收期间由测试 openid 创建的 11 场会议（9 场「前端验收会议」+ 云端验收会议 A/B）已通过主办者 `deleteConf` 全部删除，`listMine` 返回空列表。旧版遗留会议 `89bf02a96b26e65f001061eb6fc68947`（无 ownerOpenid/members 字段）在新接口下不对任何用户可见，属孤儿数据，保留未动。

#### 尚未验证

- **跨真实微信账号的多人权限**：所有云端测试都用同一个测试 openid。主办者指定管理员、管理员审核/补签他人报名等跨账号写操作，受集合「只能修改本人数据」的 RLS 限制，可能失败；需自定义安全规则或管理员运行环境后再做两账号实测。
- **云存储资料全链路**：只验证了外部链接资料的增删查；`wx.cloud.uploadFile`、预览、删除时云存储文件清理未实测。
- **真机扫码与并发**：真机扫大屏码、扫参会证码、多人并发报名（编号 `A+max+1` 非原子）、多人同时签到未实测。
- **正式密钥**：已在 v10 于云开发控制台配置到 `huiwu-api` 的环境变量（64 位十六进制随机值，只存在云端）；本地测试桩件仍使用测试专用值。
- **其他页面**：签到页、议程页、资料页、报名表单页只有代码与构建层验证，未逐屏截图；CSV 导出未在模拟器点击验证。
- **v3 体验修复的真机部分**：卡片二维码已加大到 520rpx / 纯黑 / 可点开放大到 640rpx，模拟器截图中微信自家解码引擎与 OpenCV 均可解出；**真机摄像头对卡片码、放大码的识别效果仍需在手机上确认**。原生 `scroll-view` 弹层与标签栏在模拟器里用真实鼠标拖拽验证通过（创建会议弹层与标签栏），automator 的程序化 `scrollTo` / 触摸事件对部分 `scroll-view` 不生效属工具差异；真机手指滑动体验待确认。

### v13 整页跟手滑屏 + 取消报名（2026-12-22，模拟器已验收；前端待重新上传体验版，云函数已部署）

- **滑屏（替换 v10 松手即切）**：`common/tabSwipe.js` 导出 `createTabSwipe(opts)` 工厂与 `tabSwipeState/tabSwipeShow/tabSwipeHide`；uni-app Vue3 页面 mixins 不生效（v10 已踩坑），故不注册 mixin，四页在 `data()` 增加 `tabSwipe: tabSwipeState()`、`computed`/`methods` 顶部展开 `...tabSwipe.computed/methods`，根节点 `.page.tab-screen` 绑定 `@touchstart/@touchmove/@touchend/@touchcancel`，`onShow` 首行 `tabSwipeShow(this, tabSwipe)`、`onHide/onUnload` 调 `tabSwipeHide(this, tabSwipe)`。相邻页：index(prev '')↔agenda↔material↔checkin(next '')，首页 `locked()` 在 `createShow || joinShow` 时锁手势。横向 scroll-view（议程 `.day-tabs`、资料 `.filter`）加 `@touchstart.stop="tabChildTouch"`。
- **手势与动画参数**：死区 9px 先判方向（|dy|≥|dx| 或未过死区不拦，横主进入拖动，以越过死区处为拖动起点）；raw<0 → 下一页（NEXT），raw>0 → 上一页（PREV），无相邻页时橡皮筋 `x=clamp(raw*0.24, ±0.16*windowWidth)`；拖动期间 `tabSwipe.x` 为原始位移（px）。松手（changedTouches[0]）时：拖过屏宽 20% 或（先停住 ≤50ms 才计入）末速度 EMA >0.35px/ms、方向一致且 |raw|>20px → 锁 `'anim'`，`animateTo(dir*w,170ms,EASE_IN)`，完成后 `state.navDir/navAt` 并 `wx.switchTab({url})`（失败复位）；否则 `springBack` 250ms `EASE_OUT`。新页 `enter` 先 `x=-dir*w`、下一帧开启 230ms `EASE_OUT` 过渡回 0；`enter` 只消费 900ms 内的 nav 令牌。动画开始先设同位移仅开 transition，`$nextTick` 后改目标位移，确保从当前手指位置平滑衔接；`will-change: transform`，结束后清定时器并还原空样式。
- **末速度踩坑（已修）**：真机/automator 的 touchend 坐标常与最后一次 touchmove 相同，原「(松手点-最后move点)/dt」得到 0，轻扫恒失效。修复：松手点未推进时沿用拖动末段 EMA 速度 `d.vx`；停住超过 50ms 视为速度 0；松手点推进了才并入采样。
- **下半屏**：`App.vue` 加 `.tab-screen { min-height: 100vh; }`，四页根节点类加 `tab-screen`。实测空态根节点高度 671.33≥671。
- **取消报名后端**：`cloudfunctions/huiwu-api/index.js` 新增 `mergeCancels` 与 `handlers.cancelSignup`。`loadSignups` 合并顺序 `mergeReviews → mergeCheckins → mergeCancels`（只把 pending/signed 变 `cancelled` 并附 `cancelledAt`）；`cancelSignup(event,openid)` 经 `requireMember` 校验登录/成员/会议后找本人唯一有效报名（不看前端 signupId/openid），有则 `acquireKeyLock('signup:'+id)` 复查状态，追加 `addEvent(openid,'cancel',{signupId,confId,name,no})`，重新 `loadSignups` 回读确认 `cancelled` 才返回 ok；checked → `ALREADY_CHECKED`，无有效记录 → `NOT_FOUND`，未落库 → `CANCEL_FAILED`。`reviewSignup/checkin/staffCheckin/staffManualCheckin` 的锁 key 统一为 `'signup:'+id`，并在锁内复查确认状态（已取消不得再审核/签到/补签/核验；pending 不得补签）。`deleteConf` 清理事件时包含 `kind='cancel'`。这是软取消：`STATUS` 保留历史记录；所有业务读入口经 `DEAD_STATUS` 排除，编号取历史最大+1不复用，重报为新记录。
- **取消入口 UI**：`pages/index/index.vue` 的 `joined` 卡片右下状态徽标旁，`v-if="c.mySignup && c.mySignup.status !== 'checked'"` 显示 `.mini-btn.danger.joined-cancel`「取消报名 / 取消中…」；`@tap.stop` 调 `cancelSignup(c)`，`cancellingId` 防重；`confirmModal('取消报名', 文案)` 后才调 `api('cancelSignup',{confId:c._id})`；成功 `okToast('已取消报名')` 并 `load()`；失败 toast 并刷新。卡片自身 `@tap="enter(c)"` 仍可进入会议。
- **验证**：`huiwu-mp/tests/v2-test.cjs` 44 passed / 0 failed（新增 5 个 v13 用例，其中含伪造 signupId/openid/confId 均不影响他人、checked 取消被拒且其旧参会证/补签被拒、并发取消/签到竞态）；`rls-sim.cjs` 25 passed 0 failed（新增本人取消和重报在 RLS 模拟下成功且不影响他人）；`conference-mp-tests` 同步。HBuilderX CLI 构建 `EXITCODE=0`、`dist` 53 个文件与构建产物哈希一致；`dist/common/tabSwipe.js` 压缩产物确认为新末速度逻辑；四个页面源码与发布仓库同步。模拟器（iPhone12 视口 390×671）`v13-swipe-check.cjs` 25/25，`v13-cloud-flow.cjs` 真实云端 14/14（临时会议报名→取消→重报→再取消→`deleteConf`清理），`v13-ui-check.cjs` 内存假云端 15/15。云函数部署成功命令：`cli.bat cloud functions deploy --project <dist> --env enormous-whitefish-d2cw58cfd0f46 --names huiwu-api --remote-npm-install`（无 `--remote-npm-install` 会报 `ResourceNotFound.Namespace`）；下载回读 `conference-mp-tests/remote-check-v13/index.js` SHA-256 `381C722574F77C4511DF6699D0822CC32FFD35D29FC512BE40F1C3D1D2D4536E` 与本地一致。
- **未验证/已知限制**：前端需在开发者工具重新上传并设为体验版；真机手感与原生滚动冲突、两个真实微信号互测、多实例并发（进程内锁不跨实例）仍未验证。取消为软取消，主办者管理端仍保留「已取消」历史记录。

### 5. 初始化示例数据

1. 打开小程序进入「我的会议」，点「创建会议」填写名称/日期/地点即可创建自己的会议并自动进入管理端；或凭已有会议号加入别人的会议。
2. 管理端「议程」页可点「生成示例议程」，为当前会议生成 8 个示例议程（已有议程则跳过）。
3. 进入某场会议后，首页显示报名状态、到会率与日程速览；顶部可返回「我的会议」切换。

### 6. 命令行重新编译（可选）

HBuilderX 内置的 uni-app 编译器可直接命令行调用（在 PowerShell 中）：

```powershell
$hb = '<HBuilderX 安装目录>'   # 例：D:\HBuilderX
$nm = "$hb\plugins\uniapp-cli-vite\node_modules"
$root = '<本仓库目录>'          # 例：D:\code\huiwu-mp
$env:ESBUILD_BINARY_PATH = "$nm\@esbuild\win32-x64\esbuild.exe"
$env:HX_APP_ROOT = $hb
$env:UNI_PLATFORM = 'mp-weixin'
$env:UNI_INPUT_DIR = $root
$env:UNI_OUTPUT_DIR = "$root\unpackage\dist\build\mp-weixin"
$env:NODE_ENV = 'production'
& "$hb\plugins\node\node.exe" "$nm\@dcloudio\vite-plugin-uni\bin\uni.js" build --platform mp-weixin
```

> 注意：本机在受限沙箱里 Node 子进程（esbuild 服务）会报 `spawn EPERM`，需要在非受限的终端里运行；或者直接用 HBuilderX 界面运行。`conference-mp-tests/build-huiwu.cmd` 封装了同样的命令并把退出码写到 `build-huiwu.exit`。构建后记得把云函数文件同步回产物目录。

### 7. 上传发布

在开发者工具点「上传」→ 填版本号 → 微信公众平台「版本管理」→ 提交审核 → 审核通过后发布。发布正式版后，评委扫码即可打开（小程序需已完成备案；若走体验版，需把评委微信号加入「体验成员」）。

## 六、演示脚本（建议 5 分钟内）

1. **创建会议**：打开小程序 →「创建会议」→ 填名称/日期/地点 → 自动进入管理端，顶部显示主办者标签与 6 位会议号。
2. **配置与审核**：管理端「会议设置」打开报名审核；「成员」页可把另一位成员设为管理员；「议程」页一键生成示例议程。
3. **参会者报名**：返回「我的会议」→ 进入会议 → 首页点「立即报名参会」→ 填姓名、单位、手机号 → 显示「报名审核中」→ 主办者在「报名与签到」页通过 → 参会者看到已通过并查看参会证（编号 A0001 + 核验二维码）。
4. **生成签到码**：管理端「签到码与大屏」→ 点「生成签到码」→ 选刷新间隔（如 15 秒）与截止方式（手动或定时）→ 生成后显示动态二维码、倒计时与备用口令；点「全屏展示」投屏，二维码按间隔自动刷新且画面无残影。
5. **现场签到**：参会者进「签到」页 → 扫码或输入 6 位口令 → 签到成功；管理端实时人数、到会率更新；工作人员也可在「报名与签到」页扫参会证或手动补签。
6. **截止**：点「截止签到」或等到定时截止 → 投屏退出、参会者端显示已截止、旧码与口令全部失效。
7. **多会议**：返回「我的会议」再创建或加入另一场会议，两场数据互不影响；主办者可归档或删除自己的会议。

## 七、外部资源来源与许可

| 资源 | 来源 | 许可 | 用途 |
| --- | --- | --- | --- |
| uni-app（Vue 3 + Vite 编译器） | DCloud / HBuilderX 5.24 内置 | Apache-2.0（@dcloudio 各包） | 小程序开发框架与编译 |
| wx-server-sdk | 微信云开发官方 SDK（npm 包 `wx-server-sdk@5.0.1-beta.2`） | MIT | 云函数内访问数据库与云存储 |
| 二维码编码算法 | Kazuhiko Arase, QRCode for JavaScript（参考 qrcode-terminal vendor 版本并重写为 ES Module） | MIT | `common/qr.js` 生成二维码模块矩阵 |
| tabBar 图标 | 本作品用 Pillow 脚本绘制 | 原创 | `static/*.png` |

未使用任何付费组件、图标库或公共图片素材；示例会议内容均为虚构演示数据。

## 八、已知不足与后续计划

1. **数据库行级权限**：集合仍为「读取全部数据，修改本人数据」，跨账号写操作需升级为自定义安全规则或管理员运行环境（见第四节）。
2. **签到日期窗口按会议当天**：参会者签到仍要求会议日期等于当天；答辩若不在会议当天，请在管理端「会议设置」把日期改为当天。
3. **编号生成非原子**：`A + (历史最大编号+1)` 先查后写，极端并发下可能重号，后续可改为事务或唯一约束。
4. **CSV 导出**：部分机型 `wx.openDocument` 不支持 csv 预览，已兜底为复制 CSV 内容到剪贴板。
5. **资料打开**：PDF/Word/PPT/Excel 走 `wx.openDocument` 原生预览，其他格式或外部链接走「复制链接到浏览器」。
6. **旧数据**：v1 时代的会议没有 `ownerOpenid/members`，升级后不再可见；如需保留应手工迁移补字段。
7. **未做 AI 功能**：按参赛团队决定，本版不做 AI 功能。
8. **二维码渲染**：`qr-code.vue` 依赖 CSS 绝对定位与 rpx 缩放，已在模拟器验证；极旧基础库或超长文本（编码器上限 type 15）不适用，扫码失败可用 6 位口令签到。

## 九、提交材料清单对应

- **源码**：本目录 `conference-mp/` 即为完整可运行源码（含云函数）。
- **说明文档**：本 README，可另存/导出为 PDF 或 DOCX 提交。
- **演示视频**：按第六节脚本录制，建议 5 分钟以内。

命名规范：`班级－队长姓名－作品名称`（例：`软实251－张三－智会会务通`）。
