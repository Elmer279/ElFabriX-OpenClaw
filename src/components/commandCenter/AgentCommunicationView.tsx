import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  GitBranch,
  MessageSquareShare,
  ShieldCheck,
} from 'lucide-react';
import type { AgentRecord, AgentTask, NavSection, WorkflowPipeline } from '../../types';

interface AgentCommunicationViewProps {
  workflows: WorkflowPipeline[];
  tasks: AgentTask[];
  agents: AgentRecord[];
  onNavigate: (section: NavSection) => void;
  onInspectAgent: (agent: AgentRecord) => void;
}

export function AgentCommunicationView({
  workflows,
  tasks,
  agents,
  onNavigate,
  onInspectAgent,
}: AgentCommunicationViewProps) {
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>('All');

  const handoffs = useMemo(() => {
    const list: Array<{
      id: string;
      workflowId: string;
      workflowName: string;
      fromAgent: string;
      toAgent: string;
      stage: string;
      status: string;
      correlationId: string;
      timestamp: string;
    }> = [];

    for (const wf of workflows) {
      if (selectedWorkflowId !== 'All' && wf.id !== selectedWorkflowId) continue;
      const steps = wf.steps ?? [];
      const wfTasks = tasks.filter((t) => t.workflowName === wf.name);

      steps.forEach((step, idx) => {
        const nextStep = steps[idx + 1];
        const linkedTask = wfTasks[idx];
        list.push({
          id: `${wf.id}-${step.id}`,
          workflowId: wf.id,
          workflowName: wf.name,
          fromAgent: step.agentName,
          toAgent: nextStep ? nextStep.agentName : 'Output / Review',
          stage: `${step.label}: ${step.action}`,
          status: linkedTask ? linkedTask.status : step.status,
          correlationId: linkedTask?.id ?? step.id,
          timestamp: linkedTask?.createdAt ?? wf.lastRun,
        });
      });
    }
    return list;
  }, [workflows, tasks, agents, selectedWorkflowId]);

  const statusBadge = (status: string) => {
    switch (status) {
      case 'Completed':
      case 'Healthy':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30';
      case 'Running':
      case 'Active':
        return 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30';
      case 'Queued':
      case 'Idle':
      case 'Retrying':
        return 'bg-amber-500/15 text-amber-300 border-amber-400/30';
      case 'Failed':
      case 'Degraded':
        return 'bg-rose-500/15 text-rose-300 border-rose-400/30';
      default:
        return 'bg-slate-500/15 text-slate-300 border-slate-400/30';
    }
  };

  return (
    <div className="space-y-4">
      <section className="panel-surface rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <MessageSquareShare className="w-5 h-5 text-cyan-300" />
            <h1 className="text-xl font-bold text-white tracking-tight">Agent Communication &amp; Handoffs</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-amber-500/15 text-amber-200 border border-amber-400/30">
              Demo Data · Derived from Pipelines
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Operational timeline of workflow handoffs between registered agents. No private chain-of-thought or hidden reasoning is displayed.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('workflows')}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-500/20 border border-cyan-400/40 text-cyan-100 hover:bg-cyan-500/30 shrink-0"
        >
          <GitBranch className="w-3.5 h-3.5" />
          <span>Open Pipelines</span>
        </button>
      </section>

      {/* Transparency rule banner */}
      <section className="rounded-xl bg-[#071633] border border-cyan-400/25 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-300">
        <ShieldCheck className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
        <span>
          <strong className="text-white">Privacy &amp; Safety Rule:</strong> This view displays only operational metadata (sender, recipient, stage, task reference, status, and correlation ID). Live OpenClaw gateway message transcripts appear here once an authenticated runtime event feed is connected.
        </span>
      </section>

      {/* Pipeline Filter */}
      <section className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedWorkflowId('All')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
            selectedWorkflowId === 'All'
              ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100'
              : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-white'
          }`}
        >
          All Pipelines ({workflows.length})
        </button>
        {workflows.map((wf) => (
          <button
            key={wf.id}
            type="button"
            onClick={() => setSelectedWorkflowId(wf.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              selectedWorkflowId === wf.id
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100'
                : 'bg-[#07122a] border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            {wf.name}
          </button>
        ))}
      </section>

      {/* Handoff Cards */}
      <section className="panel-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-white/[0.08] flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>{handoffs.length} operational handoff(s)</span>
          <span>Source: Workflow pipelines + Task queue</span>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {handoffs.map((hop) => {
            const fromAgentObj = agents.find((a) => a.name === hop.fromAgent);
            const toAgentObj = agents.find((a) => a.name === hop.toAgent);
            return (
              <div
                key={hop.id}
                className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-white/[0.025]"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      disabled={!fromAgentObj}
                      onClick={() => fromAgentObj && onInspectAgent(fromAgentObj)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/25 text-sky-100 font-semibold hover:bg-sky-500/25 disabled:opacity-70"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      {hop.fromAgent}
                    </button>
                    <ArrowRight className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                    <button
                      type="button"
                      disabled={!toAgentObj}
                      onClick={() => toAgentObj && onInspectAgent(toAgentObj)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-400/25 text-indigo-100 font-semibold hover:bg-indigo-500/25 disabled:opacity-70"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      {hop.toAgent}
                    </button>
                    <span className={`px-2 py-0.5 rounded text-[10.5px] font-mono border ${statusBadge(hop.status)}`}>
                      {hop.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Pipeline: <span className="text-white font-medium">{hop.workflowName}</span> · Stage:{' '}
                    <span className="text-cyan-200">{hop.stage}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400 shrink-0">
                  <span className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/10">
                    Ref: {hop.correlationId}
                  </span>
                  <span>{hop.timestamp}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
