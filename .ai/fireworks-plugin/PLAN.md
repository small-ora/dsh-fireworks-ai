# PLAN: DSH Fireworks 插件（v1）

- 关联 SPEC：`.ai/fireworks-plugin/SPEC.md`
- 级别：L2（理由见 SPEC）
- `SPEC_BASE` / `SPEC_PATH`：`7682faa6aa0430d1a33b642c473274bf24699104` / `.ai/fireworks-plugin/SPEC.md`
- 分支 / 工作区：`feat/fireworks-plugin` / `/root/1/projects/dsh-fireworks`（`BASE=7682faa`）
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
| 4 | Host 插件：服务、Remote、凭据、配置编辑 | `index.js`, `src/service.js`, `src/descriptors.js`, `test/plugin.test.js` | `node --test test/plugin.test.js` | 假 ctx 下 status/connect/usage/models/selectModel 行为通过 | 上一提交 |
| 5 | Client：Settings 页 + usage pill + i18n + 样式 | `client.js`, `locale/*.json`, `icon.svg` | `node --check client.js`; `npm run check` | 模块注册、slot 注册、无密钥渲染；手动浏览器检查 | 上一提交 |
| 6 | 打包清单、README、CI、检查脚本 | `package.json`, `scripts/check-package.mjs`, `README*`, `.github/workflows/ci.yml` | `npm run verify` | check + tests 全绿 | 上一提交 |
| 7 | 安装到 web profile，真实 API/GUI 验证，必要时修复 | profile patch (via configEditor/手动配置), `.ai/evidence/**` | `plugin_manager list_bundles`; 浏览器；`curl` API | Fireworks 页显示真实限额/用量；模型选择成功；真实请求成功 | 上一提交 / profile patch 备份 |
| 8 | 独立审查、验收包、GitHub 上传 | `.ai/fireworks-plugin/{REVIEW,ACCEPTANCE}.md`, GitHub repo | fresh reviewer；`gh repo view`；CI | 审查 P0/P1 清零；仓库公开；CI 绿 | 不适用 |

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
