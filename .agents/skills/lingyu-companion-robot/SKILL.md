---
name: lingyu-companion-robot
description: 灵屿（Lingyu）小机器人唯一性铁律、活人感动作情绪体系与在场感交互规范。凡改动涉及小机器人、新增引导/弹窗/轻提示/加载态或修改地皮与桌宠展示时，必须先阅读并严格遵守本技能。
---

# 灵屿小机器人 · 唯一性与活人感规范

灵屿的小机器人不是通用图标或装饰贴纸，而是**全程陪伴用户写代码、建星球、逛星海的唯一活体伙伴**。所有涉及小机器人出场、动作、对话与弹窗叠加的设计和代码变更，均须严格遵守以下规范。

---

## 一、唯一性铁律（不可逾越）

> **全产品永远只有这一只小机器人。任何界面、任何时刻、任何视口尺寸下，同屏可见的小机器人数量必须严格 ≤ 1。**

1. **跨视图唯一共享飞行衔接（`SharedCompanionRobot`）**：在访客壳等包含多视图/抽屉切换的页面中，只允许在最外层挂载**唯一一只 `position: fixed` 共享小机器人图层**，各视图仅放置不可见坐标锚点（`ref` / `getBoundingClientRect()`），**严禁在子视图里各自渲染机器人**。每次视图切换时，小机器人必须从旧位真实坐标点火切为 `paintRobotRocket` 喷焰飞行态，沿柔和贝塞尔弧线（约 `520ms–650ms`）飞向目标锚点并稳稳落位（`prefers-reduced-motion: reduce` 下跳过飞行直接切换位置）。
2. **展开试玩导览时**：共享小机器人飞抵屏幕最右缘切为「双手扒窗探头」姿态，导览里的 2.5D 微缩地皮（`DioramaRenderer`）必须调用 `diorama.setHideRobot(true)` 同步隐藏地块上的机器人，确保全屏可见小机器人数量严格 `=== 1`。
3. **主界面 / 桌宠讲解起飞时**：`FirstLaunchCoach` 或 `CompanionWidget` 火箭起飞讲解期间，底层 `DioramaRenderer` 必须同步调用 `setHideRobot(true)`，待讲解结束落地归位后再恢复。
4. **出现桌面端下载轻提示或全屏加载态时**：只要 `DesktopDownloadPrompt`（含 `PromptRobotAvatar`）或 `PlanetLoadingStage` / `RobotBindingStage` 可见，底层地皮上的小机器人必须同步隐藏（例如 `setHideRobot(coachVisible || Boolean(desktopPromptVariant))`），严禁底层与浮层重叠双显。
5. **注册 / 登录 / 绑定单实例流程中**：同一时刻仅有一只共享小机器人在注册内容区右侧以**端正站立 / 轻柔悬浮招手的正式介绍陪伴形态**出场（不扒框），切换步骤时留在原地通过跳跃与像素爱心/星芒给予正反馈，绝不在侧栏、顶部与表单内并排重复摆两只。

---

## 二、活人感动作与情绪体系

小机器人复用 `apps/web/src/renderer/companionRobot.ts`（`drawRobotSprite2D`、`drawRobotPeekCling2D`、`drawRobotRocket2D` / `paintRobotRocket` 整数像素清晰缩放）与 `apps/web/src/renderer/robotPixelFx.ts`（纯 Canvas 点阵特效，**严格 0 系统 Emoji**）：

| 场景 / 状态 | 动作与姿态 | 情绪与正反馈特效 |
| --- | --- | --- |
| 待机 / 首次见面 | 待机眨眼（`row=0`）或轻柔挥手（`row=4`） | 脚下柔和像素影 + 轻幅呼吸起伏 |
| 注册 / 引导页右侧陪伴 | **端正站立 / 轻柔悬浮招手的正式介绍陪伴形态（`drawRobotSprite2D`, `standing-guide`）**：不扒框，面向注册区眨眼待机、介绍挥手或推进器微浮 | 脚下柔和像素影；每完成一步欢快跳跃 + 冒纯像素小爱心与暖金星芒 |
| 展开试玩导览右缘 | **双手扒右窗边缘探头（`drawRobotPeekCling2D`, `edge='right'`）**：两只像素小手紧扒屏幕最右缘，脑袋向左探出看用户 | 落稳后亮出轻气泡「逛满意了？点我回去继续注册」；悬停时探出并挥手 |
| 跨视图火箭飞行转场 | **点火喷焰飞行（`drawRobotRocket2D` / `paintRobotRocket`）**，火箭头随贝塞尔切线转向，尾焰带星尘粒子 | `注册页右侧（站立介绍态）` ↔ `[点火火箭弧线飞行]` ↔ `试玩导览右缘（双手扒窗探头态）` |
| 地皮巡游 / 施工 | 欢快小跑、避障绕行、滨海钓鱼、水域潜游 | 随地貌生态自适应，不穿模不瞬移 |
| 推进 / 完成一步 | 当前位置单次欢快小跳（~1.2s） | 头顶冒像素暖金星芒与小爱心，并可联动左半星星冕耀斑与流星 |
| 验证 / 领养成功 | 开心连跳挥手（~1.6s） | 头顶错峰飘起 2–3 颗粉红像素小爱心与暖金星尘 |

- **无障碍与性能红线**：所有跳跃、爱心粒子、星芒、流星与悬浮动画必须兼容 `prefers-reduced-motion: reduce`（降级为静态姿态与微光），并在弹窗遮挡或页面不可见时自动暂停 rAF。

---

## 三、对话与在场感规范

1. **自然大白话、温暖克制**：像一直在窗口边陪你的朋友，不说教、不堆产品黑话、不重复唠叨。
2. **短句直达**：气泡与引导语一两句说清状态与动作（例如「逛满意了？点我回去继续注册」），绝不在同一区域既放气泡说明、又放副标题、再放同义大按钮造成信息冗余。
3. **连续在场感**：从首次绑定、试玩扒窗、选星领养、主界面讲解到桌面悬浮桌宠，始终是同一只小机器人在场陪伴与切换位置。

---

## 四、交付前同屏唯一性自检清单

凡新增或修改以下任一内容时，交付前必须逐项核对：
- [ ] 是否新增了任何含 `drawRobotSprite2D`、`CoachRobot`、`GuestRobotSprite`、`PeekingEdgeRobot`、`PromptRobotAvatar` 或 `DioramaRenderer` 的组件？
- [ ] 当该组件或弹窗打开时，底层 `DioramaRenderer` 或其他浮层是否已通过 `setHideRobot(true)` 或条件渲染保证 **同屏可见小机器人数量 ≤ 1**？
- [ ] 新增的情绪粒子、爱心或星芒是否全部使用纯 Canvas 整数像素点阵（0 系统 Emoji），且在 `prefers-reduced-motion: reduce` 下正确静默降级？
- [ ] 对应防回归单测与桌面 / 390px 窄屏截图是否均已验证通过？

---

## 8 大像素动作模组库（`RobotMotionPreset`）

所有界面统一通过 `apps/web/src/renderer/companionRobot.ts` 导出的 `RobotMotionPreset`、`ROBOT_MOTION_PRESETS` 与 `drawRobotPreset2D` 按场景情绪匹配动作模组（严格整数像素、0 系统 Emoji、完整兼容 `prefers-reduced-motion: reduce`）：

| 模组 ID | 视觉表现 | 适用场景 |
| --- | --- | --- |
| `idle-blink` | 眨眼微呼吸待机 | 等待用户输入、邮箱验证码等候 |
| `wave-greet` | 热情招手 | 欢迎开场、重逢问候、星球首见 |
| `hover-present` | 轻浮介绍（推进器微浮） | 注册/绑定右侧介绍陪伴、讲解按钮与数据 |
| `curious-scan` | 天线青色扫描波纹张望 | 扫描工具、验证短码、加载等候 |
| `happy-hop-heart` | 欢快连跳 + 纯像素红粉小爱心与暖金星芒 | 完成步骤、短码通过、地块成长快放赞叹、终幕守护告别 |
| `peek-cling` | 双手紧扒窗边探头（**仅限紧贴视口物理边缘 `0px`**） | 试玩导览右缘返回注册 |
| `rocket-flight` | 点火喷焰弧线飞行 | 跨页面/跨锚点连续飞行衔接 |
| `patrol-tend` | 地块小跑巡逻照看 | 日常主界面地块守护 |

---

## 全场景形态 × 动作 × 合理性禁忌矩阵

| 页面 / 场景 | 唯一锚点 | 合法形态 | 允许动作与情绪反馈 | 严禁事项（红线） |
| --- | --- | --- | --- | --- |
| **访客注册 / 绑定 / 登录页**（`GuestSplitShell`） | 居中内容区右侧开放星海锚点（`guest-register-robot-anchor`） | **端正站立 / 轻柔悬浮招手介绍态**（`drawRobotSprite2D`, `standing-guide`） | 面向注册区待机眨眼、介绍挥手、推进器微浮；每完成一步原地欢快跳跃 + 纯像素小爱心与暖金星芒 | **严禁使用「双手扒窗探头态」悬空扒空气或扒介绍栏边框**；严禁在各步骤标题旁各自重复渲染小机器人 |
| **访客试玩导览展开态**（`GuestDemoPreviewPanel`） | 屏幕物理最右边缘 `0px`（`guest-tour-robot-anchor`） | **双手扒窗探头态**（`drawRobotPeekCling2D`, `edge='right'`, `peek-cling-right`） | 两只像素小手紧扒窗口右缘、周期眨眼、天线微晃；悬停多探出一点举手轻挥；挂轻气泡「逛满意了？点我回去继续注册」 | **「双手扒窗探头态」仅限紧贴真实视口物理边界 `0px` 使用**；导览地皮必须 `setHideRobot(true)` 隐藏第二只机器人 |
| **访客页 ↔ 试玩导览跨视图转场** | 唯一 `position: fixed` 共享层（`SharedCompanionRobot`） | **点火火箭飞行态**（`drawRobotRocket2D` / `paintRobotRocket`, `rocket`） | 读取旧位屏幕坐标 → 沿柔和贝塞尔弧线（~680ms）带尾焰星尘飞向新位 → 收焰落稳切换目标姿态 | 严禁瞬移闪切、严禁旧位与新位同时出现两只机器人；`prefers-reduced-motion: reduce` 必须即时切位 |
| **主界面首次讲解 · 我的地块**（`FirstLaunchCoach`） | 当前地块旁（动态避让目标框） | **起飞/落稳讲解态**（`CoachRobot`） | `S0/S1` 清晰播报现状；`S2–S4` 配合当前真实地皮 `~2.2s` 原位成长快放（`S1→...→当前阶`，锁定同一奇观不换芯）惊喜赞叹 | 严禁保留「跳过讲解」按钮；讲解与返航期间底层地皮必须 `setHideRobot(true)` |
| **桌宠收尾 → 主屏守护告别终幕**（`/?coachFinish=1`, `farewell`） | 主界面「我的地块」旁 | **飞回落稳挥手 + 头顶像素小爱心**（`CoachRobot` + `celebrateHeart`） | `S0–S3` 与 `S4` 分支告别台词，唯一主按钮「交给你啦」；点击后开心跳落回地块并由 `setJourneyStage('home')` 淡出引导音乐 | 到达终幕前严禁提前切断 `lingyu-onboarding.mp3`；仅在点击「交给你啦」后才交接给星球/地块背景音乐 |
| **日常地块巡游**（`DioramaRenderer`） | 地皮生态箱内部 | **9 种地貌自适应生态形态**（园丁/潜水/熔岩护盾/星环浮游等） | 巡游、避障绕行、滨海钓鱼、水域潜游 | 只要上层出现讲解、返航、桌面端下载提示或全屏绑定浮层，必须立即 `setHideRobot(true)` |
| **悬浮桌宠**（`/companion`） | 完整小窗地块内 / 微缩球态 | 完整态复用 `DioramaRenderer` 巡游；桌宠教学期间切 `RobotCoach` | 教学末步以「回主屏看看」衔接主屏 `farewell` 终幕 | 桌宠教学期间底层地皮必须 `setHideRobot(true)`；微缩球态严禁叠加多余黑底框 |
| **桌面端下载轻提示 / 全屏加载态**（`DesktopDownloadPrompt` / `PlanetLoadingStage`） | 浮层专属锚点 | 端正站立 / 推进器微浮（`drawRobotSprite2D`） | 轻柔招手或悬浮等待 | 显示期间底层主工作台地皮必须同步 `setHideRobot(true)`，杜绝同屏双显 |

---

## 标准复用提示词（新增/修改交互界面时直接套用）

在规划或实现任何涉及灵屿小机器人、弹窗、引导、抽屉或地皮/桌宠交互的新界面时，可直接附上以下提示词：

```markdown
请严格遵守 `.agents/skills/lingyu-companion-robot/SKILL.md` 的灵屿小机器人唯一性与活人感规范：
1. 全局唯一性：全产品永远只有这一只小机器人，同一时刻全屏可见小机器人数量必须严格 ≤ 1；新位置出场前，原位置（含底层 `DioramaRenderer` 地块巡逻机器人）必须先离场或通过 `setHideRobot(true)` 隐身，绝不同屏双显、绝不出现切换闪烁帧。
2. 跨视图点火飞行衔接：多视图/抽屉切换时，只在最外层挂载唯一 `position: fixed` 共享小机器人图层，各视图仅放不可见锚点（`ref` + `getBoundingClientRect()`）；切换时读取旧位屏幕坐标 → 切换为 `paintRobotRocket` / `drawRobotRocket2D` 点火喷焰沿柔和贝塞尔弧线（~580ms）飞往新位 → 收焰落稳切换为目标姿态。
3. 形态分工与步骤正反馈：注册/引导页右侧采用「端正站立 / 轻柔悬浮招手的正式介绍陪伴形态」（`drawRobotSprite2D`，不扒框）；试玩导览屏幕最右缘采用纯像素「双手扒窗探头」（`drawRobotPeekCling2D`，`edge='right'`，周期眨眼、天线微晃、悬停探出挥手）；步骤完成触发当前位置欢快跳跃 + 纯 Canvas 像素小爱心与暖金星芒（0 系统 Emoji），并完整兼容 `prefers-reduced-motion: reduce`。
4. 交付自检：提交前必须验证桌面端与 390px 窄屏下同屏小机器人计数严格 ≤ 1，补充防回归断言并跑通全仓类型检查、测试与构建。
```
