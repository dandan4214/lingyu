# 灵屿（Lingyu）· 完整产品需求规格说明书（PRD v3.0）

> **文档性质**：研发可直接照单开发、联调、测试验收的正式规格说明书（替代仅含概念描述的方案概览）  
> **适用范围**：Web 前端（`apps/web`）、核心引擎（`packages/engine`）、本机采集 CLI（`packages/collector`）、本地存储（`store.ts`）与云端 SQL（`supabase/`）  
> **版本基准**：对应工程版本 `ENGINE_VERSION = '2.0.0'`，涵盖 M1–M5 全量已落地链路与 M6 待建扩展契约。

---

## 1. 背景、用户角色与产品红线

### 1.1 目标用户与使用场景
| 用户角色 | 典型特征 | 核心诉求 |
|---|---|---|
| **主力 AI 编码者（核心用户）** | 每天高频使用 Claude Code / Codex，常在夜间/跨零点编码 | 无需手动打卡，自动把每日枯燥的 Token 消耗转化为有生命力、能持续成长的 2.5D 像素星球 |
| **首次试玩访客（待转化）** | 看到分享图点击进入的新用户 | 10 秒看懂核心玩法，无需注册即可在沙盒中直观体验 8 种生态、小机器人与 2.5D 亚克力封存展柜 |

### 1.2 产品不可逾越的 5 条红线（Invariants）
1. **隐私红线**：任何情况下禁止读取、存储或上传用户的代码正文、Prompt 提示词、文件路径或模型名称，仅采集 `{ logicalDate, hour, tokens }` 匿名小时桶。
2. **口径红线**：有效 Token 仅统计 `inputTokens + outputTokens + cacheCreationTokens`，**严格排除 `cacheReadTokens`**。
3. **生长单调红线**：同一块地皮从 L1 生长到 L7 的过程中，已出现的树木、建筑、地标其 `(u, v)` 坐标与物种必须严格锁定，只能随 Token 增加原地长大或解锁新物种，绝不位置跳变或回退。
4. **物理一致红线**：小机器人在任意介质上的行为受 `MEDIUM_TAXONOMY` 严格约束，严禁在固态岩层/流沙/熔岩/毒沼剖面潜游，严禁在无岛纯海面直接双足陆行或穿模穿过建筑/树木。
5. **体验隔离红线**：前端界面不得暴露后台档位编号（`L0–L7`）、丰富度数值 $R$ 或彩蛋概率公式；创意沙盒模式中的任何操作不得污染真实养成数据。

---

## 2. 端到端核心业务链路（含时序与实现机制）

### 2.1 链路 A：本机日志采集 → 切日聚合 → 幂等上报 → 前端同步
**触发方式**：用户终端执行 `pnpm collect`（或 `--dry-run` / `--days N` / `--endpoint URL`）。

```mermaid
sequenceDiagram
    participant Log as 本机 Claude/Codex JSONL
    participant CLI as collector (scanner+parser)
    participant API as POST /api/usage/hourly
    participant Store as store.ts (.lingyu-data/state.json)
    participant Engine as @lingyu/engine
    participant Web as LingyuStudio 前端

    Log->>CLI: 递归扫描最近 N 天 .jsonl
    CLI->>CLI: 流式 message.id 去重 & 扣除 cacheRead
    CLI->>CLI: 按凌晨 04:00 切日聚合成匿名小时桶
    CLI->>API: POST { buckets, mode: 'set' }
    API->>Store: ingestHourlyUsage(buckets, { mode: 'set' })
    Store->>Store: 单小时 20M 硬截断 & 早于今日自动 frozen=true
    Store->>Engine: computeRichness + computeSurpriseProbability
    Store->>Store: 满 1,000 Token 按 revealOrder 分配 tileIndex
    Store-->>API: 返回 PlanetSnapshotResponse
    API-->>CLI: 返回 newlyLitCount / litDays / todayTokens
    Web->>API: 用户点击「↻ 刷新同步」GET /api/planet
    Web->>Engine: resolveTileState() 实时计算地貌与建筑
```

**关键实现机制**：
- **流式去重**：Claude Code 流式事件同一 `message.id` 会输出多条记录，`parseClaudeJsonlFile` 保留同一 `id` 下有效 Token 之和最大的一条；Codex 日志从 `input_tokens` 中扣除 `cached_input_tokens` 后再与 `output_tokens` 求和。
- **幂等保障**：使用 `mode: 'set'` 覆盖对应 `logicalDate + hour` 桶，重复运行 `pnpm collect` 不会使 Token 翻倍。

---

### 2.2 链路 B：手动补录 Token → 破土/生长 → 机器人奔赴施工
**触发方式**：用户在「🌱 真实养成」面板点击 `+10.0k` / `+100.0k` / `+500.0k` 或输入自定义数值点击「录入」。

```mermaid
sequenceDiagram
    participant User as 用户操作
    participant Web as LingyuStudio.tsx
    participant API as POST /api/usage/manual
    participant Store as store.ts
    participant Diorama as DioramaRenderer
    participant Robot as CompanionRobot

    User->>Web: 点击录入 +50,000 Token
    Web->>API: POST { tokens: 50000, mode: 'add' }
    API->>Store: 累加到当前 logicalDate + 当前 hour 桶（上限 20M）
    Store-->>Web: 返回最新 snapshot（含 todayTileIndex）
    Web->>Web: 更新 realSnapshot 并定位 selectedIdx
    Web->>Diorama: loadState(curState)（检测同地皮 tokens 变化）
    Diorama->>Diorama: 对比 prevSlotIds，对新建筑触发全息蓝图扫描线
    Diorama->>Robot: dispatchWorkOrder(targetSlot)
    Robot->>Robot: 避障寻路 moveToSite -> work 挥锤施工并喷溅火花
```

**异常兜底**：若本地服务未启动或返回 4xx/5xx，前端不吞异常，直接提取错误详情以红色提示条展示给用户。

---

### 2.3 链路 C：星球总览 ↔ 2.5D 生态箱 ↔ 邻地火箭跃迁 ↔ 个人星系
**四大视图/空间流转**：

```mermaid
flowchart LR
    P["🪐 星球总览 (360×360)"] -->|"点击板块 / 滚轮放大至 220%"| W1["14 泳道像素扫屏 (~580ms)"]
    W1 -->|"正向转正 + 切屏"| T["🧊 2.5D 生态箱 (396×308, 默认 118%)"]
    T -->|"缩至 55% 继续缩小 / 点击返回"| W2["14 泳道像素扫屏 (~580ms)"]
    W2 --> P
    T -->|"点击 4 角黑白光影邻地"| R["🚀 火箭垂直冲入太空 (420ms) + 气流穿梭"]
    R -->|"太空无感切板块 + 0.95s 缓慢垂直反推降落"| T
    P -->|"点击顶部「个人星系」"| G["🌌 个人星系博物馆 (GalaxyView)"]
    T -->|"点击顶部「个人星系」"| G
    G -->|"点击「回看星体」"| P
    G -->|"点击「亚克力展柜」"| A["✨ 2.5D 亚克力封存展柜 (460px)"]
```

**链路细节**：
1. **正向转正**：在星球总览点击任意板块时，调用 `computeAlignAngles(center, curRotY)` 沿最短角路径（180–340ms cubic-out）将目标板块转至镜头正前方 `(0, 0, +1)` 后再拉起 14 泳道刷屏。
2. **极值缩放互切**：舞台监听原生非被动 `wheel` 事件，锁定只缩放画布不缩放页面；生态箱缩到 `55%` 后继续缩小满 `0.08` 累计量自动退回星球；星球放大到 `220%` 后继续放大自动俯冲入悬停或当前板块。
3. **火箭跃迁防卡顿**：周边 4 块邻地使用 `NEIGHBOR_BW_CACHE` LRU 缓存 + 45ms 错峰异步离屏烘焙，保证切换瞬间主帧 60fps；旧板块柔和下沉淡出并掠过 6 道高空气流线后，新板块滑入居中并由小机器人从 `-190px` 缓慢垂直反推触地。

---

### 2.4 链路 D：30 天封存仪式 → 归档入星系 → 开启第 N+1 颗新星
1. **前置校验**：真实模式下需 `litDays >= 30`（创意沙盒下随时允许预览 `✨ 预览封存展柜`，但禁止写库封存）。
2. **封存仪式弹窗（`SealCeremonyModal`）**：
   - `460px` 左侧主亚克力展柜内运行透明底 `PlanetRenderer`（`transparentBg = true`），彻底消除方形黑框，通过 `useMemo` 稳定 `syncedPlanet` 引用，保证 **60fps 连续自转绝不因每秒倒计时重渲染而回弹卡顿**。
   - 展柜背景自动融合**8 大星球母题策展配色** + **电脑本地实时时钟天光**（05–10 清晨 / 11–16 正午 / 17–20 黄昏 / 21–04 深夜），鼠标悬停实时 3D 倾斜与玻璃反光扫光。
3. **归档执行（`POST /api/galaxy/archive`）**：
   - 生成 `ArchivedPlanetRecord`（含 30 块只读冻结地皮、峰值日、主力时段、生态分布）压入 `archivedPlanets` 头部；
   - 重置 `days = {}`、随机生成下一颗新种子 `LY-2026-XXXX`、跳转至「🌌 个人星系」并提示第 `N+1` 颗星球启程。

---

## 3. 核心状态机与数据模型契约

### 3.1 地皮生命周期状态机
| 状态 | 触发条件 | 地皮表现 | 允许的操作 |
|---|---|---|---|
| **Unlit（未破土）** | 当日无记录或总有效 Token `< 1,000` | 灰石基座、无植被/建筑，小机器人处于 `sleep`（每 1.8s 冒 `z`） | 手动/CLI 注入 Token 触发破土；创意沙盒下点击切换即临时点亮 |
| **Growing（当日生长中）** | `tokens >= 1,000` 且 `logicalDate === currentLogicalDate` | 按 $R$ 连续生长（L1→L7 映射），新建筑带全息扫描线入场 | 同一逻辑日内可持续累加/更新小时桶；允许小机器人互动与施工 |
| **Frozen（次日已定格）** | 跨过本地凌晨 `04:00`（`logicalDate < currentLogicalDate`） | 地貌与建筑永远定格为该日终态，面板标示「已定格」 | 查看、点击互动、邻地跳转（不可再被当天手动录入修改） |
| **Archived（已封存只读）** | 满 30 天执行星球封存后随整星归入星系 | 进入 `viewingArchive` 只读模式，顶部展示金色回看提示条 | 旋转星球、进入各块地皮回看、在 2.5D 亚克力展柜中赏玩，不可写入 |

### 3.2 小机器人（`CompanionRobot`）状态机与避障约束
- **状态枚举**：`sleep` | `patrol` | `moveToSite` | `work` | `happy` | `approachEdgeToDive` | `divingIn` | `swimSubsurface` | `surfacingOut` | `rocketLaunch` | `rocketLand`。
- **物理与避障规则**：
  1. `DioramaRenderer` 每帧过滤出除 `tuft` 和可站立岛屿（`bigTreeIsland` / `irregularIsland`）外的所有活跃地物转为 `RobotObstacle { u, v, r }`；
  2. `stepWithAvoidance` 在距离 `ob.r + 0.055` 时施加排斥 + 切向绕行矢量，并在步进后执行硬碰撞外推（`dist < ob.r` 推至 `ob.r + 0.003`）；
  3. 只有 `MEDIUM_TAXONOMY[medium].allowSubsurfaceDive === true`（`water`/`coast` 海段/`ice`/`starlight`）允许进入 `approachEdgeToDive -> divingIn -> swimSubsurface`；一旦处于水下且收到新施工工单，**必须先执行 `surfacingOut` 上浮至岸边再步行前往**，严禁瞬移。

### 3.3 持久化存储结构（`store.ts` / `.lingyu-data/state.json`）
```typescript
interface StoredPlanetProfile {
  deviceId: string;                     // 匿名设备号 dev_xxx
  planetSeed: string;                   // 当前星球种子（如 LY-2026-E268）
  themeOverride: PlanetTheme | 'auto';  // 母题覆盖
  createdAt: string;                    // 当前星球开启时间 ISO
  days: Record<string, DailyTileUsage>; // key = logicalDate (YYYY-MM-DD)
  archivedPlanets: ArchivedPlanetRecord[]; // 历史封存星球博物馆
}
```

---

## 4. 边界条件、异常处理与交互细节规范

| 场景 / 边界条件 | 系统判定与处理规则 | 预期反馈 |
|---|---|---|
| **单次有效 Token `< 1,000`** | 记录保留在 `days[date].hourly`，但 `tileIndex = null`、`lit = false` | 不消耗 30 天名额，地皮不破土 |
| **单小时上报 `> 20,000,000`** | 入口层强制 `Math.min(val, 20_000_000)` 截断 | 防止刷量或异常日志数值打爆计算 |
| **凌晨 `00:00–03:59` 编码** | `shifted = now - 4h`，归属前一天 `logicalDate` | 熬夜工作连续养同一块地皮，04:00 后正式切换下一天 |
| **在 `land/sand/lava/swamp` 点潜游** | `canDiveHere = false`，禁用预览面板潜游按钮；底层 `enterSubsurface` 返回 `false` | 按钮置灰带删除线并提示“固态/高危地壳禁止潜游” |
| **点击未点亮地皮进入生态箱** | 真实模式下展示未破土灰石地基与休眠机器人；沙盒模式下自动点亮至该位置 | 真实数据不被无意污染，沙盒随时可玩 |
| **落叶飘出板块外 / 落到地表** | 轮廓内留地 `1.6–2.4s` 后渐隐消失；飘出边界取消截停继续下坠出悬崖并淡出 | 画面绝不出现半空定格悬空落叶 |
| **沙盒模式修改种子/母题/滑块** | 仅更新内存 `tileRecords`；切换回「🌱 真实养成」后重新读取 `realSnapshot` | 真实养成数据 100% 隔离安全 |
| **未满 30 天调用 `/api/galaxy/archive`** | 若 `force !== true` 且 `litDays < 30`，服务端返回 HTTP 400 + 中文提示 | 前端展示错误原因，拒绝未满周期封存 |

---

## 5. 非功能性需求（NFR）与工程质量基线

1. **渲染性能（目标桌面端稳定 60fps）**：
   - **静态底座离屏烘焙**：地形起伏、随机轮廓、地质剖面仅在状态变更时烘焙 1 次至 `bakedBase`（`396×308`）；每帧仅拷贝 `bakedBase` 并更新动画像素（焦散、星点、粒子、精灵与机器人）。
   - **邻地异步错峰烘焙**：周边 4 块邻地黑白副本启用 `NEIGHBOR_BW_CACHE`（上限 48 项）+ 45ms 错峰定时器渲染，避免切换地皮瞬间阻塞主线程。
2. **图像采样锐度**：所有像素画布强制 `image-rendering: pixelated`（`.pixel-canvas`），14 泳道转场采用单画布 `240×140` 整数倍填充，杜绝 Retina 屏幕亚像素白线。
3. **开发/构建环境隔离**：`next dev`（端口 `3840`）使用 `.next/`，生产验证 `next build` 使用 `NEXT_DIST_DIR=.next-build`，确保验收构建不会破坏运行中的开发服务器。

---

## 6. 测试与验收标准矩阵（Acceptance Criteria）

| 模块 | 验收条件（Given / When / Then） | 自动化覆盖 / 校验方式 |
|---|---|---|
| **采集与口径** | **Given** 含 `cacheRead` 与重复 `message.id` 的日志；**When** 运行 `scanLocalUsage`；**Then** 严格去重并排除 `cacheRead`，按 04:00 切日聚合。 | [parser.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/collector/test/parser.test.ts)、[scanner.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/collector/test/scanner.test.ts) |
| **核心蓝图引擎** | **Given** 同一种子地皮从 L1 升至 L7；**When** 依次调用 `resolveTileState`；**Then** 已出现元素 `(u, v, species)` 不变且尺寸单调不减，纯水域绝不生成树/屋。 | [engine.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/packages/engine/test/engine.test.ts) |
| **精灵与调色板** | **Given** 8 种介质全部物种与 2:1 等距建筑；**When** 调用 `buildSpriteFromSlot`；**Then** 像素数 > 0 且无越界 `undefined` 调色板访问。 | [renderer.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/test/renderer.test.ts) |
| **机器人与避障** | **Given** 机器人前方存在建筑物障碍或处于固态介质；**When** 巡逻/施工或尝试潜游；**Then** 沿切线绕行永不穿模、固态介质拒绝潜游、火箭升空→缓慢着陆流转正确。 | [robot.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/test/robot.test.ts) |
| **持久化与封存** | **Given** 连续 30 个有效日入库；**When** 调用 `sealCurrentPlanetAndStartNext`；**Then** 旧星入星系、总 Token 与巅峰日准确记录、自动生成第 2 颗新星且 `litDays` 归零。 | [store.test.ts](file:///Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/test/store.test.ts) |
| **全栈构建回归** | 执行 `pnpm typecheck && pnpm test && pnpm build` | 0 TS 报错、20 项单测全绿、`.next-build` 构建成功 |
