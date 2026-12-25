export type MobilePlatformTarget =
  | 'Android & Apple (Cross-Platform)'
  | 'Android (Kotlin / Compose)'
  | 'Apple iOS (Swift / SwiftUI)';

export type MobileTechStack =
  | 'React Native (Expo)'
  | 'Flutter'
  | 'Native (Kotlin + Swift)';

export type MobileReleaseTrack =
  | 'Internal / TestFlight'
  | 'Closed Beta'
  | 'Production Rollout';

export interface MobileAppConfig {
  appName: string;
  bundleId: string;
  platformTarget: MobilePlatformTarget;
  techStack: MobileTechStack;
  minAndroidApi: number;
  minIosVersion: string;
  releaseTrack: MobileReleaseTrack;
  enabledSkills: string[];
}

export interface MobileAgenticSkill {
  id: string;
  name: string;
  phase: string;
  shortDesc: string;
  accent: 'blue' | 'cyan' | 'violet' | 'emerald' | 'amber' | 'rose';
}

export interface MobileSkillFinding {
  skillId: string;
  skillName: string;
  status: 'applied' | 'warning';
  summary: string;
  items: string[];
}

export interface MobileInputAnalysis {
  score: {
    uxClarity: number;
    storeCompliance: number;
    testability: number;
    buildability: number;
    overall: number;
  };
  findings: MobileSkillFinding[];
  screensAndGoals: string[];
  storePolicies: string[];
  platformGaps: string[];
  mappedNativeApis: string[];
  synthesizedAcs: string[];
  critiqueNotes: string[];
  ranAt: string;
}

export interface MobileAppModule {
  id: string;
  moduleId: string;
  name: string;
  role: string;
  accent: 'blue' | 'cyan' | 'violet' | 'emerald' | 'amber' | 'rose';
  description: string;
  platformScope: string;
  tools: string;
  storageAccess: string;
  inputs: string;
  outputs: string;
  guardrail: string;
  failurePath: string;
}

export interface MobileAppIntegration {
  id: string;
  name: string;
  category: string;
  description: string;
  purpose: string;
  recommendedUse: string;
  targetModules: string[];
  technicalRequirements: string;
  compatibility: 'Verified' | 'Unverified';
  pricing: 'Free' | 'Freemium' | 'Paid';
  priority: 'Essential' | 'Recommended' | 'Optional';
  securityNotes: string;
  configuration: string;
  availability: 'Available' | 'Needs Setup' | 'Optional';
  enabled: boolean;
}

export interface MobileAppGate {
  stage: number;
  title: string;
  phase: string;
  summary: string;
  inputsRequired: string;
  expectedOutput: string;
  requiresHumanApproval?: boolean;
  status: 'Completed' | 'In Progress' | 'Pending' | 'Awaiting Approval';
}

export interface MobileAppAC {
  id: string;
  category: string;
  requirement: string;
  testCoverage: string;
  module: string;
  label: 'Proposed' | 'Implemented' | 'Tested' | 'Verified';
  verdict: 'Pass' | 'Pending' | 'Blocked';
  evidence: string;
}

export interface MobileAppMemoryLayer {
  id: string;
  name: string;
  filePath: string;
  scope: string;
  summary: string;
  retention: string;
  entries: { id: string; title: string; detail: string; verified: boolean; date: string }[];
}

export interface MobileSuggestedIntegration {
  id: string;
  name: string;
  category: string;
  priority: 'Essential' | 'Recommended' | 'Optional';
  description: string;
  functionality: string;
  explanation: string;
  setupHint: string;
  targetModules: string[];
  keywords: string[];
}

export const DEFAULT_MOBILE_SKILL_IDS = [
  'ux-intent-decomposer',
  'store-policy-extractor',
  'platform-gap-detector',
  'native-api-mapper',
  'device-ac-synthesizer',
  'app-critique-refiner',
];

export const DEFAULT_MOBILE_APP_CONFIG: MobileAppConfig = {
  appName: 'ElFabriX Mobile Studio App',
  bundleId: 'com.elfabrix.mobileapp',
  platformTarget: 'Android & Apple (Cross-Platform)',
  techStack: 'React Native (Expo)',
  minAndroidApi: 26,
  minIosVersion: '16.0',
  releaseTrack: 'Internal / TestFlight',
  enabledSkills: DEFAULT_MOBILE_SKILL_IDS,
};

export const MOBILE_APP_CORE_OBJECTIVES = [
  'Unified Android (Google Play) and Apple (iOS App Store) delivery from one clean product brief.',
  'Agentic input analysis that decomposes screens, extracts store policy rules, and catches native platform gaps.',
  'Offline-first local persistence with encrypted tokens in Android Keystore and Apple Keychain.',
  'Accessible, safe-area-aware UI honoring Material 3 (Android) and Human Interface Guidelines (Apple).',
  'Automated AC1–AC8 device testing across small phones, large screens, dark mode, and flaky networks.',
  'Store-ready output package including manifest, app config, privacy compliance JSON, QA report, and release runbook.',
];

export const MOBILE_BUILD_LOOP_STEPS = [
  { step: 1, key: 'discover', label: 'Discover', desc: 'Parse user brief, screens, target OS versions, and store goals.' },
  { step: 2, key: 'ux', label: 'Design UX', desc: 'Map navigation, safe areas, Material 3 & Apple HIG patterns.' },
  { step: 3, key: 'architect', label: 'Architect', desc: 'Define modules, offline DB schema, API client, and deep links.' },
  { step: 4, key: 'build', label: 'Build UI', desc: 'Implement shared screens, dark/light themes, and states.' },
  { step: 5, key: 'native', label: 'Wire Native', desc: 'Bind permissions, biometrics, push (FCM/APNs), and secure storage.' },
  { step: 6, key: 'test', label: 'Test Devices', desc: 'Run AC1–AC8 emulator, simulator, and offline edge-case checks.' },
  { step: 7, key: 'audit', label: 'Audit Stores', desc: 'Check Play Data Safety, Apple Privacy Labels, and signing config.' },
  { step: 8, key: 'ship', label: 'Ship Build', desc: 'Package AAB/IPA config, store checklist, and TestFlight/Internal bundle.' },
] as const;

export const MOBILE_APP_PROFILE = {
  architecture: 'Single Cross-Platform Mobile App Pipeline (Android + Apple iOS) with Agentic Input Skills',
  identity: 'Built for smooth 60fps mobile interactions, predictable offline behavior, accessible touch targets (44–48pt), and frictionless Google Play + Apple App Store approval.',
  jobDescription:
    'Turn one natural-language app idea into a verified, store-compliant Android and Apple mobile application specification, config bundle, device QA matrix, and reproducible release runbook.',
  platforms: 'Android API 26+ (Google Play AAB, Material 3) & Apple iOS 16.0+ (App Store IPA, HIG / SwiftUI parity)',
  permissions: 'Least-privilege runtime prompts only (Notifications, Camera, Biometrics) with graceful denied-state fallback',
  storage: 'Offline SQLite/Room/SwiftData local cache + Android Keystore / Apple Keychain for session tokens',
  notifications: 'Firebase Cloud Messaging (FCM) for Android + Apple Push Notification service (APNs) for iOS',
  accessibility: 'VoiceOver (iOS), TalkBack (Android), Dynamic Type / font scaling, high-contrast ratios, 44pt+ tap targets',
  signing: 'Play App Signing (upload keystore kept outside repo) + Apple Distribution Cert & Provisioning Profile',
  storeAssets: 'Adaptive Android icon, iOS 1024×1024 icon, screenshots (6.7"/6.5" iOS + Phone Android), Privacy Policy URL',
  output: 'dist/<bundle-id>-mobile-app-bundle.zip (app_manifest.json, APP_SPEC.md, app.config.ts, store_compliance.json, QA report, runbook)',
  successMeasure: 'Zero store-rejection blockers, cold-start under 2.0s, offline read/queue verified, AC1–AC8 passed on Android & iOS.',
  never: 'Hardcode signing secrets/API keys, request unneeded permissions, ignore safe areas/notches, omit in-app account deletion when accounts exist, or submit to production without Gate #6 approval.',
  firstAssignment:
    'Run agentic skills on the raw app brief, lock Android & iOS bundle metadata, configure least-privilege permissions, verify AC1–AC8 device checks, pause at Gate #6 human approval, and export the store-ready ZIP bundle.',
};

export const MOBILE_APP_MODULES: MobileAppModule[] = [
  {
    id: 'mod-design',
    moduleId: 'app.design_system',
    name: 'UI & Design System',
    role: 'Material 3 + Apple HIG',
    accent: 'blue',
    description: 'Shared color tokens, typography scale, dark/light themes, safe-area insets, and 44–48pt accessible touch targets.',
    platformScope: 'Android & Apple iOS',
    tools: 'Design tokens, dynamic font scaling, responsive layout grid',
    storageAccess: 'Reads theme preference from local store',
    inputs: 'Screen map & accessibility requirements',
    outputs: 'Consistent cross-platform UI components & states',
    guardrail: 'No clipped text at 1.5x font scale; supports notch & home indicator.',
    failurePath: 'Gracefully wraps/scrolls overflow containers on small displays.',
  },
  {
    id: 'mod-nav',
    moduleId: 'app.navigation',
    name: 'Navigation & Deep Links',
    role: 'Routing, Tabs & Universal Links',
    accent: 'cyan',
    description: 'Native stack/tab navigation, Android predictive back gesture, iOS swipe-back, and Universal/App Links.',
    platformScope: 'Android App Links + Apple Universal Links',
    tools: 'assetlinks.json, apple-app-site-association, route guards',
    storageAccess: 'Tracks last safe route for session resume',
    inputs: 'User taps, push payloads, deep-link URLs',
    outputs: 'Type-safe screen transitions & auth redirects',
    guardrail: 'Validates deep-link params before opening protected screens.',
    failurePath: 'Falls back to home dashboard with friendly notice on unknown path.',
  },
  {
    id: 'mod-store',
    moduleId: 'app.local_store',
    name: 'Offline & Secure Storage',
    role: 'SQLite Cache + Keystore/Keychain',
    accent: 'emerald',
    description: 'Offline-first local cache with queued mutations, backed by encrypted Android Keystore and Apple Keychain for tokens.',
    platformScope: 'SQLite / Room / SwiftData + Secure Enclave',
    tools: 'Parameterized SQLite, Keychain/Keystore wrapper',
    storageAccess: 'Local encrypted app sandbox only',
    inputs: 'API records, drafts, auth session tokens',
    outputs: 'Instant offline reads & reliable background sync queue',
    guardrail: 'Never stores secrets or tokens in plain AsyncStorage/SharedPrefs.',
    failurePath: 'Keeps user edits queued safely until connectivity returns.',
  },
  {
    id: 'mod-sync',
    moduleId: 'app.api_sync',
    name: 'API Client & Sync Engine',
    role: 'Networking, Retries & Auth Refresh',
    accent: 'violet',
    description: 'Typed HTTPS API layer with exponential backoff, token refresh, idempotency keys, and offline conflict handling.',
    platformScope: 'Android & Apple HTTPS (ATS enforced)',
    tools: 'REST/GraphQL client, retry queue, connectivity listener',
    storageAccess: 'Reads queued mutations & auth token metadata',
    inputs: 'Server endpoints & user actions',
    outputs: 'Consistent local/remote state & clear offline banner',
    guardrail: 'Enforces TLS 1.2+ and iOS App Transport Security (no HTTP cleartext).',
    failurePath: 'Retries transient 429/5xx up to 3x, then surfaces retry button.',
  },
  {
    id: 'mod-native',
    moduleId: 'app.native_bridge',
    name: 'Native Permissions & Push',
    role: 'FCM, APNs, Biometrics & Camera',
    accent: 'amber',
    description: 'Just-in-time permission requests, Face ID / Touch ID / BiometricPrompt, push token registration, and haptics.',
    platformScope: 'Google Play Services + Apple Core Frameworks',
    tools: 'FCM, APNs, LocalAuthentication, BiometricPrompt',
    storageAccess: 'Stores only opt-in flags & non-sensitive push token',
    inputs: 'Permission intents & OS callbacks',
    outputs: 'Authorized native capabilities or clean fallback UI',
    guardrail: 'Never prompts permissions blindly on first app launch.',
    failurePath: 'Guides user to OS Settings if permanently denied without looping.',
  },
  {
    id: 'mod-qa',
    moduleId: 'app.release_qa',
    name: 'Store Compliance & QA',
    role: 'Play Data Safety + Apple Review',
    accent: 'rose',
    description: 'Audits privacy labels, account deletion flow, signing configs, crash telemetry, and AC1–AC8 release gates.',
    platformScope: 'Google Play Console + App Store Connect',
    tools: 'Fastlane, EAS Submit, Maestro/Detox E2E, lint/build checks',
    storageAccess: 'Writes audit report & release log artifacts',
    inputs: 'Built AAB/IPA artifacts & AC1–AC8 verdicts',
    outputs: 'store_compliance.json & signed release bundle',
    guardrail: 'Blocks production store submit until Gate #6 human approval.',
    failurePath: 'Flags exact store-policy blocker with remediation steps.',
  },
];

export const MOBILE_APP_INTEGRATIONS: MobileAppIntegration[] = [
  {
    id: 'ma-sqlite',
    name: 'Offline SQLite & Secure Storage',
    category: 'Storage & Security',
    description: 'Parameterized local SQLite cache paired with Apple Keychain and Android Keystore for tokens.',
    purpose: 'Delivers fast offline reads and hardware-backed secret storage on both OSes.',
    recommendedUse: 'Default persistence layer for user drafts, settings, and session credentials.',
    targetModules: ['app.local_store', 'app.api_sync'],
    technicalRequirements: 'expo-sqlite + expo-secure-store (or Room/SwiftData + Keystore/Keychain).',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Essential',
    securityNotes: 'Zero plaintext tokens in unencrypted preferences; parameterized SQL only.',
    configuration: 'localDb: "app_cache_v1.db", secureTokens: true',
    availability: 'Available',
    enabled: true,
  },
  {
    id: 'ma-push',
    name: 'Push Notifications (FCM + APNs)',
    category: 'Engagement',
    description: 'Unified push pipeline delivering Android notifications via FCM and iOS alerts via APNs.',
    purpose: 'Re-engage users with time-sensitive alerts, updates, and deep-linked actions.',
    recommendedUse: 'Request notification permission contextually after onboarding value is shown.',
    targetModules: ['app.native_bridge', 'app.navigation'],
    technicalRequirements: 'Firebase google-services.json + Apple APNs Auth Key (.p8).',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Recommended',
    securityNotes: 'Keep APNs .p8 keys and FCM service accounts strictly on server-side.',
    configuration: 'android.useNextNotificationsApi=true; ios.entitlements.aps-environment',
    availability: 'Needs Setup',
    enabled: true,
  },
  {
    id: 'ma-biometrics',
    name: 'Biometrics (Face ID / BiometricPrompt)',
    category: 'Auth & Security',
    description: 'Hardware-backed Face ID, Touch ID, and Android fingerprint/face unlock for sensitive flows.',
    purpose: 'Protects private data and fast re-authentication without storing passwords.',
    recommendedUse: 'Always provide PIN/password fallback when biometrics are unavailable.',
    targetModules: ['app.native_bridge', 'app.local_store'],
    technicalRequirements: 'NSFaceIDUsageDescription in Info.plist + USE_BIOMETRIC on Android.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Recommended',
    securityNotes: 'Pair biometric gate with hardware-backed Keychain/Keystore access.',
    configuration: 'ios.infoPlist.NSFaceIDUsageDescription required',
    availability: 'Available',
    enabled: true,
  },
  {
    id: 'ma-deeplinks',
    name: 'Universal Links & Android App Links',
    category: 'Navigation',
    description: 'Verified HTTPS links that launch straight into the right screen on iOS and Android.',
    purpose: 'Connects email invites, web pages, and push notifications seamlessly to app views.',
    recommendedUse: 'Host well-known verification files on your production HTTPS domain.',
    targetModules: ['app.navigation'],
    technicalRequirements: 'apple-app-site-association + .well-known/assetlinks.json.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Recommended',
    securityNotes: 'Sanitize URL query parameters before navigating or triggering actions.',
    configuration: 'associatedDomains: ["applinks:app.example.com"]',
    availability: 'Needs Setup',
    enabled: false,
  },
  {
    id: 'ma-fastlane',
    name: 'CI Signing & Store Submit (EAS / Fastlane)',
    category: 'Release Automation',
    description: 'Automated Android AAB + iOS IPA builds, certificate management, and TestFlight/Play uploads.',
    purpose: 'Eliminates manual Xcode/Gradle signing errors and ensures reproducible builds.',
    recommendedUse: 'Use Internal / TestFlight tracks automatically; lock Production behind Gate #6.',
    targetModules: ['app.release_qa'],
    technicalRequirements: 'Google Play JSON key + App Store Connect API key in CI secrets.',
    compatibility: 'Verified',
    pricing: 'Freemium',
    priority: 'Essential',
    securityNotes: 'Never commit .keystore, .p12, .p8, or provisioning profiles to Git.',
    configuration: 'eas.json / Fastfile (upload track: internal)',
    availability: 'Needs Setup',
    enabled: true,
  },
  {
    id: 'ma-e2e',
    name: 'Automated Device UI Tests (Maestro)',
    category: 'QA & Testing',
    description: 'Declarative mobile E2E flows testing real screens across Android emulators and iOS simulators.',
    purpose: 'Proves AC1–AC8 assertions (login, offline queue, dark mode, safe areas) before release.',
    recommendedUse: 'Run smoke tests before every TestFlight and Play Internal Testing upload.',
    targetModules: ['app.release_qa', 'app.design_system'],
    technicalRequirements: 'Maestro CLI + Android emulator / iOS simulator runtime.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Essential',
    securityNotes: 'Use isolated test accounts and mock billing/push endpoints in CI.',
    configuration: 'maestro test .maestro/smoke_flows/',
    availability: 'Available',
    enabled: true,
  },
  {
    id: 'ma-iap',
    name: 'In-App Purchases (Play Billing + StoreKit 2)',
    category: 'Monetization',
    description: 'Native subscription and digital purchase flows required by Google Play and Apple App Store rules.',
    purpose: 'Monetizes digital features while complying with both stores’ billing mandates.',
    recommendedUse: 'Verify receipts server-side and include mandatory Restore Purchases button.',
    targetModules: ['app.native_bridge', 'app.api_sync'],
    technicalRequirements: 'Google Play Billing Library 7+ & Apple StoreKit 2 config.',
    compatibility: 'Unverified',
    pricing: 'Freemium',
    priority: 'Optional',
    securityNotes: 'Always validate transaction signatures server-side; never trust client flags.',
    configuration: 'Disabled until monetization tier is confirmed.',
    availability: 'Optional',
    enabled: false,
  },
  {
    id: 'ma-crash',
    name: 'Crash & Performance Telemetry',
    category: 'Observability',
    description: 'Tracks cold-start time, ANRs, Swift/Kotlin crashes, and JS stack traces with privacy scrubbing.',
    purpose: 'Helps ship stable 99.5%+ crash-free releases across diverse Android and iPhone devices.',
    recommendedUse: 'Scrub PII/tokens before upload and disclose diagnostics in Play Data Safety.',
    targetModules: ['app.release_qa', 'app.api_sync'],
    technicalRequirements: 'DSN key in server/build env; upload dSYMs and ProGuard mapping files.',
    compatibility: 'Verified',
    pricing: 'Freemium',
    priority: 'Recommended',
    securityNotes: 'Must be disclosed accurately in Apple Privacy Nutrition Labels.',
    configuration: 'environment: staging | production; piiScrub: true',
    availability: 'Optional',
    enabled: false,
  },
];

export const MOBILE_APP_GATES: MobileAppGate[] = [
  {
    stage: 1,
    title: 'App Brief & Platform Scope',
    phase: 'Discovery',
    summary: 'Capture raw mobile app idea, run agentic input skills, lock Bundle ID, Android API, iOS min version, and stack.',
    inputsRequired: 'Raw app brief & platform selections',
    expectedOutput: 'Accepted APP_SPEC brief & readiness score',
    status: 'Completed',
  },
  {
    stage: 2,
    title: 'UX Flows & Native Permissions',
    phase: 'Design',
    summary: 'Map core screens, Material 3 / Apple HIG navigation, dark mode, safe areas, and least-privilege permissions.',
    inputsRequired: 'Accepted brief & enabled native capabilities (Stage 1)',
    expectedOutput: 'Screen map & permission rationale strings',
    status: 'Completed',
  },
  {
    stage: 3,
    title: 'Offline Data & API Architecture',
    phase: 'Architecture',
    summary: 'Define SQLite offline cache, Keystore/Keychain auth storage, retry queue, and Universal/App Links.',
    inputsRequired: 'UX & capability manifest (Stage 2)',
    expectedOutput: 'app.config.ts & offline storage schema',
    status: 'In Progress',
  },
  {
    stage: 4,
    title: 'Android & iOS Build Generation',
    phase: 'Build',
    summary: 'Compile signed-ready Android App Bundle (.aab) and Apple iOS Archive (.ipa) using configured CI profiles.',
    inputsRequired: 'Architecture & assets (Stage 3)',
    expectedOutput: 'Internal AAB & TestFlight IPA candidates',
    status: 'Pending',
  },
  {
    stage: 5,
    title: 'Device QA & Store Policy Audit',
    phase: 'QA & Compliance',
    summary: 'Verify AC1–AC8 across emulators/simulators plus Play Data Safety, Apple Privacy Labels, and account deletion.',
    inputsRequired: 'Candidate builds (Stage 4)',
    expectedOutput: 'store_compliance.json & AC1_AC8_device_qa_report.md',
    status: 'Pending',
  },
  {
    stage: 6,
    title: 'Human Store Release Approval',
    phase: 'Approval Gate',
    summary: 'Mandatory human authorization before submitting builds to Google Play Production or Apple App Store Review.',
    inputsRequired: 'Passed QA & store compliance report (Stage 5)',
    expectedOutput: 'Signed store submission authorization',
    requiresHumanApproval: true,
    status: 'Awaiting Approval',
  },
  {
    stage: 7,
    title: 'Store-Ready Output Bundle',
    phase: 'Delivery',
    summary: 'Export complete 11-file mobile app ZIP bundle with manifest, config, compliance JSON, runbook, and rollback plan.',
    inputsRequired: 'Approved Gate #6 (Stage 6)',
    expectedOutput: '<bundle-id>-mobile-app-bundle.zip',
    status: 'Pending',
  },
];

export const MOBILE_APP_ACS: MobileAppAC[] = [
  {
    id: 'AC1',
    category: 'Responsive & Safe Areas',
    requirement: 'Render cleanly without clipping on small Android phones, notched iPhones, tablets, and landscape mode.',
    testCoverage: 'iPhone SE, iPhone 16 Pro Max, Pixel 8, foldable/tablet aspect',
    module: 'app.design_system',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Awaiting device screenshot verification',
  },
  {
    id: 'AC2',
    category: 'Offline & Sync',
    requirement: 'Load cached data instantly offline and queue user mutations safely until network returns.',
    testCoverage: 'Airplane mode launch, queued write replay, conflict handling',
    module: 'app.local_store',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'SQLite cache & mutation queue specified',
  },
  {
    id: 'AC3',
    category: 'Native Permissions',
    requirement: 'Request Camera/Notifications/Biometrics only when needed with clean fallback when denied.',
    testCoverage: 'First-launch zero spam check, permanently denied recovery UX',
    module: 'app.native_bridge',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Purpose strings declared for Info.plist & AndroidManifest',
  },
  {
    id: 'AC4',
    category: 'Accessibility',
    requirement: 'Support VoiceOver, TalkBack, Dynamic Type / font scaling (up to 1.5x), and 44–48pt touch targets.',
    testCoverage: 'Screen reader label audit, large text overflow check, contrast',
    module: 'app.design_system',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Minimum contrast 4.5:1 targeted across dark & light modes',
  },
  {
    id: 'AC5',
    category: 'Performance',
    requirement: 'Maintain cold-start under 2.0s and smooth 60fps scrolling on mid-tier Android and iPhone devices.',
    testCoverage: 'Release-mode startup trace, long list memory & frame drop test',
    module: 'app.api_sync',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Hermes/AOT release profile enabled in config',
  },
  {
    id: 'AC6',
    category: 'Security & Keychain',
    requirement: 'Store tokens strictly in Apple Keychain / Android Keystore over TLS 1.2+ with zero hardcoded secrets.',
    testCoverage: 'Bundle secret scan, HTTP cleartext blocked, logout wipes tokens',
    module: 'app.local_store',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'iOS ATS & secure-store adapter configured',
  },
  {
    id: 'AC7',
    category: 'Error & Crash Recovery',
    requirement: 'Recover gracefully from API timeouts, HTTP 429/5xx, expired sessions, and unexpected runtime errors.',
    testCoverage: 'Token refresh race, offline error banner, error boundary screen',
    module: 'app.api_sync',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: '3x exponential backoff + retry UI planned',
  },
  {
    id: 'AC8',
    category: 'Store Readiness',
    requirement: 'Pass Apple App Store Privacy Labels, account deletion rule, and Google Play Data Safety declarations.',
    testCoverage: 'App Store & Play Console pre-flight checklist, signed AAB/IPA',
    module: 'app.release_qa',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Tracked in store_compliance.json inside Output tab',
  },
];

export const MOBILE_APP_MEMORY_LAYERS: MobileAppMemoryLayer[] = [
  {
    id: 'mm-spec',
    name: 'Product & Platform Spec',
    filePath: 'APP_SPEC.md',
    scope: 'Android & Apple shared truth',
    summary: 'Accepted app brief, target OS versions, screen map, brand tone, and preserved revision history.',
    retention: 'Project lifetime · versioned',
    entries: [
      {
        id: 'ms-1',
        title: 'Dual-Store Parity Target',
        detail: 'Android API 26+ (Material 3) and Apple iOS 16.0+ (HIG) shipped from one validated spec.',
        verified: true,
        date: '2026-12-25',
      },
    ],
  },
  {
    id: 'mm-devices',
    name: 'Device & QA Matrix',
    filePath: 'workspace/device_matrix.db',
    scope: 'app.release_qa',
    summary: 'Tested screen sizes, OS versions, cold-start timings, accessibility audits, and AC1–AC8 verdicts.',
    retention: 'Updated per release candidate',
    entries: [
      {
        id: 'md-1',
        title: 'Baseline Test Targets',
        detail: 'iPhone SE, iPhone 16 Pro Max, Pixel 8, mid-tier Android 12 device, light & dark modes.',
        verified: true,
        date: '2026-12-25',
      },
    ],
  },
  {
    id: 'mm-state',
    name: 'Build & Signing State',
    filePath: 'workspace/app_state.json',
    scope: 'Release Track Metadata',
    summary: 'Current versionName/buildNumber, TestFlight/Play track, Gate #6 approval status, and pending blockers.',
    retention: 'Updated per build run',
    entries: [
      {
        id: 'mst-1',
        title: 'No Signing Secrets in Repo',
        detail: 'Keystores, .p8 APNs keys, and provisioning profiles live strictly in CI secret vaults.',
        verified: true,
        date: '2026-12-25',
      },
    ],
  },
  {
    id: 'mm-release',
    name: 'Release & Review Log',
    filePath: 'workspace/release_log.md',
    scope: 'Human Audit & Rollbacks',
    summary: 'Store submission timestamps, reviewer feedback notes, staged rollout %, and instant rollback actions.',
    retention: 'Permanent release archive',
    entries: [
      {
        id: 'mr-1',
        title: 'Staged Rollout Guardrail',
        detail: 'Roll out at 10% -> 50% -> 100% after monitoring crash-free sessions above 99.5%.',
        verified: true,
        date: '2026-12-25',
      },
    ],
  },
];

export const MOBILE_APP_DIRECTIVES = [
  'Ship cohesive Android (Material 3) and Apple iOS (HIG) experiences honoring native back gestures and safe areas.',
  'Run Agentic Input Skills on every app brief to catch missing privacy labels, permissions, and offline edge cases early.',
  'Never commit Android keystores, Apple .p8/.p12 certs, API keys, or google-services secrets into source control.',
  'Store auth tokens exclusively in Android Keystore / Apple Keychain and enforce HTTPS/ATS across every API call.',
  'Provide offline-first caching, contextual permission prompts, and accessible 44–48pt touch targets with Dynamic Type.',
  'Include in-app account deletion whenever user accounts exist (mandatory for Apple App Store & Google Play).',
  'Verify AC1–AC8 across emulators and simulators before cutting a release candidate.',
  'Require explicit Gate #6 human approval prior to Google Play Production or Apple App Store Review submission.',
];

export const MOBILE_AGENTIC_INPUT_SKILLS: MobileAgenticSkill[] = [
  {
    id: 'ux-intent-decomposer',
    name: 'Screen & Flow Decomposer',
    phase: 'Discover → UX',
    shortDesc: 'Breaks raw app ideas into core screens, user journeys, and completion states.',
    accent: 'blue',
  },
  {
    id: 'store-policy-extractor',
    name: 'Store Policy & Privacy Extractor',
    phase: 'Compliance',
    shortDesc: 'Pulls Apple App Store & Google Play privacy, deletion, and billing rules from the brief.',
    accent: 'emerald',
  },
  {
    id: 'platform-gap-detector',
    name: 'Android & iOS Gap Detector',
    phase: 'Critique',
    shortDesc: 'Flags missing safe areas, offline fallback, permission rationale, or dark-mode gaps.',
    accent: 'amber',
  },
  {
    id: 'native-api-mapper',
    name: 'Native API & SDK Mapper',
    phase: 'Wire Native',
    shortDesc: 'Maps features to FCM, APNs, Keychain/Keystore, SQLite, Biometrics, and Deep Links.',
    accent: 'violet',
  },
  {
    id: 'device-ac-synthesizer',
    name: 'Device QA & AC Synthesizer',
    phase: 'Test Plan',
    shortDesc: 'Converts app goals into testable AC1–AC8 scenarios for emulators and real devices.',
    accent: 'cyan',
  },
  {
    id: 'app-critique-refiner',
    name: 'UX & Store Critique Loop',
    phase: 'Reflect',
    shortDesc: 'Scores UX clarity, store compliance, testability, and buildability across both OSes.',
    accent: 'rose',
  },
];

const MOBILE_GAPS: Array<{ pattern: RegExp; issue: string; fix: string }> = [
  { pattern: /\boffline\b/i, issue: '', fix: '' },
  { pattern: /\bdark mode\b|\btheme\b/i, issue: '', fix: '' },
  { pattern: /\baccessib|voiceover|talkback|font\b/i, issue: '', fix: '' },
  { pattern: /\bdelete\s+account|account deletion\b/i, issue: '', fix: '' },
];

const NATIVE_API_RULES: Array<{ api: string; module: string; pattern: RegExp }> = [
  { api: 'SQLite / Room / SwiftData (Offline Cache)', module: 'app.local_store', pattern: /offline|cache|sqlite|sync|draft|local|save/i },
  { api: 'Keychain / Android Keystore (Auth Tokens)', module: 'app.local_store', pattern: /login|auth|token|account|sign[\s-]?in|secure|biometric|face\s?id/i },
  { api: 'FCM (Android) + APNs (iOS) Push', module: 'app.native_bridge', pattern: /push|notif|alert|remind|message/i },
  { api: 'BiometricPrompt + LocalAuthentication', module: 'app.native_bridge', pattern: /biometric|face\s?id|touch\s?id|fingerprint/i },
  { api: 'Universal Links + Android App Links', module: 'app.navigation', pattern: /deep[\s-]?link|link|share|invite|open/i },
  { api: 'Play Billing + StoreKit 2 (IAP)', module: 'app.native_bridge', pattern: /subscri|pay|billing|purchase|pro\b|premium/i },
  { api: 'Camera / Media Picker + Purpose Strings', module: 'app.native_bridge', pattern: /camera|photo|scan|qr|image|upload/i },
  { api: 'Maestro E2E + Fastlane/EAS Submit', module: 'app.release_qa', pattern: /test|qa|store|play|app\s?store|testflight|release|ac1|ac8/i },
];

export function runMobileAgenticInputSkills(
  rawInput: string,
  config: MobileAppConfig,
  activeSkillIds: string[]
): MobileInputAnalysis {
  const activeSet = new Set(activeSkillIds);
  const sentences = rawInput
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);

  const findings: MobileSkillFinding[] = [];
  let screensAndGoals: string[] = [];
  let storePolicies: string[] = [];
  let platformGaps: string[] = [];
  let mappedNativeApis: string[] = [];
  let synthesizedAcs: string[] = [];
  let critiqueNotes: string[] = [];

  if (activeSet.has('ux-intent-decomposer')) {
    screensAndGoals = sentences.length
      ? sentences.slice(0, 6).map((s, idx) => {
          const clean = s.charAt(0).toUpperCase() + s.slice(1).replace(/[.!?]+$/, '');
          return `Flow ${idx + 1}: ${clean}.`;
        })
      : ['Flow 1: Define core onboarding, home view, detail screen, and settings for Android & iOS.'];
    findings.push({
      skillId: 'ux-intent-decomposer',
      skillName: 'Screen & Flow Decomposer',
      status: sentences.length >= 2 ? 'applied' : 'warning',
      summary: `Structured ${screensAndGoals.length} Android & Apple user flow${screensAndGoals.length === 1 ? '' : 's'}.`,
      items: screensAndGoals,
    });
  }

  if (activeSet.has('store-policy-extractor')) {
    const rules = [
      `Target metadata: ${config.bundleId} (${config.platformTarget} · ${config.techStack}).`,
      `Minimum OS baseline: Android API ${config.minAndroidApi}+ & Apple iOS ${config.minIosVersion}+.`,
      'Google Play Data Safety + Apple Privacy Nutrition Labels required before submission.',
      'Production store release locked behind Gate #6 human approval.',
    ];
    if (/login|account|sign[\s-]?in|auth/i.test(rawInput)) {
      rules.push('In-app account deletion mandatory (Apple Guideline 5.1.1(v) & Google Play policy).');
    }
    if (/subscri|pay|billing|purchase/i.test(rawInput)) {
      rules.push('Use Google Play Billing & Apple StoreKit 2 for digital goods + Restore Purchases.');
    }
    if (/camera|photo|location|notif|push/i.test(rawInput)) {
      rules.push('Declare explicit Info.plist usage strings and contextual Android runtime prompts.');
    }
    storePolicies = rules;
    findings.push({
      skillId: 'store-policy-extractor',
      skillName: 'Store Policy & Privacy Extractor',
      status: 'applied',
      summary: `Extracted ${storePolicies.length} Play Store & App Store compliance rules.`,
      items: storePolicies,
    });
  }

  if (activeSet.has('platform-gap-detector')) {
    const gaps: string[] = [];
    if (!/offline|cache|sync/i.test(rawInput)) {
      gaps.push('Missing offline strategy -> Add SQLite cache & retry queue for flaky mobile networks.');
    }
    if (!/dark|theme/i.test(rawInput)) {
      gaps.push('Theme parity unspecified -> Support system dark & light modes on Android and iOS.');
    }
    if (!/accessib|voiceover|talkback|font|dynamic/i.test(rawInput)) {
      gaps.push('Accessibility unstated -> Enforce VoiceOver, TalkBack, 44pt+ taps, and 1.5x font scaling.');
    }
    if (/account|login|sign/i.test(rawInput) && !/delete/i.test(rawInput)) {
      gaps.push('Missing account deletion -> Required by Apple App Store & Google Play to avoid rejection.');
    }
    if (!/testflight|internal|beta|play|store/i.test(rawInput)) {
      gaps.push('Release track missing -> Default to Google Play Internal Testing & Apple TestFlight.');
    }
    if (!gaps.length && MOBILE_GAPS.length > 0) {
      gaps.push('Zero critical Android/iOS gaps detected — brief covers UX, offline, and store policies.');
    }
    platformGaps = gaps;
    findings.push({
      skillId: 'platform-gap-detector',
      skillName: 'Android & iOS Gap Detector',
      status: gaps.some((g) => g.includes('->')) ? 'warning' : 'applied',
      summary: gaps.some((g) => g.includes('->'))
        ? `Identified ${gaps.length} mobile platform gap${gaps.length === 1 ? '' : 's'} with concrete fixes.`
        : 'All baseline Android & Apple checklist items covered.',
      items: platformGaps,
    });
  }

  if (activeSet.has('native-api-mapper')) {
    const matched = NATIVE_API_RULES.filter((r) => r.pattern.test(rawInput));
    mappedNativeApis = (matched.length ? matched : NATIVE_API_RULES.slice(0, 3)).map(
      (m) => `${m.api} -> ${m.module}`
    );
    findings.push({
      skillId: 'native-api-mapper',
      skillName: 'Native API & SDK Mapper',
      status: 'applied',
      summary: `Mapped ${mappedNativeApis.length} native Android/iOS capability adapter${mappedNativeApis.length === 1 ? '' : 's'}.`,
      items: mappedNativeApis,
    });
  }

  if (activeSet.has('device-ac-synthesizer')) {
    synthesizedAcs = [
      'AC1 [Safe Areas]: No clipping on iPhone SE, Dynamic Island, Pixel 8, or tablets.',
      'AC2 [Offline]: Reads work in airplane mode; mutations sync once back online.',
      'AC3 [Permissions]: Contextual prompt only; denied state offers friendly Settings CTA.',
      'AC4 [Accessibility]: VoiceOver/TalkBack labels + 1.5x Dynamic Type pass cleanly.',
      'AC5 [Performance]: Cold-start < 2.0s and smooth 60fps scrolling on mid-tier hardware.',
      'AC6 [Security]: Tokens stored in Keychain/Keystore; zero plaintext secrets in bundle.',
    ];
    findings.push({
      skillId: 'device-ac-synthesizer',
      skillName: 'Device QA & AC Synthesizer',
      status: 'applied',
      summary: `Synthesized ${synthesizedAcs.length} cross-device verification assertions.`,
      items: synthesizedAcs,
    });
  }

  const words = rawInput.trim().split(/\s+/).filter(Boolean).length;
  const hasOffline = /offline|cache|sqlite|sync/i.test(rawInput);
  const hasStore = /play|app\s?store|testflight|privacy|delete/i.test(rawInput);
  const hasTests = /test|ac1|ac8|verify|qa|simulator|emulator/i.test(rawInput);

  const uxClarity = Math.max(50, Math.min(98, 60 + Math.min(26, words / 2) + (activeSet.has('ux-intent-decomposer') ? 8 : 0)));
  const storeCompliance = Math.max(48, Math.min(99, 55 + (hasStore ? 24 : 5) + (activeSet.has('store-policy-extractor') ? 15 : 0)));
  const testability = Math.max(48, Math.min(98, 52 + (hasTests ? 24 : 6) + (activeSet.has('device-ac-synthesizer') ? 15 : 0)));
  const buildability = Math.max(52, Math.min(98, 62 + (hasOffline ? 14 : 4) + (activeSet.has('native-api-mapper') ? 14 : 0) + (activeSet.size === 6 ? 4 : 0)));
  const overall = Math.round((uxClarity + storeCompliance + testability + buildability) / 4);

  if (activeSet.has('app-critique-refiner')) {
    critiqueNotes = [
      `Draft -> Critique -> Refine completed across Android & Apple (${activeSet.size}/6 skills applied).`,
      `UX Clarity ${uxClarity}% · Store Compliance ${storeCompliance}% · Testability ${testability}% · Buildability ${buildability}%.`,
      hasStore
        ? 'Store policy terms (TestFlight / Play / Privacy) detected and bound into store_compliance.json.'
        : 'Added default TestFlight & Google Play Internal Testing track recommendations.',
      `Ready to export ${config.bundleId}-mobile-app-bundle.zip from E. App Output.`,
    ];
    findings.push({
      skillId: 'app-critique-refiner',
      skillName: 'UX & Store Critique Loop',
      status: overall >= 80 ? 'applied' : 'warning',
      summary: `App readiness score: ${overall}% (${overall >= 85 ? 'Store-ready blueprint' : 'Review flagged mobile gaps'}).`,
      items: critiqueNotes,
    });
  }

  return {
    score: { uxClarity, storeCompliance, testability, buildability, overall },
    findings,
    screensAndGoals,
    storePolicies,
    platformGaps,
    mappedNativeApis,
    synthesizedAcs,
    critiqueNotes,
    ranAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  };
}

export const MOBILE_APP_DEFAULT_RAW_INPUT = `build a cross-platform mobile app for android and apple ios with offline-first sqlite storage and smooth dark/light mode ui.
users should sign in securely using biometrics (face id / android fingerprint), store tokens in keychain and keystore, and include in-app account deletion.
send contextual push notifications via fcm and apns with deep linking to detail screens.
prepare ac1 to ac8 device qa checks, privacy labels for apple app store and google play data safety, internal testing and testflight release tracks, and a clear release runbook.`;

export const MOBILE_APP_SUGGESTED_INTEGRATIONS: MobileSuggestedIntegration[] = [
  {
    id: 'ma-sqlite',
    name: 'Offline SQLite & Secure Storage',
    category: 'Storage & Security',
    priority: 'Essential',
    description: 'Local SQLite cache + Keychain/Keystore encrypted auth tokens.',
    functionality: 'Offline reads, draft queue, hardware-backed credentials.',
    explanation: 'Keeps the app fast on flaky mobile connections and protects user tokens.',
    setupHint: 'Use expo-sqlite + expo-secure-store (or Room/SwiftData).',
    targetModules: ['app.local_store'],
    keywords: ['offline', 'sqlite', 'cache', 'sync', 'keychain', 'keystore', 'secure'],
  },
  {
    id: 'ma-push',
    name: 'Push Notifications (FCM + APNs)',
    category: 'Engagement',
    priority: 'Recommended',
    description: 'Cross-platform push alerts for Android (FCM) and iOS (APNs).',
    functionality: 'Contextual opt-in, token sync, deep-linked tap actions.',
    explanation: 'Reaches users across both Google Play and Apple devices reliably.',
    setupHint: 'Provide google-services.json and APNs .p8 key in CI secrets.',
    targetModules: ['app.native_bridge', 'app.navigation'],
    keywords: ['push', 'notif', 'fcm', 'apns', 'alert', 'remind'],
  },
  {
    id: 'ma-biometrics',
    name: 'Biometrics (Face ID / BiometricPrompt)',
    category: 'Auth & Security',
    priority: 'Recommended',
    description: 'Hardware unlock via Apple Face ID / Touch ID and Android biometrics.',
    functionality: 'Fast secure unlock with automatic passcode fallback.',
    explanation: 'Delivers native trust and reduces login friction on iOS & Android.',
    setupHint: 'Add NSFaceIDUsageDescription in Info.plist.',
    targetModules: ['app.native_bridge'],
    keywords: ['biometric', 'face id', 'touch id', 'fingerprint', 'login', 'auth'],
  },
  {
    id: 'ma-fastlane',
    name: 'CI Signing & Store Submit (EAS / Fastlane)',
    category: 'Release Automation',
    priority: 'Essential',
    description: 'Automated AAB/IPA signing and Internal/TestFlight uploads.',
    functionality: 'Reproducible release pipelines without manual cert wrangling.',
    explanation: 'Prevents signing failures when shipping to both stores.',
    setupHint: 'Store API keys strictly in CI secrets.',
    targetModules: ['app.release_qa'],
    keywords: ['store', 'play', 'testflight', 'release', 'build', 'sign', 'aab', 'ipa'],
  },
  {
    id: 'ma-e2e',
    name: 'Automated Device UI Tests (Maestro)',
    category: 'QA & Testing',
    priority: 'Essential',
    description: 'Cross-platform E2E flows across Android emulators & iOS simulators.',
    functionality: 'Automates AC1–AC8 checks before cutting a release candidate.',
    explanation: 'Catches layout clipping and offline regressions before review.',
    setupHint: 'Run maestro test .maestro/smoke_flows/.',
    targetModules: ['app.release_qa'],
    keywords: ['test', 'qa', 'ac1', 'ac8', 'simulator', 'emulator', 'verify'],
  },
  {
    id: 'ma-deeplinks',
    name: 'Universal Links & Android App Links',
    category: 'Navigation',
    priority: 'Recommended',
    description: 'Verified HTTPS deep links routing straight into app screens.',
    functionality: 'Handles invites, push taps, and web-to-app handoffs.',
    explanation: 'Eliminates dead-end browser redirects on both OSes.',
    setupHint: 'Publish apple-app-site-association & assetlinks.json.',
    targetModules: ['app.navigation'],
    keywords: ['deep link', 'link', 'invite', 'share', 'route'],
  },
  {
    id: 'ma-iap',
    name: 'In-App Purchases (Play Billing + StoreKit 2)',
    category: 'Monetization',
    priority: 'Optional',
    description: 'Store-compliant native subscriptions and digital unlocks.',
    functionality: 'Server receipt validation + mandatory Restore Purchases.',
    explanation: 'Required if selling digital features inside Android & Apple apps.',
    setupHint: 'Enable only after pricing tier and review disclosures are ready.',
    targetModules: ['app.native_bridge'],
    keywords: ['pay', 'billing', 'subscri', 'purchase', 'premium', 'iap'],
  },
];
