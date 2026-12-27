/* global window, document */
/**
 * Browser half of the Fireworks bundle.
 *
 * No build step: this file is loaded directly by the DSH Module Loader, which
 * provides React and the Cordis client services. All copy lives in the
 * `settings.fireworks` locale namespace; styles use DSH theme tokens only.
 */
/**
 * Whether the composer pill should be visible for the current display mode.
 * Top-level so a small Node test can evaluate this exact function; the browser
 * uses it directly.
 */
function isFireworksProvider(currentProvider, providerId) {
  if (typeof currentProvider !== 'string' || currentProvider.length === 0) return false
  return currentProvider === providerId || currentProvider.startsWith(`${providerId}-`)
}

function usagePillVisible({ mode = 'auto', connected, providerId, currentProvider }) {
  if (connected !== true || mode === 'off') return false
  if (mode === 'always') return true
  return isFireworksProvider(currentProvider, providerId)
}

/**
 * Place the limits popover above the quota indicator, flipping below when
 * there is not enough room. Top-level so a Node test can exercise the exact
 * geometry without a DOM; the browser calls it directly.
 */
function popoverPlacement(anchor, viewport) {
  const margin = 12
  const gap = 8
  const width = Math.max(0, Math.min(340, viewport.width - margin * 2))
  const left = Math.max(margin, Math.min(viewport.width - width - margin, anchor.left + anchor.width / 2 - width / 2))
  const spaceAbove = anchor.top - margin
  const spaceBelow = viewport.height - anchor.bottom - margin
  const below = spaceAbove < 240 && spaceBelow > spaceAbove
  const maxHeight = Math.max(0, Math.min(520, below ? spaceBelow : spaceAbove))
  return below
    ? { left, top: anchor.bottom + gap, width, maxHeight }
    : { left, bottom: viewport.height - anchor.top + gap, width, maxHeight }
}

window.__ModuleLoader__.load({
  id: 'dsh-fireworks-ai',
  factory(require) {
    const React = require('react')
    let ReactDOM = null
    try { ReactDOM = require('react-dom') } catch { ReactDOM = null }
    const h = React.createElement
    const { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } = React

    const NS = 'settings.fireworks'
    const REMOTE_PACKAGE = 'dsh-fireworks-ai'
    const DESCRIPTORS = [
      { id: `${REMOTE_PACKAGE}#fireworks/status`, service: 'fireworks', namespace: 'fireworks', method: 'status', invocation: { kind: 'direct' }, parameters: [], result: resultCodec('Status') },
      { id: `${REMOTE_PACKAGE}#fireworks/connect`, service: 'fireworks', namespace: 'fireworks', method: 'connect', invocation: { kind: 'direct' }, parameters: [{ name: 'input', wire: 'input', source: 'json', codec: inputCodec('ConnectInput') }], result: resultCodec('ConnectResult') },
      { id: `${REMOTE_PACKAGE}#fireworks/usage`, service: 'fireworks', namespace: 'fireworks', method: 'usage', invocation: { kind: 'direct' }, parameters: [{ name: 'input', wire: 'input', source: 'json', codec: inputCodec('RefreshInput') }], result: resultCodec('Usage') },
      { id: `${REMOTE_PACKAGE}#fireworks/models`, service: 'fireworks', namespace: 'fireworks', method: 'models', invocation: { kind: 'direct' }, parameters: [{ name: 'input', wire: 'input', source: 'json', codec: inputCodec('RefreshInput') }], result: resultCodec('Models') },
      { id: `${REMOTE_PACKAGE}#fireworks/selectModel`, service: 'fireworks', namespace: 'fireworks', method: 'selectModel', invocation: { kind: 'direct' }, parameters: [{ name: 'input', wire: 'input', source: 'json', codec: inputCodec('SelectInput') }], result: resultCodec('SelectResult') },
      { id: `${REMOTE_PACKAGE}#fireworks/setModelVisibility`, service: 'fireworks', namespace: 'fireworks', method: 'setModelVisibility', invocation: { kind: 'direct' }, parameters: [{ name: 'input', wire: 'input', source: 'json', codec: inputCodec('VisibilityInput') }], result: resultCodec('VisibilityResult') },
    ]
    const REMOTE = { package: REMOTE_PACKAGE, descriptors: DESCRIPTORS }

    function resultCodec(name) {
      const parse = (value) => {
        if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${name} must be an object`)
        return value
      }
      return { mode: 'strict', typeSymbol: `${REMOTE_PACKAGE}#${name}`, schema: { parse }, create: () => ({ parse }) }
    }
    function inputCodec(name) {
      const parse = (value) => {
        if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${name} must be an object`)
        return value
      }
      return { mode: 'strict', typeSymbol: `${REMOTE_PACKAGE}#${name}`, schema: { parse }, create: () => ({ parse }) }
    }

    const en = {
      nav: 'Fireworks',
      title: 'Fireworks',
      subtitle: 'Connect a Fireworks API key to check account limits and usage, and to use Fireworks models in DSH.',
      connected: 'Connected',
      notConnected: 'Not connected',
      loading: 'Loading…',
      connectTitle: 'Connect Fireworks',
      connectDescription: 'Paste a Fireworks API key. The key is stored in DSH credentials and is never shown again or written to configuration.',
      apiKeyLabel: 'Fireworks API key',
      apiKeyPlaceholder: 'fw_…',
      apiKeyPlaceholderReplace: 'Enter a new key to replace the stored one',
      apiKeyRequired: 'Enter a Fireworks API key to connect.',
      apiKeyHint: 'Create a key in the Fireworks console. It needs access to the account whose limits and usage you want to see.',
      createKey: 'Open Fireworks API keys',
      securityNote: 'The browser sends the key once to the local DSH Host. The Host stores it through the DSH credentials service; it is not returned to this page or written to cordis.patch.yml.',
      connectButton: 'Connect',
      connecting: 'Connecting…',
      verifyStored: 'Verify stored key',
      verifying: 'Verifying…',
      replaceKey: 'Replace key',
      cancel: 'Cancel',
      connectionTitle: 'Connection',
      account: 'Account',
      accountId: 'Account ID',
      accountStatus: 'Account status',
      planLabel: 'Nexus plan',
      planNoPlan: 'No active Nexus plan',
      planActive: 'Active',
      planInactive: 'Inactive',
      planUnknown: 'Unknown',
      apiKeyRef: 'Credential reference',
      route: 'Model route',
      routeConfigured: 'Configured ({count} models)',
      routeConfiguredOne: 'Configured (1 model)',
      routeMissing: 'Not configured yet',
      routeErrorLabel: 'Model route needs attention',
      defaultModel: 'Default model',
      noDefaultModel: 'Not set',
      verifyConnection: 'Verify connection',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      connectedSuccess: 'Fireworks is connected.',
      connectedNoDefault: 'Connected. Fireworks models are available in the model picker; choose one below to make it the default.',
      connectWarning: 'Connected, but the default model was not saved: {message}',
      keyReplaced: 'The stored key was replaced.',
      accountWarning: 'Fireworks reports account state “{state}”. Inference may be paused until billing or limits are resolved.',
      usageTitle: 'Usage & limits',
      usageDescription: 'This month (UTC) from Fireworks billing and quota APIs. Billing can lag live traffic.',
      subscriptionUsageTitle: 'Nexus subscription usage',
      subscriptionUsageDescription: 'Included usage for your Nexus {tier} plan. Fireworks turns pause when the monthly or 5-hour window is exhausted.',
      planMonthly: 'Monthly included usage',
      planSession: 'Current session (5 hours)',
      planResets: 'Resets {time}',
      planRemaining: '{percent} remaining',
      planNoSession: 'No active 5-hour session',
      planUsageUnavailable: 'Plan usage is unavailable right now.',
      planOverageActive: 'Overage billing is active: usage beyond the included allowance is billed pay-as-you-go.',
      planOverageDisabled: 'Overage billing is disabled: Fireworks turns pause when included usage is exhausted.',
      planOverageUnknown: 'Overage status: {status}',
      planPeriod: 'Plan period: {start} – {end}',
      planStateLabel: 'Plan status',
      paygTitle: 'Pay-as-you-go usage',
      paygDescription: 'Platform account spend, rate limits, and tokens. This is separate from Nexus included usage.',
      lastUpdated: 'Updated {time}',
      spend: 'Monthly spend',
      spendLimit: 'Limit {limit}',
      spendNoLimit: 'No monthly spend cap reported',
      spendBilled: 'Rated this month: {billed}',
      spendPercent: '{percent}% of limit',
      rpm: 'Serverless requests (RPM)',
      rpmOfLimit: 'of {limit} RPM',
      rpmNoLimit: 'No RPM limit reported',
      tokens: 'Tokens this month',
      tokensPrompt: 'Prompt',
      tokensCompletion: 'Completion',
      tokensCached: 'Cached prompt',
      tokensTotal: 'Total',
      noUsageYet: 'No token usage has been recorded for this period yet.',
      usageLoading: 'Loading limits and usage…',
      usageFailed: 'Could not load limits and usage.',
      staleData: 'Showing the last successful reading; the latest refresh failed.',
      allQuotas: 'All quotas ({count})',
      quotaMonthlySpend: 'Monthly spend',
      quotaServerlessRpm: 'Serverless inference RPM',
      quotaUsage: 'Usage',
      quotaLimit: 'Limit',
      modelsTitle: 'Models',
      modelsDescription: 'Choose a model to save it as the default and, when a chat is open, switch the current chat. Switches apply to the plugin\'s Fireworks route; search matches the model name or ID.',
      searchModels: 'Search models',
      modelsLoading: 'Loading models…',
      modelsFailed: 'Could not load models.',
      refreshModels: 'Refresh models',
      modelsEnableAll: 'Enable all',
      modelsOnlyDefault: 'Keep only default',
      modelsOnlyDefaultHint: 'Set a Fireworks model as default first',
      modelsEnabledCount: '{enabled} of {count} enabled',
      modelsVisibilityBusy: 'Updating…',
      modelsVisibilityUpdated: 'Enabled models updated.',
      modelsVisibilityFailed: 'Could not update enabled models.',
      modelsVisibilityDefaultChanged: 'Disabled the default model; default moved to {model}.',
      modelsVisibilityDefaultSaveWarning: 'Model list updated, but the default model was not saved: {message}',
      modelsVisibilityLast: 'Keep at least one model enabled.',
      modelsVisibilitySessionWarning: 'Existing chats still using a disabled model need a model switch.',
      modelEnableLabel: 'Enable {model}',
      modelDisableLabel: 'Disable {model}',
      modelDisabledUseHint: 'Enable this model first',
      modelCount: '{count} chat models',
      modelCountOne: '1 chat model',
      modelMatches: '{count} matching',
      noModels: 'No chat models were returned.',
      noMatchingModels: 'No models match this search.',
      modelsEmptyHint: 'Refresh models or check the API key.',
      useModel: 'Use',
      useModelBusy: 'Using…',
      defaultBadge: 'Default',
      routerBadge: 'Router',
      imageBadge: 'Image',
      toolsBadge: 'Tools',
      reasoningBadge: 'Reasoning',
      contextLabel: '{context} context',
      modelUsed: 'Saved {model} as the default model.',
      modelSwitched: 'Switched the current chat to {model}.',
      modelDefaultOnly: 'Saved {model} as the default. Open a chat to switch this conversation.',
      modelSwitchFailed: 'Saved the default, but the current chat could not switch: {message}',
      modelSelectWarning: 'The model route was updated, but the default was not saved: {message}',
      modelSelectFailed: 'Could not select that model.',
      errorPrefix: 'Request failed: {message}',
      retry: 'Retry',
      sessionHint: 'Choosing a model also switches the current chat when one is open.',
      noRouteHint: 'Model selection needs an editable @deepseek-ai/dsh-llm-pi-ai entry in this profile.',
      popoverTitle: 'Fireworks limits',
      popoverMonthly: 'Monthly included usage',
      popoverSession: 'Current 5-hour session',
      popoverPeriod: 'Plan period',
      popoverOverage: 'Overage billing',
      popoverClose: 'Close',
      popoverStale: 'Refresh failed; showing the last reading.',
      pillLabel: 'Fireworks usage',
      pillPlanLabel: 'Nexus subscription usage',
      pillPlanMonthly: '{tier} {percent}',
      pillPlanSession: '5h {percent}',
      pillPlanNoSession: '5h —',
      pillPlanUnavailable: 'Plan usage unavailable',
      pillPlanTitle: 'Nexus {tier}: {monthly} monthly (resets {monthlyReset}) · {session} current session (resets {sessionReset}) · updated {time}',
      pillPlanTitleNoSession: 'Nexus {tier}: {monthly} monthly (resets {monthlyReset}) · no active session · updated {time}',
      pillPlanTitleStale: 'Nexus {tier}: {monthly} monthly · {session} current session · last reading {time} (refresh failed)',
      pillPlanTitleNoSessionStale: 'Nexus {tier}: {monthly} monthly · no active session · last reading {time} (refresh failed)',
      pillPlanTitleUnavailable: 'Nexus {tier}: plan usage unavailable · updated {time}',
      pillPlanTitleUnavailableStale: 'Nexus {tier}: plan usage unavailable · last reading {time} (refresh failed)',
      pillSpend: '{used} / {limit}',
      pillSpendNoLimit: '{used} spent',
      pillTokens: '{tokens} tok',
      pillStale: 'stale',
      pillTitle: 'Fireworks: {spend} · {tokens} tokens this month · updated {time}',
      pillTitleStale: 'Fireworks: {spend} · {tokens} tokens this month · last reading {time} (refresh failed)',
      statusActive: 'Active',
      statusCreditDepleted: 'Credit depleted',
      statusFailedPayments: 'Failed payments',
      statusSpendLimit: 'Monthly spend limit exceeded',
      statusBlocked: 'Blocked by abuse rule',
      statusUnknown: 'State: {state}',
      suspendLabel: 'Account state',
    }

    const zh = {
      nav: 'Fireworks',
      title: 'Fireworks',
      subtitle: '连接 Fireworks API Key，查看账号限额与用量，并在 DSH 中选用 Fireworks 模型。',
      connected: '已连接',
      notConnected: '未连接',
      loading: '加载中…',
      connectTitle: '连接 Fireworks',
      connectDescription: '粘贴 Fireworks API Key。密钥会保存在 DSH 凭据服务中，不会再次显示，也不会写入配置文件。',
      apiKeyLabel: 'Fireworks API Key',
      apiKeyPlaceholder: 'fw_…',
      apiKeyPlaceholderReplace: '输入新密钥以替换已保存的密钥',
      apiKeyRequired: '请输入 Fireworks API Key 后再连接。',
      apiKeyHint: '在 Fireworks 控制台创建 Key；该 Key 需要能访问要查看限额与用量的账号。',
      createKey: '打开 Fireworks API Keys',
      securityNote: '浏览器只会把密钥发送给本机 DSH Host 一次；Host 通过 DSH 凭据服务保存，不会返回给页面，也不会写入 cordis.patch.yml。',
      connectButton: '连接',
      connecting: '连接中…',
      verifyStored: '验证已保存的 Key',
      verifying: '验证中…',
      replaceKey: '替换 Key',
      cancel: '取消',
      connectionTitle: '连接信息',
      account: '账号',
      accountId: '账号 ID',
      accountStatus: '账号状态',
      planLabel: 'Nexus 订阅',
      planNoPlan: '未检测到 Nexus 订阅',
      planActive: '生效中',
      planInactive: '未生效',
      planUnknown: '未知',
      apiKeyRef: '凭据引用',
      route: '模型路由',
      routeConfigured: '已配置（{count} 个模型）',
      routeConfiguredOne: '已配置（1 个模型）',
      routeMissing: '尚未配置',
      routeErrorLabel: '模型路由需要处理',
      defaultModel: '默认模型',
      noDefaultModel: '未设置',
      verifyConnection: '验证连接',
      refresh: '刷新',
      refreshing: '刷新中…',
      connectedSuccess: 'Fireworks 已连接。',
      connectedNoDefault: '已连接。Fireworks 模型已出现在模型选择器中；在下方选择一个模型即可设为默认。',
      connectWarning: '已连接，但默认模型未保存：{message}',
      keyReplaced: '已替换保存的 Key。',
      accountWarning: 'Fireworks 报告账号状态为“{state}”。在账单或限额问题解决前，推理可能被暂停。',
      usageTitle: '限额与用量',
      usageDescription: '来自 Fireworks 账单与配额 API 的本月（UTC）数据；账单聚合可能滞后于实时流量。',
      subscriptionUsageTitle: 'Nexus 订阅用量',
      subscriptionUsageDescription: 'Nexus {tier} 订阅包含的用量。月度或 5 小时窗口用尽后，Fireworks 轮次会暂停。',
      planMonthly: '月度包含用量',
      planSession: '当前会话（5 小时）',
      planResets: '{time} 重置',
      planRemaining: '剩余 {percent}',
      planNoSession: '当前没有 5 小时会话窗口',
      planUsageUnavailable: '暂时无法读取订阅用量。',
      planOverageActive: '超额计费已开启：超出包含用量的部分按量计费。',
      planOverageDisabled: '超额计费未开启：包含用量用尽后 Fireworks 轮次会暂停。',
      planOverageUnknown: '超额状态：{status}',
      planPeriod: '订阅周期：{start} – {end}',
      planStateLabel: '订阅状态',
      paygTitle: '按量付费用量',
      paygDescription: '平台账号的花费、速率限制与 token 用量；与 Nexus 包含用量分开计算。',
      lastUpdated: '更新于 {time}',
      spend: '本月花费',
      spendLimit: '限额 {limit}',
      spendNoLimit: '未报告月度花费限额',
      spendBilled: '本月计费：{billed}',
      spendPercent: '占限额 {percent}%',
      rpm: 'Serverless 请求（RPM）',
      rpmOfLimit: '上限 {limit} RPM',
      rpmNoLimit: '未报告 RPM 限额',
      tokens: '本月 Token 用量',
      tokensPrompt: '输入',
      tokensCompletion: '输出',
      tokensCached: '缓存输入',
      tokensTotal: '合计',
      noUsageYet: '该时间段还没有 Token 用量记录。',
      usageLoading: '正在加载限额与用量…',
      usageFailed: '无法加载限额与用量。',
      staleData: '当前显示上次成功读取的数据；本次刷新失败。',
      allQuotas: '全部配额（{count}）',
      quotaMonthlySpend: '月度花费',
      quotaServerlessRpm: 'Serverless 推理 RPM',
      quotaUsage: '用量',
      quotaLimit: '限额',
      modelsTitle: '模型',
      modelsDescription: '选择模型会将其保存为默认模型；如果当前打开了对话，也会切换当前对话。启用开关作用于插件的 Fireworks 路由；搜索匹配模型名称或 ID。',
      searchModels: '搜索模型',
      modelsLoading: '正在加载模型…',
      modelsFailed: '无法加载模型。',
      refreshModels: '刷新模型',
      modelsEnableAll: '全部启用',
      modelsOnlyDefault: '仅保留默认',
      modelsOnlyDefaultHint: '请先把 Fireworks 模型设为默认',
      modelsEnabledCount: '已启用 {enabled} / {count} 个',
      modelsVisibilityBusy: '更新中…',
      modelsVisibilityUpdated: '启用模型已更新。',
      modelsVisibilityFailed: '无法更新启用模型。',
      modelsVisibilityDefaultChanged: '已禁用原默认模型；默认模型切换为 {model}。',
      modelsVisibilityDefaultSaveWarning: '模型列表已更新，但默认模型未保存：{message}',
      modelsVisibilityLast: '至少保留一个启用模型。',
      modelsVisibilitySessionWarning: '仍在用已禁用模型的对话需要切换模型。',
      modelEnableLabel: '启用 {model}',
      modelDisableLabel: '禁用 {model}',
      modelDisabledUseHint: '请先启用该模型',
      modelCount: '{count} 个对话模型',
      modelCountOne: '1 个对话模型',
      modelMatches: '匹配 {count} 个',
      noModels: '没有返回对话模型。',
      noMatchingModels: '没有匹配该搜索的模型。',
      modelsEmptyHint: '刷新模型或检查 API Key。',
      useModel: '使用',
      useModelBusy: '切换中…',
      defaultBadge: '默认',
      routerBadge: '路由',
      imageBadge: '图像',
      toolsBadge: '工具',
      reasoningBadge: '推理',
      contextLabel: '{context} 上下文',
      modelUsed: '已将 {model} 设为默认模型。',
      modelSwitched: '已将当前对话切换到 {model}。',
      modelDefaultOnly: '已将 {model} 设为默认；打开对话后可切换当前会话。',
      modelSwitchFailed: '已保存默认模型，但当前对话切换失败：{message}',
      modelSelectWarning: '模型路由已更新，但默认模型未保存：{message}',
      modelSelectFailed: '无法选择该模型。',
      errorPrefix: '请求失败：{message}',
      retry: '重试',
      sessionHint: '选择模型时，如果当前打开了对话，也会切换当前对话。',
      noRouteHint: '选择模型需要当前 profile 中存在可编辑的 @deepseek-ai/dsh-llm-pi-ai 条目。',
      popoverTitle: 'Fireworks 限额',
      popoverMonthly: '月度包含用量',
      popoverSession: '当前 5 小时会话',
      popoverPeriod: '订阅周期',
      popoverOverage: '超额计费',
      popoverClose: '关闭',
      popoverStale: '刷新失败，显示上次读数。',
      pillLabel: 'Fireworks 用量',
      pillPlanLabel: 'Nexus 订阅用量',
      pillPlanMonthly: '{tier} {percent}',
      pillPlanSession: '5 小时 {percent}',
      pillPlanNoSession: '5 小时 —',
      pillPlanUnavailable: '订阅用量不可用',
      pillPlanTitle: 'Nexus {tier}：月度 {monthly}（{monthlyReset} 重置）· 当前会话 {session}（{sessionReset} 重置）· 更新于 {time}',
      pillPlanTitleNoSession: 'Nexus {tier}：月度 {monthly}（{monthlyReset} 重置）· 当前无会话 · 更新于 {time}',
      pillPlanTitleStale: 'Nexus {tier}：月度 {monthly} · 当前会话 {session} · 上次读取 {time}（刷新失败）',
      pillPlanTitleNoSessionStale: 'Nexus {tier}：月度 {monthly} · 当前无会话 · 上次读取 {time}（刷新失败）',
      pillPlanTitleUnavailable: 'Nexus {tier}：订阅用量不可用 · 更新于 {time}',
      pillPlanTitleUnavailableStale: 'Nexus {tier}：订阅用量不可用 · 上次读取 {time}（刷新失败）',
      pillSpend: '{used} / {limit}',
      pillSpendNoLimit: '已用 {used}',
      pillTokens: '{tokens} tok',
      pillStale: '旧数据',
      pillTitle: 'Fireworks：{spend} · 本月 {tokens} tokens · 更新于 {time}',
      pillTitleStale: 'Fireworks：{spend} · 本月 {tokens} tokens · 上次读取 {time}（刷新失败）',
      statusActive: '正常',
      statusCreditDepleted: '额度耗尽',
      statusFailedPayments: '支付失败',
      statusSpendLimit: '超出月度花费限额',
      statusBlocked: '被风控规则阻止',
      statusUnknown: '状态：{state}',
      suspendLabel: '账号状态',
    }

    const CSS = `
.fw-section{display:flex;flex-direction:column;gap:14px;max-width:760px;color:var(--dsw-alias-label-primary);box-sizing:border-box}
.fw-header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
.fw-title{margin:0;font-size:16px;line-height:24px;font-weight:500;color:var(--dsw-alias-label-primary)}
.fw-subtitle{margin:4px 0 0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-tertiary);max-width:620px}
.fw-badge{box-sizing:border-box;display:inline-flex;align-items:center;gap:5px;flex:none;padding:2px 8px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:999px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.fw-badge::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.8}
.fw-badge.is-on{color:var(--dsw-alias-state-success-primary)}
.fw-badge.is-off{color:var(--dsw-alias-label-tertiary)}
.fw-badge.is-warn{color:var(--dsw-alias-state-warn-label)}
.fw-card{border:0.5px solid var(--dsw-alias-settings-card-stroke);background:var(--dsw-alias-settings-card-fill);border-radius:var(--dsw-radius-xl);padding:14px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;min-width:0}
.fw-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap}
.fw-card-title{margin:0;font-size:14px;line-height:22px;font-weight:500;color:var(--dsw-alias-label-primary)}
.fw-muted{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.fw-stack{display:flex;flex-direction:column;gap:8px;min-width:0}
.fw-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.fw-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.fw-label{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.fw-input{box-sizing:border-box;width:100%;height:36px;padding:0 10px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;outline:none}
.fw-input::placeholder{color:var(--dsw-alias-label-tertiary)}
.fw-input:focus-visible{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.fw-search{max-width:360px}
.fw-link{color:var(--dsw-alias-brand-primary);text-decoration:none;font-size:12px;line-height:18px}
.fw-link:hover{text-decoration:underline}
.fw-link:focus-visible{outline:none;border-radius:2px;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.fw-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:32px;padding:0 12px;border-radius:var(--dsw-radius-md);font:inherit;font-size:13px;line-height:20px;cursor:pointer;white-space:nowrap}
.fw-btn:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.fw-btn:disabled{opacity:.45;cursor:default}
.fw-btn-primary{border:none;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
@media (hover:hover){.fw-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}}
.fw-btn-secondary{border:0.5px solid var(--dsw-alias-border-l3);background:transparent;color:var(--dsw-alias-label-primary)}
@media (hover:hover){.fw-btn-secondary:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}
.fw-btn-sm{height:28px;padding:0 9px;font-size:12px;line-height:18px;border-radius:var(--dsw-radius-sm)}
.fw-alert{box-sizing:border-box;display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:8px 10px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);font-size:12px;line-height:18px;overflow-wrap:anywhere}
.fw-alert.is-error{color:var(--dsw-alias-state-error-primary)}
.fw-alert.is-warn{color:var(--dsw-alias-state-warn-label)}
.fw-alert.is-success{color:var(--dsw-alias-state-success-primary)}
.fw-alert-actions{display:inline-flex;flex:none;gap:4px}
.fw-kv{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 18px;margin:0}
.fw-kv-row{display:flex;flex-direction:column;gap:2px;min-width:0}
.fw-kv dt{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.fw-kv dd{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.fw-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.fw-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.fw-metric{box-sizing:border-box;display:flex;flex-direction:column;gap:4px;min-width:0;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1)}
.fw-metric.is-wide{grid-column:1/-1}
.fw-metric-label{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.fw-metric-value{font-size:20px;line-height:28px;font-weight:500;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.fw-metric-sub{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.fw-meter{height:6px;border-radius:999px;background:var(--dsw-alias-bg-skeleton);overflow:hidden;margin-top:2px}
.fw-meter>span{display:block;height:100%;border-radius:inherit;background:var(--dsw-alias-state-business-primary);transition:width .2s ease}
.fw-meter.is-warn>span{background:var(--dsw-alias-state-warn-label)}
.fw-meter.is-danger>span{background:var(--dsw-alias-state-error-primary)}
.fw-token-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.fw-token{display:flex;flex-direction:column;gap:1px;min-width:0}
.fw-token-label{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.fw-token-value{font-size:13px;line-height:20px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary)}
.fw-details{border-top:0.5px solid var(--dsw-alias-border-l2);padding-top:8px;margin-top:2px}
.fw-details summary{cursor:pointer;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);outline:none}
.fw-details summary:focus-visible{outline:none;border-radius:2px;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.fw-quota-list{display:flex;flex-direction:column;gap:0;max-height:220px;overflow:auto;margin-top:6px;padding-right:4px}
.fw-quota-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:baseline;padding:4px 0;border-bottom:0.5px solid var(--dsw-alias-border-l2);font-size:12px;line-height:18px}
.fw-quota-row:last-child{border-bottom:none}
.fw-quota-name{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.fw-quota-value{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;white-space:nowrap}
.fw-model-list{list-style:none;margin:0;padding:0;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);max-height:380px;overflow:auto}
.fw-model-row{display:flex;align-items:center;gap:10px;padding:9px 10px;border-bottom:0.5px solid var(--dsw-alias-border-l2);box-sizing:border-box;min-width:0}
.fw-model-row:last-child{border-bottom:none}
.fw-model-row.is-default{background:var(--dsw-alias-bg-layer-2)}
.fw-model-row.is-disabled .fw-model-main{opacity:.55}
.fw-model-main{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}
.fw-model-name{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.fw-model-id{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fw-model-badges{display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:2px}
.fw-tag{display:inline-flex;align-items:center;padding:0 5px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xs);font-size:10px;line-height:15px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.fw-tag.is-default{color:var(--dsw-alias-state-business-primary);border-color:var(--dsw-alias-state-business-primary)}
.fw-switch{position:relative;flex:none;width:32px;height:18px;padding:0;border:none;border-radius:999px;background:var(--dsw-alias-bg-skeleton);cursor:pointer;transition:background .15s ease}
.fw-switch::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--dsw-alias-bg-layer-1);transition:transform .15s ease}
.fw-switch[aria-checked="true"]{background:var(--dsw-alias-state-business-primary)}
.fw-switch[aria-checked="true"]::after{transform:translateX(14px)}
.fw-switch:disabled{opacity:.5;cursor:default}
.fw-switch:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.fw-model-action{flex:none}
.fw-empty{display:flex;flex-direction:column;gap:6px;padding:6px 0}
.fw-loading{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.fw-pill-trigger{cursor:pointer;border-radius:var(--dsw-radius-sm)}
@media (hover:hover){.fw-pill-trigger:hover{background:var(--dsw-alias-interactive-bg-hover)}}
.fw-pill-trigger:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.fw-pill-chevron{flex:none;opacity:.7;transition:transform .15s ease}
.fw-pill-trigger[aria-expanded="true"] .fw-pill-chevron{transform:rotate(180deg)}
.fw-pop{box-sizing:border-box;display:flex;flex-direction:column;gap:10px;padding:12px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-panel);font-size:12px;line-height:18px;overflow:auto;outline:none;animation:fw-pop-in .14s ease-out}
@keyframes fw-pop-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.fw-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.fw-pop-brand{display:inline-flex;align-items:center;gap:6px;font-size:13px;line-height:20px}
.fw-pop-head-right{display:inline-flex;align-items:center;gap:6px}
.fw-pop-close{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:none;border-radius:var(--dsw-radius-xs);background:transparent;color:var(--dsw-alias-label-tertiary);font-size:16px;line-height:1;cursor:pointer}
@media (hover:hover){.fw-pop-close:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}
.fw-pop-close:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.fw-pop-metric{display:flex;flex-direction:column;gap:5px}
.fw-pop-metric-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-variant-numeric:tabular-nums}
.fw-pop-metric-label{color:var(--dsw-alias-label-secondary)}
.fw-pop-metric-value{font-size:18px;line-height:24px;font-weight:500;color:var(--dsw-alias-label-primary)}
.fw-pop-metric-sub{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.fw-pop-kv{display:flex;flex-direction:column;gap:4px;border-top:0.5px solid var(--dsw-alias-border-l2);padding-top:8px}
.fw-pop-row{display:flex;justify-content:space-between;gap:10px;align-items:baseline}
.fw-pop-row-label{color:var(--dsw-alias-label-tertiary);flex:none}
.fw-pop-row-value{color:var(--dsw-alias-label-secondary);text-align:right;overflow-wrap:anywhere}
.fw-pop-foot{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);margin:0}
.fw-pill{display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;max-width:100%;padding:1px 8px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;line-height:20px;font-variant-numeric:tabular-nums;white-space:nowrap}
.fw-pill svg{width:14px;height:14px;flex:none}
.fw-pill.is-stale{color:var(--dsw-alias-state-warn-label)}
.fw-pill-text{min-width:0;overflow:hidden;text-overflow:ellipsis}
.fw-pill-sep{opacity:.6}
.fw-section [role="alert"],.fw-section [role="status"]{overflow-wrap:anywhere}
@media (max-width:560px){
  .fw-kv{grid-template-columns:1fr}
  .fw-metrics{grid-template-columns:1fr}
  .fw-metric.is-wide{grid-column:auto}
  .fw-token-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .fw-model-row{align-items:flex-start;flex-wrap:wrap}
  .fw-model-action{width:100%;display:flex;justify-content:flex-end}
  .fw-search{max-width:none}
}
@media (prefers-reduced-motion:reduce){.fw-meter>span,.fw-switch,.fw-switch::after,.fw-pill-chevron{transition:none}.fw-pop{animation:none}}
`

    function errorText(error) {
      if (error !== null && typeof error === 'object' && typeof error.message === 'string') return error.message
      return typeof error === 'string' ? error : 'Unknown error'
    }

    function safeLocale(locale) {
      return typeof locale === 'string' && locale.length > 0 ? locale : undefined
    }

    function withTimeout(promise, ms, message) {
      let timer
      return Promise.race([
        promise.finally(() => { clearTimeout(timer) }),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms) }),
      ])
    }

    function formatInt(value, locale) {
      const number = Number(value)
      if (!Number.isFinite(number)) return '0'
      try {
        return new Intl.NumberFormat(safeLocale(locale), { maximumFractionDigits: 0 }).format(number)
      } catch {
        return String(Math.round(number))
      }
    }

    function formatCompact(value, locale) {
      const number = Number(value)
      if (!Number.isFinite(number)) return '0'
      try {
        return new Intl.NumberFormat(safeLocale(locale), { notation: 'compact', maximumFractionDigits: 1 }).format(number)
      } catch {
        return String(number)
      }
    }

    function formatPercent(value) {
      const number = Number(value)
      if (!Number.isFinite(number)) return '—'
      return `${Math.round(number * 10) / 10}%`
    }

    function formatMoney(value, currency, locale, compact = false) {
      const number = Number(value)
      if (!Number.isFinite(number)) return '$0'
      const code = typeof currency === 'string' && /^[A-Z]{3}$/.test(currency) ? currency : 'USD'
      try {
        return new Intl.NumberFormat(compact ? 'en-US' : safeLocale(locale), {
          style: 'currency', currency: code,
          ...(compact ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 2 }),
        }).format(number)
      } catch {
        return `$${number.toFixed(2)}`
      }
    }

    function formatTime(iso, locale) {
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return '—'
      try {
        return date.toLocaleString(safeLocale(locale), { dateStyle: 'medium', timeStyle: 'short' })
      } catch {
        return date.toISOString()
      }
    }

    function shortModelName(id) {
      const parts = String(id ?? '').split('/')
      return parts[parts.length - 1] || String(id ?? '')
    }

    function statusLabel(suspendState, t) {
      switch (suspendState) {
        case 'UNSUSPENDED': return t('statusActive')
        case 'CREDIT_DEPLETED': return t('statusCreditDepleted')
        case 'FAILED_PAYMENTS': return t('statusFailedPayments')
        case 'MONTHLY_SPEND_LIMIT_EXCEEDED': return t('statusSpendLimit')
        case 'BLOCKED_BY_ABUSE_RULE': return t('statusBlocked')
        default: return suspendState ? t('statusUnknown', { state: suspendState }) : t('statusActive')
      }
    }

    function planStateText(subscription, t) {
      if (subscription.state === 'ACTIVE') return t('planActive')
      return subscription.state ? subscription.state : t('planUnknown')
    }

    function overageText(subscription, t) {
      if (subscription.overageStatus === 'OVERAGE_STATUS_ACTIVE') return t('planOverageActive')
      if (subscription.overageStatus === 'OVERAGE_STATUS_DISABLED') return t('planOverageDisabled')
      if (subscription.overageEnabled === true) return t('planOverageActive')
      if (subscription.overageEnabled === false) return t('planOverageDisabled')
      return t('planOverageUnknown', { status: subscription.overageStatus || 'OVERAGE_STATUS_UNSPECIFIED' })
    }

    function quotaLabel(shortName, t) {
      if (shortName === 'monthly-spend-usd') return t('quotaMonthlySpend')
      if (shortName === 'serverless-inference-rpm') return t('quotaServerlessRpm')
      return shortName
    }

    function quotaValue(quota, locale) {
      if (quota.shortName === 'monthly-spend-usd') {
        return `${formatMoney(quota.usage, 'USD', locale)} / ${formatMoney(quota.value, 'USD', locale, true)}`
      }
      return `${formatInt(quota.usage, locale)} / ${formatInt(quota.value, locale)}`
    }

    function meterClass(percent) {
      if (percent === null || percent === undefined) return 'fw-meter'
      if (percent >= 100) return 'fw-meter is-danger'
      if (percent >= 80) return 'fw-meter is-warn'
      return 'fw-meter'
    }

    function meterBar(percent, label) {
      const value = Number(percent)
      const safe = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0
      return h('div', {
        className: meterClass(value),
        role: 'progressbar',
        'aria-label': label,
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': Math.round(safe),
      }, h('span', { style: { width: `${safe}%` } }))
    }

    function FlameIcon(props) {
      const size = props.size ?? 20
      return h('svg', {
        viewBox: '0 0 36 36', width: size, height: size, fill: 'none', 'aria-hidden': true,
        style: { display: 'block', flex: 'none' },
      },
      h('path', {
        d: 'M19.6 4.2c1.2 4.5-1.1 6.4-2.9 8.7-1.5 2-2.6 3.7-2.1 6.1.4 2.1 2 3.6 4.1 4.2-.2-2.4.8-4.1 2.6-5.5 2.4-1.9 4.7-3.9 4.7-8 2.7 2.7 4.3 6.1 4.3 9.6 0 5.5-4.2 9.6-9.8 9.6-5.6 0-9.8-4-9.8-9.5 0-5.9 3.9-10.2 8.9-15.2Z',
        fill: props.active === false ? 'var(--dsw-alias-label-tertiary)' : 'var(--dsw-alias-state-business-primary)',
      }),
      h('path', {
        d: 'M18.3 21.7c1.4.8 2.3 2 2.3 3.7 0 2.2-1.7 3.9-3.8 3.9-2.1 0-3.8-1.7-3.8-3.8 0-1.5.8-2.8 2.2-3.7.1 1.1.6 1.9 1.4 2.4.2-1 .8-1.8 1.7-2.5Z',
        fill: props.active === false ? 'var(--dsw-alias-label-tertiary)' : 'var(--dsw-alias-label-primary-foreground)',
        opacity: props.active === false ? 0.55 : 0.9,
      }))
    }

    function Notice(props) {
      if (props.notice === null) return null
      return h('div', { className: `fw-alert ${props.notice.tone === 'warn' ? 'is-warn' : 'is-success'}`, role: 'status' },
        h('span', null, props.notice.text))
    }

    function Alert(props) {
      return h('div', { className: `fw-alert ${props.tone === 'warn' ? 'is-warn' : 'is-error'}`, role: 'alert' },
        h('span', null, props.children),
        props.onRetry === undefined ? null : h('span', { className: 'fw-alert-actions' },
          h('button', { type: 'button', className: 'fw-btn fw-btn-secondary fw-btn-sm', onClick: props.onRetry, disabled: props.busy === true }, props.retryLabel)))
    }

    function FireworksSection(props) {
      const { api, t, getLocale, getCurrentSession, switchSession } = props
      const locale = getLocale()
      const keyInputId = useId()
      const [status, setStatus] = useState(null)
      const [statusError, setStatusError] = useState(null)
      const [statusBusy, setStatusBusy] = useState(true)
      const [keyDraft, setKeyDraft] = useState('')
      const [replacing, setReplacing] = useState(false)
      const [connectBusy, setConnectBusy] = useState(false)
      const [connectError, setConnectError] = useState(null)
      const [usage, setUsage] = useState(null)
      const [usageError, setUsageError] = useState(null)
      const [usageStale, setUsageStale] = useState(false)
      const [usageBusy, setUsageBusy] = useState(false)
      const [models, setModels] = useState(null)
      const [modelsError, setModelsError] = useState(null)
      const [modelsBusy, setModelsBusy] = useState(false)
      const [enabledIds, setEnabledIds] = useState([])
      const [visibilityBusy, setVisibilityBusy] = useState(false)
      const [visibilityError, setVisibilityError] = useState(null)
      const [query, setQuery] = useState('')
      const [selecting, setSelecting] = useState(null)
      const [selectError, setSelectError] = useState(null)
      const [notice, setNotice] = useState(null)
      const aliveRef = useRef(true)
      const usageRef = useRef(null)

      const loadUsage = useCallback(async (refresh = false) => {
        setUsageBusy(true)
        try {
          const next = await api.usage({ refresh })
          if (!aliveRef.current) return
          usageRef.current = next
          setUsage(next)
          setUsageError(null)
          setUsageStale(false)
        } catch (error) {
          if (!aliveRef.current) return
          setUsageError(errorText(error))
          if (usageRef.current !== null) setUsageStale(true)
        } finally {
          if (aliveRef.current) setUsageBusy(false)
        }
      }, [api])

      const loadModels = useCallback(async (refresh = false) => {
        setModelsBusy(true)
        try {
          const next = await api.models({ refresh })
          if (!aliveRef.current) return
          setModels(next)
          setEnabledIds(next.enabledModelIds ?? next.models.map((model) => model.id))
          setModelsError(null)
        } catch (error) {
          if (!aliveRef.current) return
          setModelsError(errorText(error))
        } finally {
          if (aliveRef.current) setModelsBusy(false)
        }
      }, [api])

      const loadStatusAndData = useCallback(async () => {
        setStatusBusy(true)
        try {
          const next = await api.status()
          if (!aliveRef.current) return
          setStatus(next)
          setStatusError(null)
          if (next.connected) {
            await Promise.allSettled([loadUsage(false), loadModels(false)])
          }
        } catch (error) {
          if (aliveRef.current) setStatusError(errorText(error))
        } finally {
          if (aliveRef.current) setStatusBusy(false)
        }
      }, [api, loadUsage, loadModels])

      useEffect(() => {
        aliveRef.current = true
        void loadStatusAndData()
        return () => { aliveRef.current = false }
      }, [loadStatusAndData])

      useEffect(() => {
        if (status?.connected !== true) return undefined
        const refresh = () => {
          if (document.visibilityState === 'visible') void loadUsage(false)
        }
        const timer = window.setInterval(refresh, 60_000)
        document.addEventListener('visibilitychange', refresh)
        return () => {
          window.clearInterval(timer)
          document.removeEventListener('visibilitychange', refresh)
        }
      }, [status?.connected, loadUsage])

      const runConnect = async (key) => {
        setConnectBusy(true)
        setConnectError(null)
        setNotice(null)
        try {
          const result = await api.connect(key.length > 0 ? { apiKey: key } : {})
          if (!aliveRef.current) return
          setKeyDraft('')
          setReplacing(false)
          setStatus(result.status)
          setStatusError(null)
          setStatusBusy(false)
          setConnectBusy(false)
          setNotice({
            tone: result.warning ? 'warn' : 'success',
            text: result.warning
              ? t('connectWarning', { message: result.warning })
              : result.defaultSaved ? t('connectedSuccess') : t('connectedNoDefault'),
          })
          void Promise.allSettled([loadUsage(true), loadModels(true)])
        } catch (error) {
          if (!aliveRef.current) return
          setConnectError(errorText(error))
          try {
            const next = await api.status()
            if (aliveRef.current) {
              setStatus(next)
              setStatusError(null)
            }
          } catch { /* keep the connection error */ }
        } finally {
          if (aliveRef.current) setConnectBusy(false)
        }
      }

      const submitConnect = (event) => {
        event.preventDefault()
        const key = keyDraft.trim()
        if (key.length === 0 && status?.connected !== true) {
          setConnectError(t('apiKeyRequired'))
          return
        }
        void runConnect(key)
      }

      const verifyStored = () => { void runConnect('') }

      const saveVisibility = async (nextIds) => {
        if (visibilityBusy) return
        setVisibilityBusy(true)
        setVisibilityError(null)
        setNotice(null)
        try {
          const result = await api.setModelVisibility({ enabledModelIds: nextIds })
          if (!aliveRef.current) return
          setEnabledIds(result.enabledModelIds)
          setModels((previous) => previous === null ? previous : {
            ...previous,
            enabledModelIds: result.enabledModelIds,
            enabledCount: result.enabledCount,
          })
          setStatus((previous) => previous === null ? previous : {
            ...previous,
            ...(result.defaultModel === null || result.defaultModel === undefined ? {} : { defaultModel: result.defaultModel }),
            ...(previous.route === null || previous.route === undefined ? {} : { route: { ...previous.route, modelCount: result.enabledCount } }),
          })
          if (result.warning) {
            setNotice({ tone: 'warn', text: t('modelsVisibilityDefaultSaveWarning', { message: result.warning }) })
          } else if (result.defaultChanged && result.defaultModel !== null && result.defaultModel !== undefined) {
            setNotice({
              tone: 'warn',
              text: `${t('modelsVisibilityDefaultChanged', { model: shortModelName(result.defaultModel.model) })} ${t('modelsVisibilitySessionWarning')}`,
            })
          } else {
            setNotice({ tone: 'success', text: t('modelsVisibilityUpdated') })
          }
          void api.status().then((next) => { if (aliveRef.current) setStatus(next) }).catch(() => {})
        } catch (error) {
          if (aliveRef.current) setVisibilityError(errorText(error))
        } finally {
          if (aliveRef.current) setVisibilityBusy(false)
        }
      }

      const toggleModel = (model, enabled) => {
        if (visibilityBusy) return
        const next = new Set(enabledIds)
        if (enabled) next.add(model.id)
        else next.delete(model.id)
        const nextIds = (models?.models ?? []).map((row) => row.id).filter((id) => next.has(id))
        if (nextIds.length === 0) {
          setVisibilityError(t('modelsVisibilityLast'))
          return
        }
        void saveVisibility(nextIds)
      }

      const enableAllModels = () => {
        if (visibilityBusy || models === null) return
        const allIds = models.models.map((model) => model.id)
        if (allIds.length === 0 || enabledIds.length === allIds.length) return
        void saveVisibility(allIds)
      }

      const keepOnlyDefault = () => {
        if (visibilityBusy || models === null) return
        const selection = status?.defaultModel ?? null
        if (selection === null || selection.provider !== status?.providerId) return
        if (!models.models.some((model) => model.id === selection.model)) return
        if (enabledIds.length === 1 && enabledIds[0] === selection.model) return
        void saveVisibility([selection.model])
      }

      const useModel = async (model) => {
        if (selecting !== null) return
        if (!enabledIds.includes(model.id)) {
          setSelectError(t('modelDisabledUseHint'))
          return
        }
        setSelecting(model.id)
        setSelectError(null)
        setNotice(null)
        try {
          const result = await api.selectModel({ modelId: model.id })
          if (!aliveRef.current) return
          setStatus((previous) => previous === null ? previous : {
            ...previous,
            defaultModel: {
              provider: result.provider,
              model: result.model,
              ...(result.reasoningEffort ? { reasoningEffort: result.reasoningEffort } : {}),
            },
          })
          const sessionId = getCurrentSession()
          let sessionError = null
          if (sessionId !== null) {
            try {
              await switchSession(sessionId, result)
            } catch (error) {
              sessionError = errorText(error)
            }
          }
          if (!aliveRef.current) return
          if (result.warning) setNotice({ tone: 'warn', text: t('modelSelectWarning', { message: result.warning }) })
          else if (sessionError !== null) setNotice({ tone: 'warn', text: t('modelSwitchFailed', { message: sessionError }) })
          else if (sessionId !== null) setNotice({ tone: 'success', text: t('modelSwitched', { model: model.name }) })
          else setNotice({ tone: 'success', text: t('modelDefaultOnly', { model: model.name }) })
          void api.status().then((next) => { if (aliveRef.current) setStatus(next) }).catch(() => {})
        } catch (error) {
          if (aliveRef.current) setSelectError(errorText(error))
        } finally {
          if (aliveRef.current) setSelecting(null)
        }
      }

      const filteredModels = useMemo(() => {
        const list = models?.models ?? []
        const normalized = query.trim().toLowerCase()
        if (normalized.length === 0) return list
        return list.filter((model) => `${model.name} ${model.id}`.toLowerCase().includes(normalized))
      }, [models, query])

      const account = usage?.account ?? status?.accounts?.[0] ?? null
      const accountLabel = account === null ? (status?.accountId || '') : (account.displayName || account.id)
      const accountState = account?.suspendState ?? ''
      const subscription = usage?.subscription ?? null
      const monthly = subscription?.monthly ?? null
      const session = subscription?.session ?? null
      const accountWarning = accountState !== '' && accountState !== 'UNSUSPENDED'
        && !(subscription?.active === true && accountState === 'CREDIT_DEPLETED')
      const accountStatusText = statusLabel(accountState, t)
      const defaultSelection = status?.defaultModel ?? null
      const defaultIsFireworks = defaultSelection !== null && defaultSelection.provider === status?.providerId
        && (models?.models ?? []).some((model) => model.id === defaultSelection.model)
      const defaultModelLabel = defaultSelection === null
        ? t('noDefaultModel')
        : defaultSelection.provider === status?.providerId
          ? shortModelName(defaultSelection.model)
          : `${defaultSelection.provider} · ${shortModelName(defaultSelection.model)}`
      const spend = usage?.spend ?? null
      const rpm = usage?.rpm ?? null
      const tokens = usage?.tokens ?? null
      const spendCurrency = spend?.currency ?? 'USD'
      const spendPercent = spend?.percent ?? null
      const rpmPercent = rpm?.percent ?? null
      const modelsLoaded = models?.models ?? []
      const modelCountLabel = query.trim().length > 0
        ? t('modelMatches', { count: filteredModels.length })
        : t('modelsEnabledCount', { enabled: enabledIds.length, count: modelsLoaded.length })

      const connectCard = h('section', { className: 'fw-card' },
        h('div', { className: 'fw-card-head' }, h('h3', { className: 'fw-card-title' }, t('connectTitle'))),
        h('p', { className: 'fw-muted' }, t('connectDescription')),
        h('form', { className: 'fw-stack', onSubmit: submitConnect },
          h('div', { className: 'fw-field' },
            h('label', { className: 'fw-label', htmlFor: keyInputId }, t('apiKeyLabel')),
            h('input', {
              id: keyInputId, className: 'fw-input', type: 'password', name: 'fireworks-api-key',
              value: keyDraft, onChange: (event) => { setKeyDraft(event.target.value); if (connectError !== null) setConnectError(null) },
              placeholder: t('apiKeyPlaceholder'), autoComplete: 'off', spellCheck: false, disabled: connectBusy,
            })),
          h('p', { className: 'fw-muted' },
            t('apiKeyHint'), ' ',
            h('a', { className: 'fw-link', href: 'https://app.fireworks.ai/settings/users/api-keys', target: '_blank', rel: 'noreferrer' }, t('createKey'))),
          h('div', { className: 'fw-row' },
            h('button', { type: 'submit', className: 'fw-btn fw-btn-primary', disabled: connectBusy || keyDraft.trim().length === 0 },
              connectBusy ? t('connecting') : t('connectButton')))),
        connectError === null ? null : h(Alert, { tone: 'error' }, t('errorPrefix', { message: connectError })),
        h('p', { className: 'fw-muted' }, t('securityNote')))

      if (status === null) {
        return h('section', { className: 'fw-section' },
          h('header', { className: 'fw-header' },
            h('div', null, h('h2', { className: 'fw-title' }, t('title')), h('p', { className: 'fw-subtitle' }, t('subtitle'))),
            h('span', { className: 'fw-badge is-off' }, t('loading'))),
          statusError === null ? null : h(Alert, { tone: 'error', onRetry: () => { void loadStatusAndData() }, busy: statusBusy, retryLabel: t('retry') }, t('errorPrefix', { message: statusError })),
          statusBusy ? h('p', { className: 'fw-loading' }, t('loading')) : null)
      }

      if (status.connected !== true) {
        return h('section', { className: 'fw-section' },
          h('header', { className: 'fw-header' },
            h('div', null, h('h2', { className: 'fw-title' }, t('title')), h('p', { className: 'fw-subtitle' }, t('subtitle'))),
            h('span', { className: 'fw-badge is-off' }, t('notConnected'))),
          statusError === null ? null : h(Alert, { tone: 'error', onRetry: () => { void loadStatusAndData() }, busy: statusBusy, retryLabel: t('retry') }, t('errorPrefix', { message: statusError })),
          connectCard)
      }

      const connectionCard = h('section', { className: 'fw-card' },
        h('div', { className: 'fw-card-head' },
          h('h3', { className: 'fw-card-title' }, t('connectionTitle')),
          h('div', { className: 'fw-row' },
            h('button', { type: 'button', className: 'fw-btn fw-btn-secondary fw-btn-sm', onClick: verifyStored, disabled: connectBusy }, connectBusy ? t('verifying') : t('verifyConnection')),
            h('button', { type: 'button', className: 'fw-btn fw-btn-secondary fw-btn-sm', onClick: () => { setReplacing((value) => !value); setConnectError(null) }, disabled: connectBusy }, replacing ? t('cancel') : t('replaceKey')))),
        connectError === null ? null : h(Alert, { tone: 'error' }, t('errorPrefix', { message: connectError })),
        replacing ? h('form', { className: 'fw-stack', onSubmit: submitConnect },
          h('div', { className: 'fw-field' },
            h('label', { className: 'fw-label', htmlFor: keyInputId }, t('apiKeyLabel')),
            h('input', {
              id: keyInputId, className: 'fw-input', type: 'password', name: 'fireworks-api-key-replace',
              value: keyDraft, onChange: (event) => { setKeyDraft(event.target.value); if (connectError !== null) setConnectError(null) },
              placeholder: t('apiKeyPlaceholderReplace'), autoComplete: 'off', spellCheck: false, disabled: connectBusy,
            })),
          h('div', { className: 'fw-row' },
            h('button', { type: 'submit', className: 'fw-btn fw-btn-primary', disabled: connectBusy || keyDraft.trim().length === 0 }, connectBusy ? t('connecting') : t('connectButton')),
            h('button', { type: 'button', className: 'fw-btn fw-btn-secondary', onClick: () => { setReplacing(false); setKeyDraft(''); setConnectError(null) }, disabled: connectBusy }, t('cancel')))) : null,
        h('dl', { className: 'fw-kv' },
          h('div', { className: 'fw-kv-row' }, h('dt', null, t('account')), h('dd', null, accountLabel || '—')),
          h('div', { className: 'fw-kv-row' }, h('dt', null, t('accountId')), h('dd', null, account?.id || status.accountId || '—')),
          h('div', { className: 'fw-kv-row' }, h('dt', null, t('accountStatus')), h('dd', null, accountStatusText)),
          h('div', { className: 'fw-kv-row' }, h('dt', null, t('planLabel')), h('dd', null,
            subscription === null
              ? (usage === null ? t('loading') : t('planNoPlan'))
              : `Nexus ${subscription.tierLabel} · ${planStateText(subscription, t)}`)),
          h('div', { className: 'fw-kv-row' }, h('dt', null, t('apiKeyRef')), h('dd', null, h('code', { className: 'fw-code' }, status.apiKeyRef))),
          h('div', { className: 'fw-kv-row' }, h('dt', null, t('route')), h('dd', null, status.routeConfigured && status.route !== null ? (status.route.modelCount === 1 ? t('routeConfiguredOne') : t('routeConfigured', { count: status.route.modelCount })) : t('routeMissing'))),
          h('div', { className: 'fw-kv-row' }, h('dt', null, t('defaultModel')), h('dd', null, defaultModelLabel))),
        status.routeError === null || status.routeError === undefined ? null : h(Alert, { tone: 'warn' }, `${t('routeErrorLabel')}: ${status.routeError}`),
        accountWarning ? h(Alert, { tone: 'warn' }, t('accountWarning', { state: statusLabel(accountState, t) })) : null)

      const paygWarnings = (usage?.warnings ?? []).filter((warning) => /^(Billing summary|Token usage|Quota list) unavailable/.test(String(warning)))
      const warnings = (usage?.warnings ?? []).filter((warning) => {
        const text = String(warning)
        if (text.startsWith('Fireworks reports account state')) return false
        if (subscription !== null && /^(Billing summary|Token usage|Quota list) unavailable/.test(text)) return false
        return true
      })
      const quotaList = h('div', { className: 'fw-quota-list' },
        (usage?.quotas ?? []).map((quota) => h('div', { key: quota.name, className: 'fw-quota-row' },
          h('span', { className: 'fw-quota-name' }, quotaLabel(quota.shortName, t)),
          h('span', { className: 'fw-quota-value' }, quotaValue(quota, locale)))))
      const paygBlock = h(React.Fragment, null,
        h('div', { className: 'fw-metrics' },
          h('div', { className: 'fw-metric' },
            h('div', { className: 'fw-metric-label' }, t('spend')),
            h('div', { className: 'fw-metric-value' }, spend === null ? '—' : formatMoney(spend.used ?? 0, spendCurrency, locale)),
            h('div', { className: 'fw-metric-sub' },
              spend?.limit === null || spend?.limit === undefined
                ? t('spendNoLimit')
                : `${t('spendLimit', { limit: formatMoney(spend.limit, spendCurrency, locale, true) })}${spendPercent === null ? '' : ` · ${t('spendPercent', { percent: Math.round(spendPercent * 10) / 10 })}`}`),
            spendPercent === null || spendPercent === undefined ? null : meterBar(spendPercent, t('spend'))),
          h('div', { className: 'fw-metric' },
            h('div', { className: 'fw-metric-label' }, t('rpm')),
            h('div', { className: 'fw-metric-value' }, formatInt(rpm?.used ?? 0, locale)),
            h('div', { className: 'fw-metric-sub' }, rpm?.limit === null || rpm?.limit === undefined ? t('rpmNoLimit') : t('rpmOfLimit', { limit: formatInt(rpm.limit, locale) })),
            rpmPercent === null || rpmPercent === undefined ? null : meterBar(rpmPercent, t('rpm'))),
          h('div', { className: 'fw-metric is-wide' },
            h('div', { className: 'fw-metric-label' }, t('tokens')),
            h('div', { className: 'fw-metric-value' }, formatInt(tokens?.totalTokens ?? 0, locale)),
            h('div', { className: 'fw-metric-sub' }, tokens === null ? t('noUsageYet') : null))),
        spend?.billed === null || spend?.billed === undefined ? null : h('p', { className: 'fw-muted' }, t('spendBilled', { billed: formatMoney(spend.billed, spendCurrency, locale) })),
        tokens === null ? null : h('div', { className: 'fw-token-grid' },
          h('div', { className: 'fw-token' }, h('div', { className: 'fw-token-label' }, t('tokensPrompt')), h('div', { className: 'fw-token-value' }, formatInt(tokens.promptTokens, locale))),
          h('div', { className: 'fw-token' }, h('div', { className: 'fw-token-label' }, t('tokensCompletion')), h('div', { className: 'fw-token-value' }, formatInt(tokens.completionTokens, locale))),
          h('div', { className: 'fw-token' }, h('div', { className: 'fw-token-label' }, t('tokensCached')), h('div', { className: 'fw-token-value' }, formatInt(tokens.cachedPromptTokens, locale))),
          h('div', { className: 'fw-token' }, h('div', { className: 'fw-token-label' }, t('tokensTotal')), h('div', { className: 'fw-token-value' }, formatInt(tokens.totalTokens, locale)))),
        tokens !== null && tokens.totalTokens === 0 ? h('p', { className: 'fw-muted' }, t('noUsageYet')) : null)
      const subscriptionBlock = subscription === null ? null : h(React.Fragment, null,
        h('div', { className: 'fw-metrics' },
          h('div', { className: 'fw-metric' },
            h('div', { className: 'fw-metric-label' }, t('planMonthly')),
            h('div', { className: 'fw-metric-value' }, monthly === null ? '—' : formatPercent(monthly.usedPercent)),
            h('div', { className: 'fw-metric-sub' }, monthly === null
              ? t('planUsageUnavailable')
              : `${t('planResets', { time: formatTime(monthly.endTime, locale) })} · ${t('planRemaining', { percent: formatPercent(monthly.remainingPercent) })}`),
            monthly === null ? null : meterBar(monthly.usedPercent, t('planMonthly'))),
          h('div', { className: 'fw-metric' },
            h('div', { className: 'fw-metric-label' }, t('planSession')),
            h('div', { className: 'fw-metric-value' }, session === null ? '—' : formatPercent(session.usedPercent)),
            h('div', { className: 'fw-metric-sub' }, session === null
              ? (subscription.usageAvailable === false ? t('planUsageUnavailable') : t('planNoSession'))
              : t('planResets', { time: formatTime(session.endTime, locale) })),
            session === null ? null : meterBar(session.usedPercent, t('planSession'))),
          h('div', { className: 'fw-metric is-wide' },
            h('div', { className: 'fw-metric-label' }, t('planStateLabel')),
            h('div', { className: 'fw-metric-value' }, `Nexus ${subscription.tierLabel}`),
            h('div', { className: 'fw-metric-sub' }, `${planStateText(subscription, t)} · ${t('planPeriod', { start: formatTime(subscription.periodStart, locale), end: formatTime(subscription.periodEnd, locale) })}`),
            h('div', { className: 'fw-metric-sub' }, overageText(subscription, t)))))

      const usageCard = h('section', { className: 'fw-card' },
        h('div', { className: 'fw-card-head' },
          h('div', null,
            h('h3', { className: 'fw-card-title' }, subscription === null ? t('usageTitle') : t('subscriptionUsageTitle')),
            h('p', { className: 'fw-muted' }, subscription === null ? t('usageDescription') : t('subscriptionUsageDescription', { tier: subscription.tierLabel }))),
          h('button', { type: 'button', className: 'fw-btn fw-btn-secondary fw-btn-sm', onClick: () => { void loadUsage(true) }, disabled: usageBusy }, usageBusy ? t('refreshing') : t('refresh'))),
        usageStale ? h(Alert, { tone: 'warn' }, t('staleData')) : null,
        usageError === null ? null : h(Alert, { tone: 'error', onRetry: () => { void loadUsage(true) }, busy: usageBusy, retryLabel: t('retry') }, t('errorPrefix', { message: usageError })),
        usage === null
          ? h('p', { className: 'fw-loading' }, usageBusy ? t('usageLoading') : t('usageFailed'))
          : h(React.Fragment, null,
            warnings.length > 0 ? h('div', { className: 'fw-stack' },
              warnings.map((warning, index) => h(Alert, { key: `warning-${index}`, tone: 'warn' }, warning))) : null,
            subscription === null
              ? h(React.Fragment, null,
                paygBlock,
                h('details', { className: 'fw-details' },
                  h('summary', null, t('allQuotas', { count: usage.quotas?.length ?? 0 })),
                  quotaList))
              : h(React.Fragment, null,
                subscriptionBlock,
                h('details', { className: 'fw-details' },
                  h('summary', null, t('paygTitle')),
                  h('p', { className: 'fw-muted' }, t('paygDescription')),
                  paygWarnings.length > 0 ? h('div', { className: 'fw-stack' },
                    paygWarnings.map((warning, index) => h(Alert, { key: `payg-warning-${index}`, tone: 'warn' }, warning))) : null,
                  paygBlock,
                  h('p', { className: 'fw-muted' }, t('allQuotas', { count: usage.quotas?.length ?? 0 })),
                  quotaList)),
            h('p', { className: 'fw-muted' }, t('lastUpdated', { time: formatTime(usage.fetchedAt, locale) }))))

      const modelsCard = h('section', { className: 'fw-card' },
        h('div', { className: 'fw-card-head' },
          h('div', null,
            h('h3', { className: 'fw-card-title' }, t('modelsTitle')),
            h('p', { className: 'fw-muted' }, t('modelsDescription'))),
          h('div', { className: 'fw-row' },
            h('button', { type: 'button', className: 'fw-btn fw-btn-secondary fw-btn-sm', onClick: enableAllModels, disabled: modelsBusy || visibilityBusy || models === null || enabledIds.length === modelsLoaded.length }, t('modelsEnableAll')),
            h('button', { type: 'button', className: 'fw-btn fw-btn-secondary fw-btn-sm', onClick: keepOnlyDefault, disabled: modelsBusy || visibilityBusy || models === null || enabledIds.length <= 1 || !defaultIsFireworks, title: defaultIsFireworks ? undefined : t('modelsOnlyDefaultHint') }, t('modelsOnlyDefault')),
            h('button', { type: 'button', className: 'fw-btn fw-btn-secondary fw-btn-sm', onClick: () => { void loadModels(true) }, disabled: modelsBusy || visibilityBusy }, modelsBusy ? t('refreshing') : t('refreshModels')))),
        modelsError === null ? null : h(Alert, { tone: 'error', onRetry: () => { void loadModels(true) }, busy: modelsBusy, retryLabel: t('retry') }, t('errorPrefix', { message: modelsError })),
        selectError === null ? null : h(Alert, { tone: 'error' }, t('errorPrefix', { message: selectError })),
        visibilityError === null ? null : h(Alert, { tone: 'error' }, t('errorPrefix', { message: visibilityError })),
        h('div', { className: 'fw-field' },
          h('input', {
            className: 'fw-input fw-search', type: 'search', value: query,
            onChange: (event) => setQuery(event.target.value), placeholder: t('searchModels'), 'aria-label': t('searchModels'),
          })),
        h('p', { className: 'fw-muted' }, `${modelCountLabel}${query.trim().length === 0 ? '' : ` · ${t('modelsEnabledCount', { enabled: enabledIds.length, count: modelsLoaded.length })}`} · ${t('sessionHint')}`),
        models === null
          ? h('p', { className: 'fw-loading' }, modelsBusy ? t('modelsLoading') : t('modelsFailed'))
          : filteredModels.length === 0
            ? h('div', { className: 'fw-empty' },
              h('p', { className: 'fw-muted' }, query.trim().length > 0 ? t('noMatchingModels') : t('noModels')),
              query.trim().length === 0 ? h('p', { className: 'fw-muted' }, t('modelsEmptyHint')) : null)
            : h('ul', { className: 'fw-model-list' },
              filteredModels.map((model) => {
                const isDefault = defaultSelection !== null && defaultSelection.provider === status.providerId && defaultSelection.model === model.id
                const enabled = enabledIds.includes(model.id)
                return h('li', { key: model.id, className: `fw-model-row${isDefault ? ' is-default' : ''}${enabled ? '' : ' is-disabled'}` },
                  h('button', {
                    type: 'button', role: 'switch', className: 'fw-switch', 'aria-checked': enabled,
                    'aria-label': t(enabled ? 'modelDisableLabel' : 'modelEnableLabel', { model: model.name }),
                    title: enabled && enabledIds.length === 1 ? t('modelsVisibilityLast') : t(enabled ? 'modelDisableLabel' : 'modelEnableLabel', { model: model.name }),
                    disabled: visibilityBusy || (enabled && enabledIds.length === 1),
                    onClick: () => toggleModel(model, !enabled),
                  }),
                  h('div', { className: 'fw-model-main' },
                    h('div', { className: 'fw-model-name' },
                      model.name,
                      isDefault ? h('span', { className: 'fw-tag is-default' }, t('defaultBadge')) : null),
                    h('div', { className: 'fw-model-id', title: model.id }, model.id),
                    h('div', { className: 'fw-model-badges' },
                      model.router ? h('span', { className: 'fw-tag' }, t('routerBadge')) : null,
                      model.inputModalities?.includes('image') ? h('span', { className: 'fw-tag' }, t('imageBadge')) : null,
                      model.supportsTools ? h('span', { className: 'fw-tag' }, t('toolsBadge')) : null,
                      model.reasoning ? h('span', { className: 'fw-tag' }, t('reasoningBadge')) : null,
                      h('span', { className: 'fw-tag' }, t('contextLabel', { context: formatCompact(model.contextWindow, locale) })))),
                  h('div', { className: 'fw-model-action' },
                    h('button', { type: 'button', className: 'fw-btn fw-btn-secondary fw-btn-sm', onClick: () => { void useModel(model) }, disabled: selecting !== null || visibilityBusy || !enabled, title: enabled ? undefined : t('modelDisabledUseHint') },
                      selecting === model.id ? t('useModelBusy') : t('useModel'))))
              })))

      return h('section', { className: 'fw-section' },
        h('header', { className: 'fw-header' },
          h('div', null, h('h2', { className: 'fw-title' }, t('title')), h('p', { className: 'fw-subtitle' }, t('subtitle'))),
          h('span', { className: 'fw-badge is-on' }, t('connected'))),
        statusError === null ? null : h(Alert, { tone: 'error', onRetry: () => { void loadStatusAndData() }, busy: statusBusy, retryLabel: t('retry') }, t('errorPrefix', { message: statusError })),
        h(Notice, { notice }),
        connectionCard,
        usageCard,
        modelsCard)
    }

    const usageStores = new WeakMap()

    function getUsageStore(api, directory) {
      const key = directory ?? api
      const existing = usageStores.get(key)
      if (existing !== undefined && existing.api === api) return existing
      const store = createUsageStore(api, directory)
      usageStores.set(key, store)
      return store
    }

    function createUsageStore(api, directory) {
      let status = null
      let data = null
      let stale = false
      let modelState = null
      let started = 0
      let statusTimer = null
      let usageTimer = null
      let statusPolling = false
      let usagePolling = false
      let unsubscribeDirectory = null
      const listeners = new Set()
      let snapshot = { data: null, stale: false, visible: false, status: null }
      const publish = () => {
        const nextVisible = usagePillVisible({
          mode: status?.usageDisplay ?? 'auto',
          connected: status?.connected === true,
          providerId: status?.providerId ?? 'fireworks',
          currentProvider: modelState?.current?.provider ?? null,
        })
        const next = { data, stale, visible: nextVisible, status }
        const wasVisible = snapshot.visible
        if (next.data === snapshot.data && next.stale === snapshot.stale && next.visible === snapshot.visible && next.status === snapshot.status) return
        snapshot = next
        for (const listener of listeners) listener()
        if (nextVisible && !wasVisible && data !== null) void loadUsage()
      }
      const loadUsage = async () => {
        if (usagePolling || !snapshot.visible) return
        usagePolling = true
        try {
          const next = await api.usage({ refresh: false })
          data = next
          stale = false
          publish()
        } catch {
          if (data !== null) {
            stale = true
            publish()
          }
        } finally {
          usagePolling = false
        }
      }
      const loadStatus = async () => {
        if (statusPolling) return
        statusPolling = true
        try {
          const next = await api.status()
          status = next
          publish()
          if (snapshot.visible && data === null) void loadUsage()
        } catch { /* the Settings page owns the diagnostic */ } finally {
          statusPolling = false
        }
      }
      const onVisible = () => {
        if (document.visibilityState !== 'visible') return
        void loadStatus()
        if (snapshot.visible) void loadUsage()
      }
      const start = () => {
        started += 1
        if (started > 1) return
        if (unsubscribeDirectory === null && directory !== null) {
          unsubscribeDirectory = directory.subscribe(() => {
            modelState = directory.getSnapshot()
            publish()
            if (snapshot.visible) void loadUsage()
          })
        }
        modelState = directory?.getSnapshot?.() ?? null
        publish()
        void loadStatus()
        if (snapshot.visible) void loadUsage()
        statusTimer = window.setInterval(() => {
          if (document.visibilityState === 'visible') void loadStatus()
        }, 30_000)
        usageTimer = window.setInterval(() => {
          if (document.visibilityState === 'visible') void loadUsage()
        }, 60_000)
        document.addEventListener('visibilitychange', onVisible)
      }
      const stop = () => {
        started -= 1
        if (started > 0) return
        if (statusTimer !== null) { window.clearInterval(statusTimer); statusTimer = null }
        if (usageTimer !== null) { window.clearInterval(usageTimer); usageTimer = null }
        if (unsubscribeDirectory !== null) { unsubscribeDirectory(); unsubscribeDirectory = null }
        document.removeEventListener('visibilitychange', onVisible)
      }
      return {
        api,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        getSnapshot() { return snapshot },
        start,
        stop,
      }
    }

    function useUsageSnapshot(api, directory) {
      const store = getUsageStore(api, directory)
      const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
      useEffect(() => {
        store.start()
        return () => { store.stop() }
      }, [store])
      return snapshot
    }

    function UsagePopover(props) {
      const { anchorRef, panelId, subscription, data, stale, t, locale, onClose } = props
      const [position, setPosition] = useState(null)
      const panelRef = useRef(null)

      const focusedRef = useRef(false)
      useEffect(() => {
        const place = () => {
          const anchor = anchorRef.current
          if (anchor === null) return
          const rect = anchor.getBoundingClientRect()
          const next = popoverPlacement(
            { left: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height },
            { width: window.innerWidth, height: window.innerHeight },
          )
          setPosition((previous) => {
            if (previous !== null && previous.left === next.left && previous.width === next.width && previous.maxHeight === next.maxHeight && previous.top === next.top && previous.bottom === next.bottom) return previous
            return next
          })
        }
        place()
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        return () => {
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
        }
      }, [anchorRef])

      useEffect(() => {
        if (position !== null && !focusedRef.current) {
          focusedRef.current = true
          panelRef.current?.focus({ preventScroll: true })
        }
      }, [position])

      useEffect(() => {
        const restoreFocus = () => { anchorRef.current?.focus?.({ preventScroll: true }) }
        const onPointerDown = (event) => {
          if (panelRef.current?.contains(event.target) || anchorRef.current?.contains(event.target)) return
          const focusWasInside = panelRef.current?.contains(document.activeElement) === true
          onClose()
          if (focusWasInside) restoreFocus()
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          onClose()
          restoreFocus()
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [anchorRef, onClose])

      const onPanelKeyDown = (event) => {
        if (event.key !== 'Tab') return
        const panel = panelRef.current
        if (panel === null) return
        const focusables = [...panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((node) => !node.disabled)
        if (focusables.length === 0) {
          event.preventDefault()
          return
        }
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        const active = document.activeElement
        if (active === panel) {
          event.preventDefault()
          ;(event.shiftKey ? last : first).focus()
        } else if (event.shiftKey && active === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && active === last) {
          event.preventDefault()
          first.focus()
        }
      }

      const body = []
      if (stale) body.push(h(Alert, { key: 'stale', tone: 'warn' }, t('popoverStale')))
      if (subscription !== null) {
        const monthly = subscription.monthly
        const session = subscription.session
        const usageUnavailable = subscription.usageAvailable === false
        if (usageUnavailable) body.push(h(Alert, { key: 'unavailable', tone: 'warn' }, t('planUsageUnavailable')))
        const monthlySub = monthly === null
          ? (usageUnavailable ? null : t('planUsageUnavailable'))
          : `${t('planRemaining', { percent: formatPercent(monthly.remainingPercent) })} · ${t('planResets', { time: formatTime(monthly.endTime, locale) })}`
        const sessionSub = session === null
          ? (usageUnavailable ? null : t('planNoSession'))
          : t('planResets', { time: formatTime(session.endTime, locale) })
        body.push(h('div', { key: 'monthly', className: 'fw-pop-metric' },
          h('div', { className: 'fw-pop-metric-head' },
            h('span', { className: 'fw-pop-metric-label' }, t('popoverMonthly')),
            h('strong', { className: 'fw-pop-metric-value' }, monthly === null ? '—' : formatPercent(monthly.usedPercent))),
          monthly === null ? null : meterBar(monthly.usedPercent, t('popoverMonthly')),
          monthlySub === null ? null : h('div', { className: 'fw-pop-metric-sub' }, monthlySub)))
        body.push(h('div', { key: 'session', className: 'fw-pop-metric' },
          h('div', { className: 'fw-pop-metric-head' },
            h('span', { className: 'fw-pop-metric-label' }, t('popoverSession')),
            h('strong', { className: 'fw-pop-metric-value' }, session === null ? '—' : formatPercent(session.usedPercent))),
          session === null ? null : meterBar(session.usedPercent, t('popoverSession')),
          sessionSub === null ? null : h('div', { className: 'fw-pop-metric-sub' }, sessionSub)))
        body.push(h('div', { key: 'plan', className: 'fw-pop-kv' },
          h('div', { className: 'fw-pop-row' },
            h('span', { className: 'fw-pop-row-label' }, t('planStateLabel')),
            h('span', { className: 'fw-pop-row-value' }, `Nexus ${subscription.tierLabel} · ${planStateText(subscription, t)}`)),
          h('div', { className: 'fw-pop-row' },
            h('span', { className: 'fw-pop-row-label' }, t('popoverPeriod')),
            h('span', { className: 'fw-pop-row-value' }, `${formatTime(subscription.periodStart, locale)} – ${formatTime(subscription.periodEnd, locale)}`)),
          h('div', { className: 'fw-pop-row' },
            h('span', { className: 'fw-pop-row-label' }, t('popoverOverage')),
            h('span', { className: 'fw-pop-row-value' }, overageText(subscription, t)))))
      } else {
        const spend = data.spend ?? null
        const rpm = data.rpm ?? null
        const tokens = data.tokens ?? null
        const currency = spend?.currency ?? 'USD'
        body.push(h('div', { key: 'spend', className: 'fw-pop-metric' },
          h('div', { className: 'fw-pop-metric-head' },
            h('span', { className: 'fw-pop-metric-label' }, t('spend')),
            h('strong', { className: 'fw-pop-metric-value' }, spend === null ? '—' : formatMoney(spend.used ?? 0, currency, locale, true))),
          spend?.percent === null || spend?.percent === undefined ? null : meterBar(spend.percent, t('spend')),
          h('div', { className: 'fw-pop-metric-sub' }, spend?.limit === null || spend?.limit === undefined
            ? t('spendNoLimit')
            : t('spendLimit', { limit: formatMoney(spend.limit, currency, locale, true) }))))
        body.push(h('div', { key: 'rpm', className: 'fw-pop-metric' },
          h('div', { className: 'fw-pop-metric-head' },
            h('span', { className: 'fw-pop-metric-label' }, t('rpm')),
            h('strong', { className: 'fw-pop-metric-value' }, formatInt(rpm?.used ?? 0, locale))),
          rpm?.percent === null || rpm?.percent === undefined ? null : meterBar(rpm.percent, t('rpm')),
          h('div', { className: 'fw-pop-metric-sub' }, rpm?.limit === null || rpm?.limit === undefined
            ? t('rpmNoLimit')
            : t('rpmOfLimit', { limit: formatInt(rpm.limit, locale) }))))
        body.push(h('div', { key: 'tokens', className: 'fw-pop-metric' },
          h('div', { className: 'fw-pop-metric-head' },
            h('span', { className: 'fw-pop-metric-label' }, t('tokens')),
            h('strong', { className: 'fw-pop-metric-value' }, tokens === null ? '—' : formatInt(tokens.totalTokens ?? 0, locale))),
          h('div', { className: 'fw-pop-metric-sub' }, tokens === null
            ? t('noUsageYet')
            : `${t('tokensPrompt')} ${formatInt(tokens.promptTokens, locale)} · ${t('tokensCompletion')} ${formatInt(tokens.completionTokens, locale)}`)))
      }
      body.push(h('p', { key: 'updated', className: 'fw-pop-foot' }, t('lastUpdated', { time: formatTime(data.fetchedAt, locale) })))

      const panel = h('div', {
        ref: panelRef, id: panelId, role: 'dialog', 'aria-label': t('popoverTitle'), tabIndex: -1,
        className: 'fw-pop',
        onKeyDown: onPanelKeyDown,
        style: position === null
          ? { position: 'fixed', left: 0, top: 0, visibility: 'hidden' }
          : { position: 'fixed', left: position.left, ...(position.top === undefined ? { bottom: position.bottom } : { top: position.top }), width: position.width, maxHeight: position.maxHeight, zIndex: 1300 },
      },
      h('div', { className: 'fw-pop-head' },
        h('div', { className: 'fw-pop-brand' }, h(FlameIcon, { size: 16 }), h('strong', null, t('popoverTitle'))),
        h('div', { className: 'fw-pop-head-right' },
          subscription === null ? null : h('span', { className: 'fw-tag is-default' }, `Nexus ${subscription.tierLabel}`),
          h('button', { type: 'button', className: 'fw-pop-close', 'aria-label': t('popoverClose'), onClick: () => { onClose(); anchorRef.current?.focus?.({ preventScroll: true }) } }, '×'))),
      body)
      if (typeof document !== 'undefined' && ReactDOM !== null && typeof ReactDOM.createPortal === 'function') {
        return ReactDOM.createPortal(panel, document.body)
      }
      return panel
    }

    function UsagePill(props) {
      const { directory, api, t, getLocale } = props
      const locale = getLocale()
      const { data, stale, visible } = useUsageSnapshot(api, directory)
      const [open, setOpen] = useState(false)
      const triggerRef = useRef(null)
      const panelId = useId()
      const close = useCallback(() => setOpen(false), [])
      useEffect(() => {
        if (!visible) setOpen(false)
      }, [visible])
      if (!visible || data === null) return null
      const subscription = data.subscription ?? null
      let pillAriaLabel
      let pillTitle
      const children = []
      if (subscription !== null) {
        const monthly = subscription.monthly
        const session = subscription.session
        const usageUnavailable = subscription.usageAvailable === false
        const monthlyText = monthly === null
          ? t('pillPlanUnavailable')
          : t('pillPlanMonthly', { tier: subscription.tierLabel, percent: formatPercent(monthly.usedPercent) })
        const sessionText = session === null
          ? (usageUnavailable ? null : t('pillPlanNoSession'))
          : t('pillPlanSession', { percent: formatPercent(session.usedPercent) })
        if (monthly === null) {
          pillTitle = t(stale ? 'pillPlanTitleUnavailableStale' : 'pillPlanTitleUnavailable', {
            tier: subscription.tierLabel,
            time: formatTime(data.fetchedAt, locale),
          })
        } else if (session === null) {
          pillTitle = t(stale ? 'pillPlanTitleNoSessionStale' : 'pillPlanTitleNoSession', {
            tier: subscription.tierLabel,
            monthly: formatPercent(monthly.usedPercent),
            monthlyReset: formatTime(monthly.endTime, locale),
            time: formatTime(data.fetchedAt, locale),
          })
        } else {
          pillTitle = t(stale ? 'pillPlanTitleStale' : 'pillPlanTitle', {
            tier: subscription.tierLabel,
            monthly: formatPercent(monthly.usedPercent),
            monthlyReset: formatTime(monthly.endTime, locale),
            session: formatPercent(session.usedPercent),
            sessionReset: formatTime(session.endTime, locale),
            time: formatTime(data.fetchedAt, locale),
          })
        }
        pillAriaLabel = `${t('pillPlanLabel')}: ${[monthlyText, sessionText].filter(Boolean).join(' · ')}${stale ? ` · ${t('pillStale')}` : ''}`
        children.push(h('span', { key: 'monthly', className: 'fw-pill-text' }, monthlyText))
        if (sessionText !== null) {
          children.push(h('span', { key: 'sep', className: 'fw-pill-sep', 'aria-hidden': true }, '·'))
          children.push(h('span', { key: 'session', className: 'fw-pill-text' }, sessionText))
        }
      } else {
        const spend = data.spend ?? null
        const currency = spend?.currency ?? 'USD'
        const spendText = spend?.limit === null || spend?.limit === undefined
          ? t('pillSpendNoLimit', { used: formatMoney(spend?.used ?? 0, currency, locale, true) })
          : t('pillSpend', { used: formatMoney(spend.used, currency, locale, true), limit: formatMoney(spend.limit, currency, locale, true) })
        const tokenText = t('pillTokens', { tokens: formatCompact(data.tokens?.totalTokens ?? 0, locale) })
        pillTitle = t(stale ? 'pillTitleStale' : 'pillTitle', {
          spend: spendText,
          tokens: formatInt(data.tokens?.totalTokens ?? 0, locale),
          time: formatTime(data.fetchedAt, locale),
        })
        pillAriaLabel = `${t('pillLabel')}: ${spendText} · ${tokenText}${stale ? ` · ${t('pillStale')}` : ''}`
        children.push(h('span', { key: 'spend', className: 'fw-pill-text' }, spendText))
        children.push(h('span', { key: 'sep', className: 'fw-pill-sep', 'aria-hidden': true }, '·'))
        children.push(h('span', { key: 'tokens', className: 'fw-pill-text' }, tokenText))
      }
      if (stale) children.push(h('span', { key: 'stale', className: 'fw-pill-text' }, `· ${t('pillStale')}`))
      const trigger = h('button', {
        type: 'button', ref: triggerRef,
        className: `fw-pill fw-pill-trigger${stale ? ' is-stale' : ''}`,
        'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-controls': open ? panelId : undefined,
        'aria-label': pillAriaLabel, title: pillTitle,
        onClick: () => setOpen((value) => !value),
      },
      h(FlameIcon, { size: 14 }),
      ...children,
      h('svg', { className: 'fw-pill-chevron', viewBox: '0 0 12 12', width: 10, height: 10, 'aria-hidden': true },
        h('path', { d: 'M2.5 4.5 6 8l3.5-3.5', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' })))
      return h(React.Fragment, null,
        trigger,
        open ? h(UsagePopover, { anchorRef: triggerRef, panelId, subscription, data, stale, t, locale, onClose: close }) : null)
    }

    return {
      inject: ['slots', 'locale', 'remote'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'fireworks: dictionaries')
        ctx.effect(() => {
          const tag = document.createElement('style')
          tag.dataset.plugin = 'dsh-fireworks-ai'
          tag.textContent = CSS
          document.head.append(tag)
          return () => { tag.remove() }
        }, 'fireworks: styles')

        const mounted = ctx.remote.$mount(REMOTE)
        ctx.effect(async () => { await mounted }, 'fireworks: remote contribution')

        let remote = null
        let resolveReady
        const ready = new Promise((resolve) => { resolveReady = resolve })
        ctx.inject(['remote.fireworks'], (scope) => {
          remote = scope.remote.fireworks
          resolveReady()
          scope.effect(() => () => { if (remote === scope.remote.fireworks) remote = null })
        })
        let sessionRemote = null
        let resolveSessionReady
        const sessionReady = new Promise((resolve) => { resolveSessionReady = resolve })
        ctx.inject(['remote.session'], (scope) => {
          sessionRemote = scope.remote.session
          resolveSessionReady()
          scope.effect(() => () => { if (sessionRemote === scope.remote.session) sessionRemote = null })
        })

        const call = async (method, input) => {
          await withTimeout(ready, 10_000, 'Fireworks service did not become ready. Reload the page and try again.')
          if (remote === null) throw new Error('Fireworks service is unavailable in this session.')
          const result = input === undefined ? await remote[method]() : await remote[method](input)
          if (!result.ok) throw result.error
          return result.value
        }
        const api = {
          status: () => call('status'),
          connect: (input) => call('connect', input),
          usage: (input) => call('usage', input),
          models: (input) => call('models', input),
          selectModel: (input) => call('selectModel', input),
          setModelVisibility: (input) => call('setModelVisibility', input),
        }
        const t = ctx.locale.bind(NS)
        const getLocale = () => ctx.locale.getLocale().active
        const getCurrentSession = () => {
          try {
            const ui = ctx.get('uiSession')
            const key = ui?.adapter?.current?.getSnapshot?.().key
            return typeof key === 'string' && key.length > 0 ? key : null
          } catch {
            return null
          }
        }
        const switchSession = async (sessionId, selection) => {
          await withTimeout(sessionReady, 2_000, 'The session model service is unavailable in this client.')
          const sessions = sessionRemote
          if (sessions === null || typeof sessions.selectModel !== 'function') {
            throw new Error('This DSH client cannot switch the current session model.')
          }
          const result = await sessions.selectModel({
            sessionId,
            provider: selection.provider,
            model: selection.model,
            ...(selection.reasoningEffort ? { reasoningEffort: selection.reasoningEffort } : {}),
          })
          if (!result.ok) throw result.error
        }

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: 'fireworks', order: 25, label: () => t('nav'),
          inject: () => ({ api, t, getLocale, getCurrentSession, switchSession }),
        }, FireworksSection))
        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon', id: 'fireworks', order: 25,
        }, (props) => h(FlameIcon, { size: props.size ?? 18, active: props.active !== false })))

        ctx.inject(['modelDirectories'], (scope) => {
          const injectUsage = (sessionId) => {
            let directory = null
            try { directory = scope.modelDirectories.directoryFor(sessionId).store } catch { directory = null }
            return { directory, api, t, getLocale }
          }
          scope.slots.inject('conversation.input.right', () => scope.slots.register({
            name: 'conversation.input.right', id: 'fireworks-usage', order: 1000,
            inject: injectUsage,
          }, UsagePill))
        })
      },
    }
  },
})
