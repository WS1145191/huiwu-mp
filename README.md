# 智会 · 会务通（huiwu-mp）

学术会议会务服务微信小程序：多会议管理、报名审核、议程发布、动态签到码与现场投屏、资料分发、电子参会证。

- 技术栈：uni-app（Vue 3 + Vite，HBuilderX 编译）→ 微信小程序 + 微信云开发（云函数 `huiwu-api` + 云数据库 + 云存储）
- 界面：v6「浅蓝加深」统一主题（浅蓝渐变主视觉 + 中亮蓝主按钮 + 深蓝/近黑文字），详见 [README.md](README.md) 的 v6 小节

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
4. **本地回归**：`cd tests && node v2-test.cjs`，使用内存桩件验证云函数业务逻辑（当前 33 passed, 0 failed），不触碰云端数据。

> 说明：`common/config.js` 中的云环境 ID 与 `manifest.json` 中的 AppID 指向本项目当前使用的开发环境；部署到你自己的环境时替换成自己的即可。正式使用前请为云环境设置独立的 `SIGN_CODE_SECRET`，并阅读 README「尚未验证」一节的已知限制。

## 界面截图

`tests/screenshots/` 保留了各版本模拟器实拍（v4 去单字图标、v5 配色试验、v6 统一主题）。其中 v6 的 `v6-overview.png` 是四联总览；管理端名单里的手机号、参会证与动态签到码在发布副本中已遮挡，仅作界面展示。

## 许可

本项目为课程 / 竞赛作品，二维码编码算法源自 Kazuhiko Arase 的 MIT 开源实现，详见 README 第七节。
