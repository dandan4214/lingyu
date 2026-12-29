# 七类 Harness 本地采集原型

使用已安装依赖的工作区及支持直接运行 TypeScript 的 Node.js（已用 26.3.0 验收）。在仓库根目录运行 `pnpm --filter @lingyu/collector harness --help` 查看 CLI。原型使用现有灵屿云端账户和 `/api/usage/hourly`，可用隔离 Supabase 验证。

1. 登录隔离网页，从当前会话请求 `GET /api/cloud/sync-command`，把响应的 `origin` 和 `syncToken` 传给采集进程的 `LINGYU_ENDPOINT` 与 `LINGYU_SYNC_TOKEN`。执行 `pnpm --filter @lingyu/collector harness bind --home <采集目录>`。每个账号或设备使用独立采集目录。
2. 执行 `pnpm --filter @lingyu/collector harness daemon --home <采集目录>`。一个目录运行一个前台采集进程。进程默认每 15 秒增量检查一次本地日志，首次有数据即同步，此后的用量默认每 30 分钟合并发送。失败的批次保留在原目录，退避后重试。
3. `init-configs --sandbox-dir <隔离目录> --home <采集目录>` 可生成可选的宿主信号模板。宿主信号只唤醒采集进程，用量以宿主落盘记录为准。Codex App Server 由现有客户端桥接通知到 `signal --codex-app-server`。
4. `mcp --home <采集目录>` 提供本机 stdio 的今日用量、近 30 天用量和同步状态查询。网页在前台每 15 秒读取云端星球，也会在标签页回前台时读取。

| 适配器 | 触发与回退 | 夹具覆盖 |
| --- | --- | --- |
| Claude Code | Stop 或日志扫描 | JSONL 的 `message.usage` 与消息 ID |
| Codex | 日志扫描、可选 Stop 或 App Server 信号 | Sessions JSONL，累计用量与重复事件 |
| Antigravity / Kettu | Stop 或 PostInvocation，扫描兜底 | 桌面版与 CLI/Kettu 分开扫描 `transcript.jsonl` |
| WorkBuddy | 个人桌面版扫描，CodeBuddy Code CLI 可选 Stop | 两个 JSONL 来源按消息 ID 去重 |
| Gemini CLI | AfterAgent 或日志扫描 | Session JSON 的 `messages[].tokens` |
| OpenCode | 可选 `session.idle` 插件或扫描 | 只读 SQLite 与旧 JSON 按消息 ID 去重 |
| Cline / Roo Code | Cline 可选 TaskComplete，Roo Code 扫描 | 两扩展各自的任务 JSON，优先 UI 记录并回退会话记录 |

云端目前发放现有 Supabase 会话访问令牌。绑定在令牌有效期内可跨进程重启使用。长期免续绑和专用设备凭证超出此原型的现有认证能力。云端星球用量合并各设备小时桶，诊断明细沿用网页最近一次同步的摘要。独立采集模式下，同一份本机日志只由这个采集进程上报，避免与旧桌面采集或星球码入口重复上传。
