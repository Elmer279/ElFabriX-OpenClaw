import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  Play,
  Rocket,
  RotateCcw,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  Workflow,
} from 'lucide-react';
import type {
  MobileAppConfig,
  MobileAppGate,
  MobileAppIntegration,
} from '../data/mobileAppSpecData';

export interface DeployAgentMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  timestamp: string;
  implemented?: string[];
  isError?: boolean;
}

interface DeployAgentActions {
  target?: StoreTarget;
  env?: 'internal' | 'production';
  destination?: string;
  autoDeployEnabled?: boolean;
  branch?: string;
  triggerMode?: TriggerMode;
  autoBumpVersion?: boolean;
  rolloutPct?: number;
  appDomain?: string;
  configTab?: ConfigTab;
  runDryRun?: boolean;
  openTab?: 'output' | 'quality' | 'gates';
  appName?: string;
  bundleId?: string;
}

interface MobileAppDeployerTabProps {
  config: MobileAppConfig;
  integrations: MobileAppIntegration[];
  gates: MobileAppGate[];
  passedAcs: number;
  totalAcs: number;
  appDomain: string;
  onAppDomainChange: (domain: string) => void;
  messages: DeployAgentMessage[];
  onUpdateMessages: (next: DeployAgentMessage[]) => void;
  onUpdateConfig: (patch: Partial<MobileAppConfig>) => void;
  onApproveGate6: (options?: { override?: boolean }) => void;
  onNavigateTab: (tab: 'output' | 'quality' | 'gates' | 'spec') => void;
}

type StoreTarget = 'google-play' | 'apple-testflight' | 'eas-both' | 'simulator';
type TriggerMode = 'push' | 'tag' | 'schedule' | 'manual';
type ConfigTab = 'github' | 'eas' | 'fastlane';

const DEPLOY_SETTINGS_KEY = 'elfabrix-mobile-deploy-settings-v1';

interface SavedDeploySettings {
  target?: StoreTarget;
  env?: 'internal' | 'production';
  destination?: string;
  autoDeployEnabled?: boolean;
  branch?: string;
  triggerMode?: TriggerMode;
  autoBumpVersion?: boolean;
  rolloutPct?: number;
  configTab?: ConfigTab;
}

function loadDeploySettings(): SavedDeploySettings {
  try {
    const raw = localStorage.getItem(DEPLOY_SETTINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SavedDeploySettings) : {};
  } catch {
    return {};
  }
}

const STORE_TARGETS: {
  id: StoreTarget;
  title: string;
  subtitle: string;
  defaultDest: string;
}[] = [
  {
    id: 'google-play',
    title: 'Google Play Console',
    subtitle: 'Signed Android App Bundle (.aab)',
    defaultDest: 'play://internal-testing',
  },
  {
    id: 'apple-testflight',
    title: 'Apple App Store / TestFlight',
    subtitle: 'Signed iOS Archive (.ipa)',
    defaultDest: 'appstoreconnect://testflight',
  },
  {
    id: 'eas-both',
    title: 'Dual CI Build (Android + iOS)',
    subtitle: 'Cloud EAS / Fastlane matrix',
    defaultDest: 'eas://production-matrix',
  },
  {
    id: 'simulator',
    title: 'Emulator & iOS Simulator',
    subtitle: 'Local device testing & Maestro',
    defaultDest: 'local://emulator+simulator',
  },
];

const AUTO_DEPLOY_STEPS = [
  { id: 'preflight', label: 'Preflight & Tests', detail: 'Run TypeScript check, lint, and Maestro smoke specs.' },
  { id: 'version', label: 'Version & Build Bump', detail: 'Increment Android versionCode and iOS buildNumber.' },
  { id: 'android', label: 'Build Android AAB', detail: 'Compile signed release App Bundle for Google Play.' },
  { id: 'ios', label: 'Build Apple IPA', detail: 'Archive & sign iOS IPA for TestFlight / App Store.' },
  { id: 'gate6', label: 'Gate #6 Policy Check', detail: 'Verify store compliance JSON and human approval.' },
  { id: 'upload', label: 'Auto-Upload to Tracks', detail: 'Dispatch artifacts to Play Console and TestFlight.' },
];

function downloadFile(fileName: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function MobileAppDeployerTab({
  config,
  integrations,
  gates,
  passedAcs,
  totalAcs,
  appDomain,
  onAppDomainChange,
  messages,
  onUpdateMessages,
  onUpdateConfig,
  onApproveGate6,
  onNavigateTab,
}: MobileAppDeployerTabProps) {
  const saved = useMemo(() => loadDeploySettings(), []);
  const initialTarget: StoreTarget =
    saved.target && STORE_TARGETS.some((t) => t.id === saved.target)
      ? saved.target
      : 'eas-both';
  const initialTargetMeta =
    STORE_TARGETS.find((t) => t.id === initialTarget) ?? STORE_TARGETS[2];

  const [target, setTarget] = useState<StoreTarget>(initialTarget);
  const [env, setEnv] = useState<'internal' | 'production'>(
    saved.env === 'production' ? 'production' : 'internal'
  );
  const [destination, setDestination] = useState(
    saved.destination || initialTargetMeta.defaultDest
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Auto-deployment & domain configuration
  const [autoDeployEnabled, setAutoDeployEnabled] = useState(
    typeof saved.autoDeployEnabled === 'boolean' ? saved.autoDeployEnabled : true
  );
  const [branch, setBranch] = useState(saved.branch || 'main');
  const [triggerMode, setTriggerMode] = useState<TriggerMode>(
    saved.triggerMode && ['push', 'tag', 'schedule', 'manual'].includes(saved.triggerMode)
      ? saved.triggerMode
      : 'push'
  );
  const [autoBumpVersion, setAutoBumpVersion] = useState(
    typeof saved.autoBumpVersion === 'boolean' ? saved.autoBumpVersion : true
  );
  const [rolloutPct, setRolloutPct] = useState(
    typeof saved.rolloutPct === 'number' && [10, 25, 50, 100].includes(saved.rolloutPct)
      ? saved.rolloutPct
      : 10
  );
  const [configTab, setConfigTab] = useState<ConfigTab>(
    saved.configTab && ['github', 'eas', 'fastlane'].includes(saved.configTab)
      ? saved.configTab
      : 'github'
  );
  const [earlyOverride, setEarlyOverride] = useState(false);

  // Auto-deploy simulation state
  const [deployRunning, setDeployRunning] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(-1);
  const [deployStatus, setDeployStatus] = useState<'idle' | 'running' | 'paused-gate6' | 'done'>('idle');
  const [deployLog, setDeployLog] = useState<string[]>([
    `[${config.bundleId}] Auto-deploy ready — configure branch, links, and trigger a dry-run.`,
  ]);

  // Messaging Agent state
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [pendingDryRun, setPendingDryRun] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const gate6 = gates.find((g) => g.stage === 6);
  const gate6Approved = gate6?.status === 'Completed';
  const priorGatesIncomplete = gates.filter((g) => g.stage < 6 && g.status !== 'Completed');
  const acsIncomplete = passedAcs < totalAcs;
  const hasUnmetPrereqs = priorGatesIncomplete.length > 0 || acsIncomplete;

  const enabledIntegrationIds = useMemo(
    () => new Set(integrations.filter((i) => i.enabled).map((i) => i.id)),
    [integrations]
  );
  const hasSecScan = enabledIntegrationIds.has('ma-sec-scan');
  const hasDeviceCloud = enabledIntegrationIds.has('ma-device-cloud');
  const hasOtaFlags = enabledIntegrationIds.has('ma-ota-flags');
  const hasRevenueCat = enabledIntegrationIds.has('ma-revenuecat');
  const hasE2e = enabledIntegrationIds.has('ma-e2e');
  const hasPrivacyManifest = enabledIntegrationIds.has('ma-privacy-manifest');
  const hasDeeplinks = enabledIntegrationIds.has('ma-deeplinks');
  const hasCrash = enabledIntegrationIds.has('ma-crash');

  const releaseIntegrationBadges = useMemo(
    () => [
      { id: 'ma-sec-scan', label: 'Security Scan', active: hasSecScan },
      { id: 'ma-device-cloud', label: 'Device Cloud', active: hasDeviceCloud },
      { id: 'ma-ota-flags', label: 'OTA & Flags', active: hasOtaFlags },
      { id: 'ma-revenuecat', label: 'Subscriptions', active: hasRevenueCat },
      { id: 'ma-e2e', label: 'Maestro E2E', active: hasE2e },
      { id: 'ma-privacy-manifest', label: 'Privacy Manifest', active: hasPrivacyManifest },
      { id: 'ma-deeplinks', label: 'App/Universal Links', active: hasDeeplinks },
      { id: 'ma-crash', label: 'Crash Telemetry', active: hasCrash },
    ],
    [hasSecScan, hasDeviceCloud, hasOtaFlags, hasRevenueCat, hasE2e, hasPrivacyManifest, hasDeeplinks, hasCrash]
  );

  const cleanDomain = appDomain.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '') || 'app.example.com';

  useEffect(() => {
    try {
      const next: SavedDeploySettings = {
        target,
        env,
        destination,
        autoDeployEnabled,
        branch,
        triggerMode,
        autoBumpVersion,
        rolloutPct,
        configTab,
      };
      localStorage.setItem(DEPLOY_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, [target, env, destination, autoDeployEnabled, branch, triggerMode, autoBumpVersion, rolloutPct, configTab]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, chatSending]);

  useEffect(() => {
    if (!pendingDryRun || deployRunning) return;
    setPendingDryRun(false);
    setDeployStatus('running');
    setActiveStepIdx(0);
    setDeployLog((prev) => [
      `[AGENT] Auto-deploy dry-run started on branch "${branch}" (${env}, ${rolloutPct}% rollout).`,
      ...prev.slice(0, 7),
    ]);
    setDeployRunning(true);
  }, [pendingDryRun, deployRunning, branch, env, rolloutPct]);

  useEffect(() => {
    if (!deployRunning) return;
    const step = AUTO_DEPLOY_STEPS[activeStepIdx];
    if (!step) {
      setDeployRunning(false);
      setDeployStatus('done');
      return;
    }

    const timer = window.setTimeout(() => {
      if (step.id === 'gate6' && env === 'production' && !gate6Approved) {
        setDeployLog((prev) => [
          `[PAUSED] Gate #6 approval required before uploading Production release for ${config.bundleId}.`,
          ...prev.slice(0, 7),
        ]);
        setDeployRunning(false);
        setDeployStatus('paused-gate6');
        return;
      }

      setDeployLog((prev) => [
        `[OK] ${activeStepIdx + 1}/${AUTO_DEPLOY_STEPS.length} ${step.label}: ${step.detail}`,
        ...prev.slice(0, 7),
      ]);

      if (activeStepIdx < AUTO_DEPLOY_STEPS.length - 1) {
        setActiveStepIdx((i) => i + 1);
      } else {
        setDeployRunning(false);
        setDeployStatus('done');
        setDeployLog((prev) => [
          `[COMPLETE] ${env === 'production' ? `Production (${rolloutPct}% staged)` : 'Internal / TestFlight'} pipeline verified for ${config.bundleId}.`,
          ...prev.slice(0, 7),
        ]);
      }
    }, 520);

    return () => window.clearTimeout(timer);
  }, [deployRunning, activeStepIdx, env, gate6Approved, config.bundleId, rolloutPct]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleStartAutoDeploy = () => {
    setDeployStatus('running');
    setActiveStepIdx(0);
    setDeployLog([
      `[START] ${autoDeployEnabled ? 'Auto-deploy' : 'Manual run'} triggered on branch "${branch}" (${env}).`,
    ]);
    setDeployRunning(true);
  };

  const applyAgentActions = (actions: DeployAgentActions): string[] => {
    const applied: string[] = [];

    if (actions.target) {
      setTarget(actions.target);
      const matched = STORE_TARGETS.find((t) => t.id === actions.target);
      if (matched && !actions.destination) {
        setDestination(matched.defaultDest);
      }
      applied.push(`Target → ${matched?.title ?? actions.target}`);
    }
    if (actions.destination) {
      setDestination(actions.destination);
      applied.push(`Destination → ${actions.destination}`);
    }
    if (actions.env) {
      setEnv(actions.env);
      applied.push(`Environment → ${actions.env === 'production' ? 'Production Store Rollout' : 'Internal / TestFlight'}`);
    }
    if (typeof actions.autoDeployEnabled === 'boolean') {
      setAutoDeployEnabled(actions.autoDeployEnabled);
      applied.push(`Auto-Deploy → ${actions.autoDeployEnabled ? 'ON' : 'OFF'}`);
    }
    if (actions.branch) {
      setBranch(actions.branch);
      applied.push(`Branch → ${actions.branch}`);
    }
    if (actions.triggerMode) {
      setTriggerMode(actions.triggerMode);
      applied.push(`Trigger → ${actions.triggerMode}`);
    }
    if (typeof actions.autoBumpVersion === 'boolean') {
      setAutoBumpVersion(actions.autoBumpVersion);
      applied.push(`Version Auto-Bump → ${actions.autoBumpVersion ? 'ON' : 'OFF'}`);
    }
    if (typeof actions.rolloutPct === 'number' && [10, 25, 50, 100].includes(actions.rolloutPct)) {
      setRolloutPct(actions.rolloutPct);
      applied.push(`Rollout → ${actions.rolloutPct}%`);
    }
    if (actions.appDomain) {
      onAppDomainChange(actions.appDomain);
      applied.push(`Domain → ${actions.appDomain}`);
    }
    if (actions.configTab) {
      setConfigTab(actions.configTab);
      const tabLabel = actions.configTab === 'github' ? 'GitHub Actions' : actions.configTab === 'eas' ? 'eas.json' : 'Fastfile';
      applied.push(`Config View → ${tabLabel}`);
    }

    const configPatch: Partial<MobileAppConfig> = {};
    if (actions.appName) {
      configPatch.appName = actions.appName;
      applied.push(`App Name → ${actions.appName}`);
    }
    if (actions.bundleId) {
      configPatch.bundleId = actions.bundleId;
      applied.push(`Bundle ID → ${actions.bundleId}`);
    }
    if (Object.keys(configPatch).length > 0) {
      onUpdateConfig(configPatch);
    }

    if (actions.runDryRun) {
      setPendingDryRun(true);
      applied.push('Started Auto-Deploy Dry-Run');
    }

    if (applied.length > 0) {
      setDeployLog((prev) => [
        `[AGENT] Applied: ${applied.join(' · ')}`,
        ...prev.slice(0, 7),
      ]);
    }

    if (actions.openTab) {
      applied.push(`Navigated → ${actions.openTab}`);
      window.setTimeout(() => onNavigateTab(actions.openTab!), 450);
    }

    return applied;
  };

  const handleSendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? chatInput).trim();
    if (!text || chatSending) return;

    const nowLabel = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());

    const userMsg: DeployAgentMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: nowLabel,
    };

    const nextHistory = [...messages, userMsg];
    onUpdateMessages(nextHistory);
    setChatInput('');
    setChatSending(true);

    try {
      const response = await fetch('/api/mobile/deploy-agent/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: messages
            .filter((m) => !m.isError)
            .slice(-10)
            .map((m) => ({ role: m.role, text: m.text })),
          context: {
            appName: config.appName,
            bundleId: config.bundleId,
            platformTarget: config.platformTarget,
            techStack: config.techStack,
            minAndroidApi: config.minAndroidApi,
            minIosVersion: config.minIosVersion,
            target,
            env,
            destination,
            autoDeployEnabled,
            branch,
            triggerMode,
            autoBumpVersion,
            rolloutPct,
            appDomain: cleanDomain,
            configTab,
            gate6Approved,
            deployStatus,
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || `Request failed (${response.status})`);
      }

      const appliedList = data?.actions && typeof data.actions === 'object'
        ? applyAgentActions(data.actions as DeployAgentActions)
        : [];
      const summaryList =
        appliedList.length > 0
          ? appliedList
          : Array.isArray(data?.implementedSummary)
          ? data.implementedSummary.filter((s: unknown): s is string => typeof s === 'string')
          : [];

      const agentMsg: DeployAgentMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'agent',
        text: typeof data?.reply === 'string' ? data.reply : 'Done — I processed your request.',
        timestamp: new Intl.DateTimeFormat('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date()),
        implemented: summaryList.length > 0 ? summaryList : undefined,
      };

      onUpdateMessages([...nextHistory, agentMsg]);
    } catch (err: any) {
      const errorMsg: DeployAgentMessage = {
        id: `msg-e-${Date.now()}`,
        role: 'agent',
        text: err?.message || 'Unable to reach the Store Deploy Agent right now. Please try again.',
        timestamp: new Intl.DateTimeFormat('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date()),
        isError: true,
      };
      onUpdateMessages([...nextHistory, errorMsg]);
    } finally {
      setChatSending(false);
    }
  };

  // Specific & detailed official console links + dynamic app/verification URLs
  const storeConsoleLinks = useMemo(
    () => [
      {
        title: 'Google Play Console',
        platform: 'Android',
        url: 'https://play.google.com/console/',
        detail: 'Manage AAB releases, Internal/Closed/Production tracks, and Data Safety.',
      },
      {
        title: 'Google Play App Signing',
        platform: 'Android',
        url: 'https://support.google.com/googleplay/android-developer/answer/9842756',
        detail: 'Upload key rotation, SHA-256 fingerprints for App Links, and integrity.',
      },
      {
        title: 'Apple App Store Connect',
        platform: 'Apple iOS',
        url: 'https://appstoreconnect.apple.com/',
        detail: 'Upload IPA builds, TestFlight groups, Privacy Nutrition Labels, and review.',
      },
      {
        title: 'Apple Developer Certificates & Keys',
        platform: 'Apple iOS',
        url: 'https://developer.apple.com/account/resources/certificates/list',
        detail: 'Distribution certificates, Provisioning Profiles, and APNs (.p8) auth keys.',
      },
      {
        title: 'Firebase Console (FCM Push)',
        platform: 'Android + iOS',
        url: 'https://console.firebase.google.com/',
        detail: 'Download google-services.json and configure FCM server credentials.',
      },
      {
        title: 'Expo EAS Build & Submit',
        platform: 'CI / Cloud',
        url: 'https://expo.dev/',
        detail: 'Monitor cloud Android AAB + iOS IPA builds, queues, and store submissions.',
      },
    ],
    []
  );

  const appDeepLinks = useMemo(
    () => [
      {
        label: 'Google Play Listing URL',
        url: `https://play.google.com/store/apps/details?id=${config.bundleId}`,
        purpose: 'Public store install link once published on Google Play.',
        external: true,
      },
      {
        label: 'Android App Links Verification',
        url: `https://${cleanDomain}/.well-known/assetlinks.json`,
        purpose: 'Hosts SHA-256 cert fingerprint for verified Android deep links.',
        external: false,
      },
      {
        label: 'Apple Universal Links Verification',
        url: `https://${cleanDomain}/.well-known/apple-app-site-association`,
        purpose: 'Declares Team ID + bundleIdentifier for iOS Universal Links.',
        external: false,
      },
      {
        label: 'Privacy Policy URL (Required)',
        url: `https://${cleanDomain}/privacy`,
        purpose: 'Mandatory for Play Data Safety & Apple App Store submission.',
        external: false,
      },
      {
        label: 'In-App Account Deletion URL (Required)',
        url: `https://${cleanDomain}/account/delete`,
        purpose: 'Required by Google Play & Apple Guideline 5.1.1(v) when accounts exist.',
        external: false,
      },
      {
        label: 'Support & Release Status URL',
        url: `https://${cleanDomain}/support`,
        purpose: 'Required App Store Support URL and user help destination.',
        external: false,
      },
    ],
    [config.bundleId, cleanDomain]
  );

  // Dynamically generated CI/CD Auto-Deployment configs
  const safeBranch = branch.replace(/["\\]/g, '').trim() || 'main';
  const safeScheme = config.appName.replace(/[^A-Za-z0-9]/g, '') || 'MobileApp';
  const profileName = env === 'production' ? 'production' : 'preview';

  const triggerYaml =
    triggerMode === 'push'
      ? `  push:\n    branches: ["${safeBranch}"]`
      : triggerMode === 'tag'
      ? `  push:\n    tags: ["v*.*.*"]`
      : triggerMode === 'schedule'
      ? `  schedule:\n    - cron: "0 6 * * *"`
      : `  workflow_dispatch:`;

  const secScanStep = hasSecScan
    ? `\n      - name: Security & Dependency Scan (OSV-Scanner)\n        uses: google/osv-scanner-action/osv-scanner-action@v1\n        with:\n          scan-args: |- \n            --recursive .`
    : '';

  const maestroStep = hasE2e
    ? `\n      - name: Maestro Smoke E2E Tests (Strict)\n        run: npx maestro test .maestro/smoke_flow.yaml`
    : '';

  const deviceCloudStep = hasDeviceCloud
    ? `\n      - name: Real-Device Matrix (Device Cloud)\n        run: echo "Upload build artifact to Firebase Test Lab / Maestro Cloud using CI secrets"\n        env:\n          DEVICE_CLOUD_PROJECT_ID: \${{ secrets.DEVICE_CLOUD_PROJECT_ID }}`
    : '';

  const otaStep = hasOtaFlags
    ? `\n      - name: Publish OTA Bundle (Optional JS/Asset Hotfix)\n        if: github.ref == 'refs/heads/${safeBranch}'\n        run: eas update --branch ${profileName} --non-interactive --message "CI release \${{ github.sha }}"`
    : '';

  const revenueCatEnvBlock = hasRevenueCat
    ? `\n    env:\n      REVENUECAT_WEBHOOK_SECRET: \${{ secrets.REVENUECAT_WEBHOOK_SECRET }}`
    : '';

  const githubWorkflowYml = `name: Mobile Auto-Deploy (${config.appName})

on:
${triggerYaml}
  workflow_dispatch:

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm run lint${secScanStep}${maestroStep}

  deploy_android_and_ios:
    needs: verify
    runs-on: ubuntu-latest${env === 'production' ? '\n    environment: production-gate-6 # Requires human approval' : ''}${revenueCatEnvBlock}
    steps:
      - uses: actions/checkout@v4
      - uses: expo/expo-github-action@v8
        with:
          eas-version: latest
          token: \${{ secrets.EXPO_TOKEN }}
      - name: Build & Submit Android (${config.bundleId})
        run: eas build --platform android --profile ${profileName} --auto-submit --non-interactive
      - name: Build & Submit Apple iOS (${config.bundleId})
        run: eas build --platform ios --profile ${profileName} --auto-submit --non-interactive${deviceCloudStep}${otaStep}
`;

  const easJson = JSON.stringify(
    {
      cli: {
        version: '>= 12.0.0',
        appVersionSource: autoBumpVersion ? 'remote' : 'local',
      },
      build: {
        development: {
          developmentClient: true,
          distribution: 'internal',
          ...(hasOtaFlags ? { channel: 'development' } : {}),
        },
        preview: {
          distribution: 'internal',
          autoIncrement: autoBumpVersion,
          ...(hasOtaFlags ? { channel: 'preview' } : {}),
          android: { buildType: 'app-bundle' },
        },
        production: {
          autoIncrement: autoBumpVersion,
          ...(hasOtaFlags ? { channel: 'production' } : {}),
          android: { buildType: 'app-bundle' },
          ios: { resourceClass: 'm-medium' },
        },
      },
      submit: {
        preview: {
          android: { track: 'internal' },
          ios: { ascAppId: 'SET_IN_CI_SECRETS' },
        },
        production: {
          android: {
            track: 'production',
            rollout: rolloutPct / 100,
          },
          ios: { ascAppId: 'SET_IN_CI_SECRETS' },
        },
      },
    },
    null,
    2
  );

  const revenueCatNote = hasRevenueCat
    ? `\n# Requires REVENUECAT_PUBLIC_API_KEY & REVENUECAT_WEBHOOK_SECRET in CI secrets`
    : '';
  const deviceCloudFastlaneNote = hasDeviceCloud
    ? `\n  # Optional: dispatch signed build to Firebase Test Lab / Maestro Cloud`
    : '';

  const fastfileContent = `# fastlane/Fastfile — Auto-deploy for ${config.appName} (${config.bundleId})${revenueCatNote}
default_platform(:android)

platform :android do
  desc "Build & upload signed AAB to Google Play"
  lane :deploy do
    gradle(task: "clean bundleRelease")${deviceCloudFastlaneNote}
    upload_to_play_store(
      package_name: "${config.bundleId}",
      track: "${env === 'production' ? 'production' : 'internal'}",
      rollout: "${(rolloutPct / 100).toFixed(2)}",
      aab: "app/build/outputs/bundle/release/app-release.aab"
    )
  end
end

platform :ios do
  desc "Build & upload signed IPA to TestFlight / App Store"
  lane :deploy do
    build_app(scheme: "${safeScheme}")
    upload_to_testflight(
      app_identifier: "${config.bundleId}",
      skip_waiting_for_build_processing: true
    )
  end
end
`;

  const activeConfig =
    configTab === 'github'
      ? { file: 'mobile-auto-deploy.yml', content: githubWorkflowYml }
      : configTab === 'eas'
      ? { file: 'eas.json', content: easJson }
      : { file: 'Fastfile', content: fastfileContent };

  const launchCommand =
    target === 'google-play'
      ? `eas build --platform android --profile ${env === 'production' ? 'production' : 'preview'} --auto-submit`
      : target === 'apple-testflight'
      ? `eas build --platform ios --profile ${env === 'production' ? 'production' : 'preview'} --auto-submit`
      : target === 'eas-both'
      ? `eas build --platform all --profile ${env === 'production' ? 'production' : 'preview'} --auto-submit --non-interactive`
      : `maestro test .maestro/smoke_flows/ # Bundle: ${config.bundleId} (API ${config.minAndroidApi}+ & iOS ${config.minIosVersion}+)`;

  const rollbackCommand = `# Halt staged rollout in Play Console & App Store Connect\n# Revert to previous signed tag for ${config.bundleId}`;

  return (
    <div className="space-y-4">
      <div className="panel-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Store Links &amp; Auto-Deployment — {config.appName}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Direct Google Play &amp; Apple App Store links, verified deep-link URLs, and automated CI/CD deployment pipelines for{' '}
            <span className="font-mono text-sky-300">{config.bundleId}</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('output')}
          className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0e1f44] border border-sky-400/35 text-sky-100 hover:bg-[#132d63] shrink-0"
        >
          Open App Bundle (Tab E)
        </button>
      </div>

      {/* Store Target Picker */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {STORE_TARGETS.map((item) => {
          const active = target === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTarget(item.id);
                setDestination(item.defaultDest);
              }}
              className={`text-left rounded-2xl p-4 border transition-all ${
                active
                  ? 'bg-sky-500/15 border-sky-400/55 ring-1 ring-sky-400/40'
                  : 'panel-surface border-white/10 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between">
                <Smartphone className={`w-4 h-4 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
                {active && <CheckCircle2 className="w-4 h-4 text-sky-300" />}
              </div>
              <h3 className="text-sm font-bold text-white mt-2">{item.title}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">{item.subtitle}</p>
            </button>
          );
        })}
      </div>

      {/* Messaging — Direct Communication with the Store Deploy Agent */}
      <section className="panel-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-sky-400" />
              Messaging
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Ask the Store Deploy Agent any question about Android &amp; Apple releases — or tell it what to change and it will implement it live below.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Agent Ready
            </span>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateMessages([])}
                className="px-2.5 py-1 rounded-lg bg-[#07122a] border border-white/10 text-[11px] text-slate-400 hover:text-rose-300 hover:border-rose-400/35 inline-flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            )}
          </div>
        </div>

        {/* Conversation Thread */}
        <div className="p-4 space-y-3 max-h-[340px] overflow-y-auto bg-[#060f23]/65">
          {messages.length === 0 && (
            <div className="flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-4 h-4 text-sky-300" />
              </div>
              <div className="rounded-xl bg-[#0b1936] border border-white/10 px-3.5 py-2.5 text-xs text-slate-200 leading-relaxed max-w-2xl">
                I&apos;m your Store Deploy Agent for <span className="font-semibold text-white">{config.appName}</span>{' '}
                (<span className="font-mono text-sky-300">{config.bundleId}</span>). Ask me anything about Google Play Console, Apple TestFlight, signing, deep links, or compliance — or ask me to update your target, branch, rollout %, domain, CI/CD config, or trigger a dry-run.
              </div>
            </div>
          )}

          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                      msg.isError
                        ? 'bg-rose-500/20 border-rose-400/45'
                        : 'bg-sky-500/20 border-sky-400/40'
                    }`}
                  >
                    {msg.isError ? (
                      <AlertCircle className="w-4 h-4 text-rose-300" />
                    ) : (
                      <Bot className="w-4 h-4 text-sky-300" />
                    )}
                  </div>
                )}

                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed max-w-2xl space-y-2 ${
                    isUser
                      ? 'bg-gradient-to-r from-blue-600 to-sky-600 text-white'
                      : msg.isError
                      ? 'bg-rose-500/12 border border-rose-400/35 text-rose-100'
                      : 'bg-[#0b1936] border border-white/10 text-slate-100'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>

                  {msg.implemented && msg.implemented.length > 0 && (
                    <div className="pt-2 border-t border-white/10 space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                        Implemented Changes
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.implemented.map((item, idx) => (
                          <span
                            key={`${msg.id}-imp-${idx}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[10.5px] font-medium text-emerald-200"
                          >
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <p className={`text-[10px] tabular-nums ${isUser ? 'text-sky-100/80 text-right' : 'text-slate-400'}`}>
                    {msg.timestamp}
                  </p>
                </div>
              </div>
            );
          })}

          {chatSending && (
            <div className="flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
                <Loader2 className="w-4 h-4 text-sky-300 animate-spin" />
              </div>
              <div className="rounded-xl bg-[#0b1936] border border-white/10 px-3.5 py-2.5 text-xs text-slate-300 inline-flex items-center gap-2">
                Analyzing query and applying requested changes...
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Prompts + Composer */}
        <div className="p-4 border-t border-white/[0.08] space-y-2.5 bg-[#07122a]/75">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              'Set rollout to 25% on branch release/v2 and show Fastfile',
              'Switch to Apple TestFlight & run a dry-run',
              'Update domain to mobile.example.com and explain App Links',
              'What must pass before Gate #6 production release?',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={chatSending}
                onClick={() => handleSendMessage(prompt)}
                className="px-2.5 py-1 rounded-md bg-[#0b1936] border border-white/10 text-[11px] text-slate-300 hover:border-sky-400/45 hover:text-sky-200 disabled:opacity-45 transition-colors text-left"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-end gap-2"
          >
            <textarea
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              rows={2}
              disabled={chatSending}
              aria-label="Message the Store Deploy Agent"
              placeholder="Ask a question or give a command (e.g., Switch to Google Play, set rollout to 50%, update domain, and run dry-run)..."
              className="flex-1 rounded-xl bg-[#060f23] border border-white/15 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 resize-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={chatSending || !chatInput.trim()}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-45 inline-flex items-center gap-1.5 shrink-0 h-[42px]"
            >
              {chatSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send
            </button>
          </form>
        </div>
      </section>

      {/* Auto-Deployment Pipeline Controls + Live Dry-Run */}
      <section className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Workflow className="w-4 h-4 text-sky-300" />
              <h3 className="text-base font-semibold text-white">Auto-Deployment Engine (CI/CD)</h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Automate Android AAB &amp; Apple IPA builds, version bumps, and uploads while keeping Production gated behind Gate #6.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoDeployEnabled((v) => !v)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                autoDeployEnabled
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-[#07122a] border-white/15 text-slate-400'
              }`}
            >
              Auto-Deploy: {autoDeployEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              disabled={deployRunning}
              onClick={handleStartAutoDeploy}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {deployRunning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Running Pipeline...
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" /> Run Auto-Deploy Dry-Run
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Environment</label>
            <select
              value={env}
              onChange={(e) => setEnv(e.target.value as 'internal' | 'production')}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            >
              <option value="internal">Internal / TestFlight</option>
              <option value="production">Production Store Rollout</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1 flex items-center gap-1">
              <GitBranch className="w-3 h-3" /> Branch
            </label>
            <input
              type="text"
              value={branch}
              onChange={(e) => setBranch(e.target.value.trim() || 'main')}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Trigger Event</label>
            <select
              value={triggerMode}
              onChange={(e) => setTriggerMode(e.target.value as TriggerMode)}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
            >
              <option value="push">On push to branch</option>
              <option value="tag">On Git tag (v*.*.*)</option>
              <option value="schedule">Nightly schedule</option>
              <option value="manual">Manual dispatch</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Staged Rollout (%)</label>
            <select
              value={rolloutPct}
              onChange={(e) => setRolloutPct(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white tabular-nums focus:outline-none focus:border-sky-400"
            >
              <option value={10}>10% (Canary)</option>
              <option value={25}>25% (Early)</option>
              <option value={50}>50% (Half)</option>
              <option value={100}>100% (Full)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Build Numbering</label>
            <button
              type="button"
              onClick={() => setAutoBumpVersion((b) => !b)}
              className={`w-full px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                autoBumpVersion
                  ? 'bg-sky-500/18 border-sky-400/40 text-sky-200'
                  : 'bg-[#07122a] border-white/15 text-slate-400'
              }`}
            >
              {autoBumpVersion ? 'Auto-Bump ON' : 'Manual Version'}
            </button>
          </div>
        </div>

        {/* 6-Step Auto-Deploy Pipeline Visual */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
          {AUTO_DEPLOY_STEPS.map((step, idx) => {
            const isCurrent = deployRunning && idx === activeStepIdx;
            const isPassed =
              (deployStatus === 'done') ||
              (activeStepIdx > idx && deployStatus !== 'idle') ||
              (deployStatus === 'paused-gate6' && idx < 4);
            const isPausedHere = deployStatus === 'paused-gate6' && step.id === 'gate6';

            return (
              <div
                key={step.id}
                className={`rounded-xl border p-3 text-xs space-y-1 transition-all ${
                  isPausedHere
                    ? 'bg-amber-500/15 border-amber-400/55 text-amber-100'
                    : isPassed
                    ? 'bg-emerald-500/12 border-emerald-400/40 text-emerald-100'
                    : isCurrent
                    ? 'bg-sky-500/18 border-sky-400 text-white ring-1 ring-sky-400/50'
                    : 'bg-[#07122a] border-white/10 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10.5px]">
                  <span>0{idx + 1}</span>
                  {isPausedHere ? (
                    <Lock className="w-3.5 h-3.5 text-amber-300" />
                  ) : isPassed ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  ) : isCurrent ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
                  ) : null}
                </div>
                <p className="font-semibold text-[11px] leading-snug">{step.label}</p>
              </div>
            );
          })}
        </div>

        {/* Active Release Integrations Strip */}
        <div className="rounded-xl bg-[#07122a] border border-white/[0.08] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-slate-400 font-medium mr-1">Active Release Integrations:</span>
            {releaseIntegrationBadges.map((item) => (
              <span
                key={item.id}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-medium ${
                  item.active
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    : 'bg-white/[0.03] border-white/10 text-slate-500'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    item.active ? 'bg-emerald-400' : 'bg-slate-600'
                  }`}
                />
                {item.label}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('spec')}
            className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 whitespace-nowrap"
          >
            Manage SDKs →
          </button>
        </div>

        {/* Live Pipeline Log */}
        <div className="rounded-xl bg-[#060f23] border border-white/[0.08] p-3 flex flex-col gap-1.5 font-mono text-[11px] max-h-36 overflow-y-auto">
          {deployLog.map((line, i) => (
            <div key={i} className={i === 0 ? 'text-sky-200' : 'text-slate-400'}>
              {line}
            </div>
          ))}
        </div>
      </section>

      {/* Specific & Detailed Store Links + App Deep Links */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="panel-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ExternalLink className="w-4 h-4 text-sky-300" />
            <h3 className="text-sm font-semibold text-white">
              Official Android &amp; Apple Console Links
            </h3>
          </div>
          <div className="space-y-2.5">
            {storeConsoleLinks.map((item) => (
              <div
                key={item.title}
                className="rounded-xl bg-[#07122a] border border-white/[0.08] p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">{item.title}</span>
                    <span className="text-[10px] font-mono text-sky-300">{item.platform}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">{item.detail}</p>
                  <p className="text-[10.5px] font-mono text-sky-200/80 truncate">{item.url}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(item.title, item.url)}
                    className="p-1.5 rounded-md bg-[#0e1f44] border border-white/15 text-slate-300 hover:text-white"
                    aria-label={`Copy ${item.title} URL`}
                  >
                    {copiedKey === item.title ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-md bg-sky-500/20 border border-sky-400/35 text-[11px] font-semibold text-sky-100 hover:bg-sky-500/30 inline-flex items-center gap-1"
                  >
                    Open <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel-surface rounded-2xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-emerald-300" />
              <h3 className="text-sm font-semibold text-white">
                App Deep Links &amp; Verification URLs
              </h3>
            </div>
            <input
              type="text"
              value={appDomain}
              onChange={(e) => onAppDomainChange(e.target.value)}
              aria-label="App production domain"
              placeholder="app.yourdomain.com"
              className="px-2.5 py-1 rounded-lg bg-[#07122a] border border-white/15 text-[11px] font-mono text-sky-200 focus:outline-none focus:border-sky-400 sm:w-48"
            />
          </div>

          <div className="space-y-2.5">
            {appDeepLinks.map((link) => (
              <div
                key={link.label}
                className="rounded-xl bg-[#07122a] border border-white/[0.08] p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-white">{link.label}</p>
                  <p className="text-[11px] text-slate-400">{link.purpose}</p>
                  <p className="text-[10.5px] font-mono text-emerald-300/90 break-all">
                    {link.url}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(link.label, link.url)}
                  className="px-2.5 py-1.5 rounded-md bg-[#0e1f44] border border-white/15 text-[11px] text-slate-200 hover:bg-white/10 inline-flex items-center gap-1 shrink-0"
                >
                  {copiedKey === link.label ? (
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
            ))}
          </div>
        </section>
      </div>

      {/* Ready-to-Use Auto-Deployment CI/CD Configs */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Generated Auto-Deployment Configuration Files
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Synced live with branch <span className="font-mono text-sky-300">{branch}</span>, trigger <span className="font-mono text-sky-300">{triggerMode}</span>, and rollout <span className="font-mono text-sky-300">{rolloutPct}%</span>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#07122a] border border-white/10">
              {[
                { id: 'github' as const, label: 'GitHub Actions' },
                { id: 'eas' as const, label: 'eas.json' },
                { id: 'fastlane' as const, label: 'Fastfile' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setConfigTab(t.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap ${
                    configTab === t.id
                      ? 'nav-active-pill text-white font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => handleCopy(activeConfig.file, activeConfig.content)}
              className="px-3 py-1.5 rounded-lg bg-[#0e1f44] border border-white/15 text-xs text-slate-200 hover:bg-white/10 inline-flex items-center gap-1"
            >
              {copiedKey === activeConfig.file ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" /> Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => downloadFile(activeConfig.file, activeConfig.content)}
              className="px-3 py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/35 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> {activeConfig.file}
            </button>
          </div>
        </div>
        <pre className="p-4 rounded-xl bg-[#060f23] border border-white/[0.08] font-mono text-[11px] leading-relaxed text-slate-200 overflow-x-auto max-h-72">
          {activeConfig.content}
        </pre>
      </section>

      {/* Gate #6 Lock + Direct CLI Commands */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="panel-surface rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              {gate6Approved ? (
                <ShieldCheck className="w-5 h-5 text-emerald-300" />
              ) : (
                <Lock className="w-5 h-5 text-amber-300" />
              )}
              <h3 className="text-sm font-semibold text-white">Gate #6 Release Approval</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {gate6Approved
                ? `Approved — Production Play Store and Apple App Store auto-submit commands are unlocked.${
                    gate6?.approvedBy || gate6?.approvedAt
                      ? ` (${gate6.approvedBy ?? 'Reviewer'}${gate6.approvedAt ? ` · ${gate6.approvedAt}` : ''})`
                      : ''
                  }`
                : 'Required before auto-deploying to Google Play Production or Apple App Store Review.'}
            </p>
            {!gate6Approved && hasUnmetPrereqs && (
              <div className="rounded-xl bg-amber-500/12 border border-amber-400/35 p-3 space-y-2 text-[11px] text-amber-100">
                <p className="font-semibold">
                  Prerequisites incomplete:
                  {priorGatesIncomplete.length > 0
                    ? ` Gates ${priorGatesIncomplete.map((g) => `#${g.stage}`).join(', ')} pending`
                    : ''}
                  {priorGatesIncomplete.length > 0 && acsIncomplete ? ' · ' : ''}
                  {acsIncomplete ? `Device QA ${passedAcs}/${totalAcs} passed` : ''}
                </p>
                <label className="flex items-start gap-2 cursor-pointer text-amber-200/90">
                  <input
                    type="checkbox"
                    checked={earlyOverride}
                    onChange={(e) => setEarlyOverride(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400/50 bg-[#07122a] accent-amber-500"
                  />
                  <span>Acknowledge incomplete prerequisites and authorize early Gate #6 override</span>
                </label>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!gate6Approved ? (
              <button
                type="button"
                disabled={hasUnmetPrereqs && !earlyOverride}
                onClick={() => {
                  onApproveGate6({ override: hasUnmetPrereqs && earlyOverride });
                  setEarlyOverride(false);
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {hasUnmetPrereqs ? 'Override & Approve Gate #6' : 'Approve Gate #6'}
              </button>
            ) : (
              <span className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Approved
              </span>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab('gates')}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10"
            >
              Staging Gates
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('quality')}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0e1f44] border border-white/15 text-slate-200 hover:bg-white/10"
            >
              Device QA
            </button>
          </div>
        </section>

        {[
          { key: 'launch', title: `Manual Trigger (${destination})`, icon: Rocket, cmd: launchCommand, accent: 'text-sky-300' },
          { key: 'rollback', title: 'Instant Rollback', icon: RotateCcw, cmd: rollbackCommand, accent: 'text-emerald-300' },
        ].map((box) => {
          const Icon = box.icon;
          const blockedLive = box.key === 'launch' && env === 'production' && !gate6Approved;
          return (
            <section key={box.key} className="panel-surface rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold inline-flex items-center gap-1.5 truncate ${box.accent}`}>
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{box.title}</span>
                </span>
                <button
                  type="button"
                  disabled={blockedLive}
                  onClick={() => handleCopy(box.key, box.cmd)}
                  className="px-2.5 py-1 rounded-md bg-[#0e1f44] border border-white/15 text-[11px] text-slate-200 hover:bg-white/10 disabled:opacity-40 inline-flex items-center gap-1 shrink-0"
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
              <pre className="p-3.5 rounded-xl bg-[#060f23] border border-white/[0.08] font-mono text-[11px] text-slate-200 whitespace-pre-wrap break-all">
                {blockedLive ? '# Approve Gate #6 first to unlock Production store submit command.' : box.cmd}
              </pre>
            </section>
          );
        })}
      </div>
    </div>
  );
}
