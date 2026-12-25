# Free LLM API Discovery Agent — Saved Design

**Status:** Planned and saved; inactive until explicitly enabled.

This document defines a future agent that searches for free or free-tier LLM APIs and prepares approved providers for the existing router.

## Purpose

The discovery agent will find providers that offer an API, collect public technical details, verify documentation, and create pending provider records. It will not automatically harvest credentials or activate unknown providers.

## Planned flow

```text
Scheduled/manual discovery
        ↓
Search public web sources and provider directories
        ↓
Collect candidate provider pages
        ↓
Verify official documentation and API ownership
        ↓
Extract endpoint, models, authentication, and free-tier limits
        ↓
Check OpenAI-compatible API behavior where appropriate
        ↓
Write a pending provider record
        ↓
Owner reviews and approves
        ↓
Owner supplies token through a secure environment/secret store
        ↓
Router discovers models and performs a small health check
        ↓
Approved provider enters fallback and latency ranking
```

## Approval policy

New providers are saved as `pending-approval` by default. The discovery agent must not automatically:

- Create accounts
- Accept terms of service
- Enter payment information
- Request or expose private API tokens
- Scrape secrets from websites, browser storage, or local files
- Send requests to unknown endpoints without approval
- Add unverified providers to the active fallback chain

A provider becomes active only after:

1. Official documentation is identified.
2. Free-tier conditions are recorded.
3. The owner approves the provider.
4. The owner supplies the token securely.
5. A health check succeeds.

## Provider registry

The future registry should be stored separately from secrets, for example:

```text
provider-registry.json       # public metadata and status only
provider-approval-queue.json # pending candidates
```

Example record:

```json
{
  "id": "example-provider",
  "name": "Example Provider",
  "sourceUrl": "https://example.com/docs",
  "baseUrl": "https://api.example.com/v1",
  "modelsPath": "/models",
  "chatPath": "/chat/completions",
  "auth": {
    "type": "bearer",
    "keyEnvironmentVariable": "EXAMPLE_PROVIDER_API_KEY"
  },
  "modelEnvironmentVariable": "EXAMPLE_PROVIDER_MODEL",
  "freeTier": {
    "available": true,
    "requiresSignup": true,
    "requiresPaymentCard": false,
    "limits": "Record the provider's published limits here",
    "termsUrl": "https://example.com/terms"
  },
  "compatibility": {
    "openAiChatCompletions": "unknown",
    "modelsEndpoint": "unknown"
  },
  "status": "pending-approval",
  "lastCheckedAt": null
}
```

## Token handling

The discovery agent records the **name of the required environment variable**, never the token value.

Example:

```bash
export EXAMPLE_PROVIDER_API_KEY="provided-securely-by-owner"
export EXAMPLE_PROVIDER_MODEL="model-name"
```

The existing router can then use the provider after an explicit integration step. Tokens must be entered through the environment or an approved secrets manager, not placed in this registry or committed files.

## Integration with the existing router

The current router is:

```text
scripts/scan-free-llm-api.mjs
```

The future integration point is:

```text
Discovery agent
    ↓
Approved provider registry
    ↓
Configured environment variables
    ↓
Existing provider scanner/router
    ↓
Model discovery, health checks, quota checks, fallback routing
```

A future provider is expected to expose an OpenAI-compatible interface, or have an adapter explicitly marked in its registry record:

```http
GET  /v1/models
POST /v1/chat/completions
Authorization: Bearer <token>
```

## Provider scoring

Once approved and configured, providers can be ranked using:

- Availability
- Successful model discovery
- Health-check success
- Latency
- Remaining token quota
- Remaining request quota
- Free-tier reliability
- Whether a payment card is required
- Documentation quality

The score must not override quota or safety exclusions.

## Suggested future components

```text
free-llm-discovery-agent/
├── sources/
├── discovery/
├── verification/
├── provider-registry.json
├── provider-approval-queue.json
├── reports/
└── tests/
```

## Implemented refresh foundation

The first safe implementation is now available:

```text
scripts/refresh-llm-registry.mjs
data/llm-provider-registry.json
```

Run a read-only refresh preview:

```bash
npm run refresh:llm-registry:dry
```

Run a refresh and save public provider/model inventory:

```bash
npm run refresh:llm-registry
```

The command checks configured remote providers and common local OpenAI-compatible `/models` endpoints. It records model IDs, availability, and timestamps, and reports newly detected providers/models compared with the previous registry. It does not store API keys.

Remote web-search discovery is deliberately not enabled yet. New remote providers remain outside the active router until they are verified and approved.

## Current state

This plan and its safe refresh foundation are saved for future use. No web scraper, scheduler, account automation, token collector, or automatic provider activation has been created or enabled.
