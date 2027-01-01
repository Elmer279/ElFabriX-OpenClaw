#!/usr/bin/env node
/**
 * Read-only provider/model inventory refresh.
 *
 * It records public metadata and model IDs only. It never stores API keys.
 * New remote providers are not created by this command; approved/configured
 * providers are refreshed and local OpenAI-compatible APIs are inspected.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const registryDir = path.join(root, 'data');
const registryPath = path.join(registryDir, 'llm-provider-registry.json');
const timeoutMs = Number(process.env.REGISTRY_REFRESH_TIMEOUT_MS || 1_500);
const args = new Set(process.argv.slice(2));
const json = args.has('--json');
const dryRun = args.has('--dry-run');

function env(name) { return process.env[name]?.trim() || null; }
function endpoint(base, suffix) { return `${base.replace(/\/+$/, '')}${suffix}`; }
function redact(value) { return String(value).replace(/Bearer\s+[^\s"']+/gi, 'Bearer [REDACTED]'); }
function log(value) { if (!json) console.log(redact(value)); }

function firstEnv(...names) {
  for (const name of names) {
    const val = env(name);
    if (val && !val.startsWith('PENDING_KEY')) return val;
  }
  return null;
}

function configuredRemoteProviders() {
  const items = [
    {
      name: 'Free LLM API',
      baseUrl: env('FREE_LLM_API_BASE_URL') || 'https://api.freellmapi.com/v1',
      apiKey: firstEnv('FREELLMAPI_KEY', 'FREE_LLM_API_KEY', 'FREELLMAPI_API_KEY'),
      authScheme: 'bearer',
    },
    {
      name: 'Groq',
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: firstEnv('GROQ_API_KEY', 'GROQ_API_KEY1'),
      authScheme: 'bearer',
    },
    {
      name: 'Gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      apiKey: firstEnv('GEMINI_API_KEY', 'GEMINI_API_KEY1', 'GEMINI_API_KEY2', 'GEMINI_API_KEY3'),
      authScheme: 'bearer',
    },
    {
      name: 'Cohere',
      baseUrl: 'https://api.cohere.com/v1',
      apiKey: firstEnv('COHERE_API_KEY', 'COHERE_API_KEY1'),
      authScheme: 'bearer',
    },
    {
      name: 'NVIDIA NIM',
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      apiKey: firstEnv('NVIDIA_NIM_API_KEY', 'NVDIA_NIM_API_KEY', 'NVIDIA_API_KEY'),
      authScheme: 'bearer',
    },
    {
      name: 'Mistral',
      baseUrl: 'https://api.mistral.ai/v1',
      apiKey: firstEnv('MISTRAL_API_KEY', 'MISTRAL_API_KEY1'),
      authScheme: 'bearer',
    },
    {
      name: 'OpenRouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: firstEnv('OPENROUTER_API_KEY', 'OPENROUTER_API_KEY1'),
      authScheme: 'bearer',
    },
  ];
  return items
    .filter((item) => item.apiKey)
    .map((item) => ({
      name: item.name,
      baseUrl: item.baseUrl,
      apiKey: item.apiKey,
      local: false,
      status: 'configured',
    }));
}

function localCandidates() {
  return [
    ['Ollama', 'http://127.0.0.1:11434', true],
    ['LM Studio', 'http://127.0.0.1:1234', true],
    ['LocalAI/llama.cpp', 'http://127.0.0.1:8080', true],
    ['Jan', 'http://127.0.0.1:1337', true],
    ['vLLM', 'http://127.0.0.1:8000', true],
  ].map(([name, baseUrl, local]) => ({ name, baseUrl, apiKey: null, local, status: 'candidate' }));
}

async function fetchJson(url, key = null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = { Accept: 'application/json' };
    if (key) headers.Authorization = `Bearer ${key}`;
    const response = await fetch(url, { headers, signal: controller.signal });
    const text = await response.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = null; }
    return { ok: response.ok, status: response.status, body, error: response.ok ? null : `HTTP ${response.status}` };
  } catch (error) {
    return { ok: false, status: null, body: null, error: error.name === 'AbortError' ? `timeout after ${timeoutMs}ms` : error.message };
  } finally { clearTimeout(timer); }
}

function modelIds(body) {
  const values = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : Array.isArray(body?.models) ? body.models : [];
  return values.map((model) => typeof model === 'string' ? model : model.id || model.name).filter(Boolean);
}

function loadRegistry() {
  try { return JSON.parse(fs.readFileSync(registryPath, 'utf8')); }
  catch { return { version: 1, updatedAt: null, providers: [] }; }
}

function diff(previous, current) {
  const oldByName = new Map(previous.providers.map((item) => [item.name, item]));
  return current.map((item) => {
    const old = oldByName.get(item.name);
    const oldModels = new Set(old?.models || []);
    const newModels = (item.models || []).filter((model) => !oldModels.has(model));
    return { name: item.name, newProvider: !old, newModels, status: item.status };
  }).filter((item) => item.newProvider || item.newModels.length || item.status === 'available');
}

async function main() {
  const previous = loadRegistry();
  const candidates = [...configuredRemoteProviders(), ...localCandidates()];
  const current = [];
  for (const candidate of candidates) {
    const probeUrl = candidate.name === 'Ollama'
      ? endpoint(candidate.baseUrl, '/api/tags')
      : endpoint(candidate.baseUrl, '/models');
    const result = await fetchJson(probeUrl, candidate.local ? null : candidate.apiKey);
    const models = result.ok ? modelIds(result.body) : [];
    current.push({
      name: candidate.name,
      baseUrl: candidate.baseUrl,
      local: candidate.local,
      status: result.ok ? 'available' : candidate.status,
      error: result.ok ? null : result.error,
      models,
      modelCount: models.length,
      lastCheckedAt: new Date().toISOString(),
    });
  }
  const changes = diff(previous, current);
  const next = { version: 1, updatedAt: new Date().toISOString(), providers: current };
  if (!dryRun) {
    fs.mkdirSync(registryDir, { recursive: true });
    fs.writeFileSync(registryPath, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  }
  const report = { ok: true, dryRun, registryPath, changes, providers: current.map(({ name, baseUrl, local, status, error, modelCount, models }) => ({ name, baseUrl, local, status, error, modelCount, models })) };
  if (json) console.log(JSON.stringify(report, null, 2));
  else {
    log(`Registry refresh ${dryRun ? '(dry run)' : 'complete'}`);
    for (const item of report.providers) log(`- ${item.name}: ${item.status}, ${item.modelCount} model(s)${item.error ? ` — ${item.error}` : ''}`);
    for (const change of changes) log(`Change: ${change.name}${change.newProvider ? ' (new provider)' : ''}${change.newModels.length ? `; new models: ${change.newModels.join(', ')}` : ''}`);
  }
}

main().catch((error) => { console.error(`Registry refresh failed: ${error.message}`); process.exitCode = 1; });
