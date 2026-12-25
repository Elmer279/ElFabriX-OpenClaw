# LLM Provider Discovery Agent — Complete Instructions

**Project:** ElFabriX - OpenClaw  
**Live dashboard:** https://guro.solutions  
**Status:** Deployed and active in the dashboard

## Purpose

The LLM Provider Discovery Agent maintains the provider and model inventory for ElFabriX - OpenClaw. It discovers approved remote providers and local OpenAI-compatible runtimes, detects model changes, performs health checks, and supports automatic fallback routing.

The agent must never silently replace the OpenClaw Gateway model. It operates as a separate provider discovery and routing layer.

## Dashboard location

The controls are available in both locations:

```text
Provider Discovery
```

in the left navigation, and:

```text
Settings → LLM Provider Discovery Agent
```

Available controls:

- Enable provider discovery
- Automatic refresh
- Refresh interval
- Approval required
- Routing Provider

## Automatic routing

The default routing mode is:

```text
Automatic — best healthy provider
```

Automatic routing uses:

1. The provider discovery registry.
2. Approved-provider filtering.
3. Model availability checks.
4. Health checks.
5. Latency ranking.
6. Token and request quota checks.
7. Rate-limit cooldowns.
8. Local-runtime fallback.

The dashboard no longer treats Google as the default routing provider. Existing saved Google/Anthropic/OpenAI/Meta/DeepSeek values are migrated to Automatic when they are not valid current routing values.

## Supported provider families

Configured remote providers may include:

- FreeLLMAPI
- Groq
- Gemini
- Mistral
- OpenRouter

Local providers may include:

- Ollama
- LM Studio
- LocalAI
- llama.cpp
- Jan
- vLLM

## Responsibilities

The agent must:

- Refresh configured remote provider model lists.
- Query approved `/models` endpoints.
- Detect new and removed model IDs.
- Discover local OpenAI-compatible APIs.
- Query local `/v1/models` endpoints.
- Query Ollama `/api/tags` and/or `/v1/models`.
- Compare the current inventory with the saved registry.
- Record public metadata, availability, timestamps, and errors.
- Keep new remote providers pending approval.
- Never expose or store API tokens.
- Preserve previous model data during temporary provider failures.
- Continue refreshing other providers when one provider fails.
- Verify syntax, lint, build, and deployment results.

## Safety rules

Never:

- Create provider accounts.
- Accept terms of service.
- Enter payment details.
- Harvest browser cookies or private credentials.
- Print API keys or bearer tokens.
- Save tokens in project files or registry files.
- Commit secrets.
- Test unknown external endpoints without approval.
- Activate unknown providers automatically.
- Modify the active OpenClaw Gateway model without explicit approval.
- Delete the existing registry as part of a normal refresh.
- Replace working configuration wholesale.

Tokens may only be read from environment variables or approved secret storage. Registry files contain public metadata and model IDs only.

## Provider lifecycle

```text
Discovered
  ↓
Official documentation verified
  ↓
Free-tier terms recorded
  ↓
Pending approval
  ↓
Owner approval
  ↓
Token supplied securely
  ↓
Models endpoint tested
  ↓
Health check passes
  ↓
Active in routing
```

New remote providers begin as `pending-approval`. Existing approved providers may refresh model inventories automatically.

## Registry

The registry is stored at:

```text
data/llm-provider-registry.json
```

It may contain:

- Provider name
- Base URL
- Local/remote classification
- Availability status
- Error details
- Model IDs
- Model count
- Last checked timestamp
- Change information

It must never contain:

```text
API keys
Tokens
Bearer credentials
Browser secrets
```

## Remote provider discovery

For each configured provider, record:

- Official documentation URL
- Base API URL
- Models endpoint
- Chat-completions endpoint
- Authentication type
- Required environment-variable name
- Available model IDs
- Context limits
- Free-tier limits
- Request and token quotas
- Terms URL
- Current availability
- Last checked time

### FreeLLMAPI

Query:

```text
<FREE_LLM_API_BASE_URL>/models
```

Selection rules:

1. Use `FREE_LLM_API_MODEL` when it names an available model.
2. If set to `auto`, select an available model.
3. Detect additional models returned by `/models`.
4. Compare them with the previous registry.
5. Report new and removed models.
6. Do not switch production routing without approval unless Automatic mode is active and the provider is already approved.

## Local provider discovery

Check these common endpoints:

```text
Ollama:        http://127.0.0.1:11434/v1/models
Ollama tags:   http://127.0.0.1:11434/api/tags
LM Studio:     http://127.0.0.1:1234/v1/models
LocalAI:       http://127.0.0.1:8080/v1/models
llama.cpp:     http://127.0.0.1:8080/v1/models
Jan:           http://127.0.0.1:1337/v1/models
vLLM:          http://127.0.0.1:8000/v1/models
```

A service is available only if it returns a valid model response. An open port alone is not sufficient evidence.

### Windows Ollama

If Ollama runs on a Windows laptop while the agent runs in Linux/OpenClaw, `127.0.0.1` refers to Linux. Configure the reachable Windows address, for example:

```bash
export OLLAMA_BASE_URL="http://192.168.1.50:11434"
```

Ollama must listen on a reachable interface, Windows Firewall must permit the port, and the OpenClaw environment must be able to route to the address.

## Automatic refresh

When enabled in Dashboard → Settings:

```text
Enable provider discovery: On
Automatic refresh: configurable
Refresh interval: minimum 5 minutes
Approval required: On
```

The dashboard calls:

```text
GET  /api/provider-discovery/status
POST /api/provider-discovery/refresh
```

Refresh behavior:

- Continue when an individual provider fails.
- Report errors per provider.
- Preserve previous model data during transient failures.
- Mark failed providers unavailable.
- Retry during the next refresh cycle.
- Never write API keys to the registry.

## Commands

From the project directory:

```bash
cd /data/.openclaw/workspace/ElFabriX-OpenClaw
```

Read-only refresh preview:

```bash
npm run refresh:llm-registry:dry
```

Save the public provider/model inventory:

```bash
npm run refresh:llm-registry
```

Machine-readable refresh report:

```bash
npm run refresh:llm-registry -- --json
```

List configured router providers:

```bash
npm run scan:free-llm -- --list-only
```

Probe configured providers:

```bash
npm run scan:free-llm -- --probe
```

Rank healthy providers:

```bash
npm run scan:free-llm -- --rank --json
```

Use the fastest healthy provider with fallback:

```bash
npm run scan:free-llm -- --fastest --chat "Hello"
```

Interactive mode:

```bash
npm run scan:free-llm:fast
```

## Routing order

Automatic routing uses:

```text
Healthy approved remote providers
        ↓
Approved newly discovered models
        ↓
Other configured remote providers
        ↓
Healthy discovered local APIs
        ↓
Ollama final fallback
```

Pending, unconfigured, failed, or cooling-down providers are excluded.

## Rate limits and errors

Distinguish these conditions:

```text
401  Authentication failure
403  Permission or plan restriction
404  Missing endpoint
429  Rate limited
500  Provider server error
502  Proxy or upstream gateway failure
503  Provider unavailable
Timeout
Network error
```

HTTP 429 responses must trigger cooldown handling. A 502 should be reported as a proxy/upstream reachability problem and must not be treated as proof that a local service exists.

## Verification

Run:

```bash
node --check scripts/scan-free-llm-api.mjs
node --check scripts/refresh-llm-registry.mjs
npm run lint
npm run build
git diff --check
npm run refresh:llm-registry:dry
```

Before deployment, verify that no secrets appear in the registry, dashboard state, logs, compiled bundles, or Git diff.

## Deployment

The current live dashboard is:

```text
https://guro.solutions
```

The application is deployed as an Express Node.js application through Hostinger. Deployment must use a clean source archive that excludes:

- `node_modules/`
- `dist/`
- `.git/`
- `.env`
- Local registry metadata
- Logs

After deployment, verify:

- Hostinger build reaches `completed`.
- The application is published and restarted.
- `Provider Discovery` appears in the left sidebar.
- `Settings → LLM Provider Discovery Agent` appears.
- Routing Provider defaults to `Automatic — best healthy provider`.
- Old Google settings migrate to Automatic.
- Refresh controls persist after reload.

## Reporting format

Every refresh report should include:

- Refresh time and mode
- Providers checked
- Available providers
- Unavailable providers
- New providers
- New models
- Removed models
- Local services detected
- Local models detected
- Health-check results
- Latency ranking
- Rate-limit/cooldown status
- Pending approvals
- Required environment-variable names
- Deployment status when applicable

## Current implementation status

Implemented and deployed:

- Persistent LLM Provider Discovery Agent session
- Provider/model registry refresh tooling
- FreeLLMAPI model discovery
- Local endpoint discovery
- Model change detection
- Automatic provider-routing default
- Discovered-provider selection options
- Migration of legacy Google settings to Automatic
- Server-side provider validation
- Dashboard Provider Discovery navigation item
- Dashboard Settings controls
- Provider discovery status and refresh endpoints
- Automatic refresh hook
- Approval-required policy
- Secret-safe registry behavior

The active OpenClaw Gateway model remains separate unless deliberately changed through OpenClaw configuration.
