# 灵屿（Lingyu）· Token 驱动像素星球养成

> 面向 AI 用户的 Token 消耗驱动型 2.5D 像素星球养成与个人星系收藏 Web 产品。

## 仓库目录分类

```text
lingyu/
├── apps/web/                   # Next.js 15 + React 19 + Tailwind CSS 4 全栈 Web 应用（端口 3840）
│   ├── src/app/                # 页面入口与 /api/{planet, usage/hourly, usage/manual, galaxy/archive}
│   ├── src/components/         # 工作台舞台、14 泳道像素转场、30 天时间轴、2.5D 亚克力展柜、个人星系
│   ├── src/renderer/           # 像素生态箱（396×308）、像素星球（360×360）、精灵合成、9 形态陪伴小机器人
│   ├── src/server/             # 本地 JSON 原子持久化（.lingyu-data/state.json）与切日定格规则
│   └── test/                   # Web 端渲染/机器人/持久化单测（10 项）
├── packages/
│   ├── engine/                 # 核心确定性引擎（星球 15 维生成、30 块 Voronoi、7 级对数曲线、8 介质分类）
│   ├── collector/              # 本地可审计 CLI 采集器（Claude Code / Codex 日志聚合，排除 cache read）
│   └── sprites/                # 精灵图集清单与 PNG 热替换约定
├── docs/                       # 现行中文 PRD 规格说明书与工程分类整理手册
│   ├── PRD_灵屿完整需求规格说明书_v3.md
│   ├── PRD_灵屿现行产品方案_v2.md
│   └── PROJECT_ARCHITECTURE_分类整理与技术手册.md
└── supabase/migrations/        # 云端 PostgreSQL / Supabase 建表迁移脚本
```

## 快速命令

```bash
# 1. 安装依赖
pnpm install

# 2. 启动本地 Web 服务（http://localhost:3840）
pnpm dev:web

# 3. 扫描本机 Claude Code / Codex 最近 30 天日志并同步到当前星球
pnpm collect

# 4. 预览待上报匿名小时桶（不写入后端）
pnpm collect -- --dry-run

# 5. 类型检查、全仓单元测试（20 项）与独立生产构建
pnpm typecheck
pnpm test
pnpm build
```

## 当前开发进度（M1–M5 已交付）

- [x] **M1**：Monorepo 脚手架、`@lingyu/engine` 确定性核心引擎与单测、`@lingyu/collector` 日志聚合器、`MEDIUM_TAXONOMY` 介质能力矩阵
- [x] **M2**：`396×308` 2.5D 深层剖面生态箱（8 类地表+水下/地下奇观、2:1 等距 V 底建筑、全贯通对称底网格、9 形态陪伴小机器人与避障/火箭跃迁、4 角黑白邻地副本）
- [x] **M3**：`360×360` 凹凸光影像素星球总览（48×48 实景贴图、戴森球式惯性旋转、法线地标、30 天星环光带、14 泳道 `580ms` 像素扫屏转场、缩放极值互切）
- [x] **M4**：本地零配置持久化（`.lingyu-data/state.json`）、Next.js API 路由、Claude Code / Codex 本地扫描同步 CLI、前端「真实养成 / 创意沙盒」双模式
- [x] **M5**：30 天时间轴 & 24 小时作息热力图、2.5D 悬停 3D 倾斜亚克力封存展柜（含透明底自转星球与本地时钟天光）、个人星系博物馆与 6 星样板展
- [ ] **M6**：标本名片 PNG/GIF 导出、GitHub README 动态 SVG 徽章、Supabase 云端同步与公测部署上线
