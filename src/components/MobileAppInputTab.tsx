import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileText,
  GitCompare,
  History,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sliders,
  Smartphone,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  extractBriefFromFile,
  formatFileSize,
  MAX_PDF_PAGES,
  type ExtractedBriefFile,
} from '../utils/pdfExtract';
import {
  DEFAULT_MOBILE_SKILL_IDS,
  MOBILE_AGENTIC_INPUT_SKILLS,
  MOBILE_APP_DEFAULT_RAW_INPUT,
  MOBILE_APP_SUGGESTED_INTEGRATIONS,
  runMobileAgenticInputSkills,
  type MobileAgenticSkill,
  type MobileAppConfig,
  type MobileInputAnalysis,
  type MobilePlatformTarget,
  type MobileReleaseTrack,
  type MobileSuggestedIntegration,
  type MobileTechStack,
} from '../data/mobileAppSpecData';

export interface MobileInputVersion {
  id: string;
  label: string;
  timestamp: string;
  accepted: boolean;
  original: string;
  enhanced: string;
}

const SPELLING_FIXES: Array<[RegExp, string]> = [
  [/\bandroid\b/gi, 'Android'],
  [/\bapple\b/gi, 'Apple'],
  [/\bios\b/gi, 'iOS'],
  [/\bsqlite\b/gi, 'SQLite'],
  [/\bfcm\b/gi, 'FCM'],
  [/\bapns\b/gi, 'APNs'],
  [/\bface\s?id\b/gi, 'Face ID'],
  [/\btouch\s?id\b/gi, 'Touch ID'],
  [/\btestflight\b/gi, 'TestFlight'],
  [/\bprivacyinfo\.xcprivacy\b/gi, 'PrivacyInfo.xcprivacy'],
  [/\brevenuecat\b/gi, 'RevenueCat'],
  [/\bpasskeys\b/gi, 'Passkeys'],
  [/\bac1\b/gi, 'AC1'],
  [/\bac8\b/gi, 'AC8'],
  [/\bqa\b/gi, 'QA'],
  [/\bui\b/gi, 'UI'],
];

const SKILL_ACCENT: Record<MobileAgenticSkill['accent'], string> = {
  blue: 'text-sky-300 border-sky-400/35 bg-sky-500/12',
  cyan: 'text-cyan-300 border-cyan-400/35 bg-cyan-500/12',
  violet: 'text-violet-300 border-violet-400/35 bg-violet-500/12',
  emerald: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/12',
  amber: 'text-amber-300 border-amber-400/35 bg-amber-500/12',
  rose: 'text-rose-300 border-rose-400/35 bg-rose-500/12',
};

const INTEGRATION_CATEGORIES = [
  'All',
  'Auth & Security',
  'Storage & Security',
  'Sync & Backend',
  'Engagement & Growth',
  'Navigation & UX',
  'Native & AI',
  'QA & Release',
] as const;

export function standardizeMobileAppBrief(
  raw: string,
  config: MobileAppConfig,
  analysis?: MobileInputAnalysis
): string {
  const cleanedLines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      let next = line.replace(/\s+/g, ' ');
      SPELLING_FIXES.forEach(([pattern, replacement]) => {
        next = next.replace(pattern, replacement);
      });
      next = next.charAt(0).toUpperCase() + next.slice(1);
      if (!/[.!?]$/.test(next)) next += '.';
      return next;
    });

  const requirements = cleanedLines.map((line, i) => `${i + 1}. ${line}`).join('\n');
  const activeSkills = config.enabledSkills?.length
    ? config.enabledSkills
    : DEFAULT_MOBILE_SKILL_IDS;

  const sections: string[] = [
    `Title: ${config.appName} (${config.bundleId}) — Android & Apple App`,
    '',
    'Executive Summary:',
    `Design, build, verify, and ship "${config.appName}" targeting ${config.platformTarget} using ${config.techStack} (Android API ${config.minAndroidApi}+ & Apple iOS ${config.minIosVersion}+) with release track "${config.releaseTrack}".`,
    '',
    'Standardized Mobile App Requirements:',
    requirements || '1. Define core screens, offline storage, native permissions, accessibility, and store deliverables.',
  ];

  if (analysis) {
    sections.push(
      '',
      `Agentic Mobile Skills Applied (${activeSkills.length}/${MOBILE_AGENTIC_INPUT_SKILLS.length} · Readiness ${analysis.score.overall}% · ${analysis.source === 'gemini' ? 'Gemini AI' : 'Local Heuristics'}):`
    );
    if (analysis.screensAndGoals.length) {
      sections.push('', 'Decomposed User Flows & Screens:');
      analysis.screensAndGoals.forEach((f) => sections.push(`- ${f}`));
    }
    if (analysis.storePolicies.length) {
      sections.push('', 'Google Play & Apple App Store Compliance:');
      analysis.storePolicies.forEach((p) => sections.push(`- ${p}`));
    }
    if (analysis.mappedNativeApis.length) {
      sections.push('', 'Mapped Native Android & iOS APIs:');
      analysis.mappedNativeApis.forEach((m) => sections.push(`- ${m}`));
    }
    if (analysis.synthesizedAcs.length) {
      sections.push('', 'Synthesized Device QA Criteria (AC1–AC8):');
      analysis.synthesizedAcs.forEach((a) => sections.push(`- ${a}`));
    }
    if (analysis.platformGaps.length) {
      sections.push('', 'Platform Gaps & Resolutions:');
      analysis.platformGaps.forEach((g) => sections.push(`- [Resolved] ${g}`));
    }
  }

  sections.push(
    '',
    'Android & Apple Technical Baseline:',
    `- Package / Bundle ID: ${config.bundleId}`,
    `- Android: API ${config.minAndroidApi}+ · Material 3 · Keystore · FCM · Google Play AAB`,
    `- Apple iOS: iOS ${config.minIosVersion}+ · HIG · Keychain · APNs · PrivacyInfo.xcprivacy · TestFlight / App Store IPA`,
    '- Security: Hardware-backed token storage, TLS 1.2+ / ATS enforced, OSV/MobSF binary scan, zero signing keys in Git.',
    '- Approval gate: Production Play Store & App Store submission locked behind Gate #6 human approval.',
    '',
    'AI Recommendations (Optional Enhancements):',
    '- [Recommended] Enable Sign in with Apple + Passkeys if any third-party social login is used.',
    '- [Recommended] Add Maestro E2E smoke tests (failing CI on error) + Device Cloud screenshots before Gate #6.',
    '- [Optional] Enable OTA Updates (EAS Update / Shorebird) and RevenueCat for unified subscriptions.'
  );

  return sections.join('\n');
}

function computeChangedLines(original: string, enhanced: string) {
  const origSet = new Set(
    original
      .split('\n')
      .map((l) => l.trim().toLowerCase())
      .filter(Boolean)
  );
  return enhanced.split('\n').map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return { line, status: 'blank' as const };
    const isExact = origSet.has(trimmed.toLowerCase());
    const isRec = trimmed.startsWith('- [');
    return {
      line,
      status: isRec ? ('recommended' as const) : isExact ? ('same' as const) : ('added' as const),
    };
  });
}

interface MobileAppInputTabProps {
  config: MobileAppConfig;
  rawInput: string;
  onRawInputChange: (text: string) => void;
  onUpdateConfig: (patch: Partial<MobileAppConfig>) => void;
  acceptedText: string;
  onAccepted: (text: string) => void;
  enabledIntegrationIds: string[];
  onSyncIntegration: (item: MobileSuggestedIntegration) => void;
}

const INPUT_STORAGE_KEY = 'elfabrix-mobile-app-input-versions-v1';

function loadVersions(): MobileInputVersion[] {
  try {
    const raw = localStorage.getItem(INPUT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function MobileAppInputTab({
  config,
  rawInput,
  onRawInputChange,
  onUpdateConfig,
  acceptedText,
  onAccepted,
  enabledIntegrationIds,
  onSyncIntegration,
}: MobileAppInputTabProps) {
  const activeSkills = useMemo(
    () => (config.enabledSkills?.length ? config.enabledSkills : DEFAULT_MOBILE_SKILL_IDS),
    [config.enabledSkills]
  );

  const [analysis, setAnalysis] = useState<MobileInputAnalysis>(() =>
    runMobileAgenticInputSkills(rawInput, config, activeSkills)
  );
  const [enhancedDraft, setEnhancedDraft] = useState(() => {
    if (acceptedText) return acceptedText;
    const init = runMobileAgenticInputSkills(rawInput, config, activeSkills);
    return standardizeMobileAppBrief(rawInput, config, init);
  });

  const [pipelineRunning, setPipelineRunning] = useState(false);
  const [aiEnhancing, setAiEnhancing] = useState(false);
  const [runningSkillIdx, setRunningSkillIdx] = useState(-1);
  const [completedSkillIds, setCompletedSkillIds] = useState<string[]>(activeSkills);

  const [isEditing, setIsEditing] = useState(false);
  const [showDiff, setShowDiff] = useState(true);
  const [versions, setVersions] = useState<MobileInputVersion[]>(() => loadVersions());
  const [notice, setNotice] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<ExtractedBriefFile | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [suggestionCategory, setSuggestionCategory] = useState<string>('All');
  const [suggestionSearch, setSuggestionSearch] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3400);
  };

  const handleBriefFile = async (file: File | null | undefined) => {
    if (!file) return;
    setUploadingFile(true);
    setUploadError(null);
    try {
      const extracted = await extractBriefFromFile(file);
      setUploadedFile(extracted);
      onRawInputChange(extracted.text);
      const nextAnalysis = runMobileAgenticInputSkills(extracted.text, config, activeSkills);
      setAnalysis(nextAnalysis);
      setEnhancedDraft(standardizeMobileAppBrief(extracted.text, config, nextAnalysis));
      setCompletedSkillIds(activeSkills);
      setIsEditing(false);
      flashNotice(
        `Loaded "${extracted.fileName}" (${
          extracted.kind === 'pdf'
            ? `${extracted.pageCount}/${MAX_PDF_PAGES} PDF page${extracted.pageCount === 1 ? '' : 's'}`
            : 'text file'
        }).`
      );
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to read uploaded file. Please try another PDF or text file.'
      );
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (!pipelineRunning) return;
    const orderedIds = MOBILE_AGENTIC_INPUT_SKILLS.map((s) => s.id).filter((id) =>
      activeSkills.includes(id)
    );
    if (orderedIds.length === 0) {
      setPipelineRunning(false);
      return;
    }

    if (runningSkillIdx >= orderedIds.length) {
      const next = runMobileAgenticInputSkills(rawInput, config, activeSkills);
      setAnalysis(next);
      setEnhancedDraft(standardizeMobileAppBrief(rawInput, config, next));
      setIsEditing(false);
      setPipelineRunning(false);
      setRunningSkillIdx(-1);
      flashNotice(`Applied ${orderedIds.length} mobile skills (Local Heuristics) — Readiness ${next.score.overall}%.`);
      return;
    }

    const currentId = orderedIds[runningSkillIdx];
    const timer = window.setTimeout(() => {
      setCompletedSkillIds((prev) => (prev.includes(currentId) ? prev : [...prev, currentId]));
      setRunningSkillIdx((idx) => idx + 1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [pipelineRunning, runningSkillIdx, activeSkills, rawInput, config]);

  const handleEnhanceWithAi = async () => {
    if (!rawInput.trim() || aiEnhancing || pipelineRunning) return;
    setAiEnhancing(true);
    try {
      const response = await fetch('/api/mobile/enhance-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawInput,
          config: {
            appName: config.appName,
            bundleId: config.bundleId,
            platformTarget: config.platformTarget,
            techStack: config.techStack,
            minAndroidApi: config.minAndroidApi,
            minIosVersion: config.minIosVersion,
            releaseTrack: config.releaseTrack,
          },
          enabledSkills: activeSkills,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'AI service unavailable.');
      }

      const fallbackLocal = runMobileAgenticInputSkills(rawInput, config, activeSkills);
      const pick = (arr: unknown, fb: string[]) =>
        Array.isArray(arr) && arr.length > 0 ? (arr as string[]) : fb;

      const screensAndGoals = pick(data.screensAndGoals, fallbackLocal.screensAndGoals);
      const storePolicies = pick(data.storePolicies, fallbackLocal.storePolicies);
      const platformGaps = pick(data.platformGaps, fallbackLocal.platformGaps);
      const mappedNativeApis = pick(data.mappedNativeApis, fallbackLocal.mappedNativeApis);
      const synthesizedAcs = pick(data.synthesizedAcs, fallbackLocal.synthesizedAcs);
      const critiqueNotes = pick(data.critiqueNotes, fallbackLocal.critiqueNotes);

      const findings = [
        {
          skillId: 'ux-intent-decomposer',
          skillName: 'Screen & Flow Decomposer',
          status: 'applied' as const,
          summary: `Gemini mapped ${screensAndGoals.length} user flow${screensAndGoals.length === 1 ? '' : 's'}.`,
          items: screensAndGoals,
        },
        {
          skillId: 'store-policy-extractor',
          skillName: 'Store Policy & Privacy Extractor',
          status: 'applied' as const,
          summary: `Extracted ${storePolicies.length} Play & App Store compliance rules.`,
          items: storePolicies,
        },
        {
          skillId: 'platform-gap-detector',
          skillName: 'Android & iOS Gap Detector',
          status: platformGaps.some((g) => /missing|gap|->/i.test(g)) ? ('warning' as const) : ('applied' as const),
          summary: `Flagged ${platformGaps.length} platform note${platformGaps.length === 1 ? '' : 's'}.`,
          items: platformGaps,
        },
        {
          skillId: 'native-api-mapper',
          skillName: 'Native API & SDK Mapper',
          status: 'applied' as const,
          summary: `Mapped ${mappedNativeApis.length} native SDK integration${mappedNativeApis.length === 1 ? '' : 's'}.`,
          items: mappedNativeApis,
        },
        {
          skillId: 'device-ac-synthesizer',
          skillName: 'Device QA & AC Synthesizer',
          status: 'applied' as const,
          summary: `Generated ${synthesizedAcs.length} cross-device QA assertions.`,
          items: synthesizedAcs,
        },
        {
          skillId: 'app-critique-refiner',
          skillName: 'UX & Store Critique Loop',
          status: (data.score?.overall ?? 80) >= 80 ? ('applied' as const) : ('warning' as const),
          summary: `Gemini AI readiness score: ${data.score?.overall ?? fallbackLocal.score.overall}%.`,
          items: critiqueNotes,
        },
      ];

      const aiAnalysis: MobileInputAnalysis = {
        score: data.score ?? fallbackLocal.score,
        findings,
        screensAndGoals,
        storePolicies,
        platformGaps,
        mappedNativeApis,
        synthesizedAcs,
        critiqueNotes,
        ranAt: data.ranAt || fallbackLocal.ranAt,
        source: 'gemini',
      };

      setAnalysis(aiAnalysis);
      setCompletedSkillIds(activeSkills);
      setEnhancedDraft(
        typeof data.enhancedBrief === 'string' && data.enhancedBrief.trim()
          ? data.enhancedBrief.trim()
          : standardizeMobileAppBrief(rawInput, config, aiAnalysis)
      );
      setIsEditing(false);
      flashNotice(`Enhanced with Gemini AI — Overall App Score ${aiAnalysis.score.overall}%.`);
    } catch (err: any) {
      const local = runMobileAgenticInputSkills(rawInput, config, activeSkills);
      setAnalysis(local);
      setCompletedSkillIds(activeSkills);
      setEnhancedDraft(standardizeMobileAppBrief(rawInput, config, local));
      setIsEditing(false);
      flashNotice(
        `${err?.message || 'AI unavailable'} — ran Local Heuristics instead (${local.score.overall}%).`
      );
    } finally {
      setAiEnhancing(false);
    }
  };

  const toggleSkill = (id: string) => {
    const exists = activeSkills.includes(id);
    const next = exists ? activeSkills.filter((x) => x !== id) : [...activeSkills, id];
    if (next.length === 0) {
      flashNotice('Keep at least one agentic skill active.');
      return;
    }
    onUpdateConfig({ enabledSkills: next });
    const nextAnalysis = runMobileAgenticInputSkills(rawInput, { ...config, enabledSkills: next }, next);
    setAnalysis(nextAnalysis);
    setCompletedSkillIds(next);
  };

  const handleRunSkills = () => {
    setCompletedSkillIds([]);
    setRunningSkillIdx(0);
    setPipelineRunning(true);
  };

  const diffRows = useMemo(
    () => computeChangedLines(rawInput, enhancedDraft),
    [rawInput, enhancedDraft]
  );

  const matchedSuggestions = useMemo(() => {
    const hay = `${rawInput}\n${enhancedDraft}`.toLowerCase();
    const q = suggestionSearch.trim().toLowerCase();
    return MOBILE_APP_SUGGESTED_INTEGRATIONS.map((item) => ({
      item,
      hits: item.keywords.filter((k) => hay.includes(k)).length,
    }))
      .filter(({ item }) => {
        if (suggestionCategory !== 'All' && item.category !== suggestionCategory) return false;
        if (
          q &&
          !item.name.toLowerCase().includes(q) &&
          !item.description.toLowerCase().includes(q) &&
          !item.category.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.hits - a.hits);
  }, [rawInput, enhancedDraft, suggestionCategory, suggestionSearch]);

  const persistVersions = (next: MobileInputVersion[]) => {
    setVersions(next);
    try {
      localStorage.setItem(INPUT_STORAGE_KEY, JSON.stringify(next.slice(0, 12)));
    } catch {
      // ignore quota errors
    }
  };

  const handleAccept = () => {
    onAccepted(enhancedDraft);
    const stamp = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    persistVersions([
      {
        id: `mav-${Date.now()}`,
        label: `v${versions.length + 1} · ${analysis.score.overall}% ready`,
        timestamp: stamp,
        accepted: true,
        original: rawInput,
        enhanced: enhancedDraft,
      },
      ...versions,
    ]);
    flashNotice('Mobile app brief accepted and synced to Build Loop, QA, Output bundle, and Store Deploy.');
  };

  const handleSaveDraft = () => {
    const stamp = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    persistVersions([
      {
        id: `mav-${Date.now()}`,
        label: `Draft v${versions.length + 1}`,
        timestamp: stamp,
        accepted: false,
        original: rawInput,
        enhanced: enhancedDraft,
      },
      ...versions,
    ]);
    setIsEditing(false);
    flashNotice('Draft version saved to local history.');
  };

  const orderedActiveIds = MOBILE_AGENTIC_INPUT_SKILLS.map((s) => s.id).filter((id) =>
    activeSkills.includes(id)
  );

  return (
    <div className="space-y-4">
      {/* Android & Apple Parameters Strip */}
      <section className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-sky-300" />
            <h2 className="text-base font-semibold text-white">
              Android &amp; Apple App Parameters
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300">
            <Smartphone className="w-3.5 h-3.5" />
            API {config.minAndroidApi}+ · iOS {config.minIosVersion}+ · {config.techStack}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">App Name</label>
            <input
              type="text"
              value={config.appName}
              onChange={(e) => onUpdateConfig({ appName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Bundle / Package ID</label>
            <input
              type="text"
              value={config.bundleId}
              onChange={(e) => onUpdateConfig({ bundleId: e.target.value.trim() || 'com.example.app' })}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-sky-200 focus:outline-none focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Platform Target</label>
            <select
              value={config.platformTarget}
              onChange={(e) =>
                onUpdateConfig({ platformTarget: e.target.value as MobilePlatformTarget })
              }
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            >
              <option value="Android & Apple (Cross-Platform)">Android &amp; Apple</option>
              <option value="Android (Kotlin / Compose)">Android (Kotlin)</option>
              <option value="Apple iOS (Swift / SwiftUI)">Apple iOS (Swift)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Tech Stack</label>
            <select
              value={config.techStack}
              onChange={(e) => onUpdateConfig({ techStack: e.target.value as MobileTechStack })}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            >
              <option value="React Native (Expo)">React Native (Expo)</option>
              <option value="Flutter">Flutter</option>
              <option value="Native (Kotlin + Swift)">Native (Kotlin + Swift)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Min OS Baseline</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                min={23}
                max={36}
                value={config.minAndroidApi}
                onChange={(e) =>
                  onUpdateConfig({ minAndroidApi: Math.max(23, Math.min(36, Number(e.target.value) || 26)) })
                }
                aria-label="Min Android API"
                className="w-1/2 px-2 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white tabular-nums focus:outline-none focus:border-sky-400"
              />
              <input
                type="text"
                value={config.minIosVersion}
                onChange={(e) => onUpdateConfig({ minIosVersion: e.target.value })}
                aria-label="Min iOS version"
                className="w-1/2 px-2 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white tabular-nums focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Release Track</label>
            <select
              value={config.releaseTrack}
              onChange={(e) => onUpdateConfig({ releaseTrack: e.target.value as MobileReleaseTrack })}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            >
              <option value="Internal / TestFlight">Internal / TestFlight</option>
              <option value="Closed Beta">Closed Beta</option>
              <option value="Production Rollout">Production Rollout</option>
            </select>
          </div>
        </div>
      </section>

      {/* Interactive Agentic Skills Pipeline for Android & Apple */}
      <section className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Wand2 className="w-4 h-4 text-violet-300" />
              <h2 className="text-base font-semibold text-white">
                Agentic Mobile App Skills Pipeline
              </h2>
              <span
                className={`font-mono text-[10px] px-2 py-0.5 rounded border ${
                  analysis.source === 'gemini'
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    : 'bg-sky-500/15 border-sky-400/35 text-sky-200'
                }`}
              >
                {analysis.source === 'gemini' ? 'Gemini AI' : 'Local Heuristics'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Run Gemini AI analysis (falls back to local heuristics if no key is attached) or quick local scan across six mobile-aware skills.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={pipelineRunning || aiEnhancing}
              onClick={handleRunSkills}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 disabled:opacity-55 inline-flex items-center gap-1.5"
            >
              {pipelineRunning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Scanning ({Math.min(runningSkillIdx + 1, orderedActiveIds.length)}/{orderedActiveIds.length})...
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Quick Heuristic Scan
                </>
              )}
            </button>
            <button
              type="button"
              disabled={pipelineRunning || aiEnhancing}
              onClick={handleEnhanceWithAi}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-violet-600 via-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              {aiEnhancing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Enhancing with AI...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Enhance with AI
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {MOBILE_AGENTIC_INPUT_SKILLS.map((skill) => {
            const enabled = activeSkills.includes(skill.id);
            const pos = orderedActiveIds.indexOf(skill.id);
            const isRunning = pipelineRunning && runningSkillIdx === pos;
            const isDone = completedSkillIds.includes(skill.id) && enabled;
            const finding = analysis.findings.find((f) => f.skillId === skill.id);

            return (
              <button
                key={skill.id}
                type="button"
                onClick={() => toggleSkill(skill.id)}
                className={`text-left rounded-xl border p-3.5 transition-all flex flex-col justify-between gap-2 ${
                  enabled
                    ? isRunning
                      ? 'bg-sky-500/15 border-sky-400 ring-1 ring-sky-400/50'
                      : 'bg-[#07122a] border-white/15 hover:border-sky-400/45'
                    : 'bg-[#050c1d] border-white/[0.06] opacity-55 hover:opacity-85'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${SKILL_ACCENT[skill.accent]}`}
                    >
                      {skill.phase}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold">
                      {isRunning ? (
                        <span className="text-sky-300 inline-flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" /> Running
                        </span>
                      ) : isDone && finding?.status === 'warning' ? (
                        <span className="text-amber-300 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Flagged
                        </span>
                      ) : isDone ? (
                        <span className="text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Applied
                        </span>
                      ) : enabled ? (
                        <span className="text-slate-300">Queued</span>
                      ) : (
                        <span className="text-slate-500">Off</span>
                      )}
                    </span>
                  </div>
                  <h3 className="text-xs font-bold text-white">{skill.name}</h3>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{skill.shortDesc}</p>
                </div>
                {finding && enabled && (
                  <p className="text-[10.5px] text-sky-200/90 pt-1.5 border-t border-white/[0.06]">
                    {finding.summary}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {/* Mobile Quality Scorecard */}
        <div className="rounded-xl bg-[#07122a] border border-white/[0.08] p-4 grid grid-cols-2 md:grid-cols-5 gap-4 items-center">
          {[
            { label: 'UX Clarity', value: analysis.score.uxClarity, bar: 'from-sky-400 to-blue-500' },
            { label: 'Store Compliance', value: analysis.score.storeCompliance, bar: 'from-emerald-400 to-green-500' },
            { label: 'Testability', value: analysis.score.testability, bar: 'from-cyan-400 to-teal-500' },
            { label: 'Buildability', value: analysis.score.buildability, bar: 'from-violet-400 to-indigo-500' },
          ].map((m) => (
            <div key={m.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">{m.label}</span>
                <span className="font-mono font-bold text-white tabular-nums">{m.value}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${m.bar} transition-all duration-300`}
                  style={{ width: `${m.value}%` }}
                />
              </div>
            </div>
          ))}
          <div className="col-span-2 md:col-span-1 md:text-right border-t md:border-t-0 md:border-l border-white/[0.08] pt-3 md:pt-0 md:pl-4">
            <p className="text-[10.5px] text-slate-400">Overall App Score</p>
            <p className="text-2xl font-bold text-emerald-300 tabular-nums leading-tight">
              {analysis.score.overall}%
            </p>
            <p className="text-[10px] font-mono text-slate-500">Ran {analysis.ranAt}</p>
          </div>
        </div>
      </section>

      {notice && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Dual Panel: Raw Brief + Enhanced Android/iOS Spec */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section
          className={`panel-surface rounded-2xl p-5 flex flex-col gap-3 transition-colors ${
            isDraggingFile ? 'border-sky-400 ring-2 ring-sky-400/40 bg-sky-500/[0.06]' : ''
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!isDraggingFile) setIsDraggingFile(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setIsDraggingFile(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            const dropped = e.dataTransfer.files?.[0];
            void handleBriefFile(dropped);
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">1. Raw App Idea Brief</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Auto-saved locally alongside all revisions. Upload PDF (up to {MAX_PDF_PAGES} pages), TXT, or MD.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                className="hidden"
                onChange={(e) => void handleBriefFile(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={uploadingFile}
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-500/20 border border-sky-400/40 text-sky-100 hover:bg-sky-500/30 disabled:opacity-60 inline-flex items-center gap-1"
              >
                {uploadingFile ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" /> Reading...
                  </>
                ) : (
                  <>
                    <Upload className="w-3 h-3" /> Upload File
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  onRawInputChange(MOBILE_APP_DEFAULT_RAW_INPUT);
                  const fresh = runMobileAgenticInputSkills(MOBILE_APP_DEFAULT_RAW_INPUT, config, activeSkills);
                  setAnalysis(fresh);
                  setEnhancedDraft(standardizeMobileAppBrief(MOBILE_APP_DEFAULT_RAW_INPUT, config, fresh));
                  setCompletedSkillIds(activeSkills);
                  setUploadedFile(null);
                  setUploadError(null);
                }}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Reset Sample
              </button>
            </div>
          </div>

          {uploadError && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-[11px] text-rose-100 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0 mt-0.5" />
              <span className="flex-1">{uploadError}</span>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                className="text-rose-200 hover:text-white"
                aria-label="Dismiss upload error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {uploadedFile && (
            <div className="rounded-lg bg-emerald-500/12 border border-emerald-400/30 px-3 py-2 text-[11px] text-emerald-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span className="font-semibold truncate">{uploadedFile.fileName}</span>
                <span className="text-emerald-200/80 font-mono shrink-0">
                  {uploadedFile.kind === 'pdf'
                    ? `${uploadedFile.pageCount}/${MAX_PDF_PAGES} pages`
                    : 'Text'}{' '}
                  · {formatFileSize(uploadedFile.fileSizeBytes)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setUploadedFile(null)}
                className="text-emerald-200 hover:text-white shrink-0"
                aria-label="Clear uploaded file badge"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <textarea
            rows={13}
            value={rawInput}
            onChange={(e) => onRawInputChange(e.target.value)}
            placeholder={`Describe the Android and Apple app you want to create, or drop a PDF (up to ${MAX_PDF_PAGES} pages) here...`}
            className="w-full flex-1 rounded-xl bg-[#07122a] border border-white/15 p-3.5 text-xs font-mono leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-400 tabular-nums">
              {rawInput.trim().split(/\s+/).filter(Boolean).length} words
              {uploadedFile?.kind === 'pdf'
                ? ` · ${uploadedFile.pageCount}/${MAX_PDF_PAGES} PDF page${uploadedFile.pageCount === 1 ? '' : 's'}`
                : ` · PDF up to ${MAX_PDF_PAGES} pages`}
              {' · saved locally'}
            </span>
            <button
              type="button"
              disabled={pipelineRunning || aiEnhancing}
              onClick={handleRunSkills}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Apply Skills &amp; Standardize
            </button>
          </div>
        </section>

        <section className="panel-surface rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                2. Agentic-Enhanced Mobile App Spec
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Feeds the Build Loop, Store Staging, QA AC1–AC8, and dynamic ZIP output bundle.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowDiff((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border inline-flex items-center gap-1 ${
                  showDiff
                    ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                    : 'bg-[#0e1f44] border-white/15 text-slate-300'
                }`}
              >
                <GitCompare className="w-3 h-3" /> Diff
              </button>
              <button
                type="button"
                onClick={() => setIsEditing((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
              >
                <Pencil className="w-3 h-3" /> {isEditing ? 'Preview' : 'Edit'}
              </button>
            </div>
          </div>

          {isEditing ? (
            <textarea
              rows={13}
              value={enhancedDraft}
              onChange={(e) => setEnhancedDraft(e.target.value)}
              className="w-full flex-1 rounded-xl bg-[#07122a] border border-sky-400/45 p-3.5 text-xs font-mono leading-relaxed text-slate-100 focus:outline-none"
            />
          ) : (
            <div className="flex-1 max-h-[310px] overflow-y-auto rounded-xl bg-[#07122a] border border-white/15 p-3.5 text-xs font-mono leading-relaxed space-y-0.5">
              {diffRows.map((row, idx) => {
                if (row.status === 'blank') return <div key={idx} className="h-2" />;
                if (!showDiff) {
                  return (
                    <div key={idx} className="text-slate-200 whitespace-pre-wrap">
                      {row.line}
                    </div>
                  );
                }
                const cls =
                  row.status === 'recommended'
                    ? 'bg-amber-500/10 text-amber-200 border-l-2 border-amber-400 pl-2'
                    : row.status === 'added'
                    ? 'bg-sky-500/10 text-sky-100 border-l-2 border-sky-400 pl-2'
                    : 'text-slate-300 pl-2';
                return (
                  <div key={idx} className={`whitespace-pre-wrap rounded-r ${cls}`}>
                    {row.line}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRunSkills}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Re-run
              </button>
              <button
                type="button"
                onClick={handleSaveDraft}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
              >
                <Save className="w-3 h-3" /> Save Draft
              </button>
            </div>
            <button
              type="button"
              onClick={handleAccept}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110 inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              Accept App Brief
            </button>
          </div>
        </section>
      </div>

      {/* Live Skill Findings Trace */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">
            Mobile Agentic Skills Output Trace ({analysis.findings.length} executed)
          </h3>
          <span className="text-[11px] font-mono text-slate-400">Updated {analysis.ranAt}</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {analysis.findings.map((finding) => (
            <div
              key={finding.skillId}
              className="rounded-xl bg-[#07122a] border border-white/[0.08] p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-white">{finding.skillName}</h4>
                <span
                  className={`text-[10.5px] font-semibold ${
                    finding.status === 'warning' ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {finding.status === 'warning' ? 'Actionable Notes' : 'Verified'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">{finding.summary}</p>
              <ul className="space-y-1 text-[11px] text-slate-200 font-mono max-h-36 overflow-y-auto">
                {finding.items.map((item, idx) => (
                  <li key={idx} className="leading-snug flex items-start gap-1.5">
                    <span className="text-sky-400 shrink-0">›</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Recommended Android & Apple Integrations (All 21 SDKs, Filterable & Searchable) */}
      <section className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Recommended Android &amp; Apple Integrations ({MOBILE_APP_SUGGESTED_INTEGRATIONS.length})
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Toggle SDKs to sync directly into <span className="font-mono text-sky-300">store_compliance.json</span>, <span className="font-mono text-sky-300">.env.example</span>, Privacy Manifest, and CI/CD pipelines.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={suggestionSearch}
                onChange={(e) => setSuggestionSearch(e.target.value)}
                placeholder="Filter SDKs..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#07122a] border border-white/15 text-[11.5px] text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
            <span className="text-xs font-mono text-emerald-300 tabular-nums whitespace-nowrap">
              {enabledIntegrationIds.length} active
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {INTEGRATION_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSuggestionCategory(cat)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                suggestionCategory === cat
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                  : 'bg-[#07122a]/70 border-white/10 text-slate-400 hover:text-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {matchedSuggestions.map(({ item, hits }) => {
            const synced = enabledIntegrationIds.includes(item.id);
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  synced
                    ? 'bg-[#071a30] border-emerald-400/35'
                    : hits > 0
                    ? 'bg-[#07122a] border-sky-400/30'
                    : 'bg-[#07122a] border-white/[0.08]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-sky-300">{item.category}</span>
                    <div className="flex items-center gap-1.5">
                      {hits > 0 && !synced && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/35 text-sky-200">
                          Brief Match
                        </span>
                      )}
                      <span
                        className={`text-[10.5px] font-semibold ${
                          item.priority === 'Essential'
                            ? 'text-emerald-300'
                            : item.priority === 'Recommended'
                            ? 'text-amber-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {item.priority}
                      </span>
                    </div>
                  </div>
                  <h4 className="text-sm font-semibold text-white">{item.name}</h4>
                  <p className="text-[11.5px] text-slate-400 leading-relaxed">{item.explanation}</p>
                  <p className="text-[10.5px] font-mono text-slate-300/90">
                    Modules: {item.targetModules.join(', ')}
                  </p>
                  {item.envKeys && item.envKeys.length > 0 && (
                    <p className="text-[10px] font-mono text-amber-200/80 truncate" title={item.envKeys.join(', ')}>
                      Env: {item.envKeys.join(', ')}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onSyncIntegration(item)}
                  className={`w-full px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    synced
                      ? 'bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/25'
                      : 'bg-[#0e1f44] border border-sky-400/30 text-sky-100 hover:bg-[#132d63]'
                  }`}
                >
                  {synced ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Enabled in App
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" /> Enable Capability
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {versions.length > 0 && (
        <section className="panel-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-sky-300" />
            <h3 className="text-sm font-semibold text-white">App Brief Revision History</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {versions.slice(0, 6).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  onRawInputChange(v.original);
                  const re = runMobileAgenticInputSkills(v.original, config, activeSkills);
                  setAnalysis(re);
                  setEnhancedDraft(v.enhanced);
                  setCompletedSkillIds(activeSkills);
                  setIsEditing(false);
                  flashNotice(`Restored ${v.label} (${v.timestamp}).`);
                }}
                className="text-left rounded-xl bg-[#07122a] border border-white/[0.08] hover:border-sky-400/40 p-3 transition-colors"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">{v.label}</span>
                  <span className={v.accepted ? 'text-emerald-300 text-[10.5px]' : 'text-slate-400 text-[10.5px]'}>
                    {v.accepted ? 'Accepted' : 'Draft'} · {v.timestamp}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 truncate mt-1">
                  {v.original.split('\n')[0]}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
