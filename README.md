# dsh-fireworks-ai

Fireworks AI account **limits, usage, and model selection** for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness).

The plugin keeps one Fireworks account connected in DSH: it stores the API key in DSH credentials, reads the account's quota and billing APIs, and merges a `fireworks` provider route into DSH's built-in pi-ai adapter. It is deliberately single-account.

![Fireworks settings page: Nexus Pro subscription usage](docs/assets/fireworks-settings.png)

![Fireworks models with enable switches](docs/assets/fireworks-models.png)

![Fireworks limits strip below the composer](docs/assets/fireworks-composer-strip.png)

## Features

- **Quick connect**: paste a Fireworks API key once; the Host validates it against `/v1/accounts` and `/v1/models`, stores it through the DSH credentials service, and discovers the account automatically.
- **Nexus subscription usage**: for a Fireworks Nexus Pro/Max/Ultra/Team account, the page leads with the monthly included-usage percentage and reset, the 5-hour session percentage and reset, plan state, and overage status. Pay-as-you-go platform spend, RPM, and tokens move to a collapsible secondary section.
- **Pay-as-you-go fallback**: accounts without an active Nexus plan still show monthly spend against the `monthly-spend-usd` cap, serverless RPM, tokens, and the full quota table. Billing and token reports are best-effort; failures become warnings instead of hiding usable data.
- **Model picker and visibility**: fetches Fireworks chat models, writes a `fireworks` route into an `@deepseek-ai/dsh-llm-pi-ai/provider` row, and lets you search, set the default, and switch the current chat. Each model has an enable switch; disabled models leave the route and disappear from the DSH model picker. `Enable all` and `Keep only default` make a small allowlist quick to set up.
- **Composer limits strip**: below the composer, a compact strip shows the monthly included-usage bar and the 5-hour session bar with percentages and reset times for Nexus subscriptions; pay-as-you-go accounts see monthly spend and serverless RPM. It shows while the current model is `fireworks` or a `fireworks-*` route such as `fireworks-my` (`usageDisplay=auto`), and is refreshed every 60 seconds.
- **Composer pill**: a compact reading beside the composer. Subscription accounts see monthly and 5-hour percentages; pay-as-you-go accounts see spend and tokens. `usageDisplay` supports `auto`, `always`, and `off`; polling pauses while the page is hidden.
- **Bilingual UI**: English and Chinese copy, following DSH's interface language.

## Requirements

| Requirement | Version |
| --- | --- |
| DeepSeek Harness | `0.3.0-rc.5` (tested); `>=0.3.0-rc.5 <0.4.0-0` declared |
| Node.js | `^24.22.3` or `>=26.13.1` (DSH's own engine requirement) |
| DSH composition | The built-in `@deepseek-ai/dsh-llm-pi-ai` adapter row must be mounted, as in the standard Web profile |

The plugin uses the DSH 0.3 provider-row API (`@deepseek-ai/dsh-llm-pi-ai/provider`). It does not register a second `llm-pi-ai` adapter and does not edit the existing `providers` dictionary in your `llm-pi-ai` entry.

## Install

### From DSH

1. Open **Plugins → Add plugin**.
2. Enter the repository URL:

   ```text
   https://github.com/small-ora/dsh-fireworks-ai
   ```

3. Click **Install**, then **Enable now** if the bundle is not enabled automatically.
4. Reload the Web page. The bundle inserts two rows: `dsh-fireworks-ai` (the plugin) and `fireworks-llm` (the pi-ai provider row).

### From a local checkout

```sh
dsh plugin --profile web add link:/path/to/dsh-fireworks-ai
```

Restart `dsh web` after a command-line install. A local directory can also be installed through **Plugins → Add plugin**.

## Get started

1. Open **Settings → Fireworks**.
2. Create a key at [Fireworks API keys](https://app.fireworks.ai/settings/users/api-keys) if you do not have one.
3. Paste the key and click **Connect**. The Host validates it, stores it as the credential reference configured for the plugin (`FIREWORKS_API_KEY` by default), and discovers the account.
4. Check the **Nexus subscription usage** card for the monthly and 5-hour included-usage percentages. The pay-as-you-go figures are available under **Pay-as-you-go usage**.
5. In the **Models** card, switch on only the models you want. **Use** saves a model as the default and switches the current chat when one is open. **Keep only default** disables the rest in one click when a Fireworks model is the current default; **Enable all** restores the full catalog.
6. Watch the **Fireworks limits strip** below the composer for the monthly and 5-hour bars, and the compact pill beside the composer.

The plugin does not overwrite an existing default model from another provider during **Connect**. If your current default is not Fireworks, the page says so; pick a model to make Fireworks the default. The existing route (`fireworks-my` in a typical profile) is left untouched. Model enable switches apply to the plugin's `fireworks` route; if your default is `fireworks-my`, click **Use** on a Fireworks model first to move the default/current chat to the plugin route.

## What it reads and writes

### Fireworks APIs

All requests go to `https://api.fireworks.ai` with `Authorization: Bearer <key>`:

| Call | Purpose |
| --- | --- |
| `GET /v1/accounts` | Validate the key and discover the single account |
| `GET /inference/v1/models` | Build the chat model catalog |
| `GET /v1/accounts/{id}/quotas` | Monthly spend cap, serverless RPM, and all other quotas |
| `GET /v1/accounts/{id}/billing/summary` | Rated spend for the current UTC month |
| `GET /v1/accounts/{id}/billingUsage` | Prompt/completion/cached tokens for the current UTC month |
| `GET /verifyApiKey` | Gateway identity headers: account id, signed-in email, API key id |
| `GET /v1/accounts/{id}/nexusPlans` | Nexus plan tier, state, period, and overage setting |
| `GET /v1/accounts/{id}/users?filter=email="…"` | Resolve the Nexus user id for the signed-in email |
| `GET /v1/accounts/{id}/users/{uid}/nexusPlanUsage` | Monthly and 5-hour included-usage percentages |

The Nexus plan and usage endpoints are the gateway's undocumented REST API (the same one the Nexus app reads). If they return 403/404, the page falls back to pay-as-you-go without a blocking error. Requests are bounded to 15 seconds and 4 MiB per response. The browser never calls Fireworks directly and never receives the key or the signed-in email.

### DSH state

- **Credentials**: the key is stored under the configured reference (`FIREWORKS_API_KEY` by default). It is not written to `cordis.patch.yml`, logs, or Remote responses.
- **Provider row**: `fireworks-llm` (`@deepseek-ai/dsh-llm-pi-ai/provider`) is updated through DSH's configuration editor. Other fields and routes are preserved. The enabled-model allowlist is stored in the row as `enabledModels`; `models` contains exactly the enabled models. An older row without `enabledModels` treats its `models` list as the enabled set.
- **Default model**: the chosen model is saved through DSH's default-model service. If that write fails, the route is still updated and the page reports a warning. Disabling the current Fireworks default moves the default to another enabled model and reports it; existing chats still using the disabled model need a model switch.

## Configuration

The plugin row accepts these fields in `cordis.patch.yml`:

```yaml
- id: dsh-fireworks-ai
  name: dsh-fireworks-ai
  config:
    apiKeyRef: FIREWORKS_API_KEY   # credential reference; use FIREWORKS_MY_API_KEY to reuse an existing one
    llmEntryId: fireworks-llm      # pi-ai provider row id
    providerId: fireworks          # route key shown in the model picker
    displayName: Fireworks
    enableReasoning: true          # map known reasoning families to off/low/medium/high
    usageDisplay: auto             # auto | always | off
    timeoutMs: 15000               # 1000–120000
```

`apiKeyRef` is a credential reference, not a key. To reuse an existing stored reference without re-entering the key, set it to that reference (for example `FIREWORKS_MY_API_KEY`) and click **Verify connection**.

## Security notes

- The key is sent from the browser to the local DSH Host once and stored through `ctx.credentials`. The Host resolves it per request; no Remote method returns it.
- Error messages are sanitized: token-shaped strings are redacted, response bodies are bounded, and the key is never included in logs.
- The browser talks only to the local DSH Host. Fireworks requests originate from the machine running DSH.
- The plugin creates no accounts, keys, charges, or quota changes. It only reads account, quota, billing, and Nexus plan endpoints.
- The signed-in email returned by `/verifyApiKey` is used only on the Host to resolve the Nexus user id. It is not returned to the browser or written to logs.
- Removing the bundle removes the plugin package and its bundle rows. After a connection, DSH also keeps a profile override for the `fireworks-llm` provider row in `cordis.patch.yml`; remove that override (or the row) if you want to stop serving the Fireworks route. The stored credential is left for you to manage through DSH.

## Troubleshooting

**“No editable @deepseek-ai/dsh-llm-pi-ai/provider row was found”**  
Enable the Fireworks bundle so its `fireworks-llm` row is inserted, or add that provider row to the profile. The built-in `@deepseek-ai/dsh-llm-pi-ai` adapter row must also be present.

**HTTP 403 from Fireworks**  
Some networks prefer IPv6 for `api.fireworks.ai` and receive a 403 from the edge. The Host uses Node `fetch`, which tries both families; on a Linux service that still prefers IPv6, set `NODE_OPTIONS=--dns-result-order=ipv4first` for the DSH process (this repository's deployment note does so in a systemd drop-in).

**A model is missing from the picker**  
Open **Settings → Fireworks** and check the model's switch. Disabled models are removed from the route by design. **Enable all** restores the catalog; **Refresh models** fetches the latest Fireworks catalog. If the key is invalid, the page reports the Fireworks error and does not replace the stored key.

**The page shows pay-as-you-go instead of my Pro plan**  
The plugin reads Nexus plan data from the key's account. A platform-only key with no Nexus plan has no subscription usage to show, so it falls back to pay-as-you-go. Check that the key was created in the Nexus app (or under Nexus Settings → API Keys) for the account that owns the Pro plan. If the plan endpoints return an error, the warning explains why.

**The default model changed after disabling models**  
When you disable the current Fireworks default, the plugin picks another enabled model as the default and shows a notice. Existing chats that were using the disabled model must switch models; the DSH picker will no longer offer it.

**Spend is lower than the Fireworks console**  
Billing aggregation lags live traffic and only the current UTC month is queried. This figure is the pay-as-you-go platform view, not the Nexus included-usage percentage. The quota `monthly-spend-usd` value is shown as the enforced figure; the rated billing total is shown beside it when available.

**Account state warning**  
Fireworks reports states such as `CREDIT_DEPLETED` or `MONTHLY_SPEND_LIMIT_EXCEEDED`. An active Nexus subscription suppresses the `CREDIT_DEPLETED` warning because included usage can still serve requests; the plan's overage status is shown instead. Other account states are surfaced but not changed by the plugin.

## Development

No build step and no runtime npm dependencies. The Host and browser halves are plain ESM/JS; tests use `node:test`.

```sh
npm run verify      # package checks + 97 unit tests
npm test            # unit tests only
npm run check       # manifest, locale, icon, syntax, secret-shape checks
```

Layout:

| Path | Role |
| --- | --- |
| `index.js` | Host entry; registers the Remote namespace and the service |
| `src/api.js` | Bounded Fireworks REST client |
| `src/usage.js` | Nexus subscription, quota/billing/token normalization |
| `src/models.js` | Chat catalog shaping and provider-row merge |
| `src/controller.js` | Connect, usage, models, selection logic (no Cordis imports) |
| `src/service.js` | Typert Remote service wrapper |
| `src/descriptors.js` | Host/Client shared Remote descriptors |
| `client.js` | Settings page, model picker UI, composer usage pill |
| `cordis.patch.yml` | Bundle rows: plugin + `fireworks-llm` provider row |

## Limitations

- Single Fireworks account only; no account pool, switching, or automatic fallback.
- Nexus subscription usage is percentage-only: the API reports used percentages, not dollar amounts or remaining dollars. Plan pricing and included-allowance dollars stay on the Fireworks Nexus Plans page.
- The Nexus plan/usage endpoints are undocumented gateway APIs; if Fireworks changes them, the plugin falls back to pay-as-you-go and reports a warning.
- Enabled-model selection is stored in the `fireworks-llm` provider row. If you later switch to another Fireworks route (for example `fireworks-my`), the allowlist does not apply to it.
- No proxy/SOCKS support; requests use the Host's direct network path.
- No API-key creation, deletion, rotation, billing, or quota changes.
- Reasoning effort mapping is heuristic: Fireworks does not expose a reasoning capability flag in its model listing, so known model families receive `off/low/medium/high`; other models remain non-reasoning. Set `enableReasoning: false` to disable the mapping entirely.
- The composer limits strip lives in `conversation.composer.dock`, which DSH renders once the conversation has a composer bar (after the first message). A brand-new hero composer shows only the pill until then.
- Removing the bundle does not automatically delete the `fireworks-llm` profile override written after connecting; see the security note above.
- Only chat models are listed; embedding, rerank, audio, and image-generation endpoints are out of scope.
- Billing and token figures are UTC-month-to-date and may lag live traffic.

## License

MIT. See [LICENSE](LICENSE).
