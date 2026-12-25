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
  DEFAULT_MOBILE_SKILL_IDS,
  MOBILE_AGENTIC_INPUT_SKILLS,
  MOBILE_APP_DEFAULT_RAW_INPUT,
  MOBILE_APP_MODULES,
  MOBILE_APP_PROFILE,
  MOBILE_BUILD_LOOP_STEPS,
  type MobileAppAC,
  type MobileAppConfig,
  type MobileAppGate,
  type MobileAppIntegration,
} from '../data/mobileAppSpecData';
import { standardizeMobileAppBrief } from './MobileAppInputTab';

interface MobileAppOutputTabProps {
  config: MobileAppConfig;
  acceptedInput: string;
  integrations: MobileAppIntegration[];
  gates: MobileAppGate[];
  acs: MobileAppAC[];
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

export function MobileAppOutputTab({
  config,
  acceptedInput,
  integrations,
  gates,
  acs,
  onNavigateTab,
}: MobileAppOutputTabProps) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [zipping, setZipping] = useState(false);

  const bundleSlug = config.bundleId.replace(/[^a-z0-9-]+/gi, '-').toLowerCase() || 'mobile-app';

  const artifacts = useMemo<OutputArtifact[]>(() => {
    const brief =
      acceptedInput.trim() || standardizeMobileAppBrief(MOBILE_APP_DEFAULT_RAW_INPUT, config);
    const enabledIntegrations = integrations.filter((i) => i.enabled);
    const activeSkills = config.enabledSkills?.length
      ? config.enabledSkills
      : DEFAULT_MOBILE_SKILL_IDS;
    const completedGates = gates.filter((g) => g.status === 'Completed').length;
    const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;
    const gate6Approved = gates.find((g) => g.stage === 6)?.status === 'Completed';

    const manifestObj = {
      schemaVersion: '1.0.0',
      projectType: 'mobile-app-android-and-apple',
      appName: config.appName,
      bundleId: config.bundleId,
      platformTarget: config.platformTarget,
      techStack: config.techStack,
      android: {
        package: config.bundleId,
        minSdkVersion: config.minAndroidApi,
        artifactFormat: 'AAB',
        designSystem: 'Material 3',
        pushProvider: 'FCM',
      },
      ios: {
        bundleIdentifier: config.bundleId,
        deploymentTarget: config.minIosVersion,
        artifactFormat: 'IPA',
        designSystem: 'Apple HIG',
        pushProvider: 'APNs',
      },
      releaseTrack: config.releaseTrack,
      gate6Approved,
      agenticSkills: MOBILE_AGENTIC_INPUT_SKILLS.filter((s) => activeSkills.includes(s.id)).map(
        (s) => ({ id: s.id, name: s.name, phase: s.phase })
      ),
      buildSteps: MOBILE_BUILD_LOOP_STEPS.map((s) => s.label),
      modules: MOBILE_APP_MODULES.map((m) => ({ moduleId: m.moduleId, name: m.name })),
      enabledCapabilities: enabledIntegrations.map((i) => ({
        id: i.id,
        name: i.name,
        category: i.category,
        compatibility: i.compatibility,
      })),
      readiness: {
        completedGates: `${completedGates}/${gates.length}`,
        verifiedAcs: `${passedAcs}/${acs.length}`,
      },
      generatedAt: new Date().toISOString(),
    };

    const appSpecMd = `# APP_SPEC.md — ${config.appName}

- **Bundle / Package ID:** \`${config.bundleId}\`
- **Platform Target:** ${config.platformTarget}
- **Tech Stack:** ${config.techStack}
- **OS Baseline:** Android API ${config.minAndroidApi}+ · Apple iOS ${config.minIosVersion}+
- **Release Track:** ${config.releaseTrack}

## Architecture Overview
${MOBILE_APP_PROFILE.architecture}

## Platforms & Experience
${MOBILE_APP_PROFILE.platforms}

## Accessibility & Security
- **Accessibility:** ${MOBILE_APP_PROFILE.accessibility}
- **Storage:** ${MOBILE_APP_PROFILE.storage}
- **Permissions:** ${MOBILE_APP_PROFILE.permissions}

## Hard Rules (Never Violate)
${MOBILE_APP_PROFILE.never}

## Accepted App Brief Snapshot
${brief}
`;

    const appConfigTs = `// Cross-platform Android & Apple configuration template for ${config.appName}
export default {
  expo: {
    name: '${config.appName.replace(/'/g, "\\'")}',
    slug: '${bundleSlug}',
    version: '1.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'automatic',
    scheme: '${bundleSlug}',
    android: {
      package: '${config.bundleId}',
      versionCode: 1,
      minSdkVersion: ${config.minAndroidApi},
      permissions: ['android.permission.POST_NOTIFICATIONS', 'android.permission.USE_BIOMETRIC'],
      edgeToEdgeEnabled: true,
    },
    ios: {
      bundleIdentifier: '${config.bundleId}',
      buildNumber: '1',
      deploymentTarget: '${config.minIosVersion}',
      supportsTablet: true,
      infoPlist: {
        NSFaceIDUsageDescription: 'Unlock your account securely with Face ID.',
      },
    },
    extra: {
      releaseTrack: '${config.releaseTrack}',
      techStack: '${config.techStack}',
      gate6Approved: ${gate6Approved},
    },
  },
};
`;

    const storeCompliance = JSON.stringify(
      {
        bundleId: config.bundleId,
        gate6HumanApproval: gate6Approved,
        googlePlay: {
          dataSafetyFormCompleted: false,
          encryptedInTransit: true,
          inAppAccountDeletionUrl: 'REQUIRED_BEFORE_PRODUCTION',
          uploadKeySigningOutsideRepo: true,
          targetTrack: config.releaseTrack,
        },
        appleAppStore: {
          privacyNutritionLabelsCompleted: false,
          appTransportSecurityEnforced: true,
          inAppAccountDeletionFlow: 'REQUIRED_IF_ACCOUNTS_EXIST',
          faceIdPurposeStringDeclared: true,
          targetTrack: config.releaseTrack,
        },
        accessibilityChecks: ['VoiceOver', 'TalkBack', 'Dynamic Type 1.5x', '44-48pt tap targets'],
        verifiedAcs: `${passedAcs}/${acs.length}`,
      },
      null,
      2
    );

    const qaReport = `# AC1–AC8 Device QA Report — ${config.appName}

- **Bundle ID:** \`${config.bundleId}\`
- **Targets:** Android API ${config.minAndroidApi}+ & Apple iOS ${config.minIosVersion}+
- **Completed Gates:** ${completedGates} / ${gates.length}
- **Verified Checks:** ${passedAcs} / ${acs.length}
- **Gate #6 Approval:** ${gate6Approved ? 'APPROVED' : 'AWAITING APPROVAL'}

| AC | Category | Module | Stage | Verdict | Requirement |
| --- | --- | --- | --- | --- | --- |
${acs
  .map(
    (a) =>
      `| ${a.id} | ${a.category} | \`${a.module}\` | ${a.label} | **${a.verdict}** | ${a.requirement} |`
  )
  .join('\n')}
`;

    const runbookMd = `# Android & Apple Release Runbook — ${config.appName}

## 1. Local Setup
\`\`\`bash
unzip ${bundleSlug}-mobile-app-bundle.zip -d ./${bundleSlug}
cd ./${bundleSlug}
cp .env.example .env
# Install dependencies for ${config.techStack}
\`\`\`

## 2. Internal Builds (Safe Pre-Release)
- **Android AAB (Play Internal Testing):**
  \`eas build --platform android --profile preview\` (or \`./gradlew bundleRelease\`)
- **Apple IPA (TestFlight):**
  \`eas build --platform ios --profile preview\` (or Xcode Archive -> TestFlight)

## 3. Production Store Submission (Only After Gate #6 Approval)
1. Confirm \`store_compliance.json\` privacy labels, Data Safety form, and account deletion URL.
2. Verify signing keys live exclusively in CI secrets.
3. Submit staged rollout (10% -> 50% -> 100%) and monitor crash-free sessions (>99.5%).

## 4. Rollback Plan
1. Halt staged rollout in Google Play Console / App Store Connect.
2. Revert to last verified release candidate build or disable remote feature flag.
`;

    return [
      {
        id: 'manifest',
        fileName: 'app_manifest.json',
        title: 'App Manifest (Android + iOS)',
        category: 'Configuration',
        description: 'Complete machine-readable app config, OS baselines, enabled skills, and native capabilities.',
        icon: 'json',
        content: JSON.stringify(manifestObj, null, 2),
      },
      {
        id: 'spec',
        fileName: 'APP_SPEC.md',
        title: 'APP_SPEC & Product Brief',
        category: 'Specification',
        description: 'Accepted mobile app spec, Android/Apple architecture, accessibility rules, and security baseline.',
        icon: 'md',
        content: appSpecMd,
      },
      {
        id: 'config',
        fileName: 'app.config.ts',
        title: 'Cross-Platform App Config',
        category: 'Build Config',
        description: 'Ready-to-adapt Android package, iOS bundleIdentifier, permissions, dark mode, and version metadata.',
        icon: 'code',
        content: appConfigTs,
      },
      {
        id: 'compliance',
        fileName: 'store_compliance.json',
        title: 'Store Compliance Checklist',
        category: 'Play & App Store',
        description: 'Google Play Data Safety, Apple Privacy Labels, account deletion, ATS, and signing verification.',
        icon: 'json',
        content: storeCompliance,
      },
      {
        id: 'qa',
        fileName: 'AC1_AC8_device_qa_report.md',
        title: 'AC1–AC8 Device QA Report',
        category: 'QA Evidence',
        description: 'Live snapshot of mobile staging gates and cross-device acceptance criteria verdicts.',
        icon: 'md',
        content: qaReport,
      },
      {
        id: 'runbook',
        fileName: 'release_runbook.md',
        title: 'Release & Rollback Runbook',
        category: 'Operations',
        description: 'Exact Android AAB, iOS TestFlight, store submission, and staged-rollout rollback instructions.',
        icon: 'md',
        content: runbookMd,
      },
    ];
  }, [config, acceptedInput, integrations, gates, acs, bundleSlug]);

  const previewArtifact = artifacts.find((a) => a.id === previewId) ?? null;
  const completedGates = gates.filter((g) => g.status === 'Completed').length;
  const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;
  const enabledCount = integrations.filter((i) => i.enabled).length;

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      const zip = new JSZip();
      artifacts.forEach((art) => zip.file(art.fileName, art.content));
      zip.file(
        'workspace/brief.md',
        acceptedInput.trim() || standardizeMobileAppBrief(MOBILE_APP_DEFAULT_RAW_INPUT, config)
      );
      zip.file(
        'APP_MEMORY.md',
        `# APP_MEMORY.md — ${config.appName}\n\n- Targets: Android API ${config.minAndroidApi}+ & Apple iOS ${config.minIosVersion}+\n- Default track: ${config.releaseTrack}\n`
      );
      zip.file(
        '.env.example',
        'API_BASE_URL=https://api.example.com\nFCM_SERVER_KEY=\nAPNS_KEY_ID=\nEXPO_TOKEN=\n'
      );
      zip.file(
        'agentic_skills.json',
        JSON.stringify(
          MOBILE_AGENTIC_INPUT_SKILLS.map((s) => ({
            ...s,
            enabled: (config.enabledSkills?.length
              ? config.enabledSkills
              : DEFAULT_MOBILE_SKILL_IDS
            ).includes(s.id),
          })),
          null,
          2
        )
      );
      zip.file(
        'README.md',
        `# ${config.appName} (${config.bundleId})\n\nAndroid & Apple mobile app bundle. See \`release_runbook.md\` for build, TestFlight/Play Internal upload, and rollback instructions.\n`
      );
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${bundleSlug}-mobile-app-bundle.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="panel-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            Android &amp; Apple App Output Package
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Download every config, specification, compliance checklist, QA report, and release runbook needed to build and ship <strong className="text-white">{config.appName}</strong> to Google Play and the Apple App Store.
          </p>
        </div>
        <button
          type="button"
          disabled={zipping}
          onClick={handleDownloadZip}
          className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
        >
          <Package className="w-4 h-4" />
          {zipping ? 'Packaging ZIP...' : `Download ${bundleSlug}.zip`}
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Target Platforms', value: 'Android + iOS', sub: `API ${config.minAndroidApi}+ · iOS ${config.minIosVersion}+` },
          { label: 'Store Gates', value: `${completedGates} / ${gates.length}`, sub: 'Gate #6 release lock' },
          { label: 'Device QA ACs', value: `${passedAcs} / ${acs.length}`, sub: 'AC1–AC8 checks' },
          { label: 'Active Capabilities', value: `${enabledCount}`, sub: config.techStack },
        ].map((kpi) => (
          <div key={kpi.label} className="panel-surface rounded-2xl p-4">
            <p className="text-[11px] text-slate-400">{kpi.label}</p>
            <p className="text-lg font-bold text-white mt-1 tabular-nums truncate">{kpi.value}</p>
            <p className="text-[10.5px] text-sky-300/80 mt-0.5 truncate">{kpi.sub}</p>
          </div>
        ))}
      </div>

      <div className="panel-surface rounded-2xl p-4 overflow-x-auto">
        <div className="flex items-center justify-between gap-2 min-w-max">
          {[
            { label: 'App Brief', tab: 'input' as const },
            { label: 'Build Loop', tab: 'routing' as const },
            { label: 'App Spec & SDKs', tab: 'spec' as const },
            { label: 'Store Staging', tab: 'gates' as const },
            { label: 'Device QA', tab: 'quality' as const },
            { label: 'Store Deploy', tab: 'deployer' as const },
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

      <div className="panel-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="inline-flex items-center gap-2 text-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
          Zero keystores, APNs keys, or API secrets are bundled — includes <strong>.env.example</strong> only.
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <CheckCircle2 className="w-3.5 h-3.5 text-sky-300" />
          11 total files inside bundle
        </span>
      </div>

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
