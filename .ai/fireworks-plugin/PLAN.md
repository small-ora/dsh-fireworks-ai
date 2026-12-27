# PLAN: DSH Fireworks 插件（v1）

- 关联 SPEC：`.ai/fireworks-plugin/SPEC.md`
- 级别：L2（理由见 SPEC）
- 目标环境：DSH `0.3.0-rc.5` + Node `24.24.0`（2026-12-27 用户新指令；原计划 0.2.2-rc.5 已废弃）
- `SPEC_BASE` / `SPEC_PATH`：`SPEC v2` 提交（见 `recon.md` 更新）/ `.ai/fireworks-plugin/SPEC.md`
- 分支 / 工作区：`feat/fireworks-plugin` / `/root/dsh-fireworks`（2026-12-27 从 `/root/1/projects/dsh-fireworks` 迁移）（`BASE=7682faa`）
- 基线验证：新仓库，无既有代码；`node --version` = v25.5.0；`git status` 干净。
- 预计写范围（互不重叠，单写者 Lead）：
  - `package.json`, `cordis.patch.yml`, `index.js`, `src/**`, `client.js`, `locale/**`, `icon.svg`
  - `test/**`, `scripts/**`, `.github/workflows/**`
  - `README.md`, `README.zh.md`, `LICENSE`, `.gitignore`, `.ai/fireworks-plugin/{SPEC,PLAN}.md`
- `CHECKPOINT` / `DIFF_CMD` / `LOG_CMD`：见 `recon.md`；ENFORCEMENT=`prompt-only` + CI after push。

## 1. 步骤

| # | 步骤 | 文件/范围 | 验证命令 | 预期证据 | 回滚点 |
| --- | --- | --- | --- | --- | --- |
| 1 | 纯函数 API 层与测试（失败路径先写） | `src/api.js`, `test/api.test.js` | `node --test test/api.test.js` | 401/403/网络/超时/超大响应/正常 JSON 均通过；先红后绿 | `git reset --hard 7682faa` |
| 2 | 用量与限额归一化 + 测试 | `src/usage.js`, `test/usage.test.js` | `node --test test/usage.test.js` | 正常/部分失败/空数据/配额名称/金额换算通过 | 上一提交 |
| 3 | 模型目录、route 构建与配置合并 + 测试 | `src/models.js`, `test/models.test.js` | `node --test test/models.test.js` | 过滤 chat、搜索、reasoning 映射、保留既有 route 通过 | 上一提交 |
| 4 | Host 插件：服务、Remote、凭据、provider row 编辑 | `index.js`, `src/service.js`, `src/descriptors.js`, `src/controller.js`, `test/controller.test.js` | `node --test test/controller.test.js` | 假 ctx 下 status/connect/usage/models/selectModel 行为通过 | 上一提交 |
| 5 | Client：Settings 页 + usage pill + i18n + 样式 | `client.js`, `locale/*.json`, `icon.svg` | `node --check client.js`; `npm run check` | 模块注册、slot 注册、无密钥渲染；手动浏览器检查 | 上一提交 |
| 6 | 打包清单、README、CI、检查脚本 | `package.json`, `scripts/check-package.mjs`, `README*`, `.github/workflows/ci.yml` | `npm run verify` | check + tests 全绿 | 上一提交 |
| 6b | 升级前置：安装 Node 24.24.0；在隔离 home 预检 DSH 0.3.0-rc.5 与现有 profile；备份 profile patch/凭据 | systemd units, `/usr/local/lib/dsh-web-run.sh`, staging, `.ai/evidence/upgrade-*` | `node -v`; `dsh --version`; 隔离 `--dump-config`; 隔离 boot | 新版本可启动；profile 兼容性/风险已记录；旧版本可回滚 | 备份文件 |
| 6c | 切换 DSH 到 0.3.0-rc.5：更新全局安装、systemd PATH/脚本、重启 dsh-web、健康检查 | global Node 24 install, `/root/.config/systemd/user/dsh-web.service`, `/usr/local/lib/dsh-web-run.sh` | `systemctl --user status dsh-web`; `curl` 401; `dsh --version` | 新版本服务健康；旧版本仍在磁盘可回滚 | 旧 DSH 安装 + 旧 Node + 备份 |
| 7 | 在新版 web profile 安装插件，真实 API/GUI 验证，必要时修复 | profile patch, `.ai/evidence/**`, docs/assets | `plugin_manager list_bundles`; 浏览器；`curl` API；真实请求 | Fireworks 页显示真实限额/用量；模型选择成功；真实请求成功 | 上一提交 / profile patch 备份 |
| 8 | 独立审查、验收包、GitHub 上传 | `.ai/fireworks-plugin/{REVIEW,ACCEPTANCE}.md`, GitHub repo | fresh reviewer；`gh repo view`；CI | 审查 P0/P1 清零；仓库公开；CI 绿 | 不适用 |

### 升级回滚（AC9）

- 旧运行环境保留：Node `25.5.0` + 全局 DSH `0.2.2-rc.5`（不删除）。
- 切换前备份：`/root/.dsh/profiles/web/cordis.patch.yml`、`package.json`、`pnpm-lock.yaml`、`/root/.dsh/.credentials.yaml`（权限 600，不进入仓库/日志）。
- 回滚步骤：把 systemd `dsh-web.service` 的 PATH/脚本指回 Node 25.5.0 与旧 DSH；`systemctl --user daemon-reload && restart dsh-web`；验证 401/页面。
- 升级日志：`.ai/evidence/upgrade-20261227.log`（脱敏，不含 key/token）。

## 2. 重分级触发

- 需要新增 npm 运行时依赖 → 停下问用户。
- 需要修改 DSH 源码或新增第二个 `llm-pi-ai` 实例 → 停下改方案（已排除）。
- 需要删除/迁移现有配置或凭据 → 停下问用户。
- 真实 API 无法通过 Node fetch 访问 → 记录 BLOCKED 或改用受控方案。

## 3. 并行安排

- 单写者实现；独立审查交给 fresh subagent（Phase 6）。
- 可选：浏览器验证脚本由临时工具完成，不进仓库。

## 4. 人工门禁点

- G1：SPEC 已按用户原始需求冻结；未逐条确认（验收包标注）。
- G2：修改现有 `llm-pi-ai` 配置是用户可见行为；安装前备份 profile patch，验收包列出 diff。
- G3：最终验收由用户决定；用户已授权 push 到 GitHub。

## 5. 执行记录

| 时间 | 步骤 | 结果 | 偏差 / 原因 |
| --- | --- | --- | --- |
| 2026-12-27 17:05 | 1 | 开始 |  |
| 2026-12-27 17:20 | 1-6 | API/用量/模型/Host/Client/包检查完成；`npm run verify` 86 checks + 51 tests 通过（Node 25 开发机） | 目标改为 DSH 0.3.0-rc.5：使用 `llm-pi-ai/provider` row；新增升级步骤 6b/6c |
| 2026-12-27 17:45 | 6b | Node 24.24.0 安装；DSH 0.3.0-rc.5 全局安装（Node 24）；隔离 test-home 预检 boot/health/login 通过；旧 profile 启动警告与旧版一致（opencode-go/notify-sounds 缺失） | 新版本要求 Node 24；旧版保留可回滚 |
| 2026-12-27 17:50 | 7 | 在 0.3.0-rc.5 test-home 安装插件（GitHub 安装验证）；真实 API 连接/限额/用量加载；真实请求 `FIREWORKS_OK`；当前对话切换 `deepseek-v4p1-flash` 后真实请求 `SWITCHED_OK`；中文/暗色/移动端截图；无效 key 保留旧凭据 | 发现并修复 `remote.session` 注入、连接 busy、pill 可见性测试；`npm run verify` 86 checks + 60 tests 通过（Node 24） |
| 2026-12-27 17:55 | 8 | 独立审查 P0=0/P1(代码)=0；P2 已修复并复核（account 选择、connect 警告、README 清理说明、pill 可见性测试、descriptor parity、包测试）；main=26624d3，CI 绿 | 仅剩 P1 运行态：等待独立 transient systemd 定时任务执行 live 切换；切换后由脚本自动健康检查 + plugin status 验证并写日志 |
| 2026-12-27 18:15 | 9 | 用户反馈 Pro 订阅显示成按量付费 + 想选择启用模型；SPEC v3（AC10/AC11）；新增 Nexus 订阅 API/视图、模型启用白名单/开关/全部启用/仅保留默认、默认模型自动迁移 | 订阅 API 为网关未公开接口；按量付费降级为折叠次要区域；4s billing 超时避免拖慢订阅视图 |
| 2026-12-27 18:44 | 10 | 测试 profile（DSH 0.3.0-rc.5）真实账号：mode=subscription、Pro、月度 4.7%、5h 23.4%、无 CREDIT_DEPLETED 阻塞警告；禁用模型 57→56、仅保留默认、默认迁移、最后模型保护、pill Pro/5h；GitHub main 0.2.0 安装验证 | 审查 P1 邮箱匹配、P2 身份/账户状态/overage/keep-only/测试缺口/慢 billing 均已修复 |
| 2026-12-27 18:46 | 11 | 独立复审（reviewer2）确认 e1cab16 无 P0/P1、P2 全处置；814963e 补 catalog 检查；main=814963e；CI 待/已跑 | 待 live 部署：`deploy-plugin.sh` 通过独立 transient systemd 任务更新插件并重启 dsh-web，自动验证 mode=subscription + PRO + 模型；失败回滚 profile |
| 2026-12-27 21:08 | 12 | 用户要求像 opencode-go 在对话框下方显示 5h/月限额；SPEC v4 AC12；新增 composer.dock 限额条、`fireworks-*` 可见性、共享 usage store；测试 87 checks + 97 tests | 空白 hero 会话不渲染 composer.dock（仅 pill），已文档化；reviewer2 无 P0/P1，P2 已修复 |
| 2026-12-27 21:23 | 13 | main=7d4ab1a（0.3.0）；test-home 验证 strip/pill；GitHub CI queued；待 live 部署 0.3.0 | 复用 `deploy-plugin.sh`（新增 version/strip 检查）；部署后刷新即可 |
| 2026-12-27 21:27 | 14 | 复审 P2 残留（pill 双 unavailable、可见性恢复重取）修复为 b669645；CI 绿；test-home 验证 strip 6%/29.8%、pill 正常；GitHub main 安装 0.3.0 验证 | 待 live 部署：复用 deploy-plugin.sh；live 当前 0.2.0、enabledModels 3、default fireworks-my；部署后 strip 自动对 fireworks-my 生效 |
| 2026-12-27 21:31 | 15 | 用户澄清：详情应点击输入框内限额信息后在小窗口显示，不应直接展开；参考 dsh-opencode-go；SPEC v5；0.4.0：移除 composer.dock strip，pill 改为按钮 + portal popover；test-home 验证 popover 内容/关闭/空白 hero | 待合并 + live 部署 0.4.0；deploy 脚本改为 popover 检查 |
