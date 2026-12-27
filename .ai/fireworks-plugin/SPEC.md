# SPEC: DSH Fireworks 插件（v5）

- 任务：为 DeepSeek Harness（DSH）提供 Fireworks AI 单账号接入、限额/用量查看与模型选择；完成后上传 GitHub。
- 提出人 / 日期：用户 / 2026-12-27
- 级别：L2（理由：新增 Host + Client 插件、跨 `llm-pi-ai` 配置写入、外部 API 与凭据存储；不修改 DSH 鉴权体系或数据 schema，未达 L3；人可推翻）
- 状态：v5 按用户反馈更新（点击输入框内限额指示器打开小窗口查看 5 小时/月度详情，类似 opencode-go；不再在输入框下方直接展开详情）；SPEC 文案未单独逐条确认

## 1. 目标（一句话）

让 DSH 用户用一个插件完成：保存/验证 Fireworks API key → 查看当前账号的限额与用量（Nexus Pro 订阅用量优先，按量付费为次要）→ 选择启用哪些 Fireworks 模型并直接在对话里使用；单账号，不做多账号切换。

## 2. 验收标准（AC，必须可观察、可验证；实现开始后冻结）

| # | 验收标准（用户可观察的行为/结果） | 验证方式（命令 / 测试名 / 手工步骤） | 状态 |
| --- | --- | --- | --- |
| AC1 | 安装并启用插件后，Settings 出现 **Fireworks** 页；插件行/详情页有中英文标题、描述和可渲染图标；未配置 key 时页面显示连接引导，不显示任何密钥内容。 | 安装后浏览器打开 Settings；检查插件页与 Fireworks 页；`npm run check` 校验 locale/icon/export；`test/package.test.js`。 | 未验证 |
| AC2 | 在 Fireworks 页输入有效 API key 并点击连接：Host 用 `/v1/accounts` 与 `/v1/models` 校验，成功后把 key 写入 DSH credentials（不写入 `cordis.patch.yml`），页面显示已连接与账号；浏览器响应、日志、配置中均不出现 key 明文；无效 key 或网络失败时显示可读错误且不保存新 key。 | 浏览器输入有效 key 连接；`test/api.test.js` 的 401/网络失败用例；检查 `cordis.patch.yml` 与 Remote 响应无 key；重新加载页面后仍已连接。 | 未验证 |
| AC3 | 已连接时 Fireworks 页展示：当前账号、本月已用金额/月度限额、serverless RPM 用量/限额、本月 token 用量（prompt/completion/cached）、账号状态、最后更新时间；支持手动刷新；部分接口失败时保留可用数据并显示警告；未连接时显示引导而非错误堆栈。按量付费数据作为“Pay-as-you-go”次要区域，不与订阅额度混淆。 | 浏览器核对数值与 Fireworks 控制台/API 原始响应；`test/usage.test.js` 覆盖正常、部分失败、401、空数据；点击刷新。 | 未验证 |
| AC4 | 模型：插件拉取 Fireworks chat 模型目录；通过 `@deepseek-ai/dsh-llm-pi-ai/provider` 的 `fireworks-llm` 行维护名为 `fireworks` 的 provider route（保留现有 `llm-pi-ai` 字典与 `fireworks-my` route）；DSH 模型选择器出现 Fireworks 模型；Settings 可搜索并选择模型，选择后保存默认模型；当前会话可切换到该模型并实际完成一次请求。 | 浏览器 Settings 选择模型；DSH 模型选择器选择 Fireworks；发送一条真实请求；`test/models.test.js` 校验过滤/排序/row 合并；检查 profile 中 `fireworks-llm` 行。 | 未验证 |
| AC5 | 输入框右侧显示紧凑 Fireworks 用量 pill：已连接且当前模型 provider 为 Fireworks（`usageDisplay=auto`）时显示本月金额与 token；`always` 始终显示，`off` 隐藏；约 60 秒刷新；请求失败保留上次读数并标记 stale；页面隐藏时暂停轮询。 | 浏览器查看 pill；`test/usage.test.js` 校验展示模式；Network/状态检查。 | 未验证 |
| AC6 | 安全与失败边界：Remote 输入严格校验；API 错误、账号错误、无 `fireworks-llm` provider row、模型不存在、row 更新失败均返回可读错误且不破坏已有配置；密钥不进入日志、错误消息、Git 仓库；API 响应大小有上限。 | `test/api.test.js`、`test/models.test.js`、`test/controller.test.js`；`npm run check` 扫描密钥模式；独立审查安全维度。 | 未验证 |
| AC7 | 质量门禁：`npm run verify` 通过；独立审查无未处理 P0/P1；README（中英）、LICENSE、locale、图标齐全；GitHub Actions CI 通过。 | 本地 `npm run verify`；fresh reviewer；push 后检查 Actions run 结论。 | 未验证 |
| AC8 | 交付：公开 GitHub 仓库 `small-ora/dsh-fireworks-ai` 包含可安装代码与文档；当前 profile 已安装并启用插件，Fireworks 页在真实 GUI 中可用。 | `gh repo view small-ora/dsh-fireworks-ai`；浏览器验证；`plugin_manager list_bundles`。 | 未验证 |
| AC9 | 升级：将本机 DSH 从 `0.2.2-rc.5` 升级到 `0.3.0-rc.5`（含所需 Node 24.24.0），保留现有 profile、凭据与可回滚路径；升级后在 `0.3.0-rc.5` 上完成插件安装、真实 API、模型请求与 GUI 验证，且原有 profile 启动无新增失败。 | `dsh --version`；`node -v`；`systemctl --user status dsh-web`；`dsh --profile web --dump-config`；浏览器 + 真实请求；升级日志与回滚记录。 | 已验证 |
| AC10 | Nexus Pro 订阅用量：当 key 可见当前账号的 ACTIVE Nexus 计划（Pro/Max/Ultra/Team/Enterprise）时，Fireworks 页以订阅用量为主：显示计划 tier/状态、月度 included usage 百分比与重置时间、5 小时 session 窗口百分比与重置时间（无活跃窗口时明确说明）、overage 状态；按量付费数据降级到可折叠的 “Pay-as-you-go” 区域。活跃订阅下不再把平台 `CREDIT_DEPLETED` 当作阻塞警告；无 Nexus 计划或计划接口不可用时回退到按量付费展示并给出可读状态。输入框 pill 在订阅模式下显示计划月度/5 小时百分比。 | 浏览器用当前 Pro 账号核对 `/v1/accounts/{id}/nexusPlans` 与 `/users/{uid}/nexusPlanUsage` 数值；`test/api.test.js`、`test/usage.test.js`、`test/controller.test.js` 覆盖 Pro、无计划、rollingWindow=null、计划/用量接口失败；浏览器检查 pill。 | 未验证 |
| AC11 | 模型启用选择：Settings 的模型列表每个模型有启用/禁用开关，并支持“启用全部”“仅保留默认”；禁用后模型从 `fireworks-llm` 路由的 `models` 中移除，DSH 模型选择器不再出现；启用后重新出现；至少保留 1 个启用模型；禁用当前默认模型时自动把默认模型切到另一个启用模型并提示；开关状态写入 `fireworks-llm` 行（`enabledModels`）并在刷新/重启后保持；`models()` 返回启用集合；`selectModel` 拒绝未启用模型。 | 浏览器逐项开关并检查 DSH 模型选择器；检查 profile 中 `fireworks-llm` 行的 `enabledModels` 与 `models`；`test/models.test.js`、`test/controller.test.js`、`test/descriptors.test.js` 覆盖启用/禁用/最后一个/默认模型切换/持久化。 | 已验证 |
| AC12 | 输入框内限额指示器 + 点击小窗口：`conversation.input.right` 的限额指示器为按钮（`aria-haspopup="dialog"`、`aria-expanded`）；点击后在输入框上方/下方打开浮层小窗口（portal 到 body，`role="dialog"`），显示 Nexus 月度包含用量与 5 小时会话的百分比、进度条、重置时间、订阅状态、周期、overage 状态与更新时间；按量付费显示月度花费、RPM、token；`Escape`/点击外部/关闭按钮可关闭；stale 时显示可见提示；空白 hero 会话也可点击 pill 打开；不再在输入框下方直接展开详情条。 | 浏览器点击 pill 检查小窗口内容与位置、点击外部/Escape 关闭、`fireworks-my` 会话可见性、空白 hero 可点击；`npm run check` 检查 `aria-haspopup`/dialog；截图 `docs/assets/fireworks-limits-popover.png`。 | 未验证 |

规则：实现开始后不得为通过实现而改 AC；确需变更 → 升版本 + 人确认，并在验收包列 `old → new`。

## 3. 非目标（明确不做）

- 多账号管理、账号切换、自动 fallback（用户明确只要单账号）。
- 创建/删除/轮换 Fireworks API key，修改 billing、充值、限额或账号设置。
- 代理、SOCKS、自定义非 Fireworks endpoint、企业私有部署。
- 图片/音频/embedding/rerank 等非 chat 模型的专门支持。
- 修改 DSH 的鉴权、权限、Session schema、或 `llm-pi-ai` 之外的 provider 配置。
- 发布 npm 包、Desktop 原生专属 UI、Fireworks 控制台替代品。

## 4. 约束与现状

- 运行环境：目标 DSH `0.3.0-rc.5`（当前 profile `web`），Node `24.24.0`；插件声明 `engines.dsh >=0.3.0-rc.5 <0.4.0-0`、`engines.node ^24.22.3 || >=26.13.1`。DSH 0.3.0 要求 Node `^24.22.3 || >=26.13.1`，现有 Node 25.5.0 不满足。
- 既有先例：`Duskriver/dsh-opencode-go`（参考其 Settings 页、Usage pill、Host/Client 自定义 Remote、凭据存储、模型设置交互）；DSH 文档 `dsh-doc` 的 Host/Client/Configuration 参考。
- 不新增运行时 npm 依赖；Host 使用 Node 内置 `fetch`，Client 使用 DSH Module Loader 提供的 React，无构建步骤。
- 现有 profile 已有 `llm-pi-ai` entry（id `llm-pi-ai`，包含 `fireworks-my` route）和 `FIREWORKS_MY_API_KEY` 凭据。插件通过 `configEditor` 编辑该 entry，保留现有 route；当前 profile 配置插件 `apiKeyRef: FIREWORKS_MY_API_KEY`，默认值仍为 `FIREWORKS_API_KEY`。
- DSH 0.3.0 新增 `@deepseek-ai/dsh-llm-pi-ai/provider` 行：一条 route 一个插件行，由内置 `llm-pi-ai` 适配器统一服务。插件使用该机制插入 `fireworks-llm` 行，不改写现有 `llm-pi-ai` 字典；不再需要第二个 `llm-pi-ai` 实例（旧版本实测会冲突）。
- 现有 profile 的 `agent-default-model` 指向 `fireworks-my`；插件选择模型时写入自己的 `fireworks` route 默认模型，并在当前会话通过 `session.selectModel` 切换。
- 升级顺序：先安装 Node 24.24.0 与 DSH 0.3.0-rc.5 到隔离/全局位置并做隔离预检，备份 profile patch 与当前版本，再切换 systemd 服务；失败回滚到 Node 25.5.0 + DSH 0.2.2-rc.5。

## 5. 接口与契约

- Host Remote namespace `fireworks`（Typert 手动 contribution；沿用 0.3.0 的 TypertRemoteService/InvocationDescriptor API）：
  - `status()` → `{ connected, apiKeyRef, apiKeyConfigured, accountId, accounts, providerId, llmEntryId, routeConfigured, defaultModel, enableReasoning, usageDisplay }`（不含 key）
  - `connect({ apiKey?, accountId? })` → `{ status, account, modelCount }`
  - `usage({ refresh? })` → 限额/用量视图（详见 `src/usage.js`）
  - `models({ refresh? })` → `{ models, enabledModelIds, enabledCount, fetchedAt, cached }`
  - `setModelVisibility({ enabledModelIds })` → `{ enabledModelIds, enabledCount, routeUpdated, defaultModel, defaultChanged, warning? }`
  - `selectModel({ modelId })` → `{ provider, model, reasoningEffort?, routeUpdated, defaultSaved, warning? }`
- 写入：credentials ref（默认 `FIREWORKS_API_KEY`，当前 profile 为 `FIREWORKS_MY_API_KEY`）；`fireworks-llm` provider row（`@deepseek-ai/dsh-llm-pi-ai/provider`）；`agent-default-model`。
- 读取外部 API：`https://api.fireworks.ai/v1/accounts`、`/v1/accounts/{id}/quotas`、`/v1/accounts/{id}/billing/summary`、`/v1/accounts/{id}/billingUsage`、`/inference/v1/models`；Nexus 订阅：`/verifyApiKey`、`/v1/accounts/{id}/nexusPlans`、`/v1/accounts/{id}/users?filter=email="..."`、`/v1/accounts/{id}/users/{uid}/nexusPlanUsage`。
- 模型启用集合：`fireworks-llm` 行配置中的 `enabledModels: string[]`（`models` 为其对应的 provider 模型列表）。
- 文档同步：README/README.zh、`locale/*.json`、`docs/DETAIL.md` 可选；本 SPEC 与 PLAN。

## 6. 风险与人工门禁

| 风险 | 影响面 | 缓解方式 | 需要人决定？ |
| --- | --- | --- | --- |
| 误写/损坏现有 `llm-pi-ai` 配置 | 用户已有模型 route 失效 | 只合并 `providers.fireworks`，保留其它字段/route；失败返回错误；安装前备份 profile patch；验收时检查 diff | 否（用户已授权实现） |
| API key 泄漏到日志/响应/仓库 | 账号安全 | key 仅存 credentials；Remote 响应/错误/日志不含 key；测试与 gitleaks 风格扫描；不把 key 写进 `.ai` 或仓库 | 否 |
| 外部 API 403/超时/限额 | 页面不可用 | Node fetch 实测可通；15s 超时；部分失败保留可用数据；可读错误；`refresh` 重试 | 否 |
| 修改默认模型 | 新会话默认模型改变 | 仅用户点击选择后保存；保留现有默认 route 直到用户操作；当前会话切换失败不影响已保存默认；禁用默认模型时自动切换并提示 | 否 |
| Nexus 私有 API 变更/不可用 | 订阅用量无法显示 | 失败时回退按量付费并显示可读警告；不阻塞连接/模型选择；测试覆盖 404/403/500/网络 | 否 |
| 模型全部禁用 | 路由无模型可用 | 强制至少保留 1 个；UI 禁用最后一个开关；Host 返回可读错误 | 否 |
| 与 DSH 版本/内部 API 不兼容 | 插件无法加载 | 基于 0.3.0-rc.5 源码与实测；`engines.dsh`/`engines.node` 限定；失败有可读诊断 | 否 |
| 升级 DSH/Node 影响现有 profile/插件 | 现有服务或插件不可用 | 先隔离预检、备份、保留旧版本；systemd 切换后健康检查；失败按升级日志回滚 | 否（用户已明确要求升级） |
| 公开仓库包含隐私/密钥 | 合规 | 仓库只含代码/文档/占位符；`.ai` 私有产物忽略；发布前扫描 | 否 |

## 7. 待确认问题

| # | 问题 | 需要谁回答 | 若无人回答，默认假设 |
| --- | --- | --- | --- |
| Q1 | 仓库名/可见性？ | 用户 | 公开仓库 `small-ora/dsh-fireworks-ai`（用户说上传 GitHub） |
| Q2 | 是否复用现有 `FIREWORKS_MY_API_KEY` 做真实验证？ | 用户 | 复用当前 profile 已存凭据，不显示、不落盘到仓库 |
| Q3 | 默认是否开启 reasoning effort？ | 用户 | 对已知推理模型族默认开启 `off/low/medium/high` 映射，其它模型不声明；可通过插件 config `enableReasoning` 关闭 |
| Q4 | “新版本”指哪个 dist-tag？ | 用户 | 取 npm `latest` = `0.3.0-rc.5`；不取 `next` 0.4.0-rc.1（未在本次范围验证） |

## 8. 变更记录

| 版本 | 日期 | 变更内容 | 确认人 |
| --- | --- | --- | --- |
| v1 | 2026-12-27 | 初稿 | 用户原始需求 |
| v2 | 2026-12-27 | 目标改为 DSH 0.3.0-rc.5 + Node 24.24.0；AC4/AC6 改为 `fireworks-llm` provider row；新增 AC9 升级与新版验证；Q4 目标版本 | 用户新指令（“兼容新版本…升级 DSH…在新版本上测试”） |
| v3 | 2026-12-27 | 新增 AC10（Nexus Pro 订阅用量优先）与 AC11（模型启用选择）；接口增加 Nexus 订阅端点与 `setModelVisibility`；按量付费降级为次要区域 | 用户反馈（Pro 订阅显示成按量付费；只想启用部分模型） |
| v4 | 2026-12-27 | 新增 AC12：对话框下方 `conversation.composer.dock` 显示 5 小时/月度限额条；`auto` 识别 `fireworks-*` 路由 | 用户反馈（像 opencode-go 在对话框下面显示限额） |
| v5 | 2026-12-27 | AC12 改为：输入框内限额指示器点击后打开浮层小窗口查看 5 小时/月度详情；不再直接显示下方详情条 | 用户反馈（详情应点击限额信息后出现在小窗口，参考 dsh-opencode-go） |
