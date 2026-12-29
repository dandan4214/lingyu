# 灵屿发布与新窗口交接

更新于 2026-12-21。项目目录为 `/Users/zhl/.gemini/antigravity/scratch/lingyu`。当前分支 `main`，HEAD 为 `ae91c54`。公开站从当前工作区的静态产物部署，工作区还有未提交改动，Git 尚未配置远端。新会话沿用该目录，先看 `AGENTS.md`、本文和 `docs/灵屿产品总方案与进度日志_v4.md`。

## 当前版本

- [公开 Demo](https://lingyu.dandantv.site/) 与 [备用域名](https://lingyu-pi.vercel.app/) 已更新。保留暖米白／深靛蓝像素风，精简首页成长卡、分享海报、3D 展馆及本地昨日回顾。关键入口是 `LingyuStudio.tsx`、`ShareCardModal.tsx`、`SharedPlanetView.tsx` 和 `YesterdayRecapModal.tsx`，都在 `apps/web/src/components/`。
- 两个域名的首页、`/share`、`/companion` 和奇观注册表都返回 200，内容与本次发布产物逐字节一致。注册表有 136 套奇观。Vercel 部署 `dpl_FEqbHpfumVkJFDkyWUoAQY34UwDr` 为 READY。
- 上一轮跑过 33 项单测、类型检查和奇观巡检，并实测手机分享页、PNG 生成及本地回顾卡。本轮公开版和本地完整版生产构建均通过。公开站发布目录为 `.vercel-public-dist/public`，含静态页面、编译资源和奇观素材。昨日回顾依赖本地真实存档，公开站是演示入口。

## macOS Apple Silicon 内测包

- 包路径是 `desktop/dist/Lingyu-0.1.0-arm64.dmg`，SHA-256 为 `66362bfe6fb17bf1f8e5854c82fcb8ebe6dcdd151bd846887d6ac46c772863d1`。根目录执行 `pnpm build:desktop` 可重建，桌面构建依赖由 `npm ci --prefix desktop` 安装。
- Electron 35.7.5 的本机启动故障来自旧安装缺少 Electron Framework。用完整缓存归档恢复后，内置 Node 版本为 v22.16.0。安装包随附 Next standalone、运行依赖、静态资源和采集代码，打包钩子会保留 pnpm 的相对软链和隐藏依赖目录。
- 安装版绑定 `127.0.0.1:3841`，默认使用应用用户数据目录；开发版继续用 `3840` 和仓库已有存档。可用 `LINGYU_DATA_DIR` 显式指定旧档案或测试目录。首次启动约 4 秒后采集，以后每 3 分钟同步。桌面分享链接指向公开只读展馆。
- 已在本机挂载镜像后复制应用，以隔离家目录、空白存档和仅系统命令的 PATH 验证主窗口、桌宠、首次采集。Claude Code 和 Codex 测试日志合计 5,300 个有效 Token，点亮 1 块地皮，退出释放端口，重新启动后进度仍一致。用 macOS Vision 识别海报 PNG 二维码，确认其内容等于分享 URL。独立浏览器及 iPhone 16 Pro 模拟器 Safari 从公网链接恢复同一星球、地皮和用量。
- 仍需在独立的干净 macOS 环境和物理设备复验，并完成 Developer ID 签名、Apple 公证和带隔离标记的下载件验收。当前是未公证的本地内测候选包。[Apple 分发文档](https://developer.apple.com/macos/distribution/)

## 云端账号测试模式

- 客户端登录 Supabase Auth 测试账号，按登录用户读取和保存星球。每台安装独立计算小时汇总，同一设备同一小时回扫幂等，多台设备的用量在账号内合并，账号每小时上限仍为 20M。项目路径、模型名、密钥和对话原文留在本机。
- 配置端先对测试 Supabase 数据库应用 `supabase/migrations/`，在 Auth 中建立已确认的测试邮箱账号。在启动应用的环境中配置 `LINGYU_SUPABASE_URL` 和 `LINGYU_SUPABASE_PUBLISHABLE_KEY`，只使用可公开的 publishable 或 anon key。桌面端也可以从命令行以同样的环境变量启动已安装的 `Lingyu.app/Contents/MacOS/Lingyu`。
- 云端表 `cloud_account_states` 以 `auth.uid()` 隔离账号，应用用版本号处理多设备并发更新。每台设备的本地用量应由登录该设备的用户知情归集。测试版账号用首次创建云端档案时的时区执行 04:00 切日，同步设备须使用同一时区。现有本地 JSON 星球档案未自动导入。
- 公开 Demo 继续使用现有静态部署。已在隔离的本地 Supabase 通过三条迁移并完成实际 Auth、数据库和安装包验收。同账号的两个独立测试实例并发上报 5,300 + 4,700 Token，云端累积 10,000，重试后数字一致。第二账号的 API 和数据库直读直写都无法访问该存档。登录安装版后重启，新增测试日志由后台自动记入云端，累计从 5,300 更新至 6,000，本地没有生成星球状态文件。现阶段测试账号由内测管理员创建。现有 3D 分享链接可单独打开，无需接入云端账号。

本轮 `pnpm typecheck`、`pnpm -r test`（33 项）、奇观巡检（0 Error / 0 Warning）、桌面打包和公开 Demo 静态构建均通过。公开 Demo 继续使用原部署。

## 托管云端内测

- 已在同一 Supabase 免费组织下建立东京区独立项目 `lingyu-beta`，项目标识 `ohjnspenpupobooelavw`。迁移 `0001` 至 `0003` 已在该项目应用并登记在迁移历史中。[Supabase 项目](https://supabase.com/dashboard/project/ohjnspenpupobooelavw)
- 本机入口位于 `~/Library/Application Support/Lingyu/启动灵屿云端内测.command`，同目录的 `cloud-beta.env` 只有项目 URL 和公开密钥。入口使用现有 Apple Silicon 客户端及独立的浏览器会话、设备目录和本地端口 `3843`。内测切日时区为 `Asia/Shanghai`。
- 实际托管环境已验证 Supabase 登录、同账号两台测试实例并发汇总 10,000 Token、重复同步幂等、跨账号 RLS 读写隔离，以及安装版重启后自动上报将同一云端星球从 5,300 更新至 6,000 Token。验收数据是模拟日志，临时账号和对应星球记录已清理。管理员仍可在灵屿项目的 Authentication 中建立已确认账号。
- 创建时组织项目列表显示 `mocang-images` 已暂停。此次配置和迁移均指向 `lingyu-beta`，公网 Demo 继续使用原部署。

## 邮箱注册内测（0.1.1）

- 安装包为 `desktop/dist/Lingyu-0.1.1-arm64.dmg`，SHA-256 为 `005d859a04bacaf83090f11d2747c98aa97f5c1711507ced69da3e55639a45df`。退出旧桌面进程后使用已有的云端内测启动入口。
- 登录界面支持切换到创建账号，调用 Supabase Auth 邮箱密码注册和重发确认邮件。用户在系统浏览器打开确认链接，再回桌面端登录，完成首次星球同步。界面使用暖灰和深靛蓝，配现有「星光纸鹤舰队」奇观。
- 已用本地 Supabase 和 Mailpit 验证注册、真实确认邮件、确认前拒绝读取、邮件链接返回、确认后登录和首次同步；从磁盘镜像安装的 arm64 应用也通过同一链路。原有 33 项测试、类型检查、奇观巡检和构建通过。
- 已在托管项目 Authentication → URL Configuration 保存桌面端确认邮件返回地址 `http://127.0.0.1:3843/account-confirmation`，后台显示成功添加一条地址。托管邮件实际投递尚未验收。默认发信服务仅支持项目团队邮箱。开放外部用户注册前需要配置自定义 SMTP，并用一个非团队邮箱验证实际投递。保留 Supabase 的 Confirm email。[Supabase 邮件配置](https://supabase.com/docs/guides/auth/auth-smtp)

## 注册前成长引导与图标（0.1.2）

- 云端首次未登录会先打开成长引导。可跳过进入邮箱注册，也可直接登录。离开引导后同一设备记住选择，注册和登录页可以重看。演示数据不入库。
- 前两步调用灵屿的正式 2.5D 地皮渲染，固定使用 `LY-2026-A7` 的第一块液态星光地皮和现有折纸舰队奇观。两步均为 1 / 30，第三步快进到 30 / 30 并使用正式球面渲染。
- 新图标采用靛蓝像素小星球、暖金星环和一块等距地皮，已用于引导、站点图标、菜单栏和 macOS 安装包。
- 已用从磁盘镜像复制的 arm64 应用验收 3 个阶段、390px 窄屏跳过、注册表单和本地 Supabase 邮件确认与首次同步。通过 33 项测试、类型检查和奇观巡检。安装包为 `desktop/dist/Lingyu-0.1.2-arm64.dmg`，SHA-256 为 `d7ee1b6198e65310597e059849b70a0ea948cdf08eabbd0ce45c28b7b582575a`，未签名公证。

## 成品地皮首屏与立体星球图标（0.1.3）

- 对照珊瑚白崖灯塔、火山巨型蜥蜴、熔岩凤凰、星海纸船和帝企鹅地皮的真实 2.5D 渲染后，选用晴昼满阶「珊瑚白崖灯塔」做注册前首屏。主按钮直接进入邮箱注册，成长过程是可选入口。引导中的灯塔与首屏样片共用地皮种子。
- 新图标采用立体海陆球面、暖金和冰蓝两道交错星轨及一颗小月亮，用于应用图标、Dock、菜单栏和网页标签。安装包为 `desktop/dist/Lingyu-0.1.3-arm64.dmg`，SHA-256 为 `197447c6e86e3fc2a3abb3c6650112dd4fb3109fe0408f2e14a333124573686e`。尚未签名公证。

## Web 公开体验候选（0.1.4，2026-12-22）

- 网页默认呈现今日地皮，保留星球总览和个人星系。三步引导解释有效 Token、凌晨 04:00 定格和 30 块封存；公开模拟与本机采集的区别写在引导里。滨海地皮可触发机器人钓鱼。
- 按实际渲染位置建立机器人障碍和安全落点，碰撞时限制逐帧位移，潜水寻路超时留在地表。iOS Safari 的陪伴小窗支持触屏拖动。
- 任务表与验收见 `docs/上线任务表.md`，发布文字见 `docs/发布文案.md`。经筛选的源码和静态站分别打包到 `dist/release/Lingyu-0.1.4-source.zip` 与 `dist/release/Lingyu-0.1.4-web.zip`。
- Apple Silicon DMG 已随 136 套终版清透美术资产（124 纯代码 + 12 套 `NEAREST` 清透体素，`53a010c`）于 2026-12-22 重建并覆盖：`desktop/dist/Lingyu-0.1.4-arm64.dmg`（`122M`，SHA-256 为 `6b06d3cd9ead65eaf9b44fa1c9655b9ebcad2891c684fe1d11dd11e64bbddcde`，已清理 0.1.0–0.1.3 旧安装包与临时备份）。包内 136 套奇观素材与源码逐字节一致；DMG 仍未签名公证。
- 公网公开 Demo 已于 2026-12-22 同步覆盖部署至 [https://lingyu.dandantv.site](https://lingyu.dandantv.site/) 与 [https://lingyu-pi.vercel.app](https://lingyu-pi.vercel.app/)（Vercel 部署 `lingyu-p21i6kb62-leochens-projects-dd951aa3.vercel.app`），双域名 `/`、`/share`、`/companion`、`registry.json` 及更新后的奇观素材均已核验 HTTP 200 且逐字节一致。托管 SMTP、移动真机和第二台干净 Mac 仍待验收。

## 四幕互动像素短片引导与渲染性能优化（2026-12-22 晚）

- 新增 `apps/web/src/components/GrowthStoryStage.tsx`，统一承载注册前首屏（`CloudGrowthIntro.tsx` 打开直接停在第 1 幕等待点击）与进入工作台后的引导弹窗（`OnboardingModal.tsx`），并在顶栏及登录页统一入口为「观看引导」，全程提供「从头观看引导」与「跳过引导」。
- 第 1–3 幕采用可灵 4.5 首尾帧生成的像素短片（`apps/web/public/assets/story/act1-drop.mp4`、`act2-grow.mp4`、`act3-planet.mp4` 及对应首帧），每幕播完自动定格由用户点击推进：像素键盘敲码流出的液态 Token 数字流凝滴点亮地皮 → 原地生长至 S4 珊瑚白崖灯塔 → 拉远汇拢 30 块多地貌成星。
- 第 4 幕（`4. 启程`）由真实 `PlanetRenderer` + `DioramaRenderer` 驱动：先承接 30/30 成熟星球，用户点击后逐块退化归零为 0/30 光秃秃初始星球，锁定第 1 块地皮后以谷歌地图式俯冲放大无缝切入初始地皮，再展示日常 3 步接收说明。
- 性能优化：为 `LingyuStudio.tsx` 与 `SharedPlanetView.tsx` 的背景声波星尘层（16fps）、2.5D 地皮（24fps）与 3D 星球（拖拽 30fps / 静息 20fps）接入节流，并在打开任意弹窗或页面切后台时暂停底层渲染；将 04:00 倒计时抽离为独立组件 `FreezeCountdownText`，消除每秒整树重渲染。`pnpm typecheck` 与全仓 `35/35` 单测通过；新短片与性能优化待下次重打 `.dmg` 与同步公网部署时一并发布。

## v6.2 全量收口与 macOS 0.2.0 候选包（2026-12-26）

- 桌面端版本号由 `0.1.4` 升至 `0.2.0`（对应 v6.2 里程碑：6 工具含 Antigravity/Kettu 本地采集、Kettu 规范像素 AI 用量看板、微缩自转星球挂件 + 仅菜单栏模式、深空天文测绘仪 2.75s 三标锁三星、分享隐私脱敏默认开关、全仓 5 处防闪屏统一加载/失败重试态及全站去 AI 味绘本命名）。
- Apple Silicon 安装包已在主工作区通过 `pnpm build:desktop` 重打，并清理旧版 `Lingyu-0.1.4-arm64.dmg` 与 `.blockmap`（仅保留最新正式候选包）：
  - **版本**：`0.2.0`
  - **路径**：`desktop/dist/Lingyu-0.2.0-arm64.dmg`
  - **大小**：`128,160,904` 字节（约 `122.2 MiB`，2026-12-28 接入第 7 工具 WorkBuddy 本地 JSONL 采集器并同步「7 大 AI 工具」看板与文案后终版覆盖重打）
  - **SHA-256**：`40b3b3ea336ab140449c71c566d0a07626537e086fb979fef3bb09fcc56e5282`
- 挂载 `.dmg` 冒烟核验通过：
  - `Lingyu.app/Contents/Info.plist` 的 `CFBundleShortVersionString` 为 `0.2.0`；
  - 包内 `registry.json` 与源码 `apps/web/public/assets/landmarks/registry.json` 逐字节一致（136 套奇观，已含新绘本命名如 `驼铃古驿`、`镜水梯田`）；
  - 包内 Web standalone（`server.js` 与静态/服务端 chunk）已含最新 7 工具采集逻辑（含 `antigravity-cli` 与 `workbuddy`）、4 方向球面邻接强连通修复（`resolveDirectionalNeighbors`）与地皮 30 格悬停快捷抽屉，`app.asar` 已含 `MiniOrbit` 微缩自转星球挂件与仅菜单栏模式。
- 对外发布文案已按观猹（Watcha）、小红书/即刻、V2EX/GitHub README 三渠道更新于 `docs/发布文案.md`；DMG 仍为未签名/未公证内测候选包，首次打开需执行 `xattr -dr com.apple.quarantine /Applications/Lingyu.app`。托管 SMTP、移动真机与第二台干净 Mac 仍待人工外部复验。

## v6.2 网页端 macOS 下载双触点 + 启动音频 0.0s 同步上线（0.2.0，2026-12-29）

- **最新主干基线**：`main` 分支 `e6655b4`（含网页端 macOS 下载双触点与 `ProfileView`/`AccountSettingsDrawer` 常驻入口、Electron 桌面端彻底隐藏、启动页 `0.0s` 立即触发音频与桌面端 `autoplay-policy: no-user-gesture-required`；全仓 `pnpm -r test` `112/112` 与 `typecheck` 全绿）。
- **公网双域名部署**：已通过 `CI=1 vercel --prod --yes` 部署至 [https://lingyu.dandantv.site](https://lingyu.dandantv.site/) 与 [https://lingyu-pi.vercel.app](https://lingyu-pi.vercel.app/)（生产构建 `https://lingyu-7v6tavm5d-leochens-projects-dd951aa3.vercel.app`），双域名 `/`、`/share`、`/companion`、`/assets/landmarks/registry.json`、`/assets/audio/lingyu-onboarding.mp3`、`/assets/audio/lingyu-boot-chime.mp3`、`/og-cover.png` 共 14 项端点均返回 HTTP 200 且静态资源逐字节一致。
- **最新 macOS Apple Silicon 安装包（覆盖重打）**：
  - **版本**：`0.2.0`
  - **路径**：`desktop/dist/Lingyu-0.2.0-arm64.dmg`
  - **大小**：`128,986,811` 字节（约 `123.0 MiB`）
  - **SHA-256**：`e9055b7cac5cfd046785083a33b53f88eaf85871cd609f9f8a33a6d30933bad4`
  - **挂载冒烟校验**：只读挂载校验 `Info.plist` 版本 `0.2.0`、包内 `registry.json`、`lingyu-onboarding.mp3`、`lingyu-boot-chime.mp3` 均与源码 SHA-256 一致，已干净卸载镜像。
