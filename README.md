# 灵屿（Lingyu）· Token 驱动像素星球养成

面向 AI 用户的 Token 消耗驱动型 2.5D 像素星球养成 Web 产品。

## 仓库结构

```text
lingyu/
├── apps/
│   └── web/                # Next.js 前端应用（M2～M6 逐步接入）
├── packages/
│   ├── engine/             # 核心确定性引擎（星球15维生成、30块Voronoi、7级对数曲线、位置锁定蓝图、8介质深层剖面）
│   ├── collector/          # 开源本地 CLI 采集器（Claude Code / Codex 日志聚合，排除 cache read）
│   └── sprites/            # 精灵图集清单与 PNG 热替换目录
└── supabase/
    └── migrations/         # 数据库迁移脚本
```

## 快速命令

```bash
# 运行全仓单元测试
pnpm test

# 仅运行核心引擎单测
pnpm test:engine
```

## 当前进度

- [x] **M1**：Monorepo 脚手架、`@lingyu/engine` 确定性核心引擎与单元测试、`@lingyu/collector` 日志聚合器与单测、数据库 Schema 与贴图清单
- [x] **M2**：Next.js 15 + Tailwind CSS 4 应用、注册表式介质/氛围配置、离屏缓存 2.5D 深层剖面生态箱渲染器（水下鱼群/沉船、有机岩浆、流沙化石暗河、弹性摇树与灯塔光束）与星球联动 UI
- [ ] **M3**：WebGL2 像素星球总览 Shader + 球面动态特效 + 镜头丝滑切换
- [ ] **M4**：Supabase 后端 + GitHub/Google 登录 + 手动录入 + 本地 CLI 上报
- [ ] **M5**：完整首页 HUD、Token 日历、30 天封存仪式与个人星系
- [ ] **M6**：分享卡 / GIF / GitHub README 徽章与部署上线
