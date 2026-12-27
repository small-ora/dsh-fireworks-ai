# dsh-fireworks-ai

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的 Fireworks AI **限额、用量与模型选择**插件。

插件在 DSH 中维护**单个** Fireworks 账号：把 API Key 存入 DSH 凭据服务，读取账号的配额与账单接口，并把一条 `fireworks` 模型路由合并到 DSH 内置的 pi-ai 适配器中。只做单账号。

![Fireworks 设置页：Nexus Pro 订阅用量](docs/assets/fireworks-settings.png)

![Fireworks 模型启用开关](docs/assets/fireworks-models.png)

![对话框下方的 Fireworks 限额条](docs/assets/fireworks-composer-strip.png)

## 功能

- **快速接入**：粘贴一次 Fireworks API Key；Host 用 `/v1/accounts` 与 `/v1/models` 校验，通过 DSH 凭据服务保存，并自动发现账号。
- **Nexus 订阅用量**：Fireworks Nexus Pro/Max/Ultra/Team 账号会优先显示月度包含用量百分比与重置时间、5 小时会话百分比与重置时间、订阅状态与超额状态；平台按量付费的花费、RPM、token 降级到可折叠的次要区域。
- **按量付费回退**：没有生效 Nexus 订阅的账号仍显示 `monthly-spend-usd` 限额、Serverless RPM、token 与全部配额表。账单/token 报告是尽力而为，失败时显示警告而不隐藏可用数据。
- **模型选择与启用**：拉取 Fireworks 对话模型，把 `fireworks` 路由写入 `@deepseek-ai/dsh-llm-pi-ai/provider` 行；设置页可搜索、设为默认并切换当前对话。每个模型都有启用开关；禁用的模型会从路由中移除，并从 DSH 模型选择器消失。`全部启用` 与 `仅保留默认` 可快速设置小范围模型白名单。
- **对话框下方限额条**：在输入框下方显示紧凑限额条，Nexus 订阅模式展示月度包含用量条与 5 小时会话条（百分比 + 重置时间）；按量付费账号展示本月花费与 Serverless RPM。当前模型为 `fireworks` 或 `fireworks-*` 路由（例如 `fireworks-my`）时 `auto` 显示，约 60 秒刷新。
- **输入框用量条**：输入框右侧的紧凑读数：订阅账号显示月度/5 小时百分比，按量付费账号显示花费与 token。`usageDisplay` 支持 `auto`、`always`、`off`；页面隐藏时暂停轮询。
- **中英双语界面**：跟随 DSH 界面语言。

## 环境要求

| 要求 | 版本 |
| --- | --- |
| DeepSeek Harness | `0.3.0-rc.5`（已实测）；声明 `>=0.3.0-rc.5 <0.4.0-0` |
| Node.js | `^24.22.3` 或 `>=26.13.1`（DSH 自身要求） |
| DSH 组合 | 必须挂载内置 `@deepseek-ai/dsh-llm-pi-ai` 适配器行（标准 Web profile 自带） |

插件使用 DSH 0.3 的 provider row 机制（`@deepseek-ai/dsh-llm-pi-ai/provider`），不会注册第二个 `llm-pi-ai` 适配器，也不会改写你 `llm-pi-ai` 条目里已有的 `providers` 字典。

## 安装

### 从 DSH 安装

1. 打开 **Plugins → Add plugin**。
2. 输入仓库地址：

   ```text
   https://github.com/small-ora/dsh-fireworks-ai
   ```

3. 点击 **Install**，如未自动启用再点 **Enable now**。
4. 刷新 Web 页面。bundle 会插入两行：`dsh-fireworks-ai`（插件）与 `fireworks-llm`（pi-ai provider row）。

### 从本地目录安装

```sh
dsh plugin --profile web add link:/path/to/dsh-fireworks-ai
```

命令行安装后需要重启 `dsh web`。也可以通过 **Plugins → Add plugin** 安装本地目录。

## 快速开始

1. 打开 **Settings → Fireworks**。
2. 如还没有 Key，到 [Fireworks API Keys](https://app.fireworks.ai/settings/users/api-keys) 创建。
3. 粘贴 Key 并点击 **连接**。Host 会校验 Key、保存为插件配置的凭据引用（默认 `FIREWORKS_API_KEY`），并发现账号。
4. 在 **Nexus 订阅用量** 卡片查看月度与 5 小时包含用量百分比；按量付费数据在 **按量付费用量** 折叠区域。
5. 在 **模型** 卡片只打开你想用的模型。点击 **使用** 会保存默认模型；如果当前打开了对话，也会切换当前对话。**仅保留默认** 在当前默认模型属于 Fireworks 时可一键禁用其余模型；**全部启用** 恢复完整目录。
6. 在输入框下方查看 **Fireworks 限额条**（月度/5 小时），输入框右侧还有紧凑用量读数。

**连接** 不会覆盖其他 provider 的现有默认模型。若当前默认不是 Fireworks，页面会提示；选择模型后才会把 Fireworks 设为默认。已有路由（例如当前 profile 的 `fireworks-my`）保持不变。模型启用开关作用于插件的 `fireworks` 路由；如果当前默认仍是 `fireworks-my`，先在模型列表点一次 **使用**，把默认/当前对话切到插件路由。

## 读写范围

### Fireworks API

所有请求都发往 `https://api.fireworks.ai`，使用 `Authorization: Bearer <key>`：

| 调用 | 用途 |
| --- | --- |
| `GET /v1/accounts` | 校验 Key、发现单账号 |
| `GET /inference/v1/models` | 构建对话模型目录 |
| `GET /v1/accounts/{id}/quotas` | 月度花费限额、Serverless RPM 与全部配额 |
| `GET /v1/accounts/{id}/billing/summary` | 当前 UTC 月计费金额 |
| `GET /v1/accounts/{id}/billingUsage` | 当前 UTC 月 prompt/completion/cached token |
| `GET /verifyApiKey` | 网关身份响应头：账号 id、登录邮箱、API Key id |
| `GET /v1/accounts/{id}/nexusPlans` | Nexus 订阅 tier、状态、周期与超额设置 |
| `GET /v1/accounts/{id}/users?filter=email="…"` | 用登录邮箱解析 Nexus 用户 id |
| `GET /v1/accounts/{id}/users/{uid}/nexusPlanUsage` | 月度与 5 小时包含用量百分比 |

Nexus 计划与用量接口是网关的未公开 REST API（Nexus 应用使用的同一组接口）。如果返回 403/404，页面会回退到按量付费且不显示阻塞错误。单次请求限时 15 秒、响应上限 4 MiB。浏览器不会直接请求 Fireworks，也不会收到 Key 或登录邮箱。

### DSH 状态

- **凭据**：Key 保存在配置的凭据引用下（默认 `FIREWORKS_API_KEY`），不写入 `cordis.patch.yml`、日志或 Remote 响应。
- **Provider row**：通过 DSH 配置编辑器更新 `fireworks-llm`（`@deepseek-ai/dsh-llm-pi-ai/provider`），保留其它字段与路由。启用白名单保存在该行的 `enabledModels` 字段，`models` 只包含启用的模型。旧版本没有 `enabledModels` 时，把 `models` 当作启用集合。
- **默认模型**：通过 DSH 默认模型服务保存。若保存失败，路由仍会更新，页面给出警告。禁用当前 Fireworks 默认模型时，插件会把默认模型切到另一个已启用模型并提示；仍在使用已禁用模型的对话需要手动切换模型。

## 配置

插件行支持以下字段（`cordis.patch.yml`）：

```yaml
- id: dsh-fireworks-ai
  name: dsh-fireworks-ai
  config:
    apiKeyRef: FIREWORKS_API_KEY   # 凭据引用；复用已有凭据可设为 FIREWORKS_MY_API_KEY
    llmEntryId: fireworks-llm      # pi-ai provider row id
    providerId: fireworks          # 模型选择器中的路由 key
    displayName: Fireworks
    enableReasoning: true          # 已知推理模型族映射到 off/low/medium/high
    usageDisplay: auto             # auto | always | off
    timeoutMs: 15000               # 1000–120000
```

`apiKeyRef` 是凭据引用而不是 Key。若要复用已保存的引用（例如 `FIREWORKS_MY_API_KEY`），把 `apiKeyRef` 设为该引用，然后点击 **验证连接**，无需重新输入 Key。

## 安全说明

- 浏览器只把 Key 发给本机 DSH Host 一次，由 `ctx.credentials` 保存；Host 每次请求时解析，任何 Remote 方法都不返回 Key。
- 错误消息会脱敏：token 形态的字符串会被替换，响应体有大小上限，Key 不会进入日志。
- 浏览器只访问本机 DSH Host；Fireworks 请求从运行 DSH 的机器发出。
- 插件不会创建账号/Key，不会扣费或修改限额，只读取账号、配额、账单与 Nexus 订阅接口。
- `/verifyApiKey` 返回的登录邮箱只在 Host 内用于解析 Nexus 用户 id，不会返回给浏览器，也不会写入日志。
- 移除 bundle 会移除插件包与其 bundle 行。连接成功后，DSH 还会在 `cordis.patch.yml` 中保留一条 `fireworks-llm` provider row 的 profile 覆盖；如果要停止提供 Fireworks 路由，请手动删除该覆盖（或该行）。已保存的凭据保留，由你在 DSH 中管理。

## 常见问题

**提示 “No editable @deepseek-ai/dsh-llm-pi-ai/provider row was found”**  
确认 Fireworks bundle 已启用，从而插入 `fireworks-llm` 行；或手动在 profile 中加入该 provider row。同时需要存在内置 `@deepseek-ai/dsh-llm-pi-ai` 适配器行。

**Fireworks 返回 HTTP 403**  
部分网络优先解析 IPv6，会从边缘收到 403。Host 使用 Node `fetch`（会尝试两个协议族）；若 Linux 服务仍优先 IPv6，可给 DSH 进程设置 `NODE_OPTIONS=--dns-result-order=ipv4first`（本仓库部署说明在 systemd drop-in 中这样设置）。

**模型选择器里没有某个模型**  
打开 **Settings → Fireworks**，检查该模型的开关。禁用的模型会按设计从路由移除。**全部启用** 可恢复目录；**刷新模型** 拉取最新 Fireworks 目录。若 Key 无效，页面会显示 Fireworks 错误，且不会替换已保存的 Key。

**页面显示按量付费而不是 Pro 订阅**  
插件会从 Key 所属账号读取 Nexus 订阅数据。只有平台账号、没有 Nexus 订阅的 Key 没有订阅用量可显示，因此回退到按量付费。请确认 Key 是在 Nexus 应用（或 Nexus Settings → API Keys）中为拥有 Pro 订阅的账号创建的。如果订阅接口报错，警告会说明原因。

**禁用模型后默认模型变了**  
禁用当前 Fireworks 默认模型时，插件会自动选择另一个已启用模型作为默认并提示。仍在用已禁用模型的对话需要切换模型；DSH 选择器不再提供该模型。

**花费比 Fireworks 控制台低**  
账单聚合可能滞后于实时流量，且这里只查询当前 UTC 月。该数字是按量付费平台口径，不是 Nexus 包含用量百分比。页面把配额里的 `monthly-spend-usd` 用量作为执行口径，同时展示可用的计费金额。

**账号状态警告**  
Fireworks 可能返回 `CREDIT_DEPLETED`、`MONTHLY_SPEND_LIMIT_EXCEEDED` 等状态。活跃 Nexus 订阅下，`CREDIT_DEPLETED` 不再作为阻塞警告（包含用量仍可服务请求），改为展示订阅的超额状态；其它账号状态会展示但不会由插件修改。

## 开发

无构建步骤、无运行时 npm 依赖。Host 与浏览器端都是普通 ESM/JS；测试使用 `node:test`。

```sh
npm run verify      # 包检查 + 97 个单元测试
npm test            # 仅单元测试
npm run check       # manifest、locale、icon、语法、密钥形态扫描
```

目录：

| 路径 | 作用 |
| --- | --- |
| `index.js` | Host 入口；注册 Remote 命名空间与服务 |
| `src/api.js` | 带超时/大小上限的 Fireworks REST 客户端 |
| `src/usage.js` | Nexus 订阅、配额/账单/token 归一化 |
| `src/models.js` | 对话模型目录与 provider row 合并 |
| `src/controller.js` | 连接、用量、模型、选择逻辑（不依赖 Cordis） |
| `src/service.js` | Typert Remote 服务包装 |
| `src/descriptors.js` | Host/Client 共享 Remote 描述符 |
| `client.js` | 设置页、模型选择 UI、输入框用量条 |
| `cordis.patch.yml` | bundle 行：插件 + `fireworks-llm` provider row |

## 限制

- 仅单 Fireworks 账号；不做账号池、切换或自动 fallback。
- Nexus 订阅用量只有百分比：API 不返回金额或剩余美元数；套餐价格与包含额度金额以 Fireworks Nexus Plans 页面为准。
- Nexus 计划/用量接口是未公开的网关 API；如果 Fireworks 变更接口，插件会回退到按量付费并显示警告。
- 启用模型选择保存在 `fireworks-llm` provider row 中；如果改用其他 Fireworks 路由（例如 `fireworks-my`），白名单不会作用于它。
- 不支持代理/SOCKS；请求走 Host 直连网络。
- 不创建/删除/轮换 API Key，不修改账单或限额。
- 推理强度映射是启发式的：Fireworks 模型列表没有推理能力标记，已知模型族会提供 `off/low/medium/high`，其它模型不声明；可设 `enableReasoning: false` 完全关闭。
- 对话框下方限额条位于 `conversation.composer.dock`，DSH 在对话出现 composer bar 后（首条消息后）才渲染；全新 hero 输入框阶段只显示输入框右侧 pill。
- 移除 bundle 不会自动删除连接后写入的 `fireworks-llm` profile 覆盖；见上方安全说明。
- 只列出对话模型；embedding、rerank、音频、图像生成不在范围。
- 账单与 token 为 UTC 当月累计，可能滞后于实时流量。

## 许可

MIT，见 [LICENSE](LICENSE)。
