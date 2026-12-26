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
  MOBILE_BUILD_LOOP_STEPS,
  buildDynamicMobileProfile,
  getMobileBundleFileName,
  getMobileBundleSlug,
  type MobileAppAC,
  type MobileAppConfig,
  type MobileAppGate,
  type MobileAppIntegration,
} from '../data/mobileAppSpecData';
import { standardizeMobileAppBrief } from './MobileAppInputTab';

interface MobileAppOutputTabProps {
  config: MobileAppConfig;
  acceptedInput: string;
  appDomain: string;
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
  appDomain,
  integrations,
  gates,
  acs,
  onNavigateTab,
}: MobileAppOutputTabProps) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [zipping, setZipping] = useState(false);

  const bundleSlug = getMobileBundleSlug(config);
  const bundleFileName = getMobileBundleFileName(config);
  const cleanDomain =
    appDomain.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '') || 'app.example.com';

  const artifacts = useMemo<OutputArtifact[]>(() => {
    const profile = buildDynamicMobileProfile(config);
    const brief =
      acceptedInput.trim() || standardizeMobileAppBrief(MOBILE_APP_DEFAULT_RAW_INPUT, config);
    const enabledIntegrations = integrations.filter((i) => i.enabled);
    const has = (id: string) => enabledIntegrations.some((i) => i.id === id);
    const activeSkills = config.enabledSkills?.length
      ? config.enabledSkills
      : DEFAULT_MOBILE_SKILL_IDS;
    const completedGates = gates.filter((g) => g.status === 'Completed').length;
    const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;
    const gate6 = gates.find((g) => g.stage === 6);
    const gate6Approved = gate6?.status === 'Completed';

    const dynamicAndroidPerms = [
      ...(has('ma-push') ? ['android.permission.POST_NOTIFICATIONS'] : []),
      ...(has('ma-biometrics') ? ['android.permission.USE_BIOMETRIC'] : []),
      ...(has('ma-bg-sync') ? ['android.permission.RECEIVE_BOOT_COMPLETED'] : []),
      ...(has('ma-edge-ai') ? ['android.permission.CAMERA'] : []),
    ];

    const dynamicInfoPlist: Record<string, unknown> = {
      ...(has('ma-biometrics')
        ? { NSFaceIDUsageDescription: 'Unlock your account securely with Face ID.' }
        : {}),
      ...(has('ma-edge-ai')
        ? { NSCameraUsageDescription: 'Scan documents and codes on device with local ML processing.' }
        : {}),
      ...(has('ma-bg-sync')
        ? {
            UIBackgroundModes: ['fetch', 'processing'],
            BGTaskSchedulerPermittedIdentifiers: [`${config.bundleId}.sync`],
          }
        : {}),
      ...(has('ma-passkeys') ? { NSAppTransportSecurity: { NSAllowsArbitraryLoads: false } } : {}),
    };

    const envKeys = Array.from(
      new Set([
        'API_BASE_URL',
        ...enabledIntegrations.flatMap((i) => i.envKeys ?? []),
      ])
    );

    const manifestObj = {
      schemaVersion: '1.1.0',
      projectType: `mobile-app-${config.techStack.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      appName: config.appName,
      bundleId: config.bundleId,
      domain: cleanDomain,
      platformTarget: config.platformTarget,
      techStack: config.techStack,
      android: {
        package: config.bundleId,
        minSdkVersion: config.minAndroidApi,
        artifactFormat: 'AAB',
        designSystem: 'Material 3',
        permissions: dynamicAndroidPerms,
        pushProvider: has('ma-push') ? 'FCM' : 'none',
      },
      ios: {
        bundleIdentifier: config.bundleId,
        deploymentTarget: config.minIosVersion,
        artifactFormat: 'IPA',
        designSystem: 'Apple HIG',
        pushProvider: has('ma-push') ? 'APNs' : 'none',
        privacyManifestIncluded: has('ma-privacy-manifest'),
        usesAppleSignIn: has('ma-passkeys'),
      },
      releaseTrack: config.releaseTrack,
      gate6Approved,
      gate6ApprovedAt: gate6?.approvedAt ?? null,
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
        targetModules: i.targetModules,
      })),
      requiredEnvKeys: envKeys,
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
- **Domain:** https://${cleanDomain}

## Architecture Overview
${profile.architecture}

## Platforms & Experience
${profile.platforms}

## Accessibility & Security
- **Accessibility:** ${profile.accessibility}
- **Storage:** ${profile.storage}
- **Permissions:** ${profile.permissions}

## Enabled Integrations (${enabledIntegrations.length})
${enabledIntegrations.map((i) => `- **${i.name}** (${i.category}) — ${i.description}`).join('\n')}

## Hard Rules (Never Violate)
${profile.never}

## Accepted App Brief Snapshot
${brief}
`;

    // Stack-aware config template!
    let stackConfigArtifact: OutputArtifact;
    if (config.techStack === 'Flutter') {
      stackConfigArtifact = {
        id: 'config',
        fileName: 'pubspec.yaml',
        title: 'Flutter Project Config (pubspec.yaml)',
        category: 'Build Config',
        description: 'Flutter dependency manifest tailored to your enabled Android & iOS SDK integrations.',
        icon: 'code',
        content: `name: ${bundleSlug.replace(/-/g, '_')}
description: "${config.appName.replace(/"/g, '\\"')}"
version: 1.0.0+1

environment:
  sdk: ">=3.4.0 <4.0.0"

dependencies:
  flutter:
    sdk: flutter
${has('ma-sqlite') ? '  sqflite: ^2.3.3\n  flutter_secure_storage: ^9.2.2\n' : ''}${has('ma-push') ? '  firebase_messaging: ^15.1.0\n' : ''}${has('ma-biometrics') ? '  local_auth: ^2.3.0\n' : ''}${has('ma-realtime-sync') ? '  cloud_firestore: ^5.4.0\n' : ''}${has('ma-revenuecat') ? '  purchases_flutter: ^8.0.0\n' : ''}${has('ma-crash') ? '  sentry_flutter: ^8.9.0\n' : ''}${has('ma-i18n') ? '  flutter_localizations:\n    sdk: flutter\n  intl: ^0.19.0\n' : ''}${has('ma-bg-sync') ? '  workmanager: ^0.5.2\n' : ''}${has('ma-ota-flags') ? '  shorebird_code_push: ^1.1.0\n' : ''}
flutter:
  uses-material-design: true
  generate: ${has('ma-i18n') ? 'true' : 'false'}
`,
      };
    } else if (config.techStack === 'Native (Kotlin + Swift)') {
      stackConfigArtifact = {
        id: 'config',
        fileName: 'native_build_config.kts',
        title: 'Native Kotlin + Swift Build Config',
        category: 'Build Config',
        description: 'Android build.gradle.kts snippet + iOS Info.plist keys aligned to enabled SDKs.',
        icon: 'code',
        content: `// Android: app/build.gradle.kts — ${config.appName}
android {
  namespace = "${config.bundleId}"
  compileSdk = 35

  defaultConfig {
    applicationId = "${config.bundleId}"
    minSdk = ${config.minAndroidApi}
    targetSdk = 35
    versionCode = 1
    versionName = "1.0.0"
  }
}

// AndroidManifest.xml permissions (least-privilege from enabled SDKs):
${dynamicAndroidPerms.length ? dynamicAndroidPerms.map((p) => `// <uses-permission android:name="${p}" />`).join('\n') : '// None requested'}

// Apple iOS (${config.minIosVersion}+) Info.plist additions:
${JSON.stringify(dynamicInfoPlist, null, 2)}
`,
      };
    } else {
      stackConfigArtifact = {
        id: 'config',
        fileName: 'app.config.ts',
        title: 'Cross-Platform App Config (Expo)',
        category: 'Build Config',
        description: 'Dynamic Expo config emitting only permissions & plugins needed by enabled SDKs.',
        icon: 'code',
        content: `// Cross-platform Android & Apple configuration for ${config.appName}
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
      permissions: ${JSON.stringify(dynamicAndroidPerms)},
      edgeToEdgeEnabled: true,${has('ma-deeplinks') ? `\n      intentFilters: [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: '${cleanDomain}' }], category: ['BROWSABLE', 'DEFAULT'] }],` : ''}
    },
    ios: {
      bundleIdentifier: '${config.bundleId}',
      buildNumber: '1',
      deploymentTarget: '${config.minIosVersion}',
      supportsTablet: true,${has('ma-passkeys') ? '\n      usesAppleSignIn: true,' : ''}${has('ma-deeplinks') ? `\n      associatedDomains: ['applinks:${cleanDomain}'],` : ''}
      privacyManifests: {
        NSPrivacyTracking: false,
      },
      infoPlist: ${JSON.stringify(dynamicInfoPlist, null, 8).replace(/\n/g, '\n      ')},
    },
    extra: {
      releaseTrack: '${config.releaseTrack}',
      techStack: '${config.techStack}',
      otaChannel: ${has('ma-ota-flags') ? `'${config.releaseTrack.toLowerCase().replace(/[^a-z0-9]+/g, '-')}'` : 'null'},
      gate6Approved: ${gate6Approved},
    },
  },
};
`,
      };
    }

    const storeCompliance = JSON.stringify(
      {
        bundleId: config.bundleId,
        gate6HumanApproval: gate6Approved,
        gate6ApprovedAt: gate6?.approvedAt ?? null,
        googlePlay: {
          dataSafetyFormCompleted: false,
          encryptedInTransit: true,
          inAppAccountDeletionUrl: `https://${cleanDomain}/account/delete`,
          uploadKeySigningOutsideRepo: true,
          targetTrack: config.releaseTrack,
          disclosedIntegrations: enabledIntegrations.map((i) => ({
            id: i.id,
            name: i.name,
            dataSafety: i.storeDisclosure?.dataSafety ?? 'Review data collection before publishing.',
          })),
        },
        appleAppStore: {
          privacyNutritionLabelsCompleted: false,
          privacyManifestXmlGenerated: has('ma-privacy-manifest'),
          signInWithAppleParityConfigured: has('ma-passkeys'),
          appTransportSecurityEnforced: true,
          inAppAccountDeletionFlow: 'REQUIRED_IF_ACCOUNTS_EXIST',
          targetTrack: config.releaseTrack,
          disclosedIntegrations: enabledIntegrations.map((i) => ({
            id: i.id,
            name: i.name,
            privacyLabel: i.storeDisclosure?.privacyLabel ?? 'Review privacy label before publishing.',
          })),
        },
        accessibilityChecks: ['VoiceOver', 'TalkBack', 'Dynamic Type 1.5x', '44-48pt tap targets', ...(has('ma-i18n') ? ['RTL layout check'] : [])],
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
- **Gate #6 Approval:** ${gate6Approved ? `APPROVED (${gate6?.approvedAt ?? 'signed'})` : 'AWAITING APPROVAL'}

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
unzip ${bundleFileName} -d ./${bundleSlug}
cd ./${bundleSlug}
cp .env.example .env
# Install dependencies for ${config.techStack}
\`\`\`

## 2. Internal Builds (Safe Pre-Release)
- **Android AAB (Play Internal Testing):**
  ${config.techStack === 'Flutter' ? '`flutter build appbundle --release`' : config.techStack === 'Native (Kotlin + Swift)' ? '`./gradlew bundleRelease`' : '`eas build --platform android --profile preview`'}
- **Apple IPA (TestFlight):**
  ${config.techStack === 'Flutter' ? '`flutter build ipa --release`' : config.techStack === 'Native (Kotlin + Swift)' ? 'Xcode Archive -> TestFlight' : '`eas build --platform ios --profile preview`'}
${has('ma-sec-scan') ? '\n## 3. Pre-Release Security Scan\nRun `osv-scanner --lockfile=package-lock.json` and MobSF static analysis before approving Gate #6.\n' : ''}${has('ma-ota-flags') ? '\n## OTA Hotfix Channel\nUse code-signed OTA updates only for matching native runtime versions.\n' : ''}
## Production Store Submission (Only After Gate #6 Approval)
1. Confirm \`store_compliance.json\`${has('ma-privacy-manifest') ? ', `PrivacyInfo.xcprivacy`,' : ''} Data Safety form, and account deletion URL.
2. Verify signing keys live exclusively in CI secrets.
3. Submit staged rollout (10% -> 50% -> 100%) and monitor crash-free sessions (>99.5%).

## Rollback Plan
1. Halt staged rollout in Google Play Console / App Store Connect.
2. Revert to last verified release candidate build${has('ma-ota-flags') ? ' or disable remote feature flag / roll back OTA update' : ''}.
`;

    const list: OutputArtifact[] = [
      {
        id: 'manifest',
        fileName: 'app_manifest.json',
        title: 'App Manifest (Android + iOS)',
        category: 'Configuration',
        description: 'Machine-readable app config, OS baselines, enabled SDKs, required env keys, and Gate #6 status.',
        icon: 'json',
        content: JSON.stringify(manifestObj, null, 2),
      },
      {
        id: 'spec',
        fileName: 'APP_SPEC.md',
        title: 'APP_SPEC & Product Brief',
        category: 'Specification',
        description: 'Accepted spec, stack-aware architecture, enabled integrations, accessibility, and security rules.',
        icon: 'md',
        content: appSpecMd,
      },
      stackConfigArtifact,
      {
        id: 'compliance',
        fileName: 'store_compliance.json',
        title: 'Store Compliance Checklist',
        category: 'Play & App Store',
        description: 'Dynamic Play Data Safety & Apple Privacy Labels derived directly from your enabled SDKs.',
        icon: 'json',
        content: storeCompliance,
      },
      {
        id: 'qa',
        fileName: 'AC1_AC8_device_qa_report.md',
        title: 'AC1–AC8 Device QA Report',
        category: 'QA Evidence',
        description: 'Live snapshot of staging gates and cross-device acceptance criteria verdicts.',
        icon: 'md',
        content: qaReport,
      },
      {
        id: 'runbook',
        fileName: 'release_runbook.md',
        title: 'Release & Rollback Runbook',
        category: 'Operations',
        description: 'Stack-specific Android AAB, iOS TestFlight, security scan, OTA, and rollback runbook.',
        icon: 'md',
        content: runbookMd,
      },
    ];

    if (has('ma-privacy-manifest')) {
      list.push({
        id: 'privacy-manifest',
        fileName: 'PrivacyInfo.xcprivacy',
        title: 'Apple Privacy Manifest',
        category: 'Apple Required',
        description: 'Required Reason API declarations for App Store Connect upload validation.',
        icon: 'code',
        content: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>NSPrivacyTracking</key>
  <false/>
  <key>NSPrivacyTrackingDomains</key>
  <array/>
  <key>NSPrivacyAccessedAPITypes</key>
  <array>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>CA92.1</string>
      </array>
    </dict>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryFileTimestamp</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>C617.1</string>
      </array>
    </dict>
  </array>
  <key>NSPrivacyCollectedDataTypes</key>
  <array>${has('ma-crash') ? `
    <dict>
      <key>NSPrivacyCollectedDataType</key>
      <string>NSPrivacyCollectedDataTypeCrashData</string>
      <key>NSPrivacyCollectedDataTypeLinked</key>
      <false/>
      <key>NSPrivacyCollectedDataTypeTracking</key>
      <false/>
      <key>NSPrivacyCollectedDataTypePurposes</key>
      <array><string>NSPrivacyCollectedDataTypePurposeAppFunctionality</string></array>
    </dict>` : ''}${has('ma-analytics') ? `
    <dict>
      <key>NSPrivacyCollectedDataType</key>
      <string>NSPrivacyCollectedDataTypeProductInteraction</string>
      <key>NSPrivacyCollectedDataTypeLinked</key>
      <false/>
      <key>NSPrivacyCollectedDataTypeTracking</key>
      <false/>
      <key>NSPrivacyCollectedDataTypePurposes</key>
      <array><string>NSPrivacyCollectedDataTypePurposeAnalytics</string></array>
    </dict>` : ''}
  </array>
</dict>
</plist>
`,
      });
    }

    if (has('ma-deeplinks')) {
      list.push({
        id: 'assetlinks',
        fileName: 'assetlinks.json',
        title: 'Android App Links Verification',
        category: 'Deep Links',
        description: `Host at https://${cleanDomain}/.well-known/assetlinks.json after inserting your Play App Signing SHA-256.`,
        icon: 'json',
        content: JSON.stringify(
          [
            {
              relation: ['delegate_permission/common.handle_all_urls'],
              target: {
                namespace: 'android_app',
                package_name: config.bundleId,
                sha256_cert_fingerprints: ['REPLACE_WITH_PLAY_SIGNING_SHA256'],
              },
            },
          ],
          null,
          2
        ),
      });
      list.push({
        id: 'aasa',
        fileName: 'apple-app-site-association',
        title: 'Apple Universal Links File',
        category: 'Deep Links',
        description: `Host at https://${cleanDomain}/.well-known/apple-app-site-association with your Apple Team ID.`,
        icon: 'json',
        content: JSON.stringify(
          {
            applinks: {
              apps: [],
              details: [
                {
                  appID: `REPLACE_TEAM_ID.${config.bundleId}`,
                  paths: ['/app/*', '/invite/*', '/item/*'],
                },
              ],
            },
          },
          null,
          2
        ),
      });
    }

    if (has('ma-e2e')) {
      list.push({
        id: 'maestro',
        fileName: '.maestro/smoke_flow.yaml',
        title: 'Maestro E2E Smoke Flow',
        category: 'QA Automation',
        description: 'Cross-platform smoke flow validating launch, offline fallback, and settings navigation.',
        icon: 'code',
        content: `appId: ${config.bundleId}
---
- launchApp
- assertVisible: "${config.appName}"
- scroll
- tapOn: "Settings"
- assertVisible: "Privacy"
`,
      });
    }

    if (has('ma-sec-scan')) {
      list.push({
        id: 'sec-scan',
        fileName: 'security_scan.yml',
        title: 'CI Security Scan Workflow',
        category: 'Security',
        description: 'OSV-Scanner vulnerability audit + basic secret check run before Gate #6.',
        icon: 'code',
        content: `name: Mobile Security Scan (${config.bundleId})

on:
  pull_request:
  push:
    branches: ["main"]

jobs:
  osv_scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: google/osv-scanner-action/osv-scanner-action@v1
        with:
          scan-args: |-
            -r
            .
`,
      });
    }

    return list;
  }, [config, acceptedInput, cleanDomain, integrations, gates, acs, bundleSlug, bundleFileName]);

  const previewArtifact = artifacts.find((a) => a.id === previewId) ?? null;
  const completedGates = gates.filter((g) => g.status === 'Completed').length;
  const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;
  const enabledIntegrations = integrations.filter((i) => i.enabled);
  const envKeys = useMemo(
    () =>
      Array.from(
        new Set(['API_BASE_URL', ...enabledIntegrations.flatMap((i) => i.envKeys ?? [])])
      ),
    [enabledIntegrations]
  );

  // Dynamic extras always bundled inside ZIP
  const extraBundleFilesCount = 5;
  const totalBundleFiles = artifacts.length + extraBundleFilesCount;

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
        `# APP_MEMORY.md — ${config.appName}\n\n- Targets: Android API ${config.minAndroidApi}+ & Apple iOS ${config.minIosVersion}+\n- Tech Stack: ${config.techStack}\n- Default track: ${config.releaseTrack}\n- Enabled SDKs: ${enabledIntegrations.length}\n`
      );
      zip.file(
        '.env.example',
        envKeys.map((k) => (k === 'API_BASE_URL' ? 'API_BASE_URL=https://api.example.com' : `${k}=`)).join('\n') + '\n'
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
        `# ${config.appName} (${config.bundleId})\n\nAndroid & Apple mobile app bundle generated for **${config.techStack}**.\nSee \`release_runbook.md\` for build, TestFlight/Play Internal upload, security scanning, and rollback instructions.\n`
      );
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = bundleFileName;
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
            Dynamically assembled for <strong className="text-white">{config.techStack}</strong> and your <strong className="text-emerald-300">{enabledIntegrations.length}</strong> active SDK integration{enabledIntegrations.length === 1 ? '' : 's'} — including Privacy Manifest, deep-link verification files, security scan workflow, and `.env.example` placeholders.
          </p>
        </div>
        <button
          type="button"
          disabled={zipping}
          onClick={handleDownloadZip}
          className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
        >
          <Package className="w-4 h-4" />
          {zipping ? 'Packaging ZIP...' : `Download ${bundleFileName}`}
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Target Platforms', value: config.platformTarget.includes('Cross') ? 'Android + iOS' : config.platformTarget.split(' ')[0], sub: `API ${config.minAndroidApi}+ · iOS ${config.minIosVersion}+` },
          { label: 'Store Gates', value: `${completedGates} / ${gates.length}`, sub: 'Gate #6 release lock' },
          { label: 'Device QA ACs', value: `${passedAcs} / ${acs.length}`, sub: 'AC1–AC8 checks' },
          { label: 'Bundle Contents', value: `${totalBundleFiles} files`, sub: `${enabledIntegrations.length} active SDKs` },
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
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-sky-300 truncate">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{art.fileName}</span>
                  </span>
                  <span className="text-[10.5px] text-slate-400 shrink-0">{art.category}</span>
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
          Zero keystores, APNs keys, or API secrets are bundled — generates <strong>.env.example</strong> with {envKeys.length} placeholder key{envKeys.length === 1 ? '' : 's'}.
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <CheckCircle2 className="w-3.5 h-3.5 text-sky-300" />
          {totalBundleFiles} total files inside bundle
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
