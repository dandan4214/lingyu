# 灵屿 Lingyu

把 Claude Code 和 Codex 的每日用量，长成一颗可以探索、收藏与分享的 2.5D 像素星球。

[打开公开 Demo](https://lingyu.dandantv.site/) · [查看上线任务表](docs/上线任务表.md)

## 在网页里体验

先打开今日地皮，点「模拟地皮成长」，看奇观在原地长大。进入星球总览可以转动星球，查看其他地皮，并生成可转发的 3D 参观链接。滨海地皮还能让小机器人去钓鱼。手机可以开陪伴页，用专用手柄拖动小窗。

公开网页中的数据是演示数据。要用自己的 Token 养成星球，请在保存 Claude Code 或 Codex 本机日志的电脑上运行灵屿。

## 在本机养成

需要 Node.js 24 和 pnpm 11。在项目根目录执行以下命令，然后浏览器打开 `http://127.0.0.1:3840`。

```sh
pnpm install --frozen-lockfile
pnpm dev:web
```

打开网页状态栏，点「刷新同步」。也可以在另一个终端执行：

```sh
pnpm collect -- --dry-run
pnpm collect
```

采集器读取当前用户的 Claude Code 与 Codex 本机使用日志，按小时汇总输入、输出和缓存创建 Token，排除缓存读取。服务和云端同步接口接收用量数字，不上传代码、对话、项目路径或 API 密钥。每天满 1,000 个有效 Token 点亮一块地皮，凌晨 04:00 定格，集满 30 块可封存星球。

通过代理或接入其他模型时，只要工具仍写出采集器支持的用量日志，灵屿就能累计 Token。当前版本按 Claude Code / Codex 的日志格式汇总，无法核实代理背后实际使用的模型，也不读取代理账单。

## 构建和验证

奇观巡检需要 Python 3 和 Pillow。

```sh
pnpm typecheck
pnpm test
python3 scripts/audit_landmarks_qa.py
LINGYU_PUBLIC_DEMO=1 pnpm build
node scripts/stage-public-web.mjs
```

公开静态站点位于 `.vercel-public-dist/public`。应用入口包括首页、`/companion` 和 `/share`。在 Apple Silicon（M 系列芯片）Mac 上，用 `npm ci --prefix desktop` 安装桌面打包依赖，再运行 `pnpm build:desktop` 可生成内测 DMG（打包时若存在云端配置文件，会自动内置客户端公开配置，开箱默认启用邮箱验证码登录与多端同步；如需纯本地离线模式可传 `LINGYU_LOCAL_ONLY=1`）。

### macOS 首次打开提示（未公证内测包）

当前桌面安装包仅支持 Apple Silicon（M 系列芯片），尚未完成 Apple 公证。首次从浏览器下载并拖入「应用程序」后，若 macOS 提示「无法验证开发者」或「已损坏，无法打开」：

1. 打开「终端」，执行以下命令移除下载隔离标记后即可正常双击启动：

```sh
xattr -dr com.apple.quarantine /Applications/Lingyu.app
```

2. 或在「访达 → 应用程序」中右键点击 `Lingyu.app` → 选择「打开」→ 在弹窗中确认「仍要打开」。

`apps/web` 提供页面、渲染与本地 API，`packages/engine` 提供星球及地皮规则，`packages/collector` 负责日志汇总，`desktop` 提供 Electron 客户端。托管账号内测使用 Supabase Auth（邮箱数字验证码）与按用户隔离的数据库。

## 开源协议与素材声明

- 项目源代码采用 [MIT License](LICENSE)。
- 界面像素字体 `@fontsource/fusion-pixel-12px-proportional-sc` 与 `@fontsource/silkscreen` 均采用 `OFL-1.1` 开源字体协议。
- 136 套像素奇观素材与应用图标均为本项目原创资产。
