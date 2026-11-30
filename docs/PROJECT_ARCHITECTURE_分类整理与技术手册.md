# 灵屿（Lingyu）· 工程目录整理与模块分类手册

本文档对整个 Monorepo（`/Users/zhl/.gemini/antigravity/scratch/lingyu`）的所有源码、测试、配置、资产与数据库脚本进行分类归档，便于团队协作、代码走查与后续 M6 云端部署扩展。

---

## 1. Monorepo 全局架构与职责划分

```text
lingyu/
├── apps/
│   └── web/                        # Next.js 15 App Router 全栈 Web 应用（端口 3840）
│       ├── src/app/                # 页面入口与后端 API Route Handlers
│       ├── src/components/         # 前端交互舞台、视图、转场与弹窗组件
│       ├── src/renderer/           # 纯 Canvas 2D 像素渲染器、精灵合成与小机器人引擎
│       ├── src/server/             # 本地零配置 JSON 持久化与业务状态机
│       └── test/                   # Web 端渲染/机器人/存储单元测试（Node 原生 test runner）
├── packages/
│   ├── engine/                     # 前后端共用核心确定性引擎（@lingyu/engine，零外部依赖）
│   ├── collector/                  # 本机 AI 日志采集器与 CLI 工具（@lingyu/collector）
│   └── sprites/                    # 像素精灵清单（支持手绘 PNG 热替换）
├── supabase/
│   └── migrations/                 # PostgreSQL / Supabase 生产建表脚本
├── docs/                           # 中文产品 PRD 与工程整理归档文档
├── package.json                    # pnpm workspace 根脚本入口
├── pnpm-workspace.yaml             # pnpm workspace 包定义（apps/*, packages/*）
└── tsconfig.base.json              # 全仓共享严格 TypeScript 基线配置
```

---

## 2. 分层模块精确分类清单

### 2.1 核心引擎包 `packages/engine`（`@lingyu/engine`）
负责**确定性、跨端一致**的数学与业务规则演算（`ENGINE_VERSION = '2.0.0'`，导出入口：[index.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/engine/src/index.ts)）：

| 文件 | 类别 | 核心职责与关键导出 |
|---|---|---|
| [types.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/engine/src/types.ts) | 类型契约 | 定义 `MediumType`（8 类）、`PlanetTheme`（8 类）、`PlanetConfig`、`TileBlueprint`、`ResolvedTileState` 等全仓核心类型 |
| [prng.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/engine/src/prng.ts) | 随机与噪声库 | FNV-1a `hashString`、Mulberry32 `createRng`、2D/3D `fbm` 与域扭曲 `warpedFbm2`、`pickWeighted` |
| [tiers.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/engine/src/tiers.ts) | 数值曲线与作息规则 | `MIN_ACTIVE_TOKENS`(1k)、`MAX_CAP_TOKENS`(6M)、`HOURLY_HARD_CAP`(20M)、`computeRichness`、`inferAmbienceFromHours`、`computeSurpriseProbability` |
| [planet.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/engine/src/planet.ts) | 星球生成与球面索引 | `generatePlanet`（15 维配置 + 30 个黄金螺旋排斥质心 + `PLANET_THEME_LABELS`）、`findNearestTile` |
| [blueprint.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/engine/src/blueprint.ts) | 蓝图锁位生长引擎 | `buildTileBlueprint`、`resolveTileState`、`getSandOasisLayout`、`sandOasisNormDist`（保证单调递增与互斥隔离） |
| [mediumTaxonomy.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/engine/src/mediumTaxonomy.ts) | 物理能力真相源 | `MEDIUM_TAXONOMY`（8 种地皮物理分类、水下准入、允许/禁止动作矩阵）与 `resolveRobotFormForMedium` |
| [engine.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/engine/test/engine.test.ts) | 单元测试 | 覆盖对数档位、20M 截断、作息推导、星球确定性、L1→L7 单调生长、纯水域禁树及流沙绿洲（7 项测试） |

---

### 2.2 本机采集器包 `packages/collector`（`@lingyu/collector`）
面向终端用户本机的轻量化、可审计 CLI 工具：

| 文件 | 类别 | 核心职责与关键导出 |
|---|---|---|
| [parser.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/collector/src/parser.ts) | 口径聚合器 | `computeEffectiveTokens`（严格排除 `cacheReadTokens`）、`aggregateUsageEntries`（凌晨 `04:00` 切日聚合成匿名小时桶） |
| [scanner.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/collector/src/scanner.ts) | 本机日志扫描器 | `scanLocalUsage`（递归读取 `~/.claude/projects` 与 `~/.codex/sessions` `.jsonl`，流式 `message.id` 去重，扣除 `cached_input_tokens`） |
| [cli.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/collector/src/cli.ts) | CLI 可执行入口 | 支持 `--dry-run` / `--days` / `--endpoint`，将匿名小时桶推送到 `/api/usage/hourly` |
| [parser.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/collector/test/parser.test.ts) & [scanner.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/collector/test/scanner.test.ts) | 单元测试 | 验证严格去重、`cacheRead` 过滤、`04:00` 切日与双格式日志解析（3 项测试） |

---

### 2.3 Web 应用前端与渲染层 `apps/web/src`

#### A. 像素渲染引擎（`apps/web/src/renderer/`）
| 文件 | 核心职责 |
|---|---|
| [palettes.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/renderer/palettes.ts) | 27 组调色板 `PALETTES`、8 种介质视觉配置 `MEDIUM_REGISTRY`、4 种氛围配置 `AMBIENCE_REGISTRY`、真 Alpha 混合 `blendPixel` |
| [sprites.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/renderer/sprites.ts) | 50+ 程序化像素精灵与 2:1 等距 V 底建筑原语 `putIsoBox`（金字塔、沙漠宫殿、沙堡、宝塔、灯塔、船只、巨兽等） |
| [dioramaRenderer.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/renderer/dioramaRenderer.ts) | `396×308` 2.5D 深层剖面生态箱渲染引擎 `DioramaRenderer`、`48×48` 缩略图生成器 `renderTileSurfaceThumbnail`、互动粒子与点击热区 |
| [companionRobot.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/renderer/companionRobot.ts) | `16×16 × 6行×4列` 陪伴小机器人状态机 `CompanionRobot`（9 种生态穿戴形态、切线避障 `stepWithAvoidance`、边沿潜游、火箭升空/反推着陆） |
| [planetRenderer.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/renderer/planetRenderer.ts) | `360×360` 像素星球总览渲染器 `PlanetRenderer`（凹凸光照、法线地标、30 天星环光带、轨道穿梭机、透明底展柜兼容）与 `computeAlignAngles` |

#### B. 交互 UI 组件与页面（`apps/web/src/components/` & `app/`）
| 文件 | 核心职责 |
|---|---|
| [LingyuStudio.tsx](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/components/LingyuStudio.tsx) | 主工作台控制器：三视图切换、双数据源模式、舞台缩放锁、极值缩放互切、全贯通对称网格 `StageWideIsoGrid`、4 角黑白邻地副本 `PixelCornerNeighborBlock` |
| [PixelLaneTransition.tsx](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/components/PixelLaneTransition.tsx) | 单画布 `240×140` 无接缝 14 泳道错落扫屏转场动画组件（`~580ms`） |
| [TimelineModal.tsx](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/components/TimelineModal.tsx) | 30 天成长时间轴网格 + 24 小时 AI 编码作息热力柱状图弹窗 |
| [SealCeremonyModal.tsx](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/components/SealCeremonyModal.tsx) | `460px` 2.5D 鼠标悬停倾斜亚克力封存展柜（含透明底自转星球 + 母题/系统实时天光双重配色 + 附属铭牌） |
| [GalaxyView.tsx](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/components/GalaxyView.tsx) | 个人星系博物馆视图 + 6 颗不同母题样板星亚克力标本展示墙 |
| [page.tsx](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/app/page.tsx) / [layout.tsx](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/app/layout.tsx) / [globals.css](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/app/globals.css) | Next.js App Router 根布局、全局样式（`pixel-canvas` 最近邻采样规则与浅/深主题 CSS 变量） |

#### C. 服务端持久化与 API 路由（`apps/web/src/server/` & `app/api/`）
| 文件 | 核心职责 |
|---|---|
| [store.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/server/store.ts) | 本地 JSON 原子持久化（`.lingyu-data/state.json`）、切日/定格/破土/封存逻辑 |
| [api/planet/route.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/app/api/planet/route.ts) | 获取/修改星球档案 |
| [api/usage/hourly/route.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/app/api/usage/hourly/route.ts) | 采集器幂等小时桶上报接口 |
| [api/usage/manual/route.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/app/api/usage/manual/route.ts) | 页面手动补录接口 |
| [api/galaxy/archive/route.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/src/app/api/galaxy/archive/route.ts) | 30 天全亮星球封存归档接口 |

#### D. Web 单元测试套件（`apps/web/test/`，共 10 项测试）
- [planet.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/test/planet.test.ts)：验证 `computeAlignAngles` 最短角路径（1 项）
- [renderer.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/test/renderer.test.ts)：验证介质/氛围注册表完整度及全介质×全物种精灵调色板无越界冒烟测试（3 项）
- [robot.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/test/robot.test.ts)：验证休眠/建造、9 形态、禁入固态潜游、切线避障、火箭升空与缓慢着陆流转（4 项）
- [store.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/test/store.test.ts)：验证 04:00 切日、1k 破土、20M 防刷截断、幂等同步与 30 天封存开新星（2 项）

---

### 2.4 资源、数据库与开发/构建隔离约定
- **精灵清单**（[packages/sprites/manifest.json](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/sprites/manifest.json)）：定义手绘透明 PNG 覆盖路径与小机器人 `6×4` 网格图集契约。
- **云端迁移 SQL**（[supabase/migrations/0001_init.sql](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/supabase/migrations/0001_init.sql)）：已就绪 `profiles`、`planets`、`planet_tiles`、`hourly_token_buckets` 四张表结构。
- **Dev 与 Build 目录隔离**（[apps/web/next.config.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/next.config.ts) & [apps/web/package.json](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/package.json)）：`pnpm dev:web` 写入 `.next/`（端口 `3840`），`pnpm --filter @lingyu/web build` 通过 `NEXT_DIST_DIR=.next-build` 输出至 `.next-build/`，互不覆盖。
- **本地个人数据保护**（[.gitignore](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/.gitignore)）：`.lingyu-data/` 已加入 `.gitignore`，打包或提交代码时不会泄漏个人使用记录。
