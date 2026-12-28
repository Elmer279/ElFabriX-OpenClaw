#!/usr/bin/env node
/**
 * Read-only scanner and fallback chat client for OpenAI-compatible providers.
 *
 * Examples:
 *   npm run scan:free-llm -- --list-only
 *   npm run scan:free-llm -- --probe
 *   npm run scan:free-llm -- --fastest --chat "Explain TCP in one sentence"
 *   npm run scan:free-llm -- --rank --json
 *   npm run scan:free-llm -- --chat "Explain TCP in one sentence"
 *   npm run scan:free-llm -- --chat --interactive
 *
 * Environment variables are read by name only; secrets are never printed or saved.
 */

import process from 'node:process';
import readline from 'node:readline/promises';
import { stdin as input, stdout as outputStream } from 'node:process';

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith('--')));
const jsonOutput = flags.has('--json');
const listOnly = flags.has('--list-only') || flags.has('--dry-run');
const probe = flags.has('--probe');
const interactive = flags.has('--interactive');
const fastest = flags.has('--fastest') || flags.has('--rank');
const chatIndex = args.indexOf('--chat');
const chatPrompt = chatIndex >= 0 && args[chatIndex + 1] && !args[chatIndex + 1].startsWith('--')
  ? args[chatIndex + 1]
  : null;
const timeoutDefault = Number(process.env.FREE_LLM_API_TIMEOUT_MS || 15_000);
const localDiscoveryTimeout = Number(process.env.LOCAL_API_DISCOVERY_TIMEOUT_MS || 750);
const cooldowns = new Map();

function env(name) {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : null;
}

function provider(name, url, key, model, timeout = timeoutDefault, options = {}) {
  return { name, url, key, model, timeout, ...options };
}

function configuredProviders() {
  const providers = [
    provider('Free LLM API', `${(env('FREE_LLM_API_BASE_URL') || 'https://api.freellmapi.com/v1').replace(/\/+$/, '')}/chat/completions`, env('FREELLMAPI_KEY') || env('FREE_LLM_API_KEY') || env('FREELLMAPI_API_KEY'), env('FREE_LLM_API_MODEL') || 'auto', timeoutDefault, { modelDiscovery: true }),
    provider('Groq', 'https://api.groq.com/openai/v1/chat/completions', env('GROQ_API_KEY'), env('GROQ_MODEL') || 'openai/gpt-oss-20b', 10_000),
    provider('Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', env('GEMINI_API_KEY'), env('GEMINI_MODEL') || 'gemini-3.8-flash', 15_000),
    provider('Mistral', 'https://api.mistral.ai/v1/chat/completions', env('MISTRAL_API_KEY'), env('MISTRAL_MODEL') || 'mistral-small-latest', 15_000),
  ];

  const openRouterKey = env('OPENROUTER_API_KEY');
  if (openRouterKey) {
    providers.push(provider('OpenRouter (openrouter/free)', 'https://openrouter.ai/api/v1/chat/completions', openRouterKey, 'openrouter/free', 15_000));
  }

  providers.push(provider('Ollama', 'http://localhost:11434/v1/chat/completions', env('OLLAMA_API_KEY') || 'local', env('OLLAMA_MODEL') || 'mistral', 60_000, { local: true, discovered: false }));
  return providers.filter((item) => item.key);
}

async function discoverLocalProviders(providers, notes) {
  const configured = new Set(providers.map((item) => item.url));
  const candidates = [
    ['LM Studio', 'http://127.0.0.1:1234/v1/chat/completions', 'local', env('LM_STUDIO_MODEL') || 'local-model'],
    ['LocalAI', 'http://127.0.0.1:8080/v1/chat/completions', 'local', env('LOCALAI_MODEL') || 'gpt-4'],
    ['llama.cpp', 'http://127.0.0.1:8080/v1/chat/completions', 'local', env('LLAMACPP_MODEL') || 'local-model'],
    ['Jan', 'http://127.0.0.1:1337/v1/chat/completions', 'local', env('JAN_MODEL') || 'local-model'],
    ['vLLM', 'http://127.0.0.1:8000/v1/chat/completions', 'local', env('VLLM_MODEL') || 'auto'],
  ];
  const found = [];
  for (const [name, url, key, model] of candidates) {
    if (configured.has(url)) continue;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), localDiscoveryTimeout);
    try {
      const response = await fetch(url.replace('/chat/completions', '/models'), { headers: { Accept: 'application/json' }, signal: controller.signal });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        const detectedModel = parseModels(data)[0]?.id || model;
        const item = provider(name, url, key, detectedModel, 60_000, { local: true, discovered: true });
        providers.splice(Math.max(0, providers.length - 1), 0, item);
        found.push(name);
      }
    } catch { /* unavailable local port */ }
    finally { clearTimeout(timer); }
  }
  if (found.length) notes.push(`Local API discovery found: ${found.join(', ')}.`);
}

function redact(value) {
  return String(value)
    .replace(/Bearer\s+[^\s"']+/gi, 'Bearer [REDACTED]')
    .replace(/(api[_-]?key|token|authorization)[=:]\s*[^,\s}]+/gi, '$1=[REDACTED]');
}

function output(value) {
  if (!jsonOutput) console.log(redact(value));
}

function errorMessage(error) {
  if (error?.name === 'AbortError') return 'request timed out';
  return error?.message || String(error);
}

function headerValue(headers, name) {
  return headers.get(name) ?? headers.get(name.toLowerCase()) ?? null;
}

function setCooldown(item, reason, milliseconds) {
  cooldowns.set(item.name, { until: Date.now() + milliseconds, reason });
}

function cooldown(item) {
  const state = cooldowns.get(item.name);
  if (!state || state.until <= Date.now()) return null;
  return state;
}

async function request(item, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), item.timeout);
  try {
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
    if (!item.local || item.key !== 'local') headers.Authorization = `Bearer ${item.key}`;
    const response = await fetch(item.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await response.text();
    let data;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text.slice(0, 500) }; }
    return { response, data };
  } finally {
    clearTimeout(timer);
  }
}

async function discoverFreeLlmModels(providers, notes) {
  const item = providers.find((candidate) => candidate.name === 'Free LLM API' && candidate.modelDiscovery);
  if (!item || !item.key) return;
  const modelsUrl = item.url.replace(/\/chat\/completions$/, '/models');
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(item.timeout, 10_000));
    const headers = { Accept: 'application/json', Authorization: `Bearer ${item.key}` };
    const response = await fetch(modelsUrl, { headers, signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const models = parseModels(await response.json());
    const configuredModel = env('FREE_LLM_API_MODEL');
    const selected = configuredModel && configuredModel !== 'auto'
      ? models.find((model) => model.id === configuredModel)
      : models[0];
    if (selected) {
      item.model = selected.id;
      item.discovered = true;
      notes.push(`Free LLM API discovery found ${models.length} model(s); selected ${selected.id}.`);
      for (const model of models.slice(1, 20)) {
        providers.splice(providers.indexOf(item) + 1, 0, provider(`Free LLM API (${model.id})`, item.url, item.key, model.id, item.timeout, { modelDiscovery: false }));
      }
    } else {
      notes.push('Free LLM API model discovery returned no usable models.');
    }
  } catch (error) {
    notes.push(`Free LLM API model discovery failed: ${errorMessage(error)}.`);
  }
}

async function discoverOpenRouter(providers, notes) {
  const item = providers.find((candidate) => candidate.name.startsWith('OpenRouter'));
  if (!item) return;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const response = await fetch('https://openrouter.ai/api/v1/models', {
      headers: { Accept: 'application/json', Authorization: `Bearer ${item.key}` }, signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const freeText = (data.data || [])
      .filter((model) => model.id?.endsWith(':free') && (model.architecture?.output_modalities || ['text']).includes('text'))
      .sort((a, b) => Number(b.created || 0) - Number(a.created || 0))
      .slice(0, 3);
    for (const model of freeText.reverse()) {
      providers.splice(providers.indexOf(item) + 1, 0, provider(`OpenRouter (${model.id})`, item.url, item.key, model.id, item.timeout));
    }
    notes.push(`OpenRouter discovery found ${freeText.length} current free text model(s).`);
  } catch (error) {
    notes.push(`OpenRouter model refresh failed: ${errorMessage(error)}.`);
  }
}

function parseModels(data) {
  const models = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
  return models.map((model) => ({ id: model.id, ownedBy: model.owned_by ?? model.ownedBy ?? null })).filter((model) => model.id);
}

async function scanProvider(item, notes) {
  const state = cooldown(item);
  if (state) return { name: item.name, skipped: true, reason: state.reason, until: new Date(state.until).toISOString() };
  const body = { model: item.model, messages: [{ role: 'user', content: 'Reply with exactly: OK' }], max_tokens: 4, temperature: 0 };
  try {
    const { response, data } = await request(item, body);
    const remainingTokens = Number(headerValue(response.headers, 'x-ratelimit-remaining-tokens'));
    const remainingRequests = Number(headerValue(response.headers, 'x-ratelimit-remaining-requests'));
    if (response.status === 429) setCooldown(item, 'rate limited', 5 * 60_000);
    if (Number.isFinite(remainingTokens) && remainingTokens < 1500) setCooldown(item, 'low token quota', 60_000);
    if (Number.isFinite(remainingRequests) && remainingRequests < 5) setCooldown(item, 'low request quota', 12 * 60 * 60_000);
    const answer = data?.choices?.[0]?.message?.content;
    return {
      name: item.name, model: item.model, ok: response.ok, httpStatus: response.status,
      answer: response.ok ? answer || null : undefined,
      error: response.ok ? undefined : data?.error || data,
      rateLimitRemainingTokens: Number.isFinite(remainingTokens) ? remainingTokens : undefined,
      rateLimitRemainingRequests: Number.isFinite(remainingRequests) ? remainingRequests : undefined,
    };
  } catch (error) {
    return { name: item.name, model: item.model, ok: false, error: errorMessage(error) };
  }
}

async function rankProviders(providers) {
  const ranked = [];
  for (const item of providers) {
    if (cooldown(item)) continue;
    const started = performance.now();
    const check = await scanProvider(item, []);
    const seconds = (performance.now() - started) / 1000;
    if (check.ok && check.answer) ranked.push({ provider: item, seconds });
  }
  return ranked.sort((a, b) => a.seconds - b.seconds);
}

async function chatWithFallback(providers, prompt) {
  const results = [];
  // Remote providers are attempted first; Ollama is always the final local fallback.
  const ordered = [...providers.filter((item) => !item.local), ...providers.filter((item) => item.local)];
  for (const item of ordered) {
    const state = cooldown(item);
    if (state) continue;
    try {
      const { response, data } = await request(item, {
        model: item.model === 'auto' ? undefined : item.model,
        messages: [{ role: 'user', content: prompt }],
      });
      const answer = data?.choices?.[0]?.message?.content;
      if (!response.ok || !answer) {
        if (response.status === 429) setCooldown(item, 'rate limited', 5 * 60_000);
        results.push({ name: item.name, ok: false, httpStatus: response.status, error: data?.error || 'empty answer' });
        continue;
      }
      return {
        ok: true,
        provider: item.name,
        model: item.model,
        localFallback: Boolean(item.local),
        answer,
        attempts: results,
      };
    } catch (error) {
      results.push({ name: item.name, ok: false, error: errorMessage(error) });
    }
  }
  return {
    ok: false,
    error: 'No remote or local API service is available right now.',
    attempts: results,
  };
}

async function main() {
  let providers = configuredProviders();
  const notes = [];
  if (!listOnly) {
    await discoverFreeLlmModels(providers, notes);
    await discoverOpenRouter(providers, notes);
    await discoverLocalProviders(providers, notes);
  }
  const report = { providers: providers.map(({ name, model, url, key, timeout, local, discovered }) => ({ name, model, url, configured: Boolean(key), timeout, local: Boolean(local), discovered: Boolean(discovered) })), checks: [], notes };

  if (!providers.length) notes.push('No providers are configured. Set an API key or install a local OpenAI-compatible API such as Ollama.');

  if (fastest && !listOnly) {
    const ranked = await rankProviders(providers);
    providers = ranked.map((entry) => entry.provider);
    report.ranking = ranked.map((entry) => ({ provider: entry.provider.name, model: entry.provider.model, seconds: Number(entry.seconds.toFixed(3)) }));
    if (!ranked.length) notes.push('No provider passed the fast health check.');
  }

  if (probe && !listOnly) {
    for (const item of providers) report.checks.push(await scanProvider(item, notes));
  } else if (chatPrompt || interactive) {
    if (chatPrompt) report.chat = await chatWithFallback(providers, chatPrompt);
    if (interactive && !jsonOutput) {
      const rl = readline.createInterface({ input, output: outputStream });
      try {
        while (true) {
          const question = (await rl.question('\\nYour question (press Enter to quit): ')).trim();
          if (!question) break;
          const answer = await chatWithFallback(providers, question);
          if (answer.ok) { output(`\\n[${answer.provider}]`); output(answer.answer); }
          else output(answer.error);
        }
      } finally { rl.close(); }
    }
  } else {
    notes.push(listOnly ? 'Network probes disabled by --list-only/--dry-run.' : 'Use --probe to test providers, --fastest to rank working providers by latency, or --chat "..." for fallback chat.');
  }

  report.ok = report.checks.length ? report.checks.some((check) => check.ok) : Boolean(report.chat?.ok || providers.length);
  if (jsonOutput) console.log(JSON.stringify(report, null, 2));
  else {
    output(`Configured providers: ${providers.length}`);
    for (const item of report.providers) output(`- ${item.name}: ${item.configured ? 'configured' : 'not configured'} (${item.model})`);
    if (report.ranking?.length) {
      output('Latency ranking:');
      for (const item of report.ranking) output(`- ${item.provider} (${item.model}): ${item.seconds}s`);
    }
    for (const check of report.checks) output(`- ${check.ok ? 'PASS' : check.skipped ? 'SKIP' : 'FAIL'} ${check.name}${check.httpStatus ? ` (${check.httpStatus})` : ''}${check.error ? `: ${JSON.stringify(check.error)}` : ''}`);
    if (report.chat?.ok) { output(`\n[${report.chat.provider}]`); output(report.chat.answer); }
    else if (report.chat) output(`\n${report.chat.error}`);
    for (const note of notes) output(`Note: ${note}`);
  }
  process.exitCode = report.ok ? 0 : 1;
}

main().catch((error) => { console.error(`Scanner error: ${redact(errorMessage(error))}`); process.exitCode = 1; });
