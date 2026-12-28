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

function configuredRemoteProviders() {
  const items = [
    ['Free LLM API', env('FREE_LLM_API_BASE_URL') || 'https://api.freellmapi.com/v1', env('FREELLMAPI_KEY') || env('FREE_LLM_API_KEY') || env('FREELLMAPI_API_KEY')],
    ['Groq', 'https://api.groq.com/openai/v1', env('GROQ_API_KEY')],
    ['Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai', env('GEMINI_API_KEY')],
    ['Mistral', 'https://api.mistral.ai/v1', env('MISTRAL_API_KEY')],
    ['OpenRouter', 'https://openrouter.ai/api/v1', env('OPENROUTER_API_KEY')],
  ];
  return items.filter(([, , key]) => key).map(([name, baseUrl]) => ({ name, baseUrl, local: false, status: 'configured' }));
}

function localCandidates() {
  return [
    ['Ollama', 'http://127.0.0.1:11434', 'local'],
    ['LM Studio', 'http://127.0.0.1:1234', 'local'],
    ['LocalAI/llama.cpp', 'http://127.0.0.1:8080', 'local'],
    ['Jan', 'http://127.0.0.1:1337', 'local'],
    ['vLLM', 'http://127.0.0.1:8000', 'local'],
  ].map(([name, baseUrl, local]) => ({ name, baseUrl, local, status: 'candidate' }));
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
    const result = await fetchJson(endpoint(candidate.baseUrl, '/models'), candidate.local ? null : env(`${candidate.name.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_API_KEY`));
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
