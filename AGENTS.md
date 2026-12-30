# 灵屿（Lingyu）· 跨工具共享项目记忆与协作规范

> **本文件为 Antigravity 桌面版、Kettu（Antigravity CLI / Claude Code / Codex）共同读取的唯一项目记忆入口**（`GEMINI.md` 与 `CLAUDE.md` 均软链指向本文件，维护一处即可两边实时同步）。

---

## 一、产品定位与核心架构

- **一句话定位**：AI Coding Token 消耗驱动的 **2.5D 像素星球微缩养成与个人星系收藏产品**。每天真实 Token 消耗点亮并生长 1 块 2.5D 像素微缩地皮，集满 30 块封存为一颗专属像素星球归档进个人星系，自动开启下一颗新星。
- **项目根目录**：`/Users/zhl/.gemini/antigravity/scratch/lingyu`（原地保留，Antigravity 与 Kettu 共用同一份代码和文档）
- **Monorepo 结构（pnpm）**：
  - `apps/web/`：Next.js 15 + React 19 + Tailwind CSS 4（端口 `3840`），纯手写 Canvas 2D `Uint32Array` 像素软光栅引擎（`src/renderer/`）、本地原子持久化（`.lingyu-data/state.json`）。
  - `packages/engine/`：确定性星球引擎（30 块 Voronoi 球面地皮、7 级对数曲线、8 大地貌隔离）。
  - `packages/collector/`：本机 Claude Code / Codex 日志采集器。
  - `desktop/`：Electron 一体化桌面端 + 独立透明悬浮桌宠（`/companion`）+ 3 分钟静默采集。

---

## 二、不可逾越的 5 条核心红线

1. **Token 统计口径**：仅计 `input + output + cacheCreation`，**严格排除 `cacheReadTokens`**；单小时上限 20M，凌晨 04:00 切日，绝不上传代码或隐私原文。
2. **对数成长标定**：1k Token 破土，6M 顶满（`L1–L7` 映射奇观 4 阶 `S1–S4`）。
3. **生长位置锁定不变量**：同一地皮升级时，已出现元素的物种与位置严格锁定、单调递增，不可随机换芯或跳变。
4. **8 大地貌严格隔离**：流沙（`sand`）、液态星光（`starlight`）、岩浆（`lava`）、滨海（`coast`）、毒沼（`swamp`）、冰海（`ice`）、陆地（`land`）、纯水域（`water`）各 17 套奇观（共 **136 套 / 544 张 PNG** 已满编），跨地貌生态严禁混串。
5. **美术 QA 与测试闭环**：
   - 修改任何地皮、奇观或动效前，**必须先读取并遵守** `.agents/skills/lingyu-landmark-qa/SKILL.md`；
   - 交付前必须通过 `python3 scripts/audit_landmarks_qa.py`（0 Error / 0 Warning）、`pnpm typecheck`、`pnpm -r test` 以及实机 2.5D 渲染目视验收。

---

## 三、必读文档与历史对话索引

设计、实现或审查灵屿任一界面前，先读项目技能 [灵屿像素界面](.agents/skills/lingyu-pixel-ui/SKILL.md)；凡改动涉及小机器人出场、动作、对话或新增弹窗/引导/加载态时，必须先读项目技能 [灵屿小机器人唯一性与活人感规范](.agents/skills/lingyu-companion-robot/SKILL.md) 并确保同屏可见小机器人严格 ≤ 1。像素风覆盖界面结构、控件和状态反馈，优先从已有地貌、微缩场景、像素边框和状态栏中取材。

| 文档 | 作用 | 路径 |
| :--- | :--- | :--- |
| **产品总方案与进度日志（唯一真相源）** | 产品架构、136 套奇观进度、演进路线 | `docs/灵屿产品总方案与进度日志_v4.md` |
| **动效与界面设计方案 v5** | 原生 4 帧像素动画、点击微交互、桌宠方案 | `docs/动效规划与体验界面设计方案_v5.md` |
| **v5.1 复查 Bug 清单与产品设计** | **当前最高优先级待修 Bug 与产品设计** | `docs/antigravity-archive/灵屿v5.1复查_Bug清单与产品设计.md` |
| **Antigravity 历史对话索引与脉络** | 过往 5 条 Antigravity 对话摘要及原始 `transcript.jsonl` 查阅路径 | `docs/antigravity-archive/历史对话索引与脉络.md` |

> **查阅过往对话原话的方式**：若用户提到之前在 Antigravity 里聊过的具体细节（如某套奇观的审美反馈、3D 星球微缩版对比、桌宠需求讨论），请先查 `docs/antigravity-archive/历史对话索引与脉络.md`，再直接只读检索对应的原始 `transcript.jsonl`。

---

## 四、当前最新进度与优先待办（截至 2026-12-20）

### 已落地状态（截至 2026-12-20，v5.1 P0 全修 + 阶段一单账号链路跑通 + 阶段二分账号独立星球存储已落地）
- ✅ 8 大地貌 136 套奇观（544 张 PNG）满编，原生 4 帧机械像素动画 + 136 套点击微交互已实装。
- ✅ 3D 缩略星球最终收敛为**嵌于球面的 12-18px 微缩奇观（`6ce738d`）**，并已修复 Mac 上下拖拽反转问题。
- ✅ 已落地 Electron 一体化桌面端 + 独立透明悬浮桌宠 + 3 分钟静默采集（`788322f`）。
- ✅ **v5.1 全部 4 个 P0 Bug 已修复**（封存水位线 `planetStartDate` + `archivedDates`、0 号回忆星球机制、真实模式种子/母题 409 强锁定、Electron GUI PATH/真 PNG 托盘图标/失败诊断页/进程组清理）。
- ✅ **单账号核心链路已跑通并校准（阶段一）**：
  - `packages/collector/src/scanner.ts` 修复 Codex 重复 `token_count` 广播事件过滤（按 `total_token_usage` 精确增量）与 Claude Code 跨文件全局 `message.id` 去重；
  - `apps/web/src/server/store.ts` 实现满 30 块待封存溢出预备队列（封存时自动结转点亮下一颗新星，不丢 Token）；
  - `apps/web/package.json` 统一绑定 `127.0.0.1:3840`；新增 `POST /api/sync` 并将前端「↻ 刷新同步」按钮接入真实本地日志扫描。
- ✅ **分账号独立星球存储架构已落地（阶段二）**：
  - 新增 `apps/web/src/server/accounts.ts`、`/api/accounts` 与前端 `AccountSwitcherModal.tsx`，每个账号拥有完全独立的星球存档（`default` 兼容原 `state.json`，其余账号物理隔离在 `.lingyu-data/accounts/<id>/state.json`）、专属星球类型/母题、独立个人星系与专属 CLI 同步令牌（`pnpm collect -- --token <syncToken>`）；
  - 新增 `supabase/migrations/0002_multi_account_v5.sql` 补齐云端多账号字段与 RLS 行级安全隔离策略，全量测试 `30/30`、`typecheck`、`build`、QA 巡检 `0 Error / 0 Warning` 均通过。

- ✅ **美术 Skill v2 升级与 16 套奇观融合落地（`925ca6e`）**：
  - `.agents/skills/lingyu-landmark-qa/SKILL.md` 升级为「按题材双轨分流 + 程序化 2:1 底座 + 有机地貌裙边融合 + 无描边体素生物主体 + 8 地貌 CIE-Lab 母色板锁定」正向生产流；
  - `scripts/import_ai_landmark.py` 沉淀全 8 地貌母色板锁色与 `draw_biome_foundation_skirt` / `add_biome_bottom_underglow`；`scripts/audit_landmarks_qa.py` 新增半透明糊边与色键残留检查；
  - 熔岩凤凰（`magma-phoenix-pyre-nest`）S1–S4 完成混合体素标杆替换，全 8 地貌 15/15 套 P1 底座有机融合全部收口（剩余 15 套 P0 生物体素待生图配额重置后分批推进）。
- ✅ **v5.1 剩余 P1/P2 体验与安全优化已清零**：
  - 新增 `apps/web/src/server/requestGuard.ts` 为全部 6 个本地写接口接入防跨站 CSRF 校验（并限制生产环境 `force` 强制封存）；
  - `apps/web/src/server/store.ts` 落地进程内按账号串行写队列锁（`withAccountWriteLock`）与手动录入真实模式标记（`/api/usage/manual` 仅允许今日补录并透传 `hasManualEntries` 至界面与分享海报）；
  - `CompanionWidget.tsx` 落地 16fps 节能节流（拖拽 30fps / 隐藏自动暂停）+ `ImageData` 零分配复用 + 网页端真同步；`GalaxyView.tsx` 新增「样板」角标并在有真实封存星时自动隐藏样板。
- ✅ **对外 Demo 转化改版 + 零后端 3D 分享页 + 每日定格回顾卡已上线（2026-12-21）**：
  - 战略聚焦 Claude Code / Codex 零配置开发者内测（暂缓高摩擦国内网关与浏览器插件）；
  - 新增 `packages/engine/src/shareCodec.ts` 与 `apps/web/src/app/share/page.tsx`（`SharedPlanetView.tsx`），纯前端 URL 编码还原可 360° 旋转的 3D 只读星球与 30 块微缩奇观（`https://lingyu.dandantv.site/share#p=...`），`ShareCardModal` 集成一键复制链接与真实 GitHub 徽章跳转；
  - 重构线上 `LINGYU_PUBLIC_DEMO=1` 公开体验态：顶栏精简去重、消除首页 `今日 0 Token` 穿帮、新增 5 秒「⚡ 模拟今日写代码暴涨 Token（S1→S4）」互动钩子；`/companion` 桌宠演示态与首页对齐（同种子 `LY-2026-A7` / `18/30` 天、内置 `⚡ 涨 Token` 互动、零 404 请求与非命令行提示）；
  - 新增 `YesterdayRecapModal.tsx`（真实模式次日首次打开自动弹出「🎞️ 昨日 04:00 定格回顾卡」+ 小机器人施工日记，每逻辑日仅弹一次）；`desktop/main.cjs` 静默采集联动 `accounts.json` 当前激活账号；全仓测试 `33/33` 通过并同步发布至 `https://lingyu.dandantv.site`。

- ✅ **分享视觉延伸到首页与每日回顾**：双主题像素海报和只读 3D 展馆已接入公开版；首页用靛蓝面板展示 S1–S4 演示进度，结束后可直接生成分享链接。真实模式的「昨日定格」改为暖米白拍立得，以现有地皮渲染、日期、地貌和有效 Token 为主。已用临时档案验收手机布局与分享入口。

- ✅ **像素分享精简版已发布（2026-12-21）**：保留像素画面与双主题，正文、按钮和关键数字改用常规字体，收起长结语和重复说明。公开站两个域名的首页、分享页、桌宠演示与 136 套奇观注册表均核验为本次产物。桌面端发包现状和下一窗口入口见 `docs/DEV_HANDOFF.md`。

- ✅ **邮箱注册内测（0.1.1）**：桌面端接入 Supabase Auth 邮箱注册、确认和重发，已用本地邮件及安装包测试完整链路。托管回跳地址已配置，邮件实际投递待验收，详见 `docs/DEV_HANDOFF.md`。

- ✅ **注册前成长引导（0.1.2）**：采用真实液态星光地皮和 3D 星球，区分当日奇观生长与 30 块成星。支持跳过、已有账号登录和重看。原创像素星球图标已随安装包验证。

- ✅ **成品地皮首屏（0.1.3）**：注册前展示现有满阶「珊瑚白崖灯塔」的真实渲染，直接邮箱注册，成长演示可选。应用图标换为带双色星轨的立体像素星球。

- ✅ **Web 公开体验与 macOS 0.1.4 终版同步覆盖发布（2026-12-22）**：首屏今日地皮、三步引导、成长刻度、滨海钓鱼、Safari 浮窗拖动及 136 套终版清透奇观资产已全部同步覆盖。公网双域名（`https://lingyu.dandantv.site` / `https://lingyu-pi.vercel.app`）已部署并通过 16 项端点逐字节校验；Apple Silicon 安装包 `desktop/dist/Lingyu-0.1.4-arm64.dmg` 已重打覆盖（SHA-256 `6b06d3cd...`）并清理旧版备份。发布包、验收边界和待办见 `docs/上线任务表.md` 与 `docs/DEV_HANDOFF.md`。

- ✅ **四幕互动像素短片引导 + 全局渲染性能优化（2026-12-22）**：
  - 新增统一互动剧场组件 `apps/web/src/components/GrowthStoryStage.tsx`，接入注册前首屏（`CloudGrowthIntro.tsx` 打开即播第 1 幕）与工作台弹窗（`OnboardingModal.tsx`），全链路支持「观看引导 / 从头观看引导 / 跳过引导」；
  - 通过 Kettu 官方 `kling-ai` MCP（可灵 4.5 首尾帧）结合灵屿真实渲染帧生成 3 段衔接短片（`apps/web/public/assets/story/act1-drop.mp4`、`act2-grow.mp4`、`act3-planet.mp4`）：**1. 凝滴**（像素键盘敲码 → 液态 Token 数字流凝成水滴坠落点亮 S1）→ **2. 生长**（持续滴灌原地长至 S4 珊瑚白崖灯塔）→ **3. 成星**（近景拉远、30 块多地貌汇流拼成 3D 星球）→ **4. 启程**（30/30 成熟星逐块退化归零为 0/30 空白星，再像谷歌地图般俯冲放大切入第 1 块初始地皮，衔接日常 3 步接收说明）；
  - 修复全局操作与弹窗卡顿：为 `LingyuStudio.tsx` 与 `SharedPlanetView.tsx` 的 `StageWideIsoGrid`（16fps + 节点降采样）、`DioramaRenderer`（24fps）、`PlanetRenderer`（拖拽 30fps / 静息 20fps + 移除每帧 `syncedPlanet` 重复分配）接入帧率节流，并在任意弹窗打开（`anyModalOpen`）或页面切后台（`document.hidden`）时暂停底层渲染；抽离独立 `FreezeCountdownText` 消除每秒根组件全量重渲染；全仓 `typecheck` 与 `35/35` 单测通过。

- ✅ **v6 星球视觉大升级 + 首次领养命名锁定 + 每日一句话与卡片总结（2026-12-23）**：
  - **星体形态、光影与高低起伏**：`packages/engine/src/planet.ts` 与 `apps/web/src/renderer/planetRenderer.ts` 实装全部 6 种 2.5D 星体形态（`sphere` / `oblate` / `rocky` / `rounded_cube` / `crystal_poly` / `terrace_belt`）、4 种真实大气层（`none` / `thin` / `thick` / `nebula`）与 5 种恒星光色（含 `binary` 双星双色补光），大幅拉大 8 地貌板块海拔阶梯（`-3.2px ~ +14px` 平滑斜坡收口 + Voronoi 阶梯侧壁暗边）；
  - **微缩奇观法线旋转贴合 + 夜灯**：升级 `buildPlanetMiniatureSprite`（16–24px 高可读轮廓 + 1px 像素描边）与 `drawAlignedMiniature`（最近邻逆向旋转沿球面法线 `(rx, ry)` 牢牢扎根地表 + 夜半球城市灯火微呼吸光晕 + 选中光标/今日脉冲信标）；
  - **星布谷地风环绕物库与环影**：实装 5 种行星环（宽颗粒环/双层卡西尼环均带**星球表面真实环影**、小行星碎岩带、星布谷地风飘逸像素云朵星河带、戴森进度纤环）与 8 套像素环绕物精灵（漂浮迷你小岛、环形山月球、冰晶碎月、像素飞艇、彩色热气球、复古天文台、拖尾彗星、星海灯塔浮标）；
  - **首次领养命名动画（锁定不可改）**：新增 `PlanetAdoptionModal.tsx` 与 `POST /api/planet/name`（`store.ts` 持久化 `customPlanetName` + `planetNameLocked`，已锁定时返回 409，封存开新星自动解锁）；
  - **每日一句话记录与卡片总结**：新增 `POST /api/tile/note` 与 `summarizeDailyNotes`，接入地皮详情栏、昨日定格回顾卡、分享海报卡片与 3D 分享页（`shareCodec.ts` 向后兼容扩展）；全仓 `typecheck`、`38/38` 单测、Next.js 生产构建、`audit_landmarks_qa.py`（0 Error / 0 Warning）与浏览器实机截图验收全部通过。

- ✅ **v6.1 复古电视游戏机像素 UI 重构 + `/lab` 隔离 + 64 星类 2D 物理扭蛋机 + 性能优化（2026-12-23）**：
  - **前后端物理隔离与复古游戏机外壳**：输出 `docs/PRD_灵屿前端重构与信息架构_v6.md`，将全部调试/美术验收能力抽离至独立路由 `/lab`；纯净用户端 `/`、`/companion`、`TimelineModal`、`AccountSwitcherModal`、`AccountSettingsDrawer`、`GalaxyView` 全部统一为「日间暖米白 SNES 主机壳 × 夜间深靛蓝街机壳」像素框架（CRT 扫描线默认关，菜单可选；移除人为钓鱼按钮；云端退出登录收进设置抽屉；补录替换为 `POST /api/feedback` 用户反馈提交）；
  - **8×8 = 64 种星球种类 + 2D 刚体物理圆形像素大扭蛋机**：新增 `packages/engine/src/archetypes.ts`（64 种主次地貌组合与唯一文艺命名，真实驱动 30 块球面地皮），新增程序化圆形像素扭蛋机贴图 `apps/web/public/assets/gacha-machine.png`，在 `PlanetAdoptionModal.tsx` 落地 2D 刚体圆球重力碰撞物理 + 1.2 秒短促搅拌出蛋滚落放大至正中授名台；
  - **四幕引导去水印与自动连播 + 简洁地皮命名 + 个人星系区分回忆星**：重写 `GrowthStoryStage.tsx` 为自然玩家视角文案并实现 1→2→3 幕自动连播；去除奇观名前缀拼接并将 `潮汐寄居蟹巨壳镇` 简名为 `寄居蟹壳镇`；修复星系未显示自定义星名 Bug，并将 0 号回忆星与正式 30 天封存星分离；
  - **全面性能优化与回归**：`dioramaRenderer.ts` 落地单遍高度图与 `TILE_VISUAL_CACHE`（160 项 LRU），`planetRenderer.ts` 落地深空星河云雾/远景星系与日间日晕静态 `Uint32Array` 预烘焙（`0.03ms memcpy`）+ 日间缓移陨石带；修复全仓 `rAF` 首帧负 `dt` 越界 Bug；新增 `LICENSE`（MIT）与 `.github/ISSUE_TEMPLATE/`；全仓 `typecheck`、`39/39` 单测、`audit_landmarks_qa.py`（0 Error / 0 Warning）与 Vercel 公网双域名同步部署全部通过。

- ✅ **v6.1.1 跨设备深度性能优化与线上发布（2026-12-24）**：
  - **3D 星球渲染引擎 `PlanetRenderer` 架构级提速**：新增 320×160 球面预烘焙查找表（`SPHERE_LUT_CACHE`，LRU 12 颗星），将形态半径、有机扭曲边界、平滑海拔、精确点击命中与云层密度一次性烘焙缓存，主循环改为 `O(1)` 查表 + 零 GC 标量着色（单帧降至 `~8ms`）；
  - **地皮渲染器 `DioramaRenderer` 切屏与缩略图加速**：消除 `loadState` + `rebuildSprites` 双倍烘焙，新增 `BAKED_BASE_CACHE`（24 块静态底盘 LRU，切回已看地皮 `~0.6ms`）、1D 轮廓边表（`getFootprintEdgeLut`）、预计算地基高度（`buildHeightCtx`）与 2×2 高度采样；修复 `landmarkStore` 订阅误触发（`awaitingLandmarkAssets` 过滤其他 29 块地皮 PNG 解码事件）；30 块地皮缩略图构建由 `424ms` 降至 `150ms`；
  - **扭蛋抽取、地皮互换与全仓动画节流**：`PlanetAdoptionModal` 改为打开即后台分片预热 30 块地皮、进入 `dispensing` 立即停掉隐藏物理画布并启用 GPU 合成层；`StageWideIsoGrid` 改为预分配 `Uint32Array` 批量光栅化；`PixelCornerNeighborBlock` 将径向渐隐烘焙进缓存像素并移除 4 层实时 28px 高斯 `drop-shadow`；补齐 `SealCeremonyModal`（24fps）、`PixelLaneTransition`（45fps）及 `wiping` 期间后台画布暂停；全仓 `typecheck`、`39/39` 单测与线上双域名同步部署通过。

- ✅ **v6.2 P0 三件套落地（多工具本地采集底座 + 像素风 AI 用量看板 + 分享隐私脱敏默认开关，2026-12-25）**：
  - **多工具零配置本地采集与看板指标底座**：`packages/collector/src/parser.ts` 与 `scanner.ts` 在 100% 兼容 Claude Code / Codex 增量缓存逻辑基础上，新增 **Gemini CLI**、**OpenCode**、**Cline / Roo Code** 纯本地解析器（缺省目录静默跳过、不读 Keychain、不读对话原文），并聚合 `UsageInsightsSummary`（按工具/模型族拆分、近 1 小时燃烧速率 `tok/min`、缓存命中量、离线静态价目表估算等效 API 价值 USD），严格保持地皮成长口径不变（排除 `cacheReadTokens`）；打通 `store.ts`、`cloud.ts`、`/api/sync`、`/api/usage/hourly` 持久化与旧存档向后兼容；
  - **像素风 AI 用量看板弹窗**：新增 `apps/web/src/components/UsageDashboardModal.tsx` 并在 `LingyuStudio.tsx` 顶栏接入「看板」入口（纳入 `anyModalOpen` 节能暂停底层 Canvas），展示今日实时概览（有效 Token / 燃烧速率 / 等效 API 价值 / 缓存命中量）、30 天地皮活跃热力图与连续活跃天数、工具 & 模型族 12 格像素分格进度条、本机自动发现工具徽章与底部隐私声明；公开 Demo 态自动联动示例分布；
  - **分享隐私脱敏默认开关**：`ShareCardModal.tsx` 新增「隐藏 Token 数值（隐私模式）」像素拨片开关（默认开启），竖版/横版海报、GitHub 徽章与配文实时替换数值为成长阶梯与当前奇观；`packages/engine/src/shareCodec.ts` 向后兼容扩展 `hideMetrics`（`hm: 1`，旧链接默认 `false`），`SharedPlanetView.tsx` 同步隐藏所有具体 Token 数值；全仓 `typecheck`、`43/43` 单测、`@lingyu/web` 生产构建与浏览器日间/夜间/390px 窄屏实机验收全部通过。
- ✅ **v6.2 阶段 B 落地（桌面端微缩自转星球挂件与仅菜单栏模式 + 深空像素天文测绘仪三选一领养与公开 Demo 闭环，2026-12-25）**：
  - **桌面端微缩自转星球挂件 + 仅常驻菜单栏模式（Task B1）**：`desktop/runtime-utils.cjs`、`desktop/main.cjs` 与 `desktop/preload.cjs` 新增 `desktop-prefs.json` 原子偏好持久化、macOS 托盘开关「隐藏 Dock 图标（仅常驻菜单栏）」（`app.dock.hide()/show()`）与「微缩自转星球挂件（Mini Orbit）」窗口态（无边框透明、不抢焦点、自由拖动 + 顶/左右 28px 柔和边缘吸附、单击唤起主工作台、悬停动态展开气泡区）；`apps/web/src/components/CompanionWidget.tsx` 复用 `PlanetRenderer`（14fps 低功耗、`ImageData` 零分配）渲染 ~56px 清晰自转星球与悬停信息气泡（星名 / 今日有效 Token / 近 1h 燃烧速率 / S1–S4 四格进度条），并在 Web `/companion` 支持一键切换「微缩自转星球 ↔ 完整陪伴小窗」；
  - **深空像素天文测绘仪三选一领养 + 未体验地貌优先权重 + 公开 Demo 闭环（Task B2）**：`packages/engine/src/planet.ts` 新增确定性 `generateAdoptionCandidates(baseSeed, planetNumber, seenMedia?)`（严格保证 3 颗形态与主地貌互异，优先抽选未体验/低频地貌并输出 `hasUnseenBiome` 标记）；`apps/web/src/server/store.ts` 与 `POST /api/planet/name` 扩展可选 `candidateIndex`（0|1|2）永久锁定与 409 防重锁并向后兼容旧客户端；彻底重写 `apps/web/src/components/PlanetAdoptionModal.tsx` 为去卡片化的精密深空像素天文测绘仪（单一主镜筒 360° 观测 + 纯 Canvas 星海巡航与 0.2s 光学像素对焦 + 底部 3 枚极简轨道雷达槽）；`LingyuStudio.tsx` 公开 Demo 接入「🔭 勘探我的专属星」与 `sessionStorage` 持久化及一键「恢复默认演示」，首页、3D 星球、模拟成长与分享海报及 `/share#p=...` 链接实时带名同步；全仓 `typecheck`、`47/47` 单测、`@lingyu/web` 生产构建与无头 Chrome 桌面/390px 实机验收全部通过。
- ✅ **v6.2 细化优化（深空测绘仪 2.75 秒巡航三标锁三星 + 第 6 工具 Antigravity / Kettu 零配置接入，2026-12-26）**：
  - **深空星海巡航节奏与三标依次锁三星**：`PlanetAdoptionModal.tsx` 将 `scanning` 阶段拉长至 `2.75s`（`0.0s–1.2s` 异形展示星平缓巡航、`1.2s–2.25s` 3 颗真实候选星依次滑入左/中/右停靠位并由 `01`/`02`/`03` 三枚独立 1px 雷达标框伴随光学像素锐化依次锁紧、`2.25s–2.75s` 定格 `3/3 TARGETS LOCKED` 后平滑切入观测台）；
  - **零配置采集器第 6 工具 Antigravity / Kettu**：`packages/collector` 新增 `antigravity` 工具源（扫描 `~/.gemini/antigravity-cli/brain` 与 `~/.gemini/antigravity/brain`，严格仅匹配 `transcript.jsonl` 跳过 `transcript_full.jsonl` 防重，有效 Token 严格排除 `cache_read_tokens`），同步接入 `/api/sync`、`LingyuStudio.tsx`、`cli.ts` 与 `UsageDashboardModal.tsx`（6 大工具完整展示）；补充防重合成夹具单测并完成本机 7 天干跑与无头浏览器截图验收，全仓 `typecheck`、`48/48` 单测与 `@lingyu/web` 构建通过。

- ✅ **v6.2 上线前终审与 Kettu 看板规范升级（2026-12-26）**：
  - **AI 用量看板对齐 Kettu 本地规范**：`packages/collector/src/parser.ts` 扩展 `UsageInsightsSummary` 与 `estimateEntryCacheSavedUsd`，补齐缓存节省估算（USD）、输入/输出/缓存写入/缓存读取构成、请求数与单次均量、今日 24 小时用量与 30 天同时段均线/最忙时段、同比昨日同一逻辑时刻（无昨日基数安全返回 `null`）；`UsageDashboardModal.tsx` 落地「来自缓存 · 节省 `$x.xx`」与 24 格三色像素分段条、24 小时像素柱状图 + 30 天虚线均线 + 最忙时段标注、同比昨日徽标与底部透明规范脚注，公开 Demo 态全联动；
  - **上线前全栈体检与 P0/P1 修复**：根治「从个人星系或弹窗叠加时打开分享海报观测窗空白」Bug（`LingyuStudio.tsx` 保障首帧必绘 + `ShareCardModal.tsx` 无可见像素时离线即时渲染真实星球兜底）；修复 `CompanionWidget.tsx` 分享弹窗未传 `sharePayload` 导致隐私拨片不联动及弹窗打开未暂停渲染；修复 `/api/feedback` 在 Vercel 只读文件系统写盘 500 EROFS 与 `store.ts` 老 `state.json` 缺省 `hourly`/`days: null` 崩溃；统一按钮断舍离与名实相符（修正 `重看深空测绘仪`、跳过新手引导不再强弹测绘仪、去除 Demo 下拉菜单重复项、`SealCeremonyModal` 显示自定义星名并适配 390px 窄屏与 ESC 关闭）；
  - 全仓 `typecheck`、`50/50` 单测、`audit_landmarks_qa.py`（0 Error / 0 Warning）、`@lingyu/web` 生产构建、`desktop/*.cjs` 语法检查与无头 Chrome 生产实例全动线/海报/390px 窄屏验收全部通过（0 console error / 0 pageerror / 0 network >= 400）。
- ✅ **v6.2 闪屏根治与统一像素加载/失败重试态上线（2026-12-26）**：
  - 新增统一轻量像素加载等候与失败重试组件 `apps/web/src/components/PlanetLoadingStage.tsx`（含桌宠微缩态 `MiniOrbitLoadingRing`）与纯函数状态机 `apps/web/src/lib/planetStageState.ts`；
  - 一次性根治 4+1 处加载/刷新/失败误闪默认示范星（`LY-2026-A7`）问题：`LingyuStudio.tsx` 补齐 `initialLoadState`、切换账号加载态与公开 Demo `demoHydrated` 门控（且已有真实星时刷新失败原地保留）；`CompanionWidget.tsx`（`/companion`）完整态与微缩态全面接入等待/失败重试态；`SharedPlanetView.tsx`（`/share#p=...`）移除首帧回退构造改为 `resolved` 门控解码；`CloudAccountGate.tsx` 同步收口鉴权 `loading` 态避免已登录用户刷新或新标签页闪出公开 Demo；
  - 补充 `apps/web/test/planetStageState.test.ts`（5 项状态机回归用例），全仓 `typecheck`、`55/55` 单测、`@lingyu/web` 生产构建与无头 Chrome CDP 实机验收（`/share#p=...`、公开 Demo 刷新、真实模式延迟/500 拦截与重试恢复，0 console error / 0 pageerror）全部通过，并同步部署至公网双域名。
- ✅ **v6.2 全站命名与去 AI 味文案精修重构（2026-12-26）**：
  - **136 套奇观名重写**：精修 `apps/web/public/assets/landmarks/registry.json` 全部 136 套展示名至 3–6 字自然好念的温暖绘本风（如 `驼铃古驿`、`丹霞石拱`、`星尘八音盒`、`琉璃花房`、`镜水梯田`、`冰雕雪宫`、`赤莲火原`、`破冰鲸尾`、`白熊浮冰`、`南瓜雾田`、`黑曜锻坊`），严格不改动 `id`、`medium`、`file` 与目录结构，并清理 `subtitle`/阶段标签中的 AI 味禁用词；
  - **64 星类与星体标签重写**：重构 `packages/engine/src/archetypes.ts` 8×8 星类为 64 个互不重名的 3 字清透星名（`绿野星`、`晴湾星`、`青屿海`、`珊瑚角`、`银汐滩`、`星尘海` 等），同步精修 `planet.ts`、`epilogue.ts`、`palettes.ts` 的形态/星环/环绕物/母题与分享结语文案；
  - **全站 17+ 前端组件文案过筛**：逐文件精修 `LingyuStudio`、`PlanetAdoptionModal`、`UsageDashboardModal`、`ShareCardModal`、`SharedPlanetView`、`CompanionWidget`、`GalaxyView`、`TimelineModal`、`SealCeremonyModal`、`YesterdayRecapModal`、`OnboardingModal`、`CloudGrowthIntro`、`GrowthStoryStage`、`AccountSettingsDrawer`、`AccountSwitcherModal`、`MemoryPlanetOfferModal`、`CloudAccountGate`，收短按钮至 2–5 字并消除机械/翻译腔；
  - 补充 64 星类与 136 奇观唯一性及无禁用词单测断言，全仓 `typecheck`、`56/56` 单测、`audit_landmarks_qa.py`（0 Error / 0 Warning）、`@lingyu/web` 生产构建全部通过并同步部署公网双域名。
- ✅ **v6.2 macOS 0.2.0 候选包重打与对外发布文案收口（2026-12-26）**：
  - `desktop/package.json` 版本号由 `0.1.4` 升至 `0.2.0`，在主工作区重打 Apple Silicon 安装包 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`129,734,543` 字节 / 约 `123.7 MiB`，SHA-256：`28b8a45bc7164c9e0e2e9d73caf435704816a2a5db83e34332eed049edeecfd8`）并清理旧版 `0.1.4` 临时包；
  - 挂载镜像校验通过：`Info.plist` 为 `0.2.0`、包内 `registry.json` 与源码 136 套逐字节一致（含 `驼铃古驿`/`镜水梯田`）、Web standalone 与 `app.asar` 已含最新 6 工具采集、4 方向球面邻接强连通修复（`resolveDirectionalNeighbors`）、地皮 30 格悬停抽屉与 `MiniOrbit` 微缩挂件；
  - 同步更新 `docs/发布文案.md`（观猹 Watcha、小红书/即刻、V2EX/GitHub README 三渠道）、`docs/DEV_HANDOFF.md` 与 `docs/上线任务表.md`，`pnpm typecheck` 与 `pnpm -r test`（56/56）全绿。
- ✅ **v6.2 地皮四方向球面全连通修复 + 30 格悬停抽屉 + README 同步（2026-12-26）**：
  - **4 方向球面邻接连通修复**：在 `packages/engine/src/planet.ts` 新增纯函数 `resolveDirectionalNeighbors(tiles, currentIndex)`，基于当前地皮球面中心局部切平面 `(East, North)`（极点 `|cy| > 0.96` 安全回退）从最近 8 个邻地中匹配西北/东北/西南/东南 4 块互不重复的真实邻接块，并内置正反向 BFS 强连通保障；替换 `LingyuStudio.tsx` 原有 `neighborTiles` 截断排序（兼容 `viewingArchive`），并在 `packages/engine/test/engine.test.ts` 新增 30 颗随机种子星球 30/30 全连通 BFS 单测；
  - **地皮界面右侧 30 格悬停快捷抽屉**：在 `LingyuStudio.tsx` 地皮视图（含回看封存星）右缘新增复古像素竖向拉手与 5×6 像素方阵抽屉（延续日间暖米白 SNES × 夜间深靛蓝街机壳风格），支持桌面端悬停平滑拉出与移动端点击展开/收起，展示 1–30 编号、地貌实色/未点亮虚线格、当前高亮边框、今日「今」标记与悬停预览条，点击任意格复用火箭跃迁动效一键直达；
  - **GitHub 推送收口**：将 `README.md` 同步更新至 `v6.2`（6 大工具离线采集、Kettu 规范像素 AI 用量看板、微缩自转星球挂件与仅菜单栏模式、深空测绘仪 2.75s 三标锁三星、隐私默认脱敏分享、`v0.2.0` macOS 安装包与公网链接），收口 `AGENTS.md` 并完成全量测试、无头 Chrome 实机验收、主分支快进合入与公网双域名部署。
- ✅ **v6.2 上线终极封版（8 大地貌联动白噪音 × 轻柔 Lofi 引擎 + 高辨识度 4 奇观 OG 封面 + 双视角升级版分享海报，2026-12-27）**：
  - **纯 Web Audio API 地貌声景 × Lofi 氛围乐引擎**：新增 `apps/web/src/audio/ambientEngine.ts`（SSR 安全、零外链音频、默认静音、`localStorage` 持久化偏好、完整节点/定时器清理），内置 8 大地貌专属环境白噪音（1.2s 平滑交叉淡入淡出）+ 昼夜自适应柔和五声电钢琴 Lofi 和弦垫音 + 极克制微交互音效 `playUiChime('lock' | 'grow' | 'select')`；新增 `apps/web/src/components/AmbientSoundControl.tsx`（顶栏 1 枚像素喇叭按钮 + 自动边界对齐声景浮层），接入 `LingyuStudio.tsx` 与 `CompanionWidget.tsx` 完整态，并补齐 `apps/web/test/ambientEngine.test.ts` 单测；
  - **OG / Twitter 社交转发元信息与 4 奇观像素封面**：补全 `apps/web/src/app/layout.tsx` 与 `/share/page.tsx` 的 OpenGraph / Twitter `summary_large_image` 元信息，程序化合成 1200×630 高锐度像素封面 `apps/web/public/og-cover.png`（4 套真实 S4 奇观 `NEAREST` 清晰拼贴 + 星球轨道徽记），并更新 `docs/发布文案.md`；
  - **双视角分享海报升级（`ShareCardModal.tsx`）**：主观测窗右下角新增像素切角「奇观特写微距小窗」（真实奇观 PNG + 1px 引线标注）、右上角新增日间星际邮戳 / 夜间天文台观测徽章、二维码引导文案升级为「扫码 360° 转动这颗像素星球」；全量 `typecheck`、`61/61` 单测、`audit_landmarks_qa.py`（0 Error / 0 Warning）、`@lingyu/web` 生产构建与无头 Chrome 桌面/390px 窄屏/海报实机验收全部通过；已部署公网双域名（`/`、`/share`、`/companion`、`/og-cover.png` 均 HTTP 200），并在主工作区重打最终版 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`129,849,115` 字节 / 约 `123.8 MiB`，SHA-256：`a4633d7ff4d184c582bae727f071c914ddc04123ba34fe097a7c12b9dfccdf8e`）。
- ✅ **v6.2 8 大地貌 ASMR 自然声景深度重构（2026-12-27）**：
  - **暖色主总线保护与音量回调**：重构 `apps/web/src/audio/ambientEngine.ts`，默认音量下调至 `0.35`、环境音内部基准增益下调约 60%（`0.88 → 0.35`），全部噪声底改用无缝循环去直流布朗噪声（`-6dB/oct`）为主、彻底弃用原始白噪声，各地貌输出串联双级温暖低通（`380Hz–1380Hz`，`Q ≤ 0.68`）+ 柔和软限幅（`DynamicsCompressorNode`），彻底消灭 >2kHz 高频嘶声；
  - **8 大地貌专属 ASMR 自然声景 + 远方鸟鸣 + 柔化 Lofi**：落地 `水域 · 远海缓浪`（12s 双 LFO 深海缓浪 + 远方海鸟轻鸣）、`滨海 · 潮拍礁岸`（7–10s 潮涌拍岸与 2.5s 退潮细浪 + 远方海鸥轻鸣）、`毒沼 · 暖沼咕嘟`（圆润 150→420–520Hz 水泡声）、`陆地 · 林风拂叶`（低风 + 6–10s 阵风叶响 + 远方林鸟轻啾）、`流沙 · 沙漏细流`（温暖细沙流呼吸）、`岩浆 · 熔流低涌`（65–200Hz 粘稠翻涌 + 低沉热泡）、`冰海 · 冰川轻吟`（极轻低风 + 空灵五声冰晶泛音）、`星海 · 深空星息`（零噪双音宇宙共鸣 + 星尘柔铃），同步柔化 Lofi 电钢和弦低通至 `850–940Hz`；全仓 `typecheck`、`62/62` 单测、`@lingyu/web` 构建与无头 Chrome 实机验收全绿；已同步部署公网双域名（`https://lingyu.dandantv.site` / `https://lingyu-pi.vercel.app` 均 HTTP 200），并在主工作区覆盖重打最新 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`129,883,034` 字节 / 约 `123.9 MiB`，SHA-256：`af74662454197f0ffb7511087910dd56c09cf64ca1310a634f344390bb37a979`）。
- ✅ **v6.2 顶栏去重与四分组「设置」抽屉重构（2026-12-27）**：
  - **顶栏唯一入口收口（`LingyuStudio.tsx`、`PixelIcons.tsx`）**：彻底移除 `moreMenuOpen`、右上角 `···` 下拉菜单及左侧重复账号胶囊，统一收敛为右上角唯一像素齿轮「设置」按钮（窄屏纯图标、云端已连接时带克制绿点），真实模式与公开 Demo 态均点击一步滑出设置抽屉；
  - **四分组「设置」抽屉重构（`AccountSettingsDrawer.tsx`）**：主标题精简为「设置（账号、记录与画面偏好）」，划分为 **01 账号与同步**（本地/云端账号与本机用量同步；公开 Demo 展示清爽「云端账号」引导卡且不显示无效同步按钮）、**02 记录与回顾**（30 天时间轴、昨日回顾）、**03 星海与引导**（星海观测仪、重看引导）、**04 画面与反馈**（新增像素拨片开关 `CRT 扫描线 OFF / ON` 与折叠展开「问题反馈」）；支持 `Escape` 与遮罩关闭；
  - 全仓 `typecheck`、`62/62` 单测、`@lingyu/web` 生产构建与无头 Chrome 4 套实机验收（本地/公开 Demo × 1280px/390px 窄屏，`0` 横向溢出、`0 console error / 0 pageerror`）全部通过；已同步部署公网双域名（`https://lingyu.dandantv.site` / `https://lingyu-pi.vercel.app` 均 HTTP 200），并在主工作区覆盖重打最新 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`129,883,431` 字节 / 约 `123.9 MiB`，SHA-256：`371ba13e0151ff4a0c97645a94be4081d07741fafc7cc9917a5bfbaa593dae9c`）。
- ✅ **v6.2 上线收口：设置抽屉「请灵屿喝杯咖啡」赞赏面板 + 公网专属 Umami 无 Cookie 埋点（2026-12-27）**：
  - **克制赞赏面板（`AccountSettingsDrawer.tsx`、`PixelIcons.tsx`）**：将微信赞赏码拷贝至 `apps/web/public/assets/wechat-sponsor-qr.jpg`，在设置抽屉最底部「问题反馈」下方新增同款 `px-deck-well` 折叠面板（默认折叠、不弹窗、不在顶栏暴露），配像素咖啡杯图标、两句真诚文案、居中 `184×184` 硬边像素框清晰二维码及底部自愿说明；展开时触发 `sponsor_expand` 事件；
  - **公网专属 Umami 轻量埋点（`apps/web/src/lib/analytics.ts`、`UmamiAnalytics.tsx`、`layout.tsx`）**：接入 `https://cloud.umami.is/script.js`（默认 Website ID `0261849e-9069-418c-8c48-b84fa58d278f`，支持 `NEXT_PUBLIC_UMAMI_WEBSITE_ID` 覆盖或 `off` 关闭，`data-domains="lingyu.dandantv.site,lingyu-pi.vercel.app"`）；严格按 `window.location.hostname` 白名单与 `!window.lingyuDesktop?.isDesktop` 双重守卫，确保 macOS 桌面端与 `localhost` / `127.0.0.1` / `[::1]` 绝对不加载脚本、零外发请求；接入 `demo_grow_click`、`adoption_complete`、`share_action`、`sound_toggle`、`sponsor_expand` 及强类型 `download_dmg_click` 共 6 个零隐私核心漏斗事件；
  - 补齐 `apps/web/test/analytics.test.ts`（4 项隔离与派发单测），全仓 `typecheck`、`66/66` 单测、`@lingyu/web` 构建及无头 Chrome 日间/夜间/390px 窄屏实机验收通过（本地零 `cloud.umami.is` 请求、`0 console error`）；已部署公网双域名（`/`、`/assets/wechat-sponsor-qr.jpg` HTTP 200 且公网正常挂载 Umami），并重打最新 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`129,936,062` 字节 / 约 `123.9 MiB`，SHA-256：`3369fa737e6c394462557bc60a56e91442c1996908561ae081d5bdcc7d6a9124`，挂载冒烟通过）。
- ✅ **v6.2 上线前终极全维打磨、联系作者邮箱与 UI/美术主动精修（2026-12-28）**：
  - **联系作者邮箱（`AccountSettingsDrawer.tsx`、`PixelIcons.tsx`）**：在「04 画面与反馈」问题反馈下方新增带像素信封图标的常驻联系栏 `联系作者：421467016@qq.com`（支持 `mailto:` 直链与一键复制→「已复制」状态切换），折叠/展开问题反馈均清晰可见，桌面与 390px 窄屏零溢出；
  - **性能与资源释放隐患清零**：`ambientEngine.ts` 静音淡出后自动 `AudioContext.suspend()` 降功耗（补齐回归单测）；`PlanetAdoptionModal.tsx` 消除 0.2s 光学对焦 `rAF` 内逐帧 `createElement('canvas')` 分配并支持 `Escape` 关闭；`LingyuStudio.tsx`、`ShareCardModal.tsx`（含 `Escape` 关闭）与 `SharedPlanetView.tsx`（补齐卸载 `dioramaRef.dispose()`）全部收口定时器与资源释放；修复日间暖米白主题下反馈/测绘仪错误提示条低对比度；
  - **UI / 美术观感主动精修**：统一顶栏所有按钮与声控器为 `h-8` 像素齐平高度并优化 390px 窄屏为双行紧凑主机布局；清理舞台残留非像素 `rounded-full` 毛玻璃胶囊改用 `px-hud-pill`；公开 Demo 星球视图新增「白昼 / 星夜」切换按钮；升级 `ShareCardModal.tsx` 画中画为真双视角无遮挡构图（地皮态叠加 `ORBIT` 3D 星球微窗、星球态叠加 `MACRO` 奇观微距窗）；校准 `UsageDashboardModal.tsx` 演示 24h 柱状图与 30 天均线比例；提升 `PlanetAdoptionModal.tsx` 深空候选槽与参数面板对比度；全仓 `typecheck`、`67/67` 单测、`audit_landmarks_qa.py`（0 Error / 0 Warning）、`desktop/*.cjs` 语法检查与两轮无头 Chrome 1440×900 / 390×844 实机目视复验（0 console error / 0 pageerror / 0 network >= 400）全部通过；已同步部署公网双域名（8 项核心端点均 HTTP 200），并在主工作区覆盖重打最终版 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`129,907,226` 字节 / 约 `123.9 MiB`，SHA-256：`5fb9ecd2d624e9ecf0991f7e5d38eacf0e2afe8b676cbc83c51c1283290c3f48`）。
- ✅ **v6.2 分享海报米哈游 H5 典藏卡视觉彻底重构与弹窗瘦身（2026-12-28）**：
  - **彻底推翻表格化海报，重塑典藏级视觉构图（`ShareCardModal.tsx`）**：全面移除旧版 `MACRO / ORBIT` 画中画、三联粗黑边指标框、四层嵌套厚边框、邮戳块、粗框 30 格方阵与超大二维码；重做竖版 `900×1400` 与横版 `1440×860` 双画幅，68–75% 视觉面积留给 100% 透明底锐利像素星球自由呼吸，辅以 1px 细星轨圆弧、柔和母题大气光晕、避让文字区的稀疏星点与四角微星芒单层 1px 画框；
  - **双主题各自打磨到极致（默认「星海」暗夜 / 一键切「绘本」暖米）**：星海版采用深靛蓝全画幅渐变星空 + 淡金星尘星座进度带；绘本版采用 `#f6efe2` 细纹艺术纸 + 藏书票式双细金环深空圆窗，零粗黑框与脏晕；下方极简杂志封面大字星名 + 一行轻信息 + 纤细 30 点星尘连线 + 底栏金句/每日一句话与安静小巧的 `114×114px` 锐利二维码；
  - **分享弹窗瘦身**：将原 4 层顶部控制条精简为唯一 1 条紧凑顶栏（`竖版/横版/徽章` · `星海/绘本` · `隐藏数字` 紧凑拨片 + 关闭）与底部一排主次分明操作栏，打开弹窗即 80% 面积直出海报预览；通过 `typecheck`、全仓单测、`@lingyu/web` 生产构建及两轮无头 Chrome 1440×900 / 390×844 弹窗 + 4 张实导高清 PNG 逐张目视复验；已部署公网双域名（`https://lingyu.dandantv.site/` 与 `https://lingyu-pi.vercel.app/` 均 HTTP 200），并覆盖重打最新 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`129,900,815` 字节 / 约 `123.9 MiB`，SHA-256：`459a230bf4c00ccade7e5be8bfbba6da29fb5ed0b10855f4cf73765d790204f6`）。
- ✅ **v6.2 像素小机器人加载页 + 16-bit 游戏卡带 JRPG 典藏海报 + 全站 0 Emoji 清扫 + 32×32 纯正像素品牌图标（2026-12-28）**：
  - **轻盈小机器人加载演出（`PlanetLoadingStage.tsx` & `companionRobot.ts`）**：移除旧版厚重套娃方框、`ORBIT SYNC` 标与黑色歪菱形雷达框；从 `companionRobot.ts` 导出同源 `drawRobotSprite2D`，在中央以整数倍像素锐利缩放（正常 64px / 紧凑 48px）循环演绎小跑、开心挥手与推进器轻浮动画，配脚下动态椭圆像素影子与下方 6 颗像素点平滑正弦波浪起伏；卸载严格清理 `rAF`；
  - **16-bit 复古主机卡带 × JRPG 像素典藏分享海报（`ShareCardModal.tsx`）**：升级竖版 `900×1400` / 横版 `1440×860` 双画幅为实体 16-bit 游戏卡带外壳（顶部复古防滑凹槽、四角十字像素螺丝钉、2px 立体明暗斜边；星海街机版配霓虹青/暖金像素指示灯与 4×4 Bayer 像素抖动星云；暖米掌机版配 SNES 红黄绿蓝四色微缩像素圆点与温润 Bayer 像素细纹 + 深空星窗）；左下角增设灵屿真实像素小机器人站小星台挥手彩蛋；下方以单个经典 JRPG 双线像素对话框承载星名、地貌色徽章、30 格复古 RPG 能量进度槽、成长状态与带 `▶` 光标的每日金句，底部配 `110×110px` 锐利像素框二维码；
  - **全站用户端 0 系统 Emoji 清扫 & 全新 32×32 硬核像素品牌图标**：扩充 `PixelIcons.tsx` 新增 15 枚 16×16 硬核像素图标与多色 `PixelAvatarIcon`（向后兼容旧 `accounts.json` 标识），彻底清扫 `GalaxyView`、`AccountSettingsDrawer`、`AccountSwitcherModal`、`TimelineModal`、`SealCeremonyModal` 与 `LingyuStudio` 全部用户端系统彩色 Emoji（0 残留）；纯代码绘制全新 32×32 限色板硬核像素品牌图标（深靛蓝星空 + 红顶白身像素小灯塔 + 蓝绿小星球 + 斜挎暖金星环 + 淡紫弯月），严格 `NEAREST` 整数放大至 512×512 覆盖 `apps/web/public/assets/lingyu-icon.png` 并同步接入 `layout.tsx`（icon & apple-touch-icon）与桌面打包；
  - 通过 `pnpm typecheck`、`pnpm -r test`（`67/67`）、`@lingyu/web` 生产构建与无头 Chrome CDP 实机目视复验（加载页、星系、设置抽屉及 4 张实导高清卡带海报，0 console error / 0 pageerror）；已部署公网双域名（`https://lingyu.dandantv.site/` 与 `https://lingyu-pi.vercel.app/` 均 HTTP 200），并在主工作区覆盖重打最终版 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`128,156,603` 字节 / 约 `122.2 MiB`，SHA-256：`d725dbe7e06511ecc5b99969d1607d05d1959533b6d02a17c9d94b8b16aaeb15`）。
- ✅ **v6.2 微缩小球悬停 0px 位移根治（Web 端 + Electron 桌面端，2026-12-28）**：
  - **Web 端（`CompanionWidget.tsx`）**：微缩小球容器固定 `72×72` 为唯一布局锚点（`relative`），悬停信息栏改为 `absolute` 脱离文档流定位（默认 `left-full pl-3 top-1/2 -translate-y-1/2`，拖近右缘自动翻为 `right-full pr-3`，用 `pl-3`/`pr-3` 提供无缝透明桥接热区防移入闪退），移除 canvas 上破坏 0px 坐标与像素锐度的 `hover:scale-105`；
  - **Electron 桌面端（`desktop/main.cjs`、`desktop/runtime-utils.cjs`、`desktop/preload.cjs`）**：新增 `computeMiniHoverLayout` 统一计算四象限扩窗边界（`MINI_HOVER_W=272`、`MINI_HOVER_H=128`），在窗口加载/切换/拖动结束与悬停前同步 `side` + `vAlign`，桌面端容器对应切 `justify-start/end` 与 `items-start/end`，确保桌面端展开/收起时小球物理坐标同样严格 0px 位移；
  - 补齐 `apps/web/test/desktop.test.ts` 四象限 0px 断言单测，`pnpm typecheck`、`pnpm -r test`（`68/68`）、`node --check desktop/*.cjs`、`@lingyu/web` 构建及无头 Chrome `/companion?petStyle=mini` 实测（居中态与右缘贴边态悬停均为 `dx=0, dy=0`、桥接热区不闪退、`0 console error`）全绿；已同步部署公网双域名（`https://lingyu.dandantv.site/companion` 与 `https://lingyu-pi.vercel.app/companion` 均 HTTP 200），并在主工作区覆盖重打最终版 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`128,159,005` 字节 / 约 `122.2 MiB`，SHA-256：`58ab7abeb8b623cdb9dd30d84802ca59972423669b29a4ce532820f4ac346b85`）。
- ✅ **v6.2 0 号回忆星近 60 天历史扫描窗口优化（2026-12-28）**：
  - `apps/web/src/app/api/galaxy/memory/route.ts` 定义 `MEMORY_HISTORY_SCAN_DAYS = 60`（近两个月），将 `GET` 与 `POST` 的 `scanLocalUsage` 扫描窗口由 30 天扩大至 60 天；`apps/web/src/server/store.ts` 的 `summarizePastHistoryForMemory` 与 `buildMemoryPlanetRecord` 保持 `activeDates.slice(-TILES_PER_PLANET)` 严格只截取最近最多 30 个有效活跃日（≥ 1,000 Token、早于今天且排除已归档日期），跳过休息日与超额早期记录；
  - `apps/web/test/store.test.ts` 新增近 60 天分散 35 个有效活跃日穿插休息日的回归单测，验证 `summarizePastHistoryForMemory` 与 `forgeMemoryPlanetForProfile` 精确截取最近 30 个有效日点亮满 `30/30` 块；`pnpm typecheck`、`pnpm -r test`（`69/69`）与 `@lingyu/web` 生产构建全绿；已同步部署公网双域名（`https://lingyu.dandantv.site/` 与 `https://lingyu-pi.vercel.app/` 均 HTTP 200），并在主工作区覆盖重打最新 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`128,152,344` 字节 / 约 `122.2 MiB`，SHA-256：`17fec93ddd891a47a4c9ef94401b2442b4e23ca2aac8fa76cd4b9f1f33cf3763`）。
- ✅ **v6.2 接入第 7 大零配置 AI 工具：WorkBuddy 本地 JSONL 采集器（2026-12-28）**：
  - **纯 JSONL 零锁库采集（`packages/collector`）**：`parser.ts`、`scanner.ts`、`cli.ts` 新增 `workbuddy` 工具源（默认扫描 `~/.workbuddy-ai/projects/<project>/<session>.jsonl`，绝不触碰 SQLite `workbuddy.db`），支持毫秒数字/ISO 字符串时间戳、`providerData.model` / `message.model` 模型族提取、按 `message.id` / `providerData.messageId` / `requestId` / `id` 去重及 `mtime + size` 增量缓存；针对 WorkBuddy OpenAI 风格 `input_tokens + output_tokens === total_tokens`（及 `prompt_cache_miss_tokens`）精确扣除 `cache_read_input_tokens` 严格排除在地皮成长之外，同时兼容 Anthropic 风格 `cache_creation_input_tokens`；
  - **看板、API 与文案升级为「7 大 AI 工具」**：`UsageDashboardModal.tsx` 新增 `WorkBuddy` 徽章与珊瑚红像素配色（`#fb7185`），`LingyuStudio.tsx` 与 `/api/sync/route.ts` 接入 `workbuddyFilesScanned`；同步更新 `apps/web/src/app/layout.tsx` metadata、`README.md`、`docs/发布文案.md` 为 7 大 AI 工具；
  - **单测与本机干跑验证**：`packages/collector/test/scanner.test.ts` 新增 WorkBuddy 合成夹具单测（含 `cache_read_input_tokens` 扣除、毫秒/ISO 时间戳、去重、增量缓存与目录隔离）；本机 `scanLocalUsage({ days: 60 })` 干跑扫到 8 份 WorkBuddy 日志 / 1,002 条记录（`3.69M` 有效 Token，严格分离 `140.64M` 缓存命中）；`pnpm typecheck`、`pnpm -r test`（`70/70`）与 `@lingyu/web` 构建全绿；已同步部署公网双域名（`https://lingyu.dandantv.site/` 与 `https://lingyu-pi.vercel.app/` 均 HTTP 200），并在主工作区覆盖重打最终版 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`128,160,904` 字节 / 约 `122.2 MiB`，SHA-256：`40b3b3ea336ab140449c71c566d0a07626537e086fb979fef3bb09fcc56e5282`）。
- ✅ **v6.2 macOS 桌面端网页双触点 + 个人信息/设置常驻下载入口 + 启动音频 0.0s 立即触发上线（2026-12-29，主仓库 `main` `e6655b4`）**：
  - **网页端 macOS 下载双触点与常驻入口（Electron 桌面端彻底隐藏）**：新增 `apps/web/src/lib/desktopDownload.ts` 统一配置与纯函数频控状态机、像素小机器人轻提示 `DesktopDownloadPrompt.tsx`（首次引导结束 1 次 + 第 2 次独立会话落户后 1 次，第 3 次及以后永久不弹，支持 `Escape` 关闭，0 系统 Emoji），并在 `ProfileView.tsx` 与 `AccountSettingsDrawer.tsx` 补齐常驻「下载 macOS 安装包」外链（统一接入 `download_dmg_click` 埋点）；
  - **启动音频 0.0s 立即触发与桌面端无手势自动播放**：`BootSplashScreen.tsx` 挂载瞬间立即调用 `startBootAudio()`（含 `prefers-reduced-motion` 模式并保留去重），`desktop/main.cjs` 在 `app.whenReady()` 前开启 `autoplay-policy: no-user-gesture-required`；
  - **公网双域名与最新 macOS 0.2.0 安装包同步发布**：全仓 `pnpm typecheck`、`pnpm -r test`（`112/112`）、`node --check desktop/*.cjs` 与构建通过；公网双域名（`https://lingyu.dandantv.site` 与 `https://lingyu-pi.vercel.app`）已完成 Vercel SSR 生产部署，14 项核心端点均 HTTP 200 且静态/音频资源逐字节一致；主工作区覆盖重打最新 `desktop/dist/Lingyu-0.2.0-arm64.dmg`（`128,986,811` 字节 / 约 `123.0 MiB`，SHA-256：`e9055b7cac5cfd046785083a33b53f88eaf85871cd609f9f8a33a6d30933bad4`），挂载冒烟核验 `Info.plist`（`0.2.0`）、`registry.json` 与双启动音频逐字节一致。

### 当前后续待推进（详见 `docs/antigravity-archive/灵屿v5.1复查_Bug清单与产品设计.md`）
- **macOS 可分发安装包（`.dmg`）与种子用户内测**：Apple Silicon 候选包及本机隔离环境、手机模拟器分享验收已完成，入口见 `docs/DEV_HANDOFF.md`。待完成签名、公证和第二台干净 Mac 复验后，再进入种子用户内测。
- ✅ **美术 P0 生物体素与清透像素风终版收口（`53a010c`，2026-12-22）**：
  - 最终收敛为 **124 套纯代码 2:1 硬核像素奇观 + 12 套清透体素雕像奇观**（保留岩浆 4 套、毒沼 4 套、纯水域 2 套、流沙 2 套的体素版；`siren-harp-reef`、`sea-turtle-lagoon`、`whale-fall-rib-cove`、`polar-bear-glacier-den` 4 套还原为纯代码引擎版）；
  - `scripts/import_ai_landmark.py` 与 `.agents/skills/lingyu-landmark-qa/SKILL.md` 升级为 **`NEAREST` 零模糊清透采样 + `sat_boost=1.08` + `seat_voxel_subject` 贴地接触阴影**（明确禁止 `BOX` 均值糊边与 `pixel_step=2` 马赛克）；
  - 全库 136 套 / 544 张 PNG 已重建并通过 QA 巡检（0 Error / 0 Warning）、`typecheck`、`35/35` 测试，并已同步进 `desktop/dist/mac-arm64/Lingyu.app`（`p0_queue.json` 已更新，Kettu 定时任务 `r-cd9229184952` 已关闭）。
- **云端账号内测**：可配置 Supabase Auth，按登录账号存星球存档和各台设备的小时用量，沿用 04:00 切日和 20M 上限。云端入口、测试步骤及待复验项见 `docs/DEV_HANDOFF.md`。同账号双设备并发、跨账号读写隔离、安装版登录后重启自动上报均已在本地与东京区独立托管项目 `lingyu-beta` 实测。公开 Demo 保持静态部署。

---

## 五、两边同步维护约定

- 无论在 **Antigravity 桌面版** 还是 **Kettu** 完成重要 Bug 修复、功能上线或产品拍板后，请顺手更新本文件「第四节 · 当前最新进度与优先待办」，另一边打开项目即可立刻接续上下文。
- 生成文档与计划统一使用中文；修改代码后必须运行项目测试验证回归；修 Bug 需说明根因、改法并排查同类问题。
- **直接在主分支开发**：灵屿项目后续所有开发与修改均**直接在主分支（主工作区）上进行**，不再默认创建独立 git worktree（除非用户明确要求分支隔离）。
