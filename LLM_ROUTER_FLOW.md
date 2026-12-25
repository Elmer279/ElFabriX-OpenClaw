# ElFabriX OpenClaw LLM Router Flow

This document describes the saved provider scanner and fallback router:

```text
/data/.openclaw/workspace/ElFabriX-OpenClaw/scripts/scan-free-llm-api.mjs
```

It is a standalone Node.js CLI. It does not replace OpenClaw Gateway model configuration; it routes requests made through this project.

## End-to-end flow

```mermaid
flowchart TD
    A[Start CLI] --> B[Read command flags and environment variables]
    B --> C[Build configured remote providers]
    C --> C1[Free LLM API]
    C --> C2[Groq]
    C --> C3[Gemini]
    C --> C4[Mistral]
    C --> C5[OpenRouter if key exists]
    C --> D[Always add Ollama as local candidate]
    D --> E{List-only / dry-run?}
    E -- Yes --> Z[Print configuration only; no network probes]
    E -- No --> F[Read FreeLLMAPI /models and add new models]
    F --> G[Refresh OpenRouter free text models]
    G --> H0[Probe common local /v1/models endpoints]
    H0 --> G1[LM Studio :1234]
    H0 --> G2[LocalAI or llama.cpp :8080]
    H0 --> G3[Jan :1337]
    H0 --> G4[vLLM :8000]
    G4 --> H{Requested operation}
    H -- --probe --> I[Send tiny health request: Reply with exactly OK]
    H -- --rank / --fastest --> J[Health-check each provider and measure latency]
    H -- --chat --> K[Send user prompt]
    H -- --interactive --> L[Read questions in a loop]
    J --> M[Sort successful providers fastest to slowest]
    M --> K
    K --> N[Try remote providers in order]
    N --> O{Valid answer?}
    O -- Yes --> P[Return answer and provider name]
    O -- No / error --> Q[Detect 429 and quota headers]
    Q --> R[Set in-memory cooldown if rate-limited or quota is low]
    R --> S{More remote providers?}
    S -- Yes --> N
    S -- No --> T[Try discovered local APIs]
    T --> U[Try Ollama last]
    U --> V{Valid local answer?}
    V -- Yes --> W[Return answer marked localFallback=true]
    V -- No --> X[Return no remote or local service available]
```

## Provider order

Normal chat routing uses this policy:

1. Configured remote providers:
   - Free LLM API and automatically discovered FreeLLMAPI models
   - Groq
   - Gemini
   - Mistral
   - OpenRouter and discovered free models
2. Discovered local OpenAI-compatible services:
   - LM Studio
   - LocalAI
   - llama.cpp
   - Jan
   - vLLM
3. Ollama at the end of the local fallback chain

The code explicitly places non-local providers before local providers in `chatWithFallback()`.

## Modes

### Configuration-only mode

```bash
npm run scan:free-llm -- --list-only
```

Reads environment variables and prints configured providers. It does not probe providers or local ports.

### Automatic FreeLLMAPI model discovery

When `FREE_LLM_API_KEY` is configured and network probing is enabled, the router requests:

```text
<FREE_LLM_API_BASE_URL>/models
```

It selects `FREE_LLM_API_MODEL` when that model exists. If the model is `auto` or unset, it selects the first model returned by FreeLLMAPI and adds additional returned models to the routing pool. Newly added models can therefore be detected without editing the script.

The `--list-only` mode intentionally skips this network discovery.

### Provider health scan

```bash
npm run scan:free-llm -- --probe
```

Sends a minimal `Reply with exactly: OK` request to each configured provider. This consumes a small amount of quota.

### Fastest-provider mode

```bash
npm run scan:free-llm -- --fastest --chat "Hello"
```

Each provider is health-checked, response time is measured, and successful providers are sorted by latency before the prompt is routed.

Equivalent ranking-only command:

```bash
npm run scan:free-llm -- --rank --json
```

### Interactive mode

```bash
npm run scan:free-llm:fast
```

This runs fastest-provider selection and then repeatedly accepts questions until Enter is pressed on an empty line.

## Environment variables

Remote providers:

```bash
FREE_LLM_API_KEY
FREE_LLM_API_BASE_URL
FREE_LLM_API_MODEL   # specific model ID, or auto to select automatically

GROQ_API_KEY
GROQ_MODEL

GEMINI_API_KEY
GEMINI_MODEL

MISTRAL_API_KEY
MISTRAL_MODEL

OPENROUTER_API_KEY
```

Local model selection:

```bash
OLLAMA_MODEL
LM_STUDIO_MODEL
LOCALAI_MODEL
LLAMACPP_MODEL
JAN_MODEL
VLLM_MODEL
```

Timeouts:

```bash
FREE_LLM_API_TIMEOUT_MS
LOCAL_API_DISCOVERY_TIMEOUT_MS
```

## Rate-limit and quota handling

The router reads:

- HTTP status `429`
- `x-ratelimit-remaining-tokens`
- `x-ratelimit-remaining-requests`

Current cooldown policy:

- HTTP 429: five minutes
- Fewer than 1,500 remaining tokens: one minute
- Fewer than 5 remaining requests: twelve hours

Cooldowns are in memory only and reset when the process exits.

## Request format

All providers are expected to support an OpenAI-compatible chat endpoint:

```http
POST /v1/chat/completions
Content-Type: application/json
Authorization: Bearer <key>
```

Request body:

```json
{
  "model": "model-name",
  "messages": [
    { "role": "user", "content": "Your question" }
  ]
}
```

Local providers do not receive an Authorization header when their key is the internal `local` marker.

## Security behavior

- API keys come from environment variables.
- Keys are not written to project files.
- Output redacts bearer tokens and common key/token fields.
- Scanning is read-only from the project’s perspective.
- Health checks do make provider API requests and may consume small quotas.

## Future provider discovery agent

The saved, inactive design for discovering additional free API providers is documented here:

```text
FREE_LLM_DISCOVERY_PLAN.md
```

It creates pending provider records and waits for owner approval and a securely supplied token before integration. It does not collect credentials or activate unknown providers automatically.

## Important deployment detail

`localhost` refers to the machine running the Node.js router. If Ollama runs on another machine, the router needs a reachable base URL. The current script uses localhost for Ollama; remote-machine support should be added through an explicit `OLLAMA_BASE_URL` setting before deployment across machines.
