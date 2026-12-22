---
name: lingyu-landmark-qa
description: >-
  《灵屿（Lingyu）》2.5D 像素微缩地皮与奇观美术创作及强制质量巡检规范（v2 混合体素与底座融合升级版）。
  每当新增、修改或重构任何地貌地皮、奇观建筑、生物雕塑、植物作物或动态特效时，必须先激活本 Skill：按题材分流执行「程序化 2:1 底座 + 有机地貌裙边融合 + 无描边体素生物主体 + 8 地貌母色板锁定」生产流，先定型 S4 再补 S1–S3，并强制执行自动化巡检脚本 + 实机 2.5D 渲染 + 标杆对照 2× 目视闭环验收。
---

# 灵屿 · 地皮与奇观生产作业流与质量审查规范（`lingyu-landmark-qa` v2）

> 本 Skill 沉淀了《灵屿》历经多轮实机打磨与对比实验验证后的**正向生产流水线**与**全部共性审美/工程红线**。
> **核心原则：先用正确的生产范式把上限做对，再用自动化巡检与实机标杆对照守住下限——绝不把已知共性问题留给用户重复指出！**

---

## 一、按题材双轨分流生产作业流（告别“纯代码盲画生物”与“2D 贴图感”）

动手前，先判断奇观类型，严格按轨道执行：

### 轨道 A：规整建筑 / 几何结构 / 群落散件类（塔、桥、亭、屋、风车、石阵）
- 继续使用 `scripts/landmark_engine.py` 原生程序化绘制（`draw_iso_box` / `draw_dome` / `draw_gable_roof`）。
- 坚持**无黑描边（Lineless）三面受光** + 严格 **`2:1` 等距投影** + **底座有机地貌裙边融合**（见第二节）。

### 轨道 B：生物 / 神兽 / 复杂有机雕塑类（凤凰、鲸、龙、蜥蜴、章鱼、海螺、巨兽等）
**严禁**用纯 Python 坐标硬拼生物（极易画出椭球/梳齿/抽象怪块），也**严禁**把整张带底座的 AI 2D 精灵直接贴到地皮上（必出 2D RPG 黑描边、俯角不平行、像素颗粒错位等“贴图感”）。
必须严格执行 **「混合 2.5D 体素装配流」**：

1. **底座与建筑一律程序化（严格 `2:1` 无描边 + 地貌融合裙边）**：
   - 祭坛、台座、阶梯、石柱、护岸等结构性基底，必须用 `landmark_engine.py` 严格 `2:1` 几何绘制，保证左右底边与 `DioramaRenderer` 地皮悬崖边 **100% 严格平行**；
   - 底座外圈必须先铺设 `scripts/import_ai_landmark.py` 的 **`draw_biome_foundation_skirt()`** 有机地貌过渡裙边 + **`add_biome_bottom_underglow()`** 底缘环境反光（详见第二节）。
2. **生物/雕塑本体单张生成「无描边 3D 体素风（MagicaVoxel）」纯主体**：
   - **单张只出 S4 主体**（禁止把 4 阶硬塞进 2×2 精灵表导致糊边与变形）；
   - **Prompt 必须写死以下 5 条硬约束**：
     1. **去底座、去地面、去投影**：`ONLY the creature/sculpture itself, NO pedestal, NO altar, NO ground, NO floor, NO drop shadow`；
     2. **无黑描边 3D 体素风格**：`Lineless 3D orthographic isometric voxel art (MagicaVoxel style), chunky visible voxel cubes (~36-48 voxels tall), ABSOLUTELY NO black outlines, NO ink borders, NO 2D RPG sprite outlines`；
     3. **三面光影 + 精确等距**：`Exact 2:1 orthographic isometric 3/4 view facing front-left, defined purely by crisp 3-plane directional lighting`；
     4. **严控地貌色系**：按 `palettes.ts` 指定主色与高光色，严禁出现与色键冲突的颜色；
     5. **纯色色键背板（禁止白底！）**：
        - `lava` / `sand` / `ice` / `starlight` / `water` 等无绿主体 → 纯绿幕 **`#00FF66`**（`chroma="green"`）；
        - `land` / `swamp` / `coast` 等含绿色植被主体 → 纯品红幕 **`#FF00FF`**（`chroma="magenta"`）。
3. **脚本自动抠图、锁母色板与 2.5D 景深装配**：
   - 将审核通过的去背无损体素主体归档至 `scripts/assets/voxel_subjects/<landmark_id>_s<stage>.png`，确保 `python3 scripts/build-all-landmarks.py` **100% 本地可复现**；
   - 调用 `scripts/import_ai_landmark.py` 的 `process_voxel_subject(raw_path, medium, target_h, chroma=...)` 自动完成：**色键 Flood-Fill + 内孔清理 + Despill 去溢色 + `NEAREST` 清透零模糊采样（严禁用 `BOX` 均值糊边）+ CIE-Lab 严格锁定 8 大地貌母色板（`BIOME_MASTER_PALETTES[medium]`）**；
   - **严禁后期用 `pixel_step=2` 强行降像素糊成 2×2 马赛克**（会直接毁掉五官、琴弦、爪趾与高对比度）；必须保持原生 `1px` 清晰像素网格（`pixel_step=1`）。若主体显得过于“精细/3D插画感”，应回到**生图 Prompt 源头**约束为**低体素数粗颗粒 MagicaVoxel（整体约 20–28 块大立方体高、强三面明暗切面对比、少碎纹）**，而不是后期糊像素。
   - 用 `seat_voxel_subject()` 在已绘制的承托面上按最低轮廓处理接触阴影。沼泥和近水边缘可用 `wet_edge=True` 过渡，再加少量前景水纹、沙坡或积雪遮挡。游动主体交给水层折射。
   - 严格按真实 2.5D 画家顺序分层叠加：**① 地貌有机融合裙边 → ② 后排附属构件 → ③ 严格 2:1 建筑底座 + 底缘环境反光 → ④ 台面落脚接触阴影 → ⑤ 锁色体素生物本体（爪/底稳落台面，尾/翼可自然垂挂前阶）→ ⑥ 前排遮挡构件（火盆/石柱/护栏）**。
4. **S4 先定型门禁（严禁盲写全套后返工）**：
   - 新增或重做复杂奇观时，**先只跑通 S4 的实机 2.5D 渲染**并和同地貌 2 个标杆地块拼图对照；确认造型与底座融合过关后，再补齐 S1–S3 演化阶（例如 S1 圣火岩座 → S2 阶梯石碑 → S3 收翼沉睡黑曜石体素像 → S4 展翅涅槃巨像），**禁止直接等比缩放 S4 冒充 S1–S3**。

---

## 二、底座与地皮有机融合铁律（根治“方盒子/贴纸硬压地皮”）

> 即使主体再精致，只要底座是直棱直角方盒子直接压在岩浆/草地/沙地/冰面上，实机一眼就会显假、有割裂感。

所有非纯漂浮型奇观，底座必须同时满足以下 **3 层融合标准**：

1. **物理过渡裙边（必须打破机器切割般的直线底边）**：
   - 优先调用 `import_ai_landmark.py` 提供的 `draw_biome_foundation_skirt(img, medium, cx, cy, rx, ry, thickness, seed)`，或按地貌手绘同级自然过渡裙边：
     - **岩浆 (`lava`)**：底座下方与四周必须铺设**锯齿状冷却玄武岩火山岛礁**（主色对齐 `#171318`~`#3b323a`）+ **渗入岩缝的发光熔岩裂隙** + **外围 5~7 块低矮零星伴生碎岩**，让建筑像从冷却火山岩礁上自然生长出来，严禁方盒子直压亮黄岩浆；
     - **陆地 (`land`)**：自然草坡土丘裙边 + 零星石阶、苔藓与野草簇；
     - **流沙 (`sand`)**：风积沙丘缓坡堆沙 + 半埋砂岩碎块（像被流沙漫过墙脚）；
     - **滨海 (`coast`)**：礁石/鹅卵石护岸 + 白色浪花拍岸过渡；
     - **毒沼 (`swamp`)**：泥沼苔丘 + 腐木根系 + 浅绿荧光水泽过渡边；
     - **冰海 (`ice`)**：积雪坡裙 + 碎冰棱块；
     - **纯水域 (`water`)**：海礁基座 + 白色吃水浪花环，或配置 `waterLayer: "submerged" | "half_submerged"` 交由引擎渲染透明水下折射与侧面剖面；
     - **液态星光 (`starlight`)**：星晶碎岩台 + 柔和星辉涟漪底缘。
2. **光学环境耦合**：
   - 调用 `add_biome_bottom_underglow(img, medium)` 在底座最底缘 2px 叠加地貌环境反光（岩浆炽红底光、冰海冷蓝底光、流沙暖沙反光等）；
   - 生物/雕塑落脚处必须在台面顶面绘制紧贴脚爪的**暗色接触阴影**，杜绝“脚悬在台面上”。
3. **大面积嵌入式地表奇观（梯田、化石床、裂隙坑等）**：
   - 严禁做成带 `5~8px` 椭圆厚侧壁的“大饼”硬盖在地表；需在 `dioramaRenderer.ts` 使用 `terrainOverlay` 共用数学地形函数，精灵底床色板 100% 对齐地貌原生底色并羽化过渡 + `groundShadow: "none"`。

---

## 三、全地貌通用的 10 大审美与工程铁律

1. **零接缝与结构无缝咬合**：顶盖/圆顶必须向下压入主体顶面 `2~4px`（使用带前弧裙边的 `draw_dome`）；多层塔楼嵌入下层屋脊；桥拱被石墩包裹；瀑布/岩浆起点连进顶部水槽内部。
2. **无黑描边与 2:1 视角统一**：灵屿主体美术语言为**无黑描边 2.5D 微缩体素像素**，严禁 2D RPG 黑色粗轮廓线、严禁正脸纸片感、严禁俯角不平行于 `2:1` 地皮边缘。
3. **底座有机扎根融合**：严格执行第二节 3 层融合标准（物理过渡裙边 + 光学环境底光 + 脚底接触阴影），绝不悬空或方盒硬压。
4. **广域错落分散**：村落、冰屋、树林、花海、仙人掌、蘑菇、巨石阵、蛛网等群落型奇观，逻辑画幅放宽至 `160~188px`，元素大小/朝向/前后错落分布，打破机械镜像对称。
5. **水体 / 岸线 / 岩浆空间交互**：
   - `water`：珊瑚/巨藻/水母/深海鱼配置 `waterLayer` 沉入水下并联动侧面剖面；船只稳浮水面带吃水浪花；
   - `coast`：码头/海蚀拱利用 `resolveLandmarkAnchorUV` 锚定岸线（一端在岸、一端入海）；
   - `lava`：`lava_bubbles` 仅限外圈岩浆池面，绝不冒到建筑主体上方。
6. **具象高辨识度造型与微缩可读性**：一眼认得出是什么（有完整解剖与结构特征），小尺度下抓“大轮廓 + 粗体素块面 + 高对比主色”，拒绝细碎糊成一团与违和部件。
7. **跨地貌严格隔离与杜绝廉价特效**：沙漠不出冰、岩浆不出普通民房、纯水域不出陆地房屋；`isBeacon: true` **仅允许用于真正的灯塔**（`coral-lighthouse`、`dune-lighthouse`）。
8. **真正的 1→4 阶质变演化（位置锁定、禁止等比缩放）**：S1→S2→S3→S4 必须有清晰的建造或生命觉醒叙事，同一地皮升级时主结构锚点严格锁定不跳变，S3 与 S4 必须明显拉开差距。
9. **标配贴合主题的 60fps 动效 (`animFx`) 与专属微交互**：每套奇观 S4 必须配置贴合主题的动效（如 `volcanic_ash_dust`、`lava_bubbles`、`fireflies`、`swimming_fish`、`snowfall`、`aurora_ribbon` 等），拒绝千篇一律的通用光环。
10. **强制自动化 + 实机 2.5D 标杆对照闭环验收（交付前必跑！）**：

```bash
# 1. 全量构建像素资产与 registry.json
cd /Users/zhl/.gemini/antigravity/scratch/lingyu && python3 scripts/build-all-landmarks.py

# 2. 运行自动化共性质量巡检脚本（必须 0 Error / 0 Warning！）
python3 scripts/audit_landmarks_qa.py

# 3. 跑通 TypeScript 类型检查与全仓单元测试
pnpm typecheck && pnpm -r test

# 4. 通过真实 2.5D DioramaRenderer 引擎渲染目标奇观 + 同地貌 2 个标杆奇观
cd apps/web && DIORAMA_AUDIT_IDS="<新奇观ID>,<标杆1>,<标杆2>" node scripts/render-diorama-audit.ts
```

5. **标杆对照 2× 目视审图**：将渲染出的 `.raw` 拼成 **1× 原大 + 2× 特写（含目标奇观 S1–S4 及同地貌标杆对照）**，必须用 `read_file` 亲自目视核查：① 有无黑描边/贴图感；② 底座与地皮是否自然有机融合、底边是否 2:1 平行；③ 颗粒度与色温是否和标杆一致；④ 4 阶演化是否位置锁定且 S3→S4 质变清晰。不满意立刻当场返工再验，直到真正融入世界后再交付！

---

## 四、工程入口与资产归档速查

- **项目路径**：`/Users/zhl/.gemini/antigravity/scratch/lingyu`
- **本地预览**：`pnpm dev:web` 启动后访问 **`http://127.0.0.1:3840`**（创意沙盒在首页内，无 `/sandbox` 独立路由）。
- **核心脚本与资产位置**：
  - 程序化像素原语：`scripts/landmark_engine.py`
  - 混合体素抠图 + 8 地貌母色板锁色 + 有机融合裙边：`scripts/import_ai_landmark.py`
  - 体素主体无损归档目录：`scripts/assets/voxel_subjects/`（按 `<id>_s<stage>.png` 存放，供 `craft_*.py` 可复现调用）
  - 总构建注册入口：`scripts/build-all-landmarks.py`（新奇观需加入 `KEPT_NON_SAND`）
  - 自动化 QA 巡检：`scripts/audit_landmarks_qa.py`
  - 实机 2.5D 渲染器与地形钩子：`apps/web/src/renderer/dioramaRenderer.ts`、`landmarkLibrary.ts`、`palettes.ts`
