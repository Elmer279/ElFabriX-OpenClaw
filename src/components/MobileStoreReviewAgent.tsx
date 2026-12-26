import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  MobileAppAC,
  MobileAppConfig,
  MobileAppGate,
  MobileAppIntegration,
} from '../data/mobileAppSpecData';

type ReviewMode = 'privacy' | 'aso' | 'risk';

interface ReviewChecklistItem {
  id: string;
  label: string;
  detail: string;
}

interface ReviewRiskItem {
  severity: 'High' | 'Medium' | 'Low';
  title: string;
  mitigation: string;
}

interface ReviewReport {
  source: 'gemini' | 'local';
  mode: ReviewMode;
  headline: string;
  summary: string;
  readinessScore: number;
  checklist: ReviewChecklistItem[];
  playStoreDraft: string;
  appleStoreDraft: string;
  risks: ReviewRiskItem[];
  nextSteps: string[];
  ranAt: string;
}

interface MobileStoreReviewAgentProps {
  config: MobileAppConfig;
  appDomain: string;
  acceptedInput: string;
  integrations: MobileAppIntegration[];
  gates: MobileAppGate[];
  acs: MobileAppAC[];
  onNavigateTab: (tab: 'input' | 'gates' | 'quality' | 'spec' | 'deployer') => void;
}

const STORAGE_KEY = 'elfabrix-mobile-review-agent-v1';

interface SavedReviewState {
  mode?: ReviewMode;
  report?: ReviewReport | null;
  checkedIds?: string[];
}

function loadSavedState(): SavedReviewState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SavedReviewState) : {};
  } catch {
    return {};
  }
}

function buildLocalReport(
  mode: ReviewMode,
  question: string,
  config: MobileAppConfig,
  appDomain: string,
  acceptedInput: string,
  enabledIntegrations: MobileAppIntegration[],
  gates: MobileAppGate[],
  acs: MobileAppAC[]
): ReviewReport {
  const cleanDomain = appDomain.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '') || 'app.example.com';
  const ids = new Set(enabledIntegrations.map((i) => i.id));
  const completedGates = gates.filter((g) => g.status === 'Completed').length;
  const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;
  const blockedAcs = acs.filter((a) => a.verdict === 'Blocked').length;
  const disclosures = enabledIntegrations.filter((i) => i.storeDisclosure);
  const envKeys = Array.from(new Set(enabledIntegrations.flatMap((i) => i.envKeys ?? [])));

  const gateRatio = gates.length > 0 ? completedGates / gates.length : 0;
  const acRatio = acs.length > 0 ? passedAcs / acs.length : 0;
  const complianceBonus =
    (ids.has('ma-privacy-manifest') ? 8 : 0) +
    (ids.has('ma-sec-scan') ? 6 : 0) +
    (ids.has('ma-attest') ? 6 : 0);
  const readinessScore = Math.max(
    18,
    Math.min(100, Math.round(gateRatio * 40 + acRatio * 40 + complianceBonus - blockedAcs * 8))
  );

  const ranAt = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  if (mode === 'privacy') {
    const playLines =
      disclosures.length > 0
        ? disclosures.map((d) => `- ${d.name}: ${d.storeDisclosure?.dataSafety}`)
        : ['- No third-party data-collecting SDKs enabled yet. Confirm local-only storage declarations.'];
    const appleLines =
      disclosures.length > 0
        ? disclosures.map((d) => `- ${d.name}: ${d.storeDisclosure?.privacyLabel}`)
        : ['- Data Not Collected (re-verify if analytics, auth, or crash reporting SDKs are added).'];

    const risks: ReviewRiskItem[] = [];
    if (!ids.has('ma-privacy-manifest')) {
      risks.push({
        severity: 'High',
        title: 'Apple Privacy Manifest (PrivacyInfo.xcprivacy) not enabled',
        mitigation: 'Enable ma-privacy-manifest in Tab F → Native SDKs before archiving for App Store Connect.',
      });
    }
    if (ids.has('ma-passkeys') || ids.has('ma-realtime-sync')) {
      risks.push({
        severity: 'Medium',
        title: 'Account deletion & Sign in with Apple parity',
        mitigation: `Host a verified deletion flow at https://${cleanDomain}/account/delete and include Sign in with Apple whenever third-party login is offered.`,
      });
    }
    if (!ids.has('ma-deeplinks')) {
      risks.push({
        severity: 'Low',
        title: 'Universal Links / App Links verification disabled',
        mitigation: `If handling email auth or web redirects, enable ma-deeplinks and host .well-known files on ${cleanDomain}.`,
      });
    }
    if (risks.length === 0) {
      risks.push({
        severity: 'Low',
        title: 'Verify final runtime permission prompts',
        mitigation: 'Confirm camera, push, and biometrics prompts appear only on user action with clear rationale copy.',
      });
    }

    return {
      source: 'local',
      mode,
      headline: `${config.appName} — Privacy & Store Review Draft`,
      summary: `Mapped ${disclosures.length} active SDK privacy disclosures across ${enabledIntegrations.length} enabled integrations for ${config.bundleId}. Current readiness score: ${readinessScore}%.${question ? ` Focus noted: "${question}".` : ''}`,
      readinessScore,
      checklist: [
        {
          id: 'priv-policy',
          label: 'Live Privacy Policy URL verified',
          detail: `Ensure https://${cleanDomain}/privacy returns HTTP 200 and matches every enabled SDK below.`,
        },
        {
          id: 'priv-delete',
          label: 'In-app & web account deletion ready',
          detail: `Provide self-serve deletion inside Settings and at https://${cleanDomain}/account/delete (Play & Apple 5.1.1(v)).`,
        },
        {
          id: 'priv-xcprivacy',
          label: 'PrivacyInfo.xcprivacy included in iOS archive',
          detail: ids.has('ma-privacy-manifest')
            ? 'Enabled — verify required-reason API declarations match your build.'
            : 'Currently disabled — enable in Tab F → Native SDKs to generate PrivacyInfo.xcprivacy in Tab E.',
        },
        {
          id: 'priv-permissions',
          label: 'Just-in-time native permission rationale',
          detail: 'Trigger push, biometric, camera, or location prompts only after clear user intent.',
        },
      ],
      playStoreDraft: [
        `Google Play Data Safety Draft — ${config.appName} (${config.bundleId})`,
        `Privacy Policy URL: https://${cleanDomain}/privacy`,
        `Account Deletion URL: https://${cleanDomain}/account/delete`,
        `Encryption in Transit: Yes (HTTPS/TLS enforced)`,
        '',
        'SDK-Backed Data Safety Declarations:',
        ...playLines,
      ].join('\n'),
      appleStoreDraft: [
        `Apple App Store Privacy Nutrition Label Draft — ${config.appName} (${config.bundleId})`,
        `Support URL: https://${cleanDomain}/support`,
        `Privacy Policy URL: https://${cleanDomain}/privacy`,
        `Min iOS Target: ${config.minIosVersion}+`,
        '',
        'SDK-Backed Privacy Labels:',
        ...appleLines,
      ].join('\n'),
      risks,
      nextSteps: [
        'Download PrivacyInfo.xcprivacy and store_compliance.json from Tab E (App Output).',
        'Double-check Data Safety and Privacy Labels against your exact enabled SDK list in Tab F.',
        'Complete Gate #6 human sign-off in Tab C or Tab G before switching CI/CD to Production.',
      ],
      ranAt,
    };
  }

  if (mode === 'aso') {
    const briefSnippet =
      acceptedInput.trim().slice(0, 180) ||
      `${config.appName} delivers a fast, offline-first experience on Android and Apple iOS.`;
    const featureBullets = enabledIntegrations.slice(0, 6).map((i) => `• ${i.name.split('(')[0].trim()}`);
    if (featureBullets.length === 0) {
      featureBullets.push('• Smooth offline-first performance', '• Adaptive dark & light theme support');
    }

    return {
      source: 'local',
      mode,
      headline: `${config.appName} — ASO Listing & Release Notes Draft`,
      summary: `Generated store listing metadata and launch changelog tailored to ${config.platformTarget} (${config.techStack}) and ${enabledIntegrations.length} active integrations.${question ? ` Focus noted: "${question}".` : ''}`,
      readinessScore,
      checklist: [
        {
          id: 'aso-title',
          label: 'Title & subtitle length checked',
          detail: 'Google Play title ≤ 30 chars, short description ≤ 80 chars. Apple title ≤ 30 chars, subtitle ≤ 30 chars.',
        },
        {
          id: 'aso-screens',
          label: 'Localized screenshots prepared',
          detail: 'Include 6.9"/6.5" iPhone + Android phone screenshots showing real app UI (no placeholder frames).',
        },
        {
          id: 'aso-notes',
          label: 'Release notes highlight user value',
          detail: 'Keep "What\'s New" concise, honest, and free of internal build IDs or developer jargon.',
        },
        {
          id: 'aso-support',
          label: 'Support & marketing URLs live',
          detail: `Verify https://${cleanDomain}/support responds cleanly for App Review.`,
        },
      ],
      playStoreDraft: [
        `Title (max 30): ${config.appName.slice(0, 30)}`,
        `Short Description (max 80): Fast, reliable ${config.platformTarget.includes('Cross') ? 'Android & iOS' : 'mobile'} workflows with offline support.`,
        '',
        'Full Description:',
        briefSnippet,
        '',
        'Key Highlights:',
        ...featureBullets,
        '',
        `What's New (${config.releaseTrack}):`,
        `- Initial release of ${config.appName} (${config.bundleId}).`,
        '- Offline-resilient storage, polished dark/light UI, and security hardening.',
      ].join('\n'),
      appleStoreDraft: [
        `App Name (max 30): ${config.appName.slice(0, 30)}`,
        `Subtitle (max 30): Built for speed & offline reliability`,
        `Keywords (max 100): mobile,offline,productivity,sync,secure,fast,ios,android`,
        `Support URL: https://${cleanDomain}/support`,
        '',
        'Promotional Text:',
        briefSnippet,
        '',
        "What's New in Version 1.0:",
        `Welcome to ${config.appName}! Enjoy seamless sync, native security, and a responsive interface tailored for iOS ${config.minIosVersion}+.`,
      ].join('\n'),
      risks: [
        {
          severity: 'Low',
          title: 'Avoid keyword stuffing in Play/App Store titles',
          mitigation: 'Keep titles brand-focused; place feature terms in the description and Apple keyword field.',
        },
        {
          severity: 'Medium',
          title: 'Screenshot compliance across OS themes',
          mitigation: 'Ensure screenshots match actual runtime screens and avoid referencing competing store names.',
        },
      ],
      nextSteps: [
        'Paste finalized copy into Google Play Console and App Store Connect listing forms.',
        'Capture fresh device screenshots from your Maestro/Simulator runs.',
        'Verify your release notes match the active track selected in Tab G (Store Deploy).',
      ],
      ranAt,
    };
  }

  // mode === 'risk'
  const incompleteGates = gates.filter((g) => g.status !== 'Completed');
  const pendingAcs = acs.filter((a) => a.verdict !== 'Pass');
  const risks: ReviewRiskItem[] = [];
  if (blockedAcs > 0) {
    risks.push({
      severity: 'High',
      title: `${blockedAcs} device QA criterion(s) marked Blocked`,
      mitigation: 'Resolve blocked AC items in Tab D before triggering a production store submission.',
    });
  }
  if (incompleteGates.length > 0) {
    risks.push({
      severity: incompleteGates.length > 2 ? 'High' : 'Medium',
      title: `${incompleteGates.length} staging gate(s) incomplete (${incompleteGates.map((g) => `#${g.stage}`).join(', ')})`,
      mitigation: 'Advance and verify staging gates in Tab C before signing off Gate #6.',
    });
  }
  if (!ids.has('ma-sec-scan')) {
    risks.push({
      severity: 'Medium',
      title: 'Automated dependency/security scan (OSV-Scanner) disabled',
      mitigation: 'Enable ma-sec-scan in Tab F so CI blocks vulnerable dependencies automatically.',
    });
  }
  if (!ids.has('ma-e2e')) {
    risks.push({
      severity: 'Medium',
      title: 'Automated Maestro smoke E2E flow disabled',
      mitigation: 'Enable ma-e2e in Tab F to include strict smoke testing in generated GitHub Actions YAML.',
    });
  }
  if (!ids.has('ma-crash')) {
    risks.push({
      severity: 'Low',
      title: 'Crash & performance telemetry disabled',
      mitigation: 'Enable ma-crash to capture post-launch regressions during canary rollouts.',
    });
  }
  if (risks.length === 0) {
    risks.push({
      severity: 'Low',
      title: 'No major pre-submission blockers detected',
      mitigation: 'Proceed with a staged 10% canary rollout and monitor crash-free sessions closely.',
    });
  }

  return {
    source: 'local',
    mode,
    headline: `${config.appName} — Pre-Submission Risk Triage`,
    summary: `Audited ${gates.length} staging gates (${completedGates} done), ${acs.length} QA assertions (${passedAcs} pass, ${blockedAcs} blocked), and ${enabledIntegrations.length} active SDKs (${envKeys.length} env keys).${question ? ` Focus noted: "${question}".` : ''}`,
    readinessScore,
    checklist: [
      {
        id: 'risk-gates',
        label: `Staging gates complete (${completedGates}/${gates.length})`,
        detail: incompleteGates.length > 0 ? `Remaining: ${incompleteGates.map((g) => `Gate #${g.stage}`).join(', ')}.` : 'All gates signed off.',
      },
      {
        id: 'risk-acs',
        label: `Device QA matrix passed (${passedAcs}/${acs.length})`,
        detail: pendingAcs.length > 0 ? `Check: ${pendingAcs.map((a) => a.id).join(', ')}.` : 'Every AC1–AC8 item is verified Pass.',
      },
      {
        id: 'risk-env',
        label: `CI secrets & env keys mapped (${envKeys.length} keys)`,
        detail: envKeys.length > 0 ? envKeys.join(', ') : 'No external SDK keys required yet.',
      },
      {
        id: 'risk-e2e',
        label: 'Strict CI verification enabled',
        detail: ids.has('ma-e2e') && ids.has('ma-sec-scan')
          ? 'Both Maestro E2E and OSV-Scanner steps are active in Tab G.'
          : 'Enable ma-e2e and ma-sec-scan in Tab F for stricter CI gating.',
      },
    ],
    playStoreDraft: [
      `Android Release Risk Summary — ${config.bundleId} (API ${config.minAndroidApi}+)`,
      `Readiness: ${readinessScore}% | Gates: ${completedGates}/${gates.length} | QA: ${passedAcs}/${acs.length}`,
      `Track: ${config.releaseTrack}`,
      `Recommended Rollout: Start at 10% canary and halt if crash-free rate drops below 99.5%.`,
      envKeys.length > 0 ? `Verify CI secrets: ${envKeys.join(', ')}` : 'CI secrets: Standard Play Upload Key only.',
    ].join('\n'),
    appleStoreDraft: [
      `iOS App Review Risk Summary — ${config.bundleId} (iOS ${config.minIosVersion}+)`,
      `Readiness: ${readinessScore}% | Privacy Manifest: ${ids.has('ma-privacy-manifest') ? 'Enabled' : 'MISSING'}`,
      `Attestation: ${ids.has('ma-attest') ? 'Enabled' : 'Optional'} | Crash Telemetry: ${ids.has('ma-crash') ? 'Enabled' : 'Disabled'}`,
      `Ensure demo reviewer credentials are provided in App Store Connect if sign-in is required.`,
    ].join('\n'),
    risks,
    nextSteps: [
      incompleteGates.length > 0
        ? `Complete remaining staging gates in Tab C (${incompleteGates.map((g) => `#${g.stage}`).join(', ')}).`
        : 'All staging gates are complete.',
      pendingAcs.length > 0
        ? `Finish verifying ${pendingAcs.length} remaining AC checks in Tab D.`
        : 'All AC1–AC8 assertions passed.',
      'Export the full bundle in Tab E and run a final dry-run in Tab G.',
    ],
    ranAt,
  };
}

export function MobileStoreReviewAgent({
  config,
  appDomain,
  acceptedInput,
  integrations,
  gates,
  acs,
  onNavigateTab,
}: MobileStoreReviewAgentProps) {
  const saved = useMemo(() => loadSavedState(), []);
  const [mode, setMode] = useState<ReviewMode>(saved.mode ?? 'privacy');
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [report, setReport] = useState<ReviewReport | null>(saved.report ?? null);
  const [checkedIds, setCheckedIds] = useState<string[]>(Array.isArray(saved.checkedIds) ? saved.checkedIds : []);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const enabledIntegrations = useMemo(() => integrations.filter((i) => i.enabled), [integrations]);

  const persist = (patch: Partial<SavedReviewState>) => {
    try {
      const next: SavedReviewState = {
        mode,
        report,
        checkedIds,
        ...patch,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleRunAgent = async (overrideMode?: ReviewMode) => {
    const activeMode = overrideMode ?? mode;
    if (overrideMode) setMode(overrideMode);
    setLoading(true);
    setNotice(null);

    try {
      const res = await fetch('/api/mobile/review-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: activeMode,
          question: question.trim(),
          appDomain,
          acceptedInput,
          config,
          enabledIntegrations: enabledIntegrations.map((i) => ({
            id: i.id,
            name: i.name,
            category: i.category,
            dataSafety: i.storeDisclosure?.dataSafety ?? '',
            privacyLabel: i.storeDisclosure?.privacyLabel ?? '',
            envKeys: i.envKeys ?? [],
          })),
          gates: gates.map((g) => ({ stage: g.stage, title: g.title, status: g.status })),
          acs: acs.map((a) => ({ id: a.id, category: a.category, verdict: a.verdict })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const local = buildLocalReport(
          activeMode,
          question.trim(),
          config,
          appDomain,
          acceptedInput,
          enabledIntegrations,
          gates,
          acs
        );
        setReport(local);
        setCheckedIds([]);
        persist({ mode: activeMode, report: local, checkedIds: [] });
        setNotice(
          res.status === 503
            ? 'Gemini API key is not configured — ran live Local Audit using your active SDKs, gates, and QA matrix.'
            : data?.error || 'Switched to Local Audit fallback.'
        );
        return;
      }

      const nextReport: ReviewReport = {
        source: 'gemini',
        mode: activeMode,
        headline: String(data.headline || `${config.appName} Store Review Report`),
        summary: String(data.summary || ''),
        readinessScore: Number(data.readinessScore ?? 75),
        checklist: Array.isArray(data.checklist) ? data.checklist : [],
        playStoreDraft: String(data.playStoreDraft || ''),
        appleStoreDraft: String(data.appleStoreDraft || ''),
        risks: Array.isArray(data.risks) ? data.risks : [],
        nextSteps: Array.isArray(data.nextSteps) ? data.nextSteps : [],
        ranAt: String(data.ranAt || new Date().toLocaleTimeString('en-US')),
      };
      setReport(nextReport);
      setCheckedIds([]);
      persist({ mode: activeMode, report: nextReport, checkedIds: [] });
    } catch {
      const local = buildLocalReport(
        activeMode,
        question.trim(),
        config,
        appDomain,
        acceptedInput,
        enabledIntegrations,
        gates,
        acs
      );
      setReport(local);
      setCheckedIds([]);
      persist({ mode: activeMode, report: local, checkedIds: [] });
      setNotice('Could not reach the server endpoint — ran Local Audit from your current workspace state.');
    } finally {
      setLoading(false);
    }
  };

  const toggleCheck = (id: string) => {
    const next = checkedIds.includes(id)
      ? checkedIds.filter((x) => x !== id)
      : [...checkedIds, id];
    setCheckedIds(next);
    persist({ checkedIds: next });
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleDownloadMarkdown = () => {
    if (!report) return;
    const md = [
      `# ${report.headline}`,
      ``,
      `- Source: ${report.source === 'gemini' ? 'Gemini AI' : 'Local Audit'}`,
      `- Readiness Score: ${report.readinessScore}%`,
      `- Generated At: ${report.ranAt}`,
      ``,
      `## Summary`,
      report.summary,
      ``,
      `## Checklist`,
      ...report.checklist.map((c) => `- [${checkedIds.includes(c.id) ? 'x' : ' '}] **${c.label}** — ${c.detail}`),
      ``,
      `## Google Play Draft`,
      '```text',
      report.playStoreDraft,
      '```',
      ``,
      `## Apple App Store Draft`,
      '```text',
      report.appleStoreDraft,
      '```',
      ``,
      `## Risks`,
      ...report.risks.map((r) => `- **[${r.severity}] ${r.title}** — ${r.mitigation}`),
      ``,
      `## Next Steps`,
      ...report.nextSteps.map((s) => `- ${s}`),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.bundleId.replace(/[^a-z0-9.-]/gi, '_')}-store-review.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const scoreColor =
    (report?.readinessScore ?? 0) >= 80
      ? 'text-emerald-300'
      : (report?.readinessScore ?? 0) >= 55
      ? 'text-amber-300'
      : 'text-rose-300';

  const barGradient =
    (report?.readinessScore ?? 0) >= 80
      ? 'from-emerald-400 to-teal-500'
      : (report?.readinessScore ?? 0) >= 55
      ? 'from-amber-400 to-orange-500'
      : 'from-rose-400 to-red-500';

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <section className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Bot className="w-5 h-5 text-sky-300" />
              <h2 className="text-base font-semibold text-white">
                Store Review &amp; Compliance Agent
              </h2>
              {report && (
                <span
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                    report.source === 'gemini'
                      ? 'bg-violet-500/20 border-violet-400/40 text-violet-200'
                      : 'bg-sky-500/18 border-sky-400/35 text-sky-200'
                  }`}
                >
                  {report.source === 'gemini' ? 'Gemini AI' : 'Local Audit'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Audits <span className="font-mono text-sky-300">{config.bundleId}</span> across{' '}
              <span className="text-slate-200">{enabledIntegrations.length} active SDKs</span>,{' '}
              <span className="text-slate-200">
                {gates.filter((g) => g.status === 'Completed').length}/{gates.length} gates
              </span>
              , and{' '}
              <span className="text-slate-200">
                {acs.filter((a) => a.verdict === 'Pass').length}/{acs.length} QA checks
              </span>{' '}
              to draft store answers, ASO copy, and pre-submission risk reports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {report && (
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export .md
              </button>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => handleRunAgent()}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-55 inline-flex items-center gap-1.5"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Running Agent...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" /> Run Review Agent
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              id: 'privacy' as const,
              title: 'Store Privacy & Review',
              desc: 'Draft Play Data Safety, Apple Privacy Labels, account deletion & permission notes.',
              icon: ShieldCheck,
            },
            {
              id: 'aso' as const,
              title: 'ASO & Release Notes',
              desc: 'Generate Play & App Store titles, subtitles, keywords, descriptions & changelogs.',
              icon: Sparkles,
            },
            {
              id: 'risk' as const,
              title: 'QA & Risk Triage',
              desc: 'Spot rejection blockers across incomplete gates, AC1–AC8 verdicts & CI checks.',
              icon: AlertTriangle,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMode(item.id);
                  persist({ mode: item.id });
                }}
                className={`text-left rounded-xl p-3.5 border transition-all ${
                  active
                    ? 'bg-sky-500/15 border-sky-400/55 ring-1 ring-sky-400/35'
                    : 'bg-[#07122a] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
                  <span className="text-xs font-bold text-white">{item.title}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{item.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Optional Focus Prompt */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !loading) {
                e.preventDefault();
                handleRunAgent();
              }
            }}
            aria-label="Optional focus instruction for Store Review Agent"
            placeholder="Optional focus (e.g., Focus on subscription paywall rules, offline sync, or EU/GDPR consent)..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#060f23] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onNavigateTab('gates')}
              className="px-3 py-2 rounded-lg text-[11px] font-medium bg-[#07122a] border border-white/10 text-slate-300 hover:text-white"
            >
              Staging Gates
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('quality')}
              className="px-3 py-2 rounded-lg text-[11px] font-medium bg-[#07122a] border border-white/10 text-slate-300 hover:text-white"
            >
              Device QA
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('spec')}
              className="px-3 py-2 rounded-lg text-[11px] font-medium bg-[#07122a] border border-white/10 text-slate-300 hover:text-white"
            >
              Native SDKs
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('deployer')}
              className="px-3 py-2 rounded-lg text-[11px] font-medium bg-[#07122a] border border-white/10 text-slate-300 hover:text-white"
            >
              Store Deploy
            </button>
          </div>
        </div>

        {notice && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-400/35 px-3.5 py-2.5 text-xs text-amber-100">
            {notice}
          </div>
        )}
      </section>

      {/* Empty State */}
      {!report && (
        <section className="panel-surface rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center mx-auto">
            <ClipboardCheck className="w-5 h-5 text-sky-300" />
          </div>
          <h3 className="text-sm font-semibold text-white">Ready to audit {config.appName}</h3>
          <p className="text-xs text-slate-400 max-w-lg mx-auto">
            Pick a review mode above and run the agent to generate copy-ready Google Play and Apple App Store drafts grounded in your enabled SDKs, gates, and AC1–AC8 verdicts.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleRunAgent('privacy')}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-500/20 border border-sky-400/40 text-sky-100 hover:bg-sky-500/30"
            >
              Audit Privacy &amp; Disclosures
            </button>
            <button
              type="button"
              onClick={() => handleRunAgent('aso')}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10"
            >
              Draft ASO &amp; Release Notes
            </button>
            <button
              type="button"
              onClick={() => handleRunAgent('risk')}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10"
            >
              Run Risk Triage
            </button>
          </div>
        </section>
      )}

      {/* Generated Report */}
      {report && (
        <div className="space-y-4">
          {/* Score & Summary */}
          <section className="panel-surface rounded-2xl p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">{report.headline}</h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">{report.summary}</p>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <p className="text-[11px] text-slate-400">Readiness Score</p>
                <p className={`text-2xl font-bold tabular-nums ${scoreColor}`}>
                  {report.readinessScore}%
                </p>
                <p className="text-[10.5px] text-slate-500 tabular-nums">Updated {report.ranAt}</p>
              </div>
            </div>
            <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${barGradient}`}
                style={{ width: `${report.readinessScore}%` }}
              />
            </div>
          </section>

          {/* Play Store & Apple Store Drafts */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {[
              { key: 'play', title: 'Google Play Store Draft', accent: 'text-emerald-300', content: report.playStoreDraft },
              { key: 'apple', title: 'Apple App Store Draft', accent: 'text-sky-300', content: report.appleStoreDraft },
            ].map((box) => (
              <section key={box.key} className="panel-surface rounded-2xl p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className={`text-sm font-semibold ${box.accent}`}>{box.title}</h4>
                  <button
                    type="button"
                    onClick={() => handleCopy(box.key, box.content)}
                    className="px-2.5 py-1 rounded-md bg-[#0e1f44] border border-white/15 text-[11px] text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
                  >
                    {copiedKey === box.key ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-300" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-[#060f23] border border-white/[0.08] font-mono text-[11px] leading-relaxed text-slate-200 whitespace-pre-wrap break-words max-h-72 overflow-y-auto">
                  {box.content}
                </pre>
              </section>
            ))}
          </div>

          {/* Checklist & Rejection Risks */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <section className="panel-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-white">Pre-Submission Checklist</h4>
                <span className="text-[11px] font-mono text-emerald-300 tabular-nums">
                  {report.checklist.filter((c) => checkedIds.includes(c.id)).length}/{report.checklist.length} done
                </span>
              </div>
              <div className="space-y-2">
                {report.checklist.map((item) => {
                  const done = checkedIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${
                        done
                          ? 'bg-emerald-500/10 border-emerald-400/35'
                          : 'bg-[#07122a] border-white/[0.08] hover:border-white/20'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => toggleCheck(item.id)}
                        className="mt-0.5 rounded accent-emerald-500"
                      />
                      <div className="text-xs">
                        <p className={`font-semibold ${done ? 'line-through text-emerald-200' : 'text-white'}`}>
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">{item.detail}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>

            <section className="panel-surface rounded-2xl p-5 space-y-3">
              <h4 className="text-sm font-semibold text-white">Top Risks &amp; Next Steps</h4>
              <div className="space-y-2">
                {report.risks.map((r, i) => (
                  <div
                    key={`${r.title}-${i}`}
                    className={`rounded-xl border p-3 text-xs space-y-1 ${
                      r.severity === 'High'
                        ? 'bg-rose-500/10 border-rose-400/35'
                        : r.severity === 'Medium'
                        ? 'bg-amber-500/10 border-amber-400/35'
                        : 'bg-[#07122a] border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{r.title}</span>
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          r.severity === 'High'
                            ? 'text-rose-300'
                            : r.severity === 'Medium'
                            ? 'text-amber-300'
                            : 'text-sky-300'
                        }`}
                      >
                        {r.severity}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">{r.mitigation}</p>
                  </div>
                ))}
              </div>
              {report.nextSteps.length > 0 && (
                <ul className="pt-2 border-t border-white/[0.08] space-y-1.5 text-xs text-slate-200">
                  {report.nextSteps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
