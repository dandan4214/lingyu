# 灵屿 Lingyu

把每日 AI Coding 的真实 Token 用量，长成一颗可以探索、收藏与分享的 2.5D 像素星球。

[打开公开体验版](https://lingyu.dandantv.site/) · [桌宠演示页](https://lingyu.dandantv.site/companion) · [使用说明与常见问题](docs/使用说明.md) · [查看上线任务表](docs/上线任务表.md)

## 核心特性（v6.2）

- **7 大 AI Coding 工具零配置离线采集**：自动发现本机 **Claude Code、Codex、Antigravity / Kettu、WorkBuddy、Gemini CLI、OpenCode、Cline / Roo Code** 使用日志，按小时汇总 `input + output + cacheCreation` 有效 Token（严格排除 `cacheReadTokens`，单小时上限 20M，凌晨 04:00 切日）。绝不上传代码、对话原文、项目路径或 API 密钥。
- **2.5D 像素微缩地皮与 136 套原创奇观**：流沙、液态星光、岩浆、滨海、毒沼、冰海、陆地、纯水域 8 大地貌严格隔离，64 种主次地貌复合星类、6 种星体形态与 136 套 4 阶原生动态奇观；支持 4 方向球面全连通邻地火箭跃迁与右侧 30 格悬停快捷抽屉一键直达。
- **深空像素天文测绘仪（2.75s 三标锁三星）**：领养新星时经 2.75 秒星海巡航与三枚光学雷达标框依次锁紧 3 颗形态、主地貌各异的候选星（优先未探索地貌），确定性生成、授名锁定并集满 30 块地皮封存入个人星系。
- **像素风 AI 用量看板（对齐 Kettu 本地规范）**：实时展示今日有效 Token、近 1 小时燃烧速率（`tok/min`）、离线静态价目表估算的等效 API 价值与缓存节省（USD）、三色构成条、24 小时柱状图与 30 天同时段均线、同比昨日、工具/模型族分布及 30 天活跃热力图。
- **微缩自转星球挂件与仅菜单栏模式**：macOS 桌面端（`v0.2.0`）支持独立透明悬浮桌宠、~56px 微缩自转星球挂件（边缘吸附 + 悬停展开今日进度气泡）以及「隐藏 Dock 图标（仅常驻菜单栏）」模式。
- **8 大地貌 ASMR 自然声景 × Lofi 陪伴**：内置纯 Web Audio API 合成的 **8 大地貌联动温暖 ASMR 自然声景**（1.2s 平滑交叉淡入淡出，含低频环境音与远方鸟鸣）+ **昼夜自适应轻柔 Lofi 和弦垫音**，零外链音频、默认静音，点击顶栏像素喇叭即可开启。
- **默认隐私脱敏的零后端 3D 分享**：内置暖米白/深靛蓝双主题像素海报与纯前端 URL 编码 3D 参观页（`/share#p=...`），默认开启「隐藏 Token 数值（隐私模式）」，可一键切换公开或脱敏分享。

## 在网页里体验

打开 [lingyu.dandantv.site](https://lingyu.dandantv.site/)：

1. 在今日地皮点「模拟地皮成长」，观看奇观原地从 S1 生长至 S4；悬停右侧拉手可展开 30 格地皮快捷抽屉，或点击 4 个角落邻接块探索整颗星球；
2. 点击「勘探我的专属星」体验深空测绘仪三选一领养与命名；
3. 打开顶栏「看板」查看像素 AI 用量统计，或点击「分享」生成默认隐藏数值的像素海报与 3D 参观链接。

公开网页中的数据为演示数据。要用自己的真实 Token 养成星球，请在本机运行灵屿或安装 macOS 桌面客户端。

## 在本机养成

需要 Node.js 24 和 pnpm 11。在项目根目录执行以下命令，然后浏览器打开 `http://127.0.0.1:3840`：

```sh
pnpm install --frozen-lockfile
pnpm dev:web
```

打开网页状态栏点「刷新同步」，或在另一个终端执行：

```sh
pnpm collect -- --dry-run
pnpm collect
```

每天满 1,000 个有效 Token 点亮一块地皮，6M 有效 Token 顶满 7 级成长曲线，凌晨 04:00 定格，集满 30 块封存为专属星球并自动开启下一颗新星。通过代理或接入其他模型时，只要上述 7 个工具仍写出标准本地用量日志，灵屿即可累计有效 Token，不读取代理账单或 Keychain。

## macOS 桌面客户端（v0.2.0 内测包）

在 Apple Silicon（M 系列芯片）Mac 上，安装桌面依赖并构建 `Lingyu-0.2.1-arm64.dmg`：

```sh
npm ci --prefix desktop
pnpm build:desktop
```

打包时若存在云端配置文件，会自动内置客户端公开配置，开箱启用邮箱验证码登录与多端同步；如需纯本地离线模式可传 `LINGYU_LOCAL_ONLY=1`。

### macOS 首次打开提示（未公证内测包）

当前 `v0.2.1` 桌面安装包仅支持 Apple Silicon（M 系列芯片），尚未完成 Apple 公证。安装与打开步骤：

1. 在官网下载 Apple Silicon（M 系列）DMG 安装包，双击打开后将 `Lingyu` 拖入「应用程序」。
2. 从「应用程序」打开 `Lingyu`。
3. 如出现「Apple 无法验证…」等系统拦截提示，对确定从灵屿官网下载的内测包先点击「完成」，然后前往「系统设置 → 隐私与安全性」，向下滚动到「安全性」区域找到关于 `Lingyu` 的提示，点击「仍要打开」，按系统要求验证后再次确认。
   - 「仍要打开」入口通常仅在尝试打开后约一小时内显示；公司或学校管理的设备可能由管理员隐藏该选项。
   - 仅当前未公证内测包受拦截时才需上述操作，未来公证版按系统正常提示即可。
   - 详见 [Apple 官方支持：在 Mac 上打开未知开发者的 App](https://support.apple.com/zh-cn/102445)。

## 构建和验证

奇观巡检需要 Python 3 和 Pillow。

```sh
pnpm typecheck
pnpm -r test
python3 scripts/audit_landmarks_qa.py
pnpm --filter @lingyu/web build
```

公网 Web 采用 Vercel Next.js SSR 部署（主域名 `https://lingyu.dandantv.site/`，应用入口包括首页、`/companion` 与 `/share`）。

`apps/web` 提供页面、手写 Canvas 2D `Uint32Array` 像素软光栅引擎与本地 API，`packages/engine` 提供确定性星球及地皮规则，`packages/collector` 负责 7 工具本地日志汇总，`desktop` 提供 Electron 客户端与桌宠。托管账号内测使用 Supabase Auth（邮箱数字验证码）与按用户隔离的数据库。

## 开源协议与素材声明

- 项目源代码采用 [MIT License](LICENSE)。
- 桌面客户端本地运行零追踪、零隐私上传；核心功能永久免费（仅在设置底部保留自愿赞赏入口）。
- 界面像素字体 `@fontsource/fusion-pixel-12px-proportional-sc` 与 `@fontsource/silkscreen` 均采用 `OFL-1.1` 开源字体协议。
- 136 套像素奇观素材与应用图标均为本项目原创资产。
