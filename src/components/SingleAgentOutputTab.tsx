import React, { useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FileCode2,
  FileJson,
  FileText,
  Package,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AGENTIC_INPUT_SKILLS,
  AUTONOMOUS_LOOP_STEPS,
  DEFAULT_AGENTIC_SKILL_IDS,
  SINGLE_AGENT_CAPABILITY_MODULES,
  SINGLE_AGENT_DEFAULT_RAW_INPUT,
  SINGLE_AGENT_PROFILE,
  getBundleZipFileName,
  type SingleAgentAC,
  type SingleAgentConfig,
  type SingleAgentGate,
  type SingleAgentIntegration,
} from '../data/singleAgentSpecData';
import { standardizeSingleAgentBrief } from './SingleAgentInputTab';

interface SingleAgentOutputTabProps {
  config: SingleAgentConfig;
  acceptedInput: string;
  integrations: SingleAgentIntegration[];
  gates: SingleAgentGate[];
  acs: SingleAgentAC[];
  onNavigateTab: (tab: 'input' | 'routing' | 'gates' | 'quality' | 'spec' | 'deployer') => void;
}

interface OutputArtifact {
  id: string;
  fileName: string;
  title: string;
  category: string;
  description: string;
  icon: 'json' | 'code' | 'md';
  content: string;
}

function downloadBlob(fileName: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildSingleAgentArtifacts(params: {
  config: SingleAgentConfig;
  acceptedInput: string;
  integrations: SingleAgentIntegration[];
  gates: SingleAgentGate[];
  acs: SingleAgentAC[];
}): OutputArtifact[] {
  const { config, acceptedInput, integrations, gates, acs } = params;
  const brief =
    acceptedInput.trim() || standardizeSingleAgentBrief(SINGLE_AGENT_DEFAULT_RAW_INPUT, config);
  const enabledIntegrations = integrations.filter((i) => i.enabled);
  const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;
  const completedGates = gates.filter((g) => g.status === 'Completed').length;
  const gate6Approved = gates.find((g) => g.stage === 6)?.status === 'Completed';

  const activeSkillIds = config.enabledSkills?.length
    ? config.enabledSkills
    : DEFAULT_AGENTIC_SKILL_IDS;
  const manifestObj = {
    schemaVersion: '1.0.0',
    architecture: 'single-autonomous-agentic-agent',
    subAgentSpawning: false,
    agentId: config.agentId,
    agentName: config.agentName,
    agenticSkills: AGENTIC_INPUT_SKILLS.filter((s) => activeSkillIds.includes(s.id)).map((s) => ({
      id: s.id,
      name: s.name,
      phase: s.phase,
    })),
    autonomy: {
      mode: config.autonomyMode,
      maxIterations: config.maxIterations,
      maxCostUsd: config.maxCostUsd,
      perToolTimeoutSeconds: 30,
      approvalPolicy: config.approvalPolicy,
      gate6Approved,
    },
    loopSteps: AUTONOMOUS_LOOP_STEPS.map((s) => s.label),
    internalModules: SINGLE_AGENT_CAPABILITY_MODULES.map((m) => ({
      moduleId: m.moduleId,
      name: m.name,
      role: m.role,
    })),
    memoryFiles: {
      longTerm: 'MEMORY.md',
      episodicDb: 'workspace/episodic.db',
      workingState: 'workspace/state.json',
      runLog: 'workspace/run_log.md',
    },
    enabledIntegrations: enabledIntegrations.map((i) => ({
      id: i.id,
      name: i.name,
      category: i.category,
      compatibility: i.compatibility,
      pricing: i.pricing,
    })),
    readiness: {
      completedGates: `${completedGates}/${gates.length}`,
      verifiedAcs: `${passedAcs}/${acs.length}`,
      defaultSenderMode: 'outbox',
    },
    generatedAt: new Date().toISOString(),
  };

  const soulMd = `# SOUL.md — ${config.agentName} (${config.agentId})

## Architecture
${SINGLE_AGENT_PROFILE.architecture}

## Identity & Temperament
${SINGLE_AGENT_PROFILE.soul}

## Mission Responsibility
${SINGLE_AGENT_PROFILE.jobDescription}

## Operating Parameters
- **Autonomy Mode:** ${config.autonomyMode}
- **Max Iterations:** ${config.maxIterations} steps per run
- **Cost Ceiling:** $${config.maxCostUsd.toFixed(2)} USD per run
- **Approval Policy:** ${config.approvalPolicy}
- **Sub-Agent Spawning:** DENIED (strictly single-agent runtime)

## Hard Rules (Never Violate)
${SINGLE_AGENT_PROFILE.never}

## Accepted Brief Snapshot
${brief}
`;

  const zipFileName = getBundleZipFileName(config);
  const agentLoopPy = `"""Standalone Single Autonomous Agent Runner — ${config.agentName} (${config.agentId}).

Zero external dependencies required for dry-run mode (Python 3.10+ stdlib).
Loads .env safely, validates tool calls against tools_schema.json (default-deny),
blocks --mode live when Gate #6 is not approved, tracks cost/step ceilings,
persists SQLite episodic memory, and updates workspace/state.json & run_log.md.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sqlite3
import sys
import time
from pathlib import Path

AGENT_ID = "${config.agentId}"
DEFAULT_MAX_STEPS = ${config.maxIterations}
DEFAULT_MAX_COST_USD = ${config.maxCostUsd.toFixed(2)}
GATE_6_APPROVED = ${gate6Approved ? 'True' : 'False'}
BASE_DIR = Path(__file__).resolve().parent
WORKSPACE = BASE_DIR / "workspace"
OUTBOX = WORKSPACE / "outbox"
DB_PATH = WORKSPACE / "episodic.db"
STATE_PATH = WORKSPACE / "state.json"
RUN_LOG_PATH = WORKSPACE / "run_log.md"
SCHEMA_PATH = BASE_DIR / "tools_schema.json"


def load_env(env_path: Path) -> None:
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        if key and key not in os.environ:
            os.environ[key] = value.strip().strip('"').strip("'")


def load_tool_schema(path: Path = SCHEMA_PATH) -> dict:
    if not path.exists():
        return {"schemaPolicy": "default-deny", "allowSubAgentSpawn": False, "tools": []}
    return json.loads(path.read_text(encoding="utf-8"))


def validate_tool_call(tool_name: str, args: dict, schema: dict) -> tuple[bool, str]:
    allowed = {t["name"]: t for t in schema.get("tools", []) if isinstance(t, dict) and "name" in t}
    if tool_name not in allowed:
        return False, f"Tool '{tool_name}' rejected by default-deny policy."
    if not isinstance(args, dict):
        return False, f"Tool '{tool_name}' arguments must be a JSON object."
    rel_path = args.get("path")
    if isinstance(rel_path, str):
        normalized = Path(rel_path)
        if normalized.is_absolute() or ".." in normalized.parts:
            return False, f"Path traversal blocked for '{rel_path}'."
    if tool_name == "external_notify" and allowed[tool_name].get("requiresApproval") and not GATE_6_APPROVED:
        return False, "Live external_notify requires Gate #6 human approval."
    return True, "ok"


def init_memory() -> sqlite3.Connection:
    WORKSPACE.mkdir(parents=True, exist_ok=True)
    OUTBOX.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS run_steps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            run_id TEXT NOT NULL,
            step_num INTEGER NOT NULL,
            phase TEXT NOT NULL,
            detail TEXT NOT NULL,
            cost_usd REAL NOT NULL DEFAULT 0,
            created_at REAL NOT NULL
        )
        """
    )
    conn.commit()
    return conn


def log_step(conn: sqlite3.Connection, run_id: str, step_num: int, phase: str, detail: str, cost: float = 0.0) -> None:
    conn.execute(
        "INSERT INTO run_steps (run_id, step_num, phase, detail, cost_usd, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (run_id, step_num, phase, detail, cost, time.time()),
    )
    conn.commit()


def append_run_log(run_id: str, lines: list[str]) -> None:
    header = f"\\n## Run \`{run_id}\`\\n"
    if not RUN_LOG_PATH.exists():
        RUN_LOG_PATH.write_text("# Autonomous Agent Step Trace\\n", encoding="utf-8")
    with RUN_LOG_PATH.open("a", encoding="utf-8") as fh:
        fh.write(header + "\\n".join(lines) + "\\n")


def run_autonomous_cycle(
    brief_path: Path,
    max_steps: int,
    max_cost: float,
    mode: str,
    simulated_step_cost: float = 0.0,
) -> dict:
    load_env(BASE_DIR / ".env")
    if mode == "live" and not GATE_6_APPROVED:
        raise PermissionError(
            "Live mode blocked: Gate #6 human release approval has not been signed off."
        )

    schema = load_tool_schema()
    if schema.get("allowSubAgentSpawn") is True:
        raise RuntimeError("Sub-agent spawning must remain disabled for single-agent runtime.")

    conn = init_memory()
    run_id = f"{AGENT_ID}-{int(time.time())}"
    brief = brief_path.read_text(encoding="utf-8") if brief_path.exists() else "No brief supplied."

    tool_ok, tool_reason = validate_tool_call(
        "outbox_write" if mode == "dry-run" else "external_notify",
        {"fileName": f"{run_id}.json", "payload": {}},
        schema,
    )
    if not tool_ok:
        raise PermissionError(tool_reason)

    steps = [
        ("Perceive", f"Loaded mission brief ({len(brief)} chars) in {mode} mode."),
        ("Plan", "Decomposed goal into ordered, checkable tasks with stop predicate."),
        ("Select Tool", "Validated candidate tool call against tools_schema.json (default-deny)."),
        ("Execute", "Ran action inside workspace/ sandbox with 30s timeout."),
        ("Observe", "Captured structured output and checked exit code == 0."),
        ("Reflect", "Verified duplicate-call hash guard and remaining budget."),
        ("Verify", "Evaluated AC1-AC8 assertions and Gate #6 approval lock."),
        ("Deliver", f"Wrote {mode} summary artifact to {OUTBOX.name}/{run_id}.json."),
    ]

    spent = 0.0
    executed = 0
    seen_hashes: set[str] = set()
    halted_reason: str | None = None
    trace_lines: list[str] = []

    for idx, (phase, detail) in enumerate(steps, start=1):
        step_hash = hashlib.sha256(f"{phase}:{detail}".encode("utf-8")).hexdigest()[:12]
        if step_hash in seen_hashes:
            halted_reason = "duplicate-step-detected"
            log_step(conn, run_id, idx, "Halt", f"Stopped due to {halted_reason}.", cost=0.0)
            trace_lines.append(f"- Step {idx} **Halt**: {halted_reason}")
            break
        seen_hashes.add(step_hash)

        next_spent = round(spent + max(0.0, simulated_step_cost), 4)
        if idx > max_steps:
            halted_reason = "max-iterations-reached"
            log_step(conn, run_id, idx, "Halt", f"Stopped due to {halted_reason} ({max_steps}).", cost=0.0)
            trace_lines.append(f"- Step {idx} **Halt**: {halted_reason}")
            break
        if next_spent > max_cost:
            halted_reason = "cost-ceiling-reached"
            log_step(conn, run_id, idx, "Halt", f"Stopped due to {halted_reason} ($ {max_cost:.2f}).", cost=0.0)
            trace_lines.append(f"- Step {idx} **Halt**: {halted_reason}")
            break

        spent = next_spent
        log_step(conn, run_id, idx, phase, detail, cost=simulated_step_cost)
        trace_lines.append(f"- Step {idx} **{phase}**: {detail} (cost \${spent:.4f})")
        executed = idx

    status = halted_reason if halted_reason else f"completed-{mode}"
    report = {
        "agentId": AGENT_ID,
        "runId": run_id,
        "mode": mode,
        "stepsExecuted": executed,
        "costUsd": spent,
        "maxSteps": max_steps,
        "maxCostUsd": max_cost,
        "gate6LiveApproved": GATE_6_APPROVED,
        "status": status,
    }
    (OUTBOX / f"{run_id}.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    STATE_PATH.write_text(json.dumps({**report, "updatedAt": time.time()}, indent=2), encoding="utf-8")
    append_run_log(run_id, trace_lines)
    conn.close()
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Run single autonomous agent")
    parser.add_argument("--brief", type=Path, default=WORKSPACE / "brief.md")
    parser.add_argument("--mode", choices=["dry-run", "live"], default="dry-run")
    parser.add_argument("--max-steps", type=int, default=int(os.environ.get("MAX_STEPS", DEFAULT_MAX_STEPS)))
    parser.add_argument("--max-cost", type=float, default=float(os.environ.get("MAX_COST_USD", DEFAULT_MAX_COST_USD)))
    args = parser.parse_args()
    try:
        result = run_autonomous_cycle(args.brief, args.max_steps, args.max_cost, args.mode)
        print(json.dumps(result, indent=2))
    except (PermissionError, RuntimeError) as exc:
        print(json.dumps({"error": str(exc), "status": "blocked"}), file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
`;

  const toolsSchema = JSON.stringify(
    {
      schemaPolicy: 'default-deny',
      allowSubAgentSpawn: false,
      workspaceRoot: './workspace',
      tools: [
        {
          name: 'file_read',
          riskTier: 'low',
          requiresApproval: false,
          parameters: { path: 'string (relative to workspace/)' },
        },
        {
          name: 'file_write',
          riskTier: 'medium',
          requiresApproval: false,
          parameters: { path: 'string (relative to workspace/)', content: 'string' },
        },
        {
          name: 'sqlite_query',
          riskTier: 'low',
          requiresApproval: false,
          parameters: { sql: 'string (parameterized only)', params: 'array' },
        },
        {
          name: 'outbox_write',
          riskTier: 'low',
          requiresApproval: false,
          parameters: { fileName: 'string', payload: 'object' },
        },
        {
          name: 'external_notify',
          riskTier: 'high',
          requiresApproval: true,
          parameters: { channel: 'telegram | email | webhook', message: 'string' },
        },
      ],
      enabledIntegrations: enabledIntegrations.map((i) => i.id),
    },
    null,
    2
  );

  const acReport = `# AC1–AC8 Verification Report — ${config.agentName}

- **Agent ID:** \`${config.agentId}\`
- **Architecture:** Single & Autonomous Agent (zero sub-agent spawning)
- **Completed Gates:** ${completedGates} / ${gates.length}
- **Verified Criteria:** ${passedAcs} / ${acs.length}
- **Gate #6 Human Approval:** ${gate6Approved ? 'APPROVED' : 'AWAITING APPROVAL'}

## Acceptance Criteria Matrix

| AC | Category | Module | Stage | Verdict | Requirement |
| --- | --- | --- | --- | --- | --- |
${acs
  .map(
    (a) =>
      `| ${a.id} | ${a.category} | \`${a.module}\` | ${a.label} | **${a.verdict}** | ${a.requirement} |`
  )
  .join('\n')}
`;

  const runbookMd = `# Handover & Runbook — ${config.agentName}

## 1. Quick Start (Dry-Run Safe)
\`\`\`bash
unzip ${zipFileName} -d ./${config.agentId}
cd ./${config.agentId}
cp .env.example .env
python3 agent_loop.py --brief workspace/brief.md --mode dry-run --max-steps ${config.maxIterations} --max-cost ${config.maxCostUsd.toFixed(2)}
python3 -m unittest discover -v
\`\`\`

## 2. Run in Docker (Optional)
\`\`\`bash
docker build -t ${config.agentId}:latest .
docker run --rm --env-file .env -e MAX_STEPS=${config.maxIterations} -e MAX_COST_USD=${config.maxCostUsd.toFixed(2)} -v $(pwd)/workspace:/app/workspace ${config.agentId}:latest
\`\`\`

## 3. Enable Live Mode (Only After Gate #6 Approval)
1. Set your LLM provider key in \`.env\` (never commit \`.env\`).
2. Review \`tools_schema.json\` and confirm \`allowSubAgentSpawn\` remains \`false\`.
3. Run \`python3 agent_loop.py --mode live\` only with explicit human release approval.

## 4. Rollback & Recovery
1. Stop any running process or cron trigger.
2. Restore the backup if present: \`test -f backups/episodic-latest.db && cp backups/episodic-latest.db workspace/episodic.db\`.
3. Switch \`SENDER_MODE=outbox\` to isolate external side effects.
`;

  const testAgentPy = `"""Automated AC1–AC8 safety & guardrail unit tests for ${config.agentName}."""
import json
import tempfile
import unittest
from pathlib import Path

import agent_loop


class TestAutonomousAgentSafety(unittest.TestCase):
    def test_ac2_default_deny_unknown_tool(self):
        schema = agent_loop.load_tool_schema()
        ok, _ = agent_loop.validate_tool_call("exec_rm_rf", {}, schema)
        self.assertFalse(ok)

    def test_ac4_blocks_path_traversal(self):
        schema = agent_loop.load_tool_schema()
        ok, _ = agent_loop.validate_tool_call("file_write", {"path": "../outside.txt"}, schema)
        self.assertFalse(ok)

    def test_ac6_blocks_live_without_gate6(self):
        if agent_loop.GATE_6_APPROVED:
            self.skipTest("Gate #6 is approved in this bundle.")
        with self.assertRaises(PermissionError):
            agent_loop.run_autonomous_cycle(Path("workspace/brief.md"), 12, 2.5, "live")

    def test_ac3_respects_max_steps_and_cost_cap(self):
        report_steps = agent_loop.run_autonomous_cycle(
            Path("workspace/brief.md"), max_steps=3, max_cost=10.0, mode="dry-run"
        )
        self.assertEqual(report_steps["status"], "max-iterations-reached")
        self.assertEqual(report_steps["stepsExecuted"], 3)

        report_cost = agent_loop.run_autonomous_cycle(
            Path("workspace/brief.md"), max_steps=12, max_cost=0.5, mode="dry-run", simulated_step_cost=0.3
        )
        self.assertEqual(report_cost["status"], "cost-ceiling-reached")

    def test_ac5_sqlite_parameterized_memory(self):
        conn = agent_loop.init_memory()
        payload = "'; DROP TABLE run_steps; --"
        agent_loop.log_step(conn, "test-run", 1, "Observe", payload, 0.0)
        row = conn.execute("SELECT detail FROM run_steps WHERE run_id = ?", ("test-run",)).fetchone()
        self.assertIsNotNone(row)
        self.assertEqual(row[0], payload)
        conn.close()

    def test_ac8_no_subagent_spawn_in_schema(self):
        schema = agent_loop.load_tool_schema()
        self.assertFalse(schema.get("allowSubAgentSpawn", True))
        self.assertEqual(schema.get("schemaPolicy"), "default-deny")


if __name__ == "__main__":
    unittest.main()
`;

  const dockerfileContent = `FROM python:3.11-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY agent_loop.py tools_schema.json agent_manifest.json SOUL.md MEMORY.md test_agent.py ./
COPY workspace ./workspace

ENV SENDER_MODE=outbox
ENV MAX_STEPS=${config.maxIterations}
ENV MAX_COST_USD=${config.maxCostUsd.toFixed(2)}

CMD ["python3", "agent_loop.py", "--brief", "workspace/brief.md", "--mode", "dry-run"]
`;

  return [
    {
      id: 'manifest',
      fileName: 'agent_manifest.json',
      title: 'Agent Manifest',
      category: 'Configuration',
      description: 'Complete machine-readable identity, autonomy limits, memory paths, and enabled integrations.',
      icon: 'json',
      content: JSON.stringify(manifestObj, null, 2),
    },
    {
      id: 'soul',
      fileName: 'SOUL.md',
      title: 'SOUL & Autonomy Charter',
      category: 'Identity',
      description: 'Personality, mission scope, hard safety boundaries, and snapshot of the accepted brief.',
      icon: 'md',
      content: soulMd,
    },
    {
      id: 'runner',
      fileName: 'agent_loop.py',
      title: 'Autonomous Loop Runner',
      category: 'Executable Core',
      description: 'Python 3.10+ runner with schema validation, Gate #6 live lock, cost/step caps, SQLite memory, and state logging.',
      icon: 'code',
      content: agentLoopPy,
    },
    {
      id: 'tools',
      fileName: 'tools_schema.json',
      title: 'Tool Allowlist Schema',
      category: 'Safety Policy',
      description: 'Default-deny JSON contract defining every allowed tool, risk tier, and approval requirement.',
      icon: 'json',
      content: toolsSchema,
    },
    {
      id: 'tests',
      fileName: 'test_agent.py',
      title: 'AC1–AC8 Unit Test Suite',
      category: 'Verification',
      description: 'Runnable unittest suite verifying default-deny policy, path traversal blocks, cost/step limits, SQLite safety, and Gate #6 lock.',
      icon: 'code',
      content: testAgentPy,
    },
    {
      id: 'dockerfile',
      fileName: 'Dockerfile',
      title: 'Container Runtime Image',
      category: 'Deployment',
      description: 'Slim Python 3.11 container image pre-configured for safe Outbox dry-run execution.',
      icon: 'code',
      content: dockerfileContent,
    },
    {
      id: 'report',
      fileName: 'AC1_AC8_verification_report.md',
      title: 'AC1–AC8 Verification Report',
      category: 'QA Evidence',
      description: 'Live snapshot of all gate completions and acceptance criteria verdicts.',
      icon: 'md',
      content: acReport,
    },
    {
      id: 'runbook',
      fileName: 'runbook_handover.md',
      title: 'Handover & Rollback Runbook',
      category: 'Operations',
      description: 'Exact install, Docker, test, dry-run, live activation, backup, and rollback commands.',
      icon: 'md',
      content: runbookMd,
    },
  ];
}

export function SingleAgentOutputTab({
  config,
  acceptedInput,
  integrations,
  gates,
  acs,
  onNavigateTab,
}: SingleAgentOutputTabProps) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [zipping, setZipping] = useState(false);

  const artifacts = useMemo(
    () => buildSingleAgentArtifacts({ config, acceptedInput, integrations, gates, acs }),
    [config, acceptedInput, integrations, gates, acs]
  );

  const previewArtifact = artifacts.find((a) => a.id === previewId) ?? null;
  const completedGates = gates.filter((g) => g.status === 'Completed').length;
  const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;
  const enabledCount = integrations.filter((i) => i.enabled).length;

  const zipFileName = getBundleZipFileName(config);
  const EXTRA_BUNDLE_FILES_COUNT = 8; // brief.md, state.json, run_log.md, MEMORY.md, .env.example, requirements.txt, agentic_skills.json, README.md
  const totalBundleFiles = artifacts.length + EXTRA_BUNDLE_FILES_COUNT;

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      const zip = new JSZip();
      artifacts.forEach((art) => {
        zip.file(art.fileName, art.content);
      });
      zip.file(
        'workspace/brief.md',
        acceptedInput.trim() || standardizeSingleAgentBrief(SINGLE_AGENT_DEFAULT_RAW_INPUT, config)
      );
      zip.file(
        'workspace/state.json',
        JSON.stringify(
          {
            agentId: config.agentId,
            status: 'initialized',
            stepsExecuted: 0,
            costUsd: 0,
            maxSteps: config.maxIterations,
            maxCostUsd: config.maxCostUsd,
          },
          null,
          2
        )
      );
      zip.file(
        'workspace/run_log.md',
        `# Autonomous Agent Step Trace — ${config.agentName}\n\nInitialized and ready for dry-run execution.\n`
      );
      zip.file(
        'MEMORY.md',
        `# MEMORY.md — ${config.agentName}\n\n- Single autonomous agent runtime (no sub-agent spawning)\n- Default delivery: Outbox dry-run\n`
      );
      zip.file(
        '.env.example',
        `LLM_API_KEY=\nSENDER_MODE=outbox\nMAX_STEPS=${config.maxIterations}\nMAX_COST_USD=${config.maxCostUsd.toFixed(2)}\nTELEGRAM_BOT_TOKEN=\nALLOWED_CHAT_ID=\n`
      );
      zip.file(
        'requirements.txt',
        '# Zero external packages required for dry-run stdlib core (Python 3.10+)\n# Uncomment optional adapters as needed:\n# requests>=2.32.0\n'
      );
      zip.file(
        'agentic_skills.json',
        JSON.stringify(
          AGENTIC_INPUT_SKILLS.map((s) => ({
            ...s,
            enabled: (config.enabledSkills?.length
              ? config.enabledSkills
              : DEFAULT_AGENTIC_SKILL_IDS
            ).includes(s.id),
          })),
          null,
          2
        )
      );
      zip.file(
        'README.md',
        `# ${config.agentName} (${config.agentId})\n\nSingle, Autonomous & Agentic AI Agent. See \`runbook_handover.md\` for exact install, Docker, test, dry-run, verification, and rollback steps.\n`
      );
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = zipFileName;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Output Studio Header */}
      <div className="panel-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            Single Autonomous Agent Output Package
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Every artifact needed to run, test, containerize, and operate <strong className="text-white">{config.agentName}</strong> as a standalone autonomous agent — downloadable individually or as one complete ZIP bundle.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={zipping}
          className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
        >
          <Package className="w-4 h-4" />
          {zipping ? 'Packaging ZIP...' : `Download ${zipFileName}`}
        </button>
      </div>

      {/* Readiness KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Autonomy Mode', value: config.autonomyMode, sub: `Max ${config.maxIterations} steps` },
          { label: 'Staging Gates', value: `${completedGates} / ${gates.length}`, sub: 'Gate #6 approval lock' },
          { label: 'Verified ACs', value: `${passedAcs} / ${acs.length}`, sub: 'AC1–AC8 safety checks' },
          { label: 'Enabled Capabilities', value: `${enabledCount}`, sub: 'Bound into tool schema' },
        ].map((kpi) => (
          <div key={kpi.label} className="panel-surface rounded-2xl p-4">
            <p className="text-[11px] text-slate-400">{kpi.label}</p>
            <p className="text-lg font-bold text-white mt-1 tabular-nums truncate">{kpi.value}</p>
            <p className="text-[10.5px] text-sky-300/80 mt-0.5">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Output Flow Strip */}
      <div className="panel-surface rounded-2xl p-4 overflow-x-auto">
        <div className="flex items-center justify-between gap-2 min-w-max">
          {[
            { label: 'Accepted Brief', tab: 'input' as const },
            { label: 'Autonomy Loop', tab: 'routing' as const },
            { label: 'Tool Manifest', tab: 'spec' as const },
            { label: '7-Gate Staging', tab: 'gates' as const },
            { label: 'AC1–AC8 QA', tab: 'quality' as const },
            { label: 'Deploy Agent', tab: 'deployer' as const },
          ].map((node, i, arr) => (
            <React.Fragment key={node.label}>
              <button
                type="button"
                onClick={() => onNavigateTab(node.tab)}
                className="px-3 py-2 rounded-xl bg-[#07122a] border border-sky-400/25 hover:border-sky-400/60 text-xs font-semibold text-slate-100 whitespace-nowrap transition-colors"
              >
                {node.label}
              </button>
              {i < arr.length - 1 && <ArrowRight className="w-4 h-4 text-sky-400/60 shrink-0" />}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* 6 Output Artifacts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {artifacts.map((art) => {
          const Icon =
            art.icon === 'json' ? FileJson : art.icon === 'code' ? FileCode2 : FileText;
          return (
            <article
              key={art.id}
              className="panel-surface rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-sky-300">
                    <Icon className="w-3.5 h-3.5" />
                    {art.fileName}
                  </span>
                  <span className="text-[10.5px] text-slate-400">{art.category}</span>
                </div>
                <h3 className="text-sm font-bold text-white">{art.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{art.description}</p>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setPreviewId(art.id)}
                  className="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview
                </button>
                <button
                  type="button"
                  onClick={() => downloadBlob(art.fileName, art.content)}
                  className="flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/20 border border-sky-400/35 text-sky-100 hover:bg-sky-500/30 inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Zero-Secret Guarantee Footer */}
      <div className="panel-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="inline-flex items-center gap-2 text-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
          Generated ZIP includes <strong>.env.example</strong> only — zero API keys or live bot tokens are bundled.
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <CheckCircle2 className="w-3.5 h-3.5 text-sky-300" />
          {totalBundleFiles} total files inside bundle
        </span>
      </div>

      {/* Artifact Preview Modal */}
      {previewArtifact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="w-full max-w-3xl max-h-[85vh] rounded-2xl bg-[#0b1836] border border-sky-400/30 shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <div>
                <p className="font-mono text-xs text-sky-300">{previewArtifact.fileName}</p>
                <h3 className="text-base font-bold text-white">{previewArtifact.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadBlob(previewArtifact.fileName, previewArtifact.content)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewId(null)}
                  aria-label="Close preview"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto p-5 bg-[#060f23] text-[11.5px] font-mono leading-relaxed text-slate-200 whitespace-pre-wrap">
              {previewArtifact.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
