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
  source?: 'local' | 'gemini';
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
  envKeys?: string[];
  storeDisclosure?: {
    dataSafety: string;
    privacyLabel: string;
  };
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
  approvedBy?: string;
  approvedAt?: string;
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
  envKeys?: string[];
  storeDisclosure?: {
    dataSafety: string;
    privacyLabel: string;
  };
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

export function getMobileBundleSlug(config: MobileAppConfig): string {
  return config.bundleId.replace(/[^a-z0-9-]+/gi, '-').toLowerCase() || 'mobile-app';
}

export function getMobileBundleFileName(config: MobileAppConfig): string {
  return `${getMobileBundleSlug(config)}-mobile-app-bundle.zip`;
}

export function buildDynamicMobileProfile(config: MobileAppConfig) {
  const isAndroidOnly = config.platformTarget === 'Android (Kotlin / Compose)';
  const isIosOnly = config.platformTarget === 'Apple iOS (Swift / SwiftUI)';
  const platforms = isAndroidOnly
    ? `Android API ${config.minAndroidApi}+ (Google Play AAB, Material 3, ${config.techStack})`
    : isIosOnly
    ? `Apple iOS ${config.minIosVersion}+ (App Store IPA, HIG / SwiftUI, ${config.techStack})`
    : `Android API ${config.minAndroidApi}+ (Google Play AAB, Material 3) & Apple iOS ${config.minIosVersion}+ (App Store IPA, HIG)`;

  const storage = isAndroidOnly
    ? 'Offline SQLite / Room local cache + Android Keystore for session tokens'
    : isIosOnly
    ? 'Offline SQLite / SwiftData local cache + Apple Keychain / Secure Enclave for session tokens'
    : 'Offline SQLite/Room/SwiftData local cache + Android Keystore / Apple Keychain for session tokens';

  const notifications = isAndroidOnly
    ? 'Firebase Cloud Messaging (FCM) with contextual notification channels'
    : isIosOnly
    ? 'Apple Push Notification service (APNs) with provisional/contextual opt-in'
    : 'Firebase Cloud Messaging (FCM) for Android + Apple Push Notification service (APNs) for iOS';

  const signing = isAndroidOnly
    ? 'Play App Signing (upload keystore kept outside repo in CI secrets)'
    : isIosOnly
    ? 'Apple Distribution Cert, Provisioning Profile & APNs .p8 key in CI secrets'
    : 'Play App Signing (upload keystore outside repo) + Apple Distribution Cert & Provisioning Profile';

  const storeAssets = isAndroidOnly
    ? 'Adaptive Android icon, feature graphic, phone/tablet screenshots, Privacy Policy & Deletion URL'
    : isIosOnly
    ? 'iOS 1024×1024 icon, 6.7"/6.5" App Store screenshots, PrivacyInfo.xcprivacy, Privacy Policy URL'
    : 'Adaptive Android icon, iOS 1024×1024 icon, 6.7"/6.5" iOS + Android screenshots, Privacy Policy & PrivacyInfo.xcprivacy';

  return {
    architecture: isAndroidOnly
      ? `Android Native/Cross-Platform App Pipeline (${config.techStack}) with Agentic Input Skills`
      : isIosOnly
      ? `Apple iOS App Pipeline (${config.techStack}) with Agentic Input Skills`
      : `Single Cross-Platform Mobile App Pipeline (Android + Apple iOS · ${config.techStack}) with Agentic Input Skills`,
    identity:
      'Built for smooth 60fps mobile interactions, predictable offline behavior, accessible touch targets (44–48pt), and frictionless store approval.',
    jobDescription:
      'Turn one natural-language app idea into a verified, store-compliant mobile application specification, stack-aware config bundle, Privacy Manifest, device QA matrix, and reproducible release runbook.',
    platforms,
    permissions:
      'Least-privilege runtime prompts only (Notifications, Camera, Biometrics, Location) with graceful denied-state fallback',
    storage,
    notifications,
    accessibility:
      'VoiceOver (iOS), TalkBack (Android), Dynamic Type / font scaling (1.5x), high-contrast ratios, 44pt+ tap targets',
    signing,
    storeAssets,
    output: `dist/${getMobileBundleFileName(config)} (manifest, APP_SPEC.md, stack config, compliance JSON, Privacy Manifest, QA report, runbook)`,
    successMeasure:
      'Zero store-rejection blockers, cold-start under 2.0s, offline read/queue verified, AC1–AC8 passed across target devices.',
    never:
      'Hardcode signing secrets/API keys, request unneeded permissions, ignore safe areas/notches, omit in-app account deletion when accounts exist, or submit to production without Gate #6 approval.',
    firstAssignment:
      'Run agentic skills on the raw app brief, lock platform bundle metadata, enable required SDK integrations, verify AC1–AC8 device checks, pause at Gate #6 human approval, and export the store-ready ZIP bundle.',
  };
}

export const MOBILE_APP_CORE_OBJECTIVES = [
  'Unified Android (Google Play) and Apple (iOS App Store) delivery from one clean product brief.',
  'Agentic input analysis (local heuristics or Gemini AI) decomposing screens, store policies, and native platform gaps.',
  'Offline-first local persistence with encrypted tokens in Android Keystore and Apple Keychain plus optional real-time sync.',
  'Accessible, safe-area-aware UI honoring Material 3 (Android) and Human Interface Guidelines (Apple).',
  'Automated AC1–AC8 device testing across small phones, large screens, dark mode, localization, and flaky networks.',
  'Store-ready output package including stack-matched config, PrivacyInfo.xcprivacy, compliance JSON, security scan, QA report, and release runbook.',
];

export const MOBILE_BUILD_LOOP_STEPS = [
  { step: 1, key: 'discover', label: 'Discover', desc: 'Parse user brief, screens, target OS versions, and store goals.', moduleIds: ['app.design_system'] },
  { step: 2, key: 'ux', label: 'Design UX', desc: 'Map navigation, safe areas, widgets, i18n/RTL, Material 3 & Apple HIG.', moduleIds: ['app.design_system', 'app.navigation'] },
  { step: 3, key: 'architect', label: 'Architect', desc: 'Define modules, offline SQLite/sync schema, API client, and deep links.', moduleIds: ['app.local_store', 'app.api_sync'] },
  { step: 4, key: 'build', label: 'Build UI', desc: 'Implement shared screens, dark/light themes, error boundaries, and states.', moduleIds: ['app.design_system', 'app.navigation'] },
  { step: 5, key: 'native', label: 'Wire Native', desc: 'Bind passkeys, biometrics, attestation, push, IAP, widgets, and edge AI.', moduleIds: ['app.native_bridge', 'app.local_store'] },
  { step: 6, key: 'test', label: 'Test Devices', desc: 'Run AC1–AC8 Maestro E2E, Device Cloud matrix, and offline edge-case checks.', moduleIds: ['app.release_qa', 'app.api_sync'] },
  { step: 7, key: 'audit', label: 'Audit Stores', desc: 'Validate PrivacyInfo.xcprivacy, Data Safety, binary security scan, and signing.', moduleIds: ['app.release_qa'] },
  { step: 8, key: 'ship', label: 'Ship Build', desc: 'Package AAB/IPA config, OTA flags, store checklist, and TestFlight/Internal bundle.', moduleIds: ['app.release_qa'] },
] as const;

export const MOBILE_APP_PROFILE = buildDynamicMobileProfile(DEFAULT_MOBILE_APP_CONFIG);

export const MOBILE_APP_MODULES: MobileAppModule[] = [
  {
    id: 'mod-design',
    moduleId: 'app.design_system',
    name: 'UI & Design System',
    role: 'Material 3 + Apple HIG',
    accent: 'blue',
    description: 'Shared color tokens, typography scale, dark/light themes, safe-area insets, widgets, localization (i18n/RTL), and 44–48pt accessible touch targets.',
    platformScope: 'Android & Apple iOS',
    tools: 'Design tokens, dynamic font scaling, WidgetKit/Glance, i18n/RTL',
    storageAccess: 'Reads theme & locale preferences from local store',
    inputs: 'Screen map, locale files & accessibility requirements',
    outputs: 'Consistent cross-platform UI components, widgets & states',
    guardrail: 'No clipped text at 1.5x font scale; supports notch, home indicator & RTL.',
    failurePath: 'Gracefully wraps/scrolls overflow containers on small displays.',
  },
  {
    id: 'mod-nav',
    moduleId: 'app.navigation',
    name: 'Navigation & Deep Links',
    role: 'Routing, Tabs & Universal Links',
    accent: 'cyan',
    description: 'Native stack/tab navigation, Android predictive back gesture, iOS swipe-back, and verified Universal/App Links.',
    platformScope: 'Android App Links + Apple Universal Links',
    tools: 'assetlinks.json, apple-app-site-association, route guards',
    storageAccess: 'Tracks last safe route for session resume',
    inputs: 'User taps, push payloads, widget links, deep-link URLs',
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
    description: 'Offline-first local cache with queued mutations, optional real-time cloud sync, backed by encrypted Android Keystore and Apple Keychain for tokens.',
    platformScope: 'SQLite / Room / SwiftData + Secure Enclave',
    tools: 'Parameterized SQLite, Keychain/Keystore, Firestore/PowerSync',
    storageAccess: 'Local encrypted app sandbox only',
    inputs: 'API records, drafts, auth session tokens, passkey credentials',
    outputs: 'Instant offline reads & reliable background sync queue',
    guardrail: 'Never stores secrets or tokens in plain AsyncStorage/SharedPrefs.',
    failurePath: 'Keeps user edits queued safely until connectivity returns.',
  },
  {
    id: 'mod-sync',
    moduleId: 'app.api_sync',
    name: 'API Client & Sync Engine',
    role: 'Networking, Integrity & Sync',
    accent: 'violet',
    description: 'Typed HTTPS API layer with exponential backoff, Play Integrity / App Attest headers, background sync, remote feature flags, and offline conflict handling.',
    platformScope: 'Android & Apple HTTPS (ATS enforced)',
    tools: 'REST/GraphQL client, WorkManager/BGTaskScheduler, Remote Config',
    storageAccess: 'Reads queued mutations & auth token metadata',
    inputs: 'Server endpoints, attestation tokens & user actions',
    outputs: 'Consistent local/remote state & clear offline banner',
    guardrail: 'Enforces TLS 1.2+ and iOS App Transport Security (no HTTP cleartext).',
    failurePath: 'Retries transient 429/5xx up to 3x, then surfaces retry button.',
  },
  {
    id: 'mod-native',
    moduleId: 'app.native_bridge',
    name: 'Native Permissions & Capabilities',
    role: 'Auth, Push, IAP & Edge AI',
    accent: 'amber',
    description: 'Just-in-time permissions, Sign in with Apple & Passkeys, Face ID / BiometricPrompt, FCM/APNs push, RevenueCat billing, and on-device ML Kit / Core ML.',
    platformScope: 'Google Play Services + Apple Core Frameworks',
    tools: 'FCM, APNs, Passkeys, RevenueCat, ML Kit, Core ML',
    storageAccess: 'Stores only opt-in flags & non-sensitive push token',
    inputs: 'Permission intents, auth challenges & OS callbacks',
    outputs: 'Authorized native capabilities or clean fallback UI',
    guardrail: 'Never prompts permissions blindly on first app launch.',
    failurePath: 'Guides user to OS Settings if permanently denied without looping.',
  },
  {
    id: 'mod-qa',
    moduleId: 'app.release_qa',
    name: 'Store Compliance, Security & QA',
    role: 'Privacy, E2E & Release Ops',
    accent: 'rose',
    description: 'Audits PrivacyInfo.xcprivacy, Play Data Safety, account deletion, OTA rollouts, Device Cloud tests, binary security scans, and AC1–AC8 release gates.',
    platformScope: 'Google Play Console + App Store Connect',
    tools: 'Fastlane, EAS, Maestro, Test Lab, MobSF/OSV-Scanner, Snapshot',
    storageAccess: 'Writes audit report, privacy manifest & release log artifacts',
    inputs: 'Built AAB/IPA artifacts, security scan & AC1–AC8 verdicts',
    outputs: 'store_compliance.json, PrivacyInfo.xcprivacy & signed release bundle',
    guardrail: 'Blocks production store submit until Gate #6 human approval.',
    failurePath: 'Flags exact store-policy or security blocker with remediation steps.',
  },
];

export const MOBILE_APP_INTEGRATIONS: MobileAppIntegration[] = [
  // Core 8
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
    envKeys: [],
    storeDisclosure: {
      dataSafety: 'Data stored locally on device (encrypted hardware keystore for auth tokens).',
      privacyLabel: 'Data Not Collected (local-only cache unless synced).',
    },
  },
  {
    id: 'ma-push',
    name: 'Push Notifications (FCM + APNs)',
    category: 'Engagement & Growth',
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
    envKeys: ['FCM_SERVICE_ACCOUNT_JSON_PATH', 'APNS_KEY_ID', 'APNS_TEAM_ID'],
    storeDisclosure: {
      dataSafety: 'Device or other IDs (push token for app functionality).',
      privacyLabel: 'Identifiers -> Device ID (App Functionality).',
    },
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
    envKeys: [],
    storeDisclosure: {
      dataSafety: 'Biometric verification stays strictly on device (never uploaded).',
      privacyLabel: 'Not Collected (local OS evaluation only).',
    },
  },
  {
    id: 'ma-deeplinks',
    name: 'Universal Links & Android App Links',
    category: 'Navigation & UX',
    description: 'Verified HTTPS links that launch straight into the right screen on iOS and Android.',
    purpose: 'Connects email invites, web pages, and push notifications seamlessly to app views.',
    recommendedUse: 'Host .well-known verification files on your production HTTPS domain.',
    targetModules: ['app.navigation'],
    technicalRequirements: 'apple-app-site-association + .well-known/assetlinks.json.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Recommended',
    securityNotes: 'Sanitize URL query parameters before navigating or triggering actions.',
    configuration: 'associatedDomains: ["applinks:app.example.com"]',
    availability: 'Needs Setup',
    enabled: false,
    envKeys: ['APP_LINK_DOMAIN', 'APPLE_TEAM_ID', 'ANDROID_SHA256_CERT'],
    storeDisclosure: {
      dataSafety: 'No additional personal data collected.',
      privacyLabel: 'Not Collected.',
    },
  },
  {
    id: 'ma-fastlane',
    name: 'CI Signing & Store Submit (EAS / Fastlane)',
    category: 'QA & Release',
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
    envKeys: ['EXPO_TOKEN', 'GOOGLE_PLAY_JSON_KEY_PATH', 'ASC_API_KEY_ID'],
    storeDisclosure: {
      dataSafety: 'Build-time CI tooling only (no end-user data collection).',
      privacyLabel: 'Not Applicable (CI only).',
    },
  },
  {
    id: 'ma-e2e',
    name: 'Automated Device UI Tests (Maestro)',
    category: 'QA & Release',
    description: 'Declarative mobile E2E flows testing real screens across Android emulators and iOS simulators.',
    purpose: 'Proves AC1–AC8 assertions (login, offline queue, dark mode, safe areas) before release.',
    recommendedUse: 'Run smoke tests before every TestFlight and Play Internal Testing upload (failing builds on error).',
    targetModules: ['app.release_qa', 'app.design_system'],
    technicalRequirements: 'Maestro CLI + Android emulator / iOS simulator runtime.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Essential',
    securityNotes: 'Use isolated test accounts and mock billing/push endpoints in CI.',
    configuration: 'maestro test .maestro/smoke_flow.yaml',
    availability: 'Available',
    enabled: true,
    envKeys: ['MAESTRO_TEST_EMAIL', 'MAESTRO_TEST_PASSWORD'],
    storeDisclosure: {
      dataSafety: 'CI test automation only.',
      privacyLabel: 'Not Applicable (CI only).',
    },
  },
  {
    id: 'ma-iap',
    name: 'In-App Purchases (Play Billing + StoreKit 2)',
    category: 'Engagement & Growth',
    description: 'Native subscription and digital purchase flows required by Google Play and Apple App Store rules.',
    purpose: 'Monetizes digital features while complying with both stores’ billing mandates.',
    recommendedUse: 'Verify receipts server-side and include mandatory Restore Purchases button.',
    targetModules: ['app.native_bridge', 'app.api_sync'],
    technicalRequirements: 'Google Play Billing Library 7+ & Apple StoreKit 2 config.',
    compatibility: 'Unverified',
    pricing: 'Freemium',
    priority: 'Optional',
    securityNotes: 'Always validate transaction signatures server-side; never trust client flags.',
    configuration: 'Enable when direct billing is preferred over RevenueCat.',
    availability: 'Optional',
    enabled: false,
    envKeys: ['PLAY_BILLING_PUBKEY', 'APPLE_SHARED_SECRET_OR_JWS_KEY'],
    storeDisclosure: {
      dataSafety: 'Financial info -> Purchase history (App Functionality).',
      privacyLabel: 'Purchases -> Purchase History (App Functionality).',
    },
  },
  {
    id: 'ma-crash',
    name: 'Crash & Performance Telemetry',
    category: 'QA & Release',
    description: 'Tracks cold-start time, ANRs, Swift/Kotlin crashes, and JS stack traces with privacy scrubbing.',
    purpose: 'Helps ship stable 99.5%+ crash-free releases across diverse Android and iPhone devices.',
    recommendedUse: 'Scrub PII/tokens before upload and disclose diagnostics in Play Data Safety.',
    targetModules: ['app.release_qa', 'app.api_sync'],
    technicalRequirements: 'DSN key in build/server env; upload dSYMs and ProGuard mapping files.',
    compatibility: 'Verified',
    pricing: 'Freemium',
    priority: 'Recommended',
    securityNotes: 'Must be disclosed accurately in Apple Privacy Nutrition Labels.',
    configuration: 'environment: staging | production; piiScrub: true',
    availability: 'Optional',
    enabled: false,
    envKeys: ['SENTRY_DSN', 'SENTRY_AUTH_TOKEN'],
    storeDisclosure: {
      dataSafety: 'App info & performance -> Crash logs, Diagnostics.',
      privacyLabel: 'Diagnostics -> Crash Data & Performance Data.',
    },
  },

  // 13 New Suggested Integrations
  {
    id: 'ma-passkeys',
    name: 'Sign in with Apple + Passkeys / OAuth 2.0',
    category: 'Auth & Security',
    description: 'Passwordless WebAuthn passkeys plus mandatory Sign in with Apple parity whenever third-party social logins are offered.',
    purpose: 'Satisfies Apple Guideline 4.8 and eliminates phishing-prone password flows on iOS and Android.',
    recommendedUse: 'Enable for any app with user accounts, especially if Google/GitHub sign-in is provided.',
    targetModules: ['app.native_bridge', 'app.local_store'],
    technicalRequirements: 'Apple ASAuthorizationController + Android Credential Manager + RP domain.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Essential',
    securityNotes: 'Verify WebAuthn challenges and Apple identity JWTs exclusively on the backend.',
    configuration: 'usesAppleSignIn: true; passkeyRpId: "<domain>"',
    availability: 'Needs Setup',
    enabled: false,
    envKeys: ['AUTH_RP_ID', 'APPLE_SERVICE_ID', 'OAUTH_CLIENT_ID'],
    storeDisclosure: {
      dataSafety: 'Personal info -> Email address / User IDs (Account Management).',
      privacyLabel: 'Contact Info -> Email Address & Identifiers -> User ID.',
    },
  },
  {
    id: 'ma-attest',
    name: 'Play Integrity API + Apple App Attest',
    category: 'Auth & Security',
    description: 'Hardware-backed attestation proving backend requests originate from an unmodified, genuine app install.',
    purpose: 'Stops emulators, tampered APKs/IPAs, and automated bots from abusing APIs or quotas.',
    recommendedUse: 'Attach attestation nonces to login, checkout, AI proxy, and sensitive write routes.',
    targetModules: ['app.api_sync', 'app.native_bridge'],
    technicalRequirements: 'Google Cloud Play Integrity enabled + Apple App Attest capability.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Recommended',
    securityNotes: 'Verify attestation verdicts server-side; fall back safely in debug simulators.',
    configuration: 'attestation: { failClosedInProd: true, bypassInDev: true }',
    availability: 'Needs Setup',
    enabled: false,
    envKeys: ['PLAY_INTEGRITY_PROJECT_NUMBER', 'APPLE_APP_ATTEST_KEY_ID'],
    storeDisclosure: {
      dataSafety: 'App info & performance -> Fraud prevention / Security.',
      privacyLabel: 'Diagnostics / Device ID (Fraud Prevention & Security).',
    },
  },
  {
    id: 'ma-privacy-manifest',
    name: 'Apple Privacy Manifest (PrivacyInfo.xcprivacy) & CMP',
    category: 'Auth & Security',
    description: 'Generates Apple-required PrivacyInfo.xcprivacy declarations for Required Reason APIs alongside GDPR/CCPA/ATT consent flows.',
    purpose: 'Prevents instant App Store Connect rejection on upload and keeps Data Safety aligned with code.',
    recommendedUse: 'Always enable before submitting any iOS build using UserDefaults, file timestamps, or disk space APIs.',
    targetModules: ['app.release_qa'],
    technicalRequirements: 'Bundle PrivacyInfo.xcprivacy in iOS target; configure CMP/ATT if tracking.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Essential',
    securityNotes: 'Keep tracking=false unless explicit ATT consent is granted by the user.',
    configuration: 'tracking: false; autoGeneratePrivacyManifest: true',
    availability: 'Available',
    enabled: true,
    envKeys: [],
    storeDisclosure: {
      dataSafety: 'Aligns declared Data Safety responses with actual SDK manifest.',
      privacyLabel: 'Exports NSPrivacyAccessedAPITypes & NSPrivacyCollectedDataTypes.',
    },
  },
  {
    id: 'ma-realtime-sync',
    name: 'Real-Time Backend & Offline Sync',
    category: 'Sync & Backend',
    description: 'Live cloud sync adapter (Firebase Firestore / Auth or Supabase + PowerSync) layered over local SQLite.',
    purpose: 'Delivers instant cross-device state, optimistic updates, and conflict resolution after offline edits.',
    recommendedUse: 'Pair with Offline SQLite for multi-device user accounts, notes, tasks, or team apps.',
    targetModules: ['app.local_store', 'app.api_sync'],
    technicalRequirements: 'Backend project config + strict server-side row/document security rules.',
    compatibility: 'Verified',
    pricing: 'Freemium',
    priority: 'Recommended',
    securityNotes: 'Enforce authenticated server rules (RBAC/ownership) — never allow open read/write.',
    configuration: 'syncProvider: "firestore" | "powersync"; conflictPolicy: "last-write-wins"',
    availability: 'Needs Setup',
    enabled: false,
    envKeys: ['SYNC_BACKEND_URL', 'FIREBASE_PROJECT_ID'],
    storeDisclosure: {
      dataSafety: 'App activity & user-generated content synced encrypted in transit.',
      privacyLabel: 'User Content / App Data linked to User ID (App Functionality).',
    },
  },
  {
    id: 'ma-ota-flags',
    name: 'OTA Updates & Remote Feature Flags',
    category: 'Sync & Backend',
    description: 'Instant JS/Dart hotfix delivery (EAS Update / Shorebird) paired with remote feature flags and kill-switches.',
    purpose: 'Fix urgent bugs or toggle risky features in minutes without waiting days for store review.',
    recommendedUse: 'Always scope OTA channels to matching native runtime versions to prevent crashes.',
    targetModules: ['app.release_qa', 'app.api_sync'],
    technicalRequirements: 'EAS Update / Shorebird CLI + Remote Config / PostHog feature flags.',
    compatibility: 'Verified',
    pricing: 'Freemium',
    priority: 'Recommended',
    securityNotes: 'Enable code signing on OTA bundles; obey Play/Apple rules against changing core purpose.',
    configuration: 'otaChannel: "production"; codeSigned: true; rollbackOnCrash: true',
    availability: 'Needs Setup',
    enabled: false,
    envKeys: ['OTA_UPDATE_CHANNEL', 'REMOTE_CONFIG_API_KEY'],
    storeDisclosure: {
      dataSafety: 'No personal data required for anonymous flag evaluation.',
      privacyLabel: 'Not Linked to You (App Functionality).',
    },
  },
  {
    id: 'ma-bg-sync',
    name: 'Background Sync Scheduler (WorkManager / BGTaskScheduler)',
    category: 'Sync & Backend',
    description: 'OS-friendly periodic and connectivity-triggered background worker for flushing queued mutations and refreshing caches.',
    purpose: 'Ensures offline edits finish uploading reliably even when the user closes the app.',
    recommendedUse: 'Constrain to unmetered/battery-safe conditions and avoid aggressive wake-ups.',
    targetModules: ['app.api_sync', 'app.local_store'],
    technicalRequirements: 'Android WorkManager + iOS BGTaskScheduler permitted identifiers in Info.plist.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Recommended',
    securityNotes: 'Respect logout events by canceling pending background tasks immediately.',
    configuration: 'minIntervalMinutes: 15; requiresNetwork: true',
    availability: 'Available',
    enabled: false,
    envKeys: [],
    storeDisclosure: {
      dataSafety: 'Defers app data sync encrypted over TLS 1.2+.',
      privacyLabel: 'Uses App Functionality scope only.',
    },
  },
  {
    id: 'ma-revenuecat',
    name: 'RevenueCat (Unified Subscriptions)',
    category: 'Engagement & Growth',
    description: 'Cross-platform subscription SDK unifying Google Play Billing 7+ and Apple StoreKit 2, webhooks, entitlements, and Restore Purchases.',
    purpose: 'Replaces brittle DIY receipt parsing with one verified API across Android and Apple.',
    recommendedUse: 'Preferred monetization layer for freemium, trial, or cross-platform subscription apps.',
    targetModules: ['app.native_bridge', 'app.api_sync'],
    technicalRequirements: 'RevenueCat public SDK keys per platform + server webhook signing secret.',
    compatibility: 'Verified',
    pricing: 'Freemium',
    priority: 'Optional',
    securityNotes: 'Validate entitlement webhooks server-side via bearer/signature verification.',
    configuration: 'restorePurchasesButton: true; webhookVerified: true',
    availability: 'Optional',
    enabled: false,
    envKeys: ['REVENUECAT_ANDROID_KEY', 'REVENUECAT_IOS_KEY', 'REVENUECAT_WEBHOOK_SECRET'],
    storeDisclosure: {
      dataSafety: 'Financial info -> Purchase history & Identifiers -> User ID.',
      privacyLabel: 'Purchases -> Purchase History (App Functionality).',
    },
  },
  {
    id: 'ma-analytics',
    name: 'Product Analytics & Session Replay',
    category: 'Engagement & Growth',
    description: 'Privacy-first event funnels, retention cohorts, and masked session replay (PostHog / Firebase Analytics).',
    purpose: 'Measures onboarding drop-off, feature adoption, and UX friction across iOS and Android.',
    recommendedUse: 'Mask all text inputs/PII in replays and disclose analytics clearly in store privacy forms.',
    targetModules: ['app.release_qa', 'app.design_system'],
    technicalRequirements: 'Project API key + host URL; opt-in toggle in app Settings.',
    compatibility: 'Verified',
    pricing: 'Freemium',
    priority: 'Recommended',
    securityNotes: 'Disable session replay on auth, payment, and sensitive screens by default.',
    configuration: 'maskAllInputs: true; respectDoNotTrack: true',
    availability: 'Optional',
    enabled: false,
    envKeys: ['ANALYTICS_PROJECT_KEY', 'ANALYTICS_HOST_URL'],
    storeDisclosure: {
      dataSafety: 'App activity -> App interactions (Analytics).',
      privacyLabel: 'Usage Data -> Product Interaction (Analytics).',
    },
  },
  {
    id: 'ma-widgets',
    name: 'Home-Screen Widgets & Live Activities',
    category: 'Native & AI',
    description: 'Native iOS WidgetKit / Dynamic Island Live Activities paired with Android Jetpack Glance home-screen widgets.',
    purpose: 'Surfaces real-time status, tasks, or quick actions directly on lock & home screens.',
    recommendedUse: 'Share read-only snapshot state via App Group (iOS) / Shared App Data (Android).',
    targetModules: ['app.design_system', 'app.navigation'],
    technicalRequirements: 'iOS App Group entitlement + Widget Extension; Android Glance receiver.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Optional',
    securityNotes: 'Never render tokens or private sensitive details on the locked screen.',
    configuration: 'ios.appGroup: "group.<bundleId>"; liveActivities: true',
    availability: 'Needs Setup',
    enabled: false,
    envKeys: ['IOS_APP_GROUP_ID'],
    storeDisclosure: {
      dataSafety: 'Displays user-opted status locally on device home/lock screen.',
      privacyLabel: 'Not Collected (local display).',
    },
  },
  {
    id: 'ma-i18n',
    name: 'Localization (i18n) & RTL Pipeline',
    category: 'Navigation & UX',
    description: 'Structured translation bundles (i18next / Flutter ARB / Lokalise / Crowdin) with pluralization and RTL layout validation.',
    purpose: 'Prepares your app and Play/App Store listings cleanly for global markets and Arabic/Hebrew RTL layouts.',
    recommendedUse: 'Externalize all UI strings early and verify 30% text expansion without clipping.',
    targetModules: ['app.design_system', 'app.release_qa'],
    technicalRequirements: 'Translation JSON/ARB resources + fallback locale ("en").',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Recommended',
    securityNotes: 'Sanitize interpolated variables; treat remote translation strings as untrusted text.',
    configuration: 'defaultLocale: "en"; supportedLocales: ["en","es","fr","de","ar"]',
    availability: 'Available',
    enabled: false,
    envKeys: ['LOCALIZATION_API_TOKEN'],
    storeDisclosure: {
      dataSafety: 'Uses device locale setting locally.',
      privacyLabel: 'Not Collected.',
    },
  },
  {
    id: 'ma-edge-ai',
    name: 'On-Device Edge AI + Server Gemini Proxy',
    category: 'Native & AI',
    description: 'Zero-latency on-device inference (ML Kit / Core ML) paired with a secure server-side Gemini API proxy route.',
    purpose: 'Runs offline OCR, barcode/QR scan, and smart summarization locally while offloading heavy reasoning to the server.',
    recommendedUse: 'Never put Gemini API keys inside the mobile binary — route cloud prompts through your backend `/api/*`.',
    targetModules: ['app.native_bridge', 'app.api_sync'],
    technicalRequirements: 'ML Kit / Core ML models + backend HTTPS proxy with auth & rate limits.',
    compatibility: 'Verified',
    pricing: 'Freemium',
    priority: 'Recommended',
    securityNotes: 'All cloud LLM keys remain strictly server-side; disclose AI data usage in privacy labels.',
    configuration: 'edgeModels: ["ocr", "barcode"]; cloudProxy: "/api/ai/proxy"',
    availability: 'Needs Setup',
    enabled: false,
    envKeys: ['AI_PROXY_BASE_URL'],
    storeDisclosure: {
      dataSafety: 'Disclose if user prompts are sent to cloud AI service (encrypted in transit).',
      privacyLabel: 'User Content (if sent to server AI proxy for App Functionality).',
    },
  },
  {
    id: 'ma-device-cloud',
    name: 'Device Cloud & Automated Store Screenshots',
    category: 'QA & Release',
    description: 'Real-device farm testing (Firebase Test Lab / BrowserStack) plus automated 6.7"/6.5" iOS and Android screenshots via Fastlane Snapshot/Screengrab.',
    purpose: 'Catches real hardware crashes (low RAM, notches, foldables) and keeps Play/App Store screenshots up to date.',
    recommendedUse: 'Trigger on release branches prior to Gate #6 human review.',
    targetModules: ['app.release_qa'],
    technicalRequirements: 'Device cloud CI secret + Fastlane Snapshot/Screengrab lanes.',
    compatibility: 'Verified',
    pricing: 'Freemium',
    priority: 'Recommended',
    securityNotes: 'Use seeded demo data only during automated screenshot capture.',
    configuration: 'devices: ["iPhone 16 Pro Max","iPhone SE","Pixel 8","Galaxy A54"]',
    availability: 'Needs Setup',
    enabled: false,
    envKeys: ['DEVICE_CLOUD_TOKEN', 'FIREBASE_TEST_LAB_BUCKET'],
    storeDisclosure: {
      dataSafety: 'CI test automation only.',
      privacyLabel: 'Not Applicable (CI only).',
    },
  },
  {
    id: 'ma-sec-scan',
    name: 'Binary & Supply-Chain Security Scan',
    category: 'QA & Release',
    description: 'Automated OSV-Scanner dependency checks plus MobSF static analysis on compiled AAB/IPA artifacts before Gate #6.',
    purpose: 'Detects leaked secrets, weak TLS settings, exported Android components, and vulnerable native SDKs pre-release.',
    recommendedUse: 'Gate production releases on zero High/Critical findings.',
    targetModules: ['app.release_qa'],
    technicalRequirements: 'OSV-Scanner CLI / GitHub Action + optional MobSF container.',
    compatibility: 'Verified',
    pricing: 'Free',
    priority: 'Essential',
    securityNotes: 'Run scans in ephemeral CI runners; store reports privately without exposing keys.',
    configuration: 'failOnSeverity: "HIGH"; checkSecrets: true; checkTls: true',
    availability: 'Available',
    enabled: true,
    envKeys: ['MOBSF_API_KEY'],
    storeDisclosure: {
      dataSafety: 'Build-time security gate only.',
      privacyLabel: 'Not Applicable (CI only).',
    },
  },
];

/**
 * Merges cached integrations from localStorage with the latest catalog
 * so existing users automatically see all newly added integrations while
 * keeping their enabled/disabled choices and any custom entries.
 */
export function mergeMobileIntegrations(
  saved?: MobileAppIntegration[] | null
): MobileAppIntegration[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return MOBILE_APP_INTEGRATIONS;
  }
  const savedById = new Map(saved.map((item) => [item.id, item]));
  const merged = MOBILE_APP_INTEGRATIONS.map((def) => {
    const prev = savedById.get(def.id);
    if (!prev) return def;
    return {
      ...def,
      enabled: prev.enabled,
      configuration: prev.configuration || def.configuration,
    };
  });
  // Preserve any user-created custom integrations
  const knownIds = new Set(MOBILE_APP_INTEGRATIONS.map((d) => d.id));
  for (const item of saved) {
    if (!knownIds.has(item.id)) {
      merged.push(item);
    }
  }
  return merged;
}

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
    summary: 'Map core screens, Material 3 / Apple HIG navigation, dark mode, safe areas, i18n/RTL, and least-privilege permissions.',
    inputsRequired: 'Accepted brief & enabled native capabilities (Stage 1)',
    expectedOutput: 'Screen map & permission rationale strings',
    status: 'Completed',
  },
  {
    stage: 3,
    title: 'Offline Data & API Architecture',
    phase: 'Architecture',
    summary: 'Define SQLite offline cache, Keystore/Keychain auth storage, attestation, real-time/background sync, and Universal/App Links.',
    inputsRequired: 'UX & capability manifest (Stage 2)',
    expectedOutput: 'Stack config, .env.example & sync schema',
    status: 'In Progress',
  },
  {
    stage: 4,
    title: 'Android & iOS Build Generation',
    phase: 'Build',
    summary: 'Compile signed-ready Android App Bundle (.aab) and Apple iOS Archive (.ipa) using configured CI profiles and OTA channels.',
    inputsRequired: 'Architecture & assets (Stage 3)',
    expectedOutput: 'Internal AAB & TestFlight IPA candidates',
    status: 'Pending',
  },
  {
    stage: 5,
    title: 'Device QA, Security & Store Audit',
    phase: 'QA & Compliance',
    summary: 'Verify AC1–AC8 across Device Cloud/emulators, run MobSF/OSV scan, PrivacyInfo.xcprivacy, Data Safety, and account deletion.',
    inputsRequired: 'Candidate builds (Stage 4)',
    expectedOutput: 'store_compliance.json, PrivacyInfo.xcprivacy & QA report',
    status: 'Pending',
  },
  {
    stage: 6,
    title: 'Human Store Release Approval',
    phase: 'Approval Gate',
    summary: 'Mandatory human authorization before submitting builds to Google Play Production or Apple App Store Review.',
    inputsRequired: 'Passed QA, security scan & store compliance report (Stage 5)',
    expectedOutput: 'Signed store submission authorization',
    requiresHumanApproval: true,
    status: 'Awaiting Approval',
  },
  {
    stage: 7,
    title: 'Store-Ready Output Bundle',
    phase: 'Delivery',
    summary: 'Export complete mobile app ZIP bundle with manifest, stack config, Privacy Manifest, security workflow, QA report, and rollback plan.',
    inputsRequired: 'Approved Gate #6 (Stage 6)',
    expectedOutput: '<bundle-id>-mobile-app-bundle.zip',
    status: 'Pending',
  },
];

export const MOBILE_APP_ACS: MobileAppAC[] = [
  {
    id: 'AC1',
    category: 'Responsive & Safe Areas',
    requirement: 'Render cleanly without clipping on small Android phones, notched iPhones, tablets, RTL locales, and landscape mode.',
    testCoverage: 'iPhone SE, iPhone 16 Pro Max, Pixel 8, foldable/tablet aspect, RTL',
    module: 'app.design_system',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Awaiting device screenshot verification',
  },
  {
    id: 'AC2',
    category: 'Offline & Sync',
    requirement: 'Load cached data instantly offline and queue user mutations safely until background sync restores connectivity.',
    testCoverage: 'Airplane mode launch, queued write replay, WorkManager/BGTask flush',
    module: 'app.local_store',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'SQLite cache & mutation queue specified',
  },
  {
    id: 'AC3',
    category: 'Native Permissions',
    requirement: 'Request Camera/Notifications/Biometrics/Location only when needed with clean fallback when denied.',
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
    requirement: 'Store tokens strictly in Apple Keychain / Android Keystore over TLS 1.2+ with zero hardcoded secrets and clean binary scan.',
    testCoverage: 'OSV/MobSF secret scan, HTTP cleartext blocked, logout wipes tokens',
    module: 'app.local_store',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'iOS ATS, secure-store adapter & security scan configured',
  },
  {
    id: 'AC7',
    category: 'Error & Crash Recovery',
    requirement: 'Recover gracefully from API timeouts, HTTP 429/5xx, expired sessions, OTA rollbacks, and unexpected runtime errors.',
    testCoverage: 'Token refresh race, offline error banner, error boundary screen',
    module: 'app.api_sync',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: '3x exponential backoff + retry UI planned',
  },
  {
    id: 'AC8',
    category: 'Store Readiness',
    requirement: 'Pass Apple PrivacyInfo.xcprivacy, Privacy Labels, account deletion rule, Sign in with Apple parity, and Play Data Safety declarations.',
    testCoverage: 'App Store & Play Console pre-flight checklist, signed AAB/IPA',
    module: 'app.release_qa',
    label: 'Proposed',
    verdict: 'Pending',
    evidence: 'Tracked in store_compliance.json & PrivacyInfo.xcprivacy',
  },
];

export const MOBILE_APP_MEMORY_LAYERS: MobileAppMemoryLayer[] = [
  {
    id: 'mm-spec',
    name: 'Product & Platform Spec',
    filePath: 'APP_SPEC.md',
    scope: 'Android & Apple shared truth',
    summary: 'Accepted app brief, target OS versions, screen map, localization targets, and preserved revision history.',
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
    summary: 'Tested screen sizes, OS versions, cold-start timings, accessibility/RTL audits, and AC1–AC8 verdicts.',
    retention: 'Updated per release candidate',
    entries: [
      {
        id: 'md-1',
        title: 'Baseline Test Targets',
        detail: 'iPhone SE, iPhone 16 Pro Max, Pixel 8, mid-tier Android 12 device, light/dark & RTL modes.',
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
    summary: 'Current versionName/buildNumber, TestFlight/Play track, OTA channel, Gate #6 approval status, and pending blockers.',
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
    summary: 'Store submission timestamps, security scan outcomes, reviewer notes, staged rollout %, and instant rollback actions.',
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
  'Ship cohesive Android (Material 3) and Apple iOS (HIG) experiences honoring native back gestures, safe areas, and RTL.',
  'Run Agentic Input Skills on every app brief to catch missing privacy labels, permissions, and offline edge cases early.',
  'Never commit Android keystores, Apple .p8/.p12 certs, API keys, or google-services secrets into source control.',
  'Store auth tokens exclusively in Android Keystore / Apple Keychain and enforce HTTPS/ATS across every API call.',
  'Include PrivacyInfo.xcprivacy, in-app account deletion (if accounts exist), and Sign in with Apple parity for social logins.',
  'Provide offline-first caching, contextual permission prompts, and accessible 44–48pt touch targets with Dynamic Type.',
  'Verify AC1–AC8 across emulators/device cloud and pass binary security scanning before cutting a release candidate.',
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
    shortDesc: 'Pulls Apple App Store & Google Play privacy, PrivacyInfo.xcprivacy, deletion, and billing rules.',
    accent: 'emerald',
  },
  {
    id: 'platform-gap-detector',
    name: 'Android & iOS Gap Detector',
    phase: 'Critique',
    shortDesc: 'Flags missing safe areas, offline fallback, permission rationale, i18n, or dark-mode gaps.',
    accent: 'amber',
  },
  {
    id: 'native-api-mapper',
    name: 'Native API & SDK Mapper',
    phase: 'Wire Native',
    shortDesc: 'Maps features to FCM, APNs, Passkeys, Attestation, RevenueCat, Widgets, Edge AI & Sync.',
    accent: 'violet',
  },
  {
    id: 'device-ac-synthesizer',
    name: 'Device QA & AC Synthesizer',
    phase: 'Test Plan',
    shortDesc: 'Converts app goals into testable AC1–AC8 scenarios for emulators and real device farms.',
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

const NATIVE_API_RULES: Array<{ api: string; module: string; pattern: RegExp }> = [
  { api: 'SQLite / Room / SwiftData (Offline Cache)', module: 'app.local_store', pattern: /offline|cache|sqlite|sync|draft|local|save/i },
  { api: 'Keychain / Android Keystore (Auth Tokens)', module: 'app.local_store', pattern: /login|auth|token|account|sign[\s-]?in|secure|biometric|face\s?id/i },
  { api: 'Sign in with Apple + Passkeys / OAuth 2.0', module: 'app.native_bridge', pattern: /passkey|webauthn|apple sign|social login|oauth|sso/i },
  { api: 'Play Integrity + Apple App Attest', module: 'app.api_sync', pattern: /integrity|attest|tamper|fraud|bot|anti-abuse/i },
  { api: 'FCM (Android) + APNs (iOS) Push', module: 'app.native_bridge', pattern: /push|notif|alert|remind|message/i },
  { api: 'BiometricPrompt + LocalAuthentication', module: 'app.native_bridge', pattern: /biometric|face\s?id|touch\s?id|fingerprint/i },
  { api: 'Universal Links + Android App Links', module: 'app.navigation', pattern: /deep[\s-]?link|link|share|invite|open/i },
  { api: 'RevenueCat / Play Billing + StoreKit 2', module: 'app.native_bridge', pattern: /subscri|pay|billing|purchase|revenuecat|pro\b|premium/i },
  { api: 'Real-Time Sync (Firestore / PowerSync)', module: 'app.local_store', pattern: /realtime|real-time|firestore|supabase|powersync|multi-device|cloud sync/i },
  { api: 'OTA Updates & Remote Flags', module: 'app.release_qa', pattern: /ota|hotfix|feature flag|remote config|shorebird|eas update/i },
  { api: 'WorkManager + BGTaskScheduler', module: 'app.api_sync', pattern: /background|worker|schedule|flush|queue/i },
  { api: 'WidgetKit + Android Glance', module: 'app.design_system', pattern: /widget|live activit|dynamic island|lock screen|home screen/i },
  { api: 'i18n / RTL Localization Pipeline', module: 'app.design_system', pattern: /localiz|translat|i18n|rtl|language|multi-language/i },
  { api: 'On-Device Edge AI (ML Kit / Core ML) + Gemini Proxy', module: 'app.native_bridge', pattern: /edge ai|on-device|ocr|ml kit|core ml|gemini|ai\b|voice|barcode|qr/i },
  { api: 'Analytics & Crash Telemetry', module: 'app.release_qa', pattern: /analytic|telemetry|crash|sentry|posthog|funnel|replay/i },
  { api: 'Maestro E2E + Device Cloud + Fastlane', module: 'app.release_qa', pattern: /test|qa|store|play|app\s?store|testflight|release|ac1|ac8|screenshot/i },
  { api: 'MobSF / OSV-Scanner Security Gate', module: 'app.release_qa', pattern: /security|scan|mobsf|osv|cve|audit|pen/i },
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
      'Google Play Data Safety + Apple Privacy Nutrition Labels + PrivacyInfo.xcprivacy required.',
      'Production store release locked behind Gate #6 human approval.',
    ];
    if (/login|account|sign[\s-]?in|auth/i.test(rawInput)) {
      rules.push('In-app account deletion mandatory (Apple Guideline 5.1.1(v) & Google Play policy).');
    }
    if (/google|github|social|oauth/i.test(rawInput)) {
      rules.push('Sign in with Apple parity required when third-party social login is offered (Guideline 4.8).');
    }
    if (/subscri|pay|billing|purchase|revenuecat/i.test(rawInput)) {
      rules.push('Use Google Play Billing / StoreKit 2 (or RevenueCat) for digital goods + Restore Purchases.');
    }
    if (/camera|photo|location|notif|push/i.test(rawInput)) {
      rules.push('Declare explicit Info.plist usage strings and contextual Android runtime prompts.');
    }
    if (/\bai\b|gemini|llm|prompt/i.test(rawInput)) {
      rules.push('Keep cloud AI keys server-side behind an authenticated proxy; disclose AI processing in privacy forms.');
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
      gaps.push('Missing offline strategy -> Add SQLite cache & Background Sync queue for flaky networks.');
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
    if (!/privacyinfo|manifest|privacy/i.test(rawInput)) {
      gaps.push('Privacy Manifest missing -> Enable PrivacyInfo.xcprivacy generator for Required Reason APIs.');
    }
    if (!/testflight|internal|beta|play|store/i.test(rawInput)) {
      gaps.push('Release track missing -> Default to Google Play Internal Testing & Apple TestFlight.');
    }
    if (!gaps.length) {
      gaps.push('Zero critical Android/iOS gaps detected — brief covers UX, offline, privacy, and store policies.');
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
    mappedNativeApis = (matched.length ? matched : NATIVE_API_RULES.slice(0, 4)).map(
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
      'AC1 [Safe Areas]: No clipping on iPhone SE, Dynamic Island, Pixel 8, tablets, or RTL locales.',
      'AC2 [Offline]: Reads work in airplane mode; queued writes flush via background sync.',
      'AC3 [Permissions]: Contextual prompt only; denied state offers friendly Settings CTA.',
      'AC4 [Accessibility]: VoiceOver/TalkBack labels + 1.5x Dynamic Type pass cleanly.',
      'AC5 [Performance]: Cold-start < 2.0s and smooth 60fps scrolling on mid-tier hardware.',
      'AC6 [Security]: Tokens in Keychain/Keystore; zero plaintext secrets; OSV/MobSF scan clean.',
      'AC7 [Recovery]: Graceful handling of timeouts, 429/5xx, expired sessions & OTA rollbacks.',
      'AC8 [Store Ready]: PrivacyInfo.xcprivacy, Privacy Labels, deletion flow & Play Data Safety complete.',
    ];
    findings.push({
      skillId: 'device-ac-synthesizer',
      skillName: 'Device QA & AC Synthesizer',
      status: 'applied',
      summary: `Synthesized ${synthesizedAcs.length} cross-device verification assertions (AC1–AC8).`,
      items: synthesizedAcs,
    });
  }

  const words = rawInput.trim().split(/\s+/).filter(Boolean).length;
  const hasOffline = /offline|cache|sqlite|sync/i.test(rawInput);
  const hasStore = /play|app\s?store|testflight|privacy|delete/i.test(rawInput);
  const hasTests = /test|ac1|ac8|verify|qa|simulator|emulator/i.test(rawInput);

  const uxClarity = Math.max(50, Math.min(98, 60 + Math.min(26, Math.round(words / 2)) + (activeSet.has('ux-intent-decomposer') ? 8 : 0)));
  const storeCompliance = Math.max(48, Math.min(99, 55 + (hasStore ? 24 : 5) + (activeSet.has('store-policy-extractor') ? 15 : 0)));
  const testability = Math.max(48, Math.min(98, 52 + (hasTests ? 24 : 6) + (activeSet.has('device-ac-synthesizer') ? 15 : 0)));
  const buildability = Math.max(52, Math.min(98, 62 + (hasOffline ? 14 : 4) + (activeSet.has('native-api-mapper') ? 14 : 0) + (activeSet.size === 6 ? 4 : 0)));
  const overall = Math.round((uxClarity + storeCompliance + testability + buildability) / 4);

  if (activeSet.has('app-critique-refiner')) {
    critiqueNotes = [
      `Draft -> Critique -> Refine completed across Android & Apple (${activeSet.size}/6 skills applied).`,
      `UX Clarity ${uxClarity}% · Store Compliance ${storeCompliance}% · Testability ${testability}% · Buildability ${buildability}%.`,
      hasStore
        ? 'Store policy terms (TestFlight / Play / Privacy) detected and bound into store_compliance.json & PrivacyInfo.xcprivacy.'
        : 'Added default TestFlight & Google Play Internal Testing track recommendations.',
      `Ready to export ${getMobileBundleFileName(config)} from E. App Output.`,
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
    source: 'local',
  };
}

export const MOBILE_APP_DEFAULT_RAW_INPUT = `build a cross-platform mobile app for android and apple ios with offline-first sqlite storage and smooth dark/light mode ui.
users should sign in securely using passkeys, sign in with apple, and biometrics (face id / android fingerprint), store tokens in keychain and keystore, and include in-app account deletion.
send contextual push notifications via fcm and apns with deep linking to detail screens.
prepare ac1 to ac8 device qa checks, apple privacyinfo.xcprivacy and privacy labels, google play data safety, binary security scan, internal testing and testflight release tracks, and a clear release runbook.`;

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
    id: 'ma-privacy-manifest',
    name: 'Apple Privacy Manifest (PrivacyInfo.xcprivacy) & CMP',
    category: 'Auth & Security',
    priority: 'Essential',
    description: 'Required Reason API manifest XML + GDPR/CCPA/ATT consent flow.',
    functionality: 'Exports PrivacyInfo.xcprivacy and aligns Data Safety declarations.',
    explanation: 'Avoids instant App Store Connect rejection when uploading iOS builds.',
    setupHint: 'Included dynamically in E. App Output when enabled.',
    targetModules: ['app.release_qa'],
    keywords: ['privacy', 'privacyinfo', 'manifest', 'gdpr', 'att', 'consent', 'label', 'compliance'],
  },
  {
    id: 'ma-passkeys',
    name: 'Sign in with Apple + Passkeys / OAuth 2.0',
    category: 'Auth & Security',
    priority: 'Essential',
    description: 'Passwordless WebAuthn passkeys & mandatory Sign in with Apple parity.',
    functionality: 'ASAuthorizationController + Android Credential Manager auth.',
    explanation: 'Required under Apple Guideline 4.8 when offering any social login.',
    setupHint: 'Configure RP domain and verify identity JWTs server-side.',
    targetModules: ['app.native_bridge', 'app.local_store'],
    keywords: ['passkey', 'apple', 'oauth', 'login', 'sign in', 'social', 'sso', 'auth', 'account'],
    envKeys: ['AUTH_RP_ID', 'APPLE_SERVICE_ID', 'OAUTH_CLIENT_ID'],
  },
  {
    id: 'ma-attest',
    name: 'Play Integrity API + Apple App Attest',
    category: 'Auth & Security',
    priority: 'Recommended',
    description: 'Hardware-backed request attestation blocking bots and tampered binaries.',
    functionality: 'Verifies genuine app installs on login, AI proxy, and sensitive APIs.',
    explanation: 'Prevents unauthorized scraping, cloning, and backend quota abuse.',
    setupHint: 'Enable Play Integrity in GCP and App Attest in Xcode capabilities.',
    targetModules: ['app.api_sync', 'app.native_bridge'],
    keywords: ['integrity', 'attest', 'tamper', 'bot', 'fraud', 'security', 'api'],
    envKeys: ['PLAY_INTEGRITY_PROJECT_NUMBER', 'APPLE_APP_ATTEST_KEY_ID'],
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
    id: 'ma-realtime-sync',
    name: 'Real-Time Backend & Offline Sync',
    category: 'Sync & Backend',
    priority: 'Recommended',
    description: 'Firestore / Auth or Supabase + PowerSync layered over SQLite.',
    functionality: 'Cross-device real-time state, optimistic edits, conflict resolution.',
    explanation: 'Upgrades local-only storage into seamless multi-device cloud sync.',
    setupHint: 'Pair with strict server-side row/document security rules.',
    targetModules: ['app.local_store', 'app.api_sync'],
    keywords: ['sync', 'realtime', 'real-time', 'firestore', 'supabase', 'cloud', 'multi-device', 'offline'],
    envKeys: ['SYNC_BACKEND_URL', 'FIREBASE_PROJECT_ID'],
  },
  {
    id: 'ma-ota-flags',
    name: 'OTA Updates & Remote Feature Flags',
    category: 'Sync & Backend',
    priority: 'Recommended',
    description: 'Instant JS/Dart hotfixes (EAS Update / Shorebird) + feature kill-switches.',
    functionality: 'Ship urgent patches and toggle rollouts without waiting on store review.',
    explanation: 'Dramatically reduces mean-time-to-recovery on live mobile bugs.',
    setupHint: 'Scope OTA channels strictly to matching native runtime versions.',
    targetModules: ['app.release_qa', 'app.api_sync'],
    keywords: ['ota', 'hotfix', 'flag', 'remote config', 'rollout', 'shorebird', 'eas update'],
    envKeys: ['OTA_UPDATE_CHANNEL', 'REMOTE_CONFIG_API_KEY'],
  },
  {
    id: 'ma-bg-sync',
    name: 'Background Sync Scheduler (WorkManager / BGTaskScheduler)',
    category: 'Sync & Backend',
    priority: 'Recommended',
    description: 'OS-friendly deferred worker for flushing queued offline writes.',
    functionality: 'Retries offline uploads automatically when network returns.',
    explanation: 'Guarantees zero lost edits even after the user backgrounds the app.',
    setupHint: 'Register BGTaskScheduler permitted IDs in Info.plist.',
    targetModules: ['app.api_sync', 'app.local_store'],
    keywords: ['background', 'queue', 'offline', 'sync', 'worker', 'upload', 'retry'],
  },
  {
    id: 'ma-push',
    name: 'Push Notifications (FCM + APNs)',
    category: 'Engagement & Growth',
    priority: 'Recommended',
    description: 'Cross-platform push alerts for Android (FCM) and iOS (APNs).',
    functionality: 'Contextual opt-in, token sync, deep-linked tap actions.',
    explanation: 'Reaches users across both Google Play and Apple devices reliably.',
    setupHint: 'Provide google-services.json and APNs .p8 key in CI secrets.',
    targetModules: ['app.native_bridge', 'app.navigation'],
    keywords: ['push', 'notif', 'fcm', 'apns', 'alert', 'remind'],
    envKeys: ['FCM_SERVICE_ACCOUNT_JSON_PATH', 'APNS_KEY_ID', 'APNS_TEAM_ID'],
  },
  {
    id: 'ma-revenuecat',
    name: 'RevenueCat (Unified Subscriptions)',
    category: 'Engagement & Growth',
    priority: 'Optional',
    description: 'Unified Play Billing 7+ & StoreKit 2 entitlements, paywalls & webhooks.',
    functionality: 'Handles cross-platform subscriptions and Restore Purchases cleanly.',
    explanation: 'Saves weeks of custom receipt-validation work across both stores.',
    setupHint: 'Verify RevenueCat webhooks server-side before unlocking entitlements.',
    targetModules: ['app.native_bridge', 'app.api_sync'],
    keywords: ['revenuecat', 'subscri', 'pay', 'billing', 'trial', 'purchase', 'premium', 'iap'],
    envKeys: ['REVENUECAT_ANDROID_KEY', 'REVENUECAT_IOS_KEY', 'REVENUECAT_WEBHOOK_SECRET'],
  },
  {
    id: 'ma-analytics',
    name: 'Product Analytics & Session Replay',
    category: 'Engagement & Growth',
    priority: 'Recommended',
    description: 'Privacy-first funnels, retention cohorts & masked replays (PostHog / Firebase).',
    functionality: 'Tracks onboarding drop-off and UX friction with input masking.',
    explanation: 'Turns real mobile usage into clear prioritization after launch.',
    setupHint: 'Mask all inputs/passwords and disclose usage in Data Safety.',
    targetModules: ['app.release_qa', 'app.design_system'],
    keywords: ['analytic', 'funnel', 'retention', 'replay', 'posthog', 'firebase', 'metrics'],
    envKeys: ['ANALYTICS_PROJECT_KEY', 'ANALYTICS_HOST_URL'],
  },
  {
    id: 'ma-iap',
    name: 'In-App Purchases (Play Billing + StoreKit 2)',
    category: 'Engagement & Growth',
    priority: 'Optional',
    description: 'Direct store-compliant native subscriptions and digital unlocks.',
    functionality: 'Server receipt validation + mandatory Restore Purchases.',
    explanation: 'Use when selling digital goods directly without a third-party billing wrapper.',
    setupHint: 'Enable only after pricing tier and review disclosures are ready.',
    targetModules: ['app.native_bridge'],
    keywords: ['pay', 'billing', 'subscri', 'purchase', 'premium', 'iap', 'storekit'],
    envKeys: ['PLAY_BILLING_PUBKEY', 'APPLE_SHARED_SECRET_OR_JWS_KEY'],
  },
  {
    id: 'ma-deeplinks',
    name: 'Universal Links & Android App Links',
    category: 'Navigation & UX',
    priority: 'Recommended',
    description: 'Verified HTTPS deep links routing straight into app screens.',
    functionality: 'Handles invites, push taps, and web-to-app handoffs.',
    explanation: 'Eliminates dead-end browser redirects on both OSes.',
    setupHint: 'Generates apple-app-site-association & assetlinks.json in Tab E.',
    targetModules: ['app.navigation'],
    keywords: ['deep link', 'link', 'invite', 'share', 'route', 'universal'],
    envKeys: ['APP_LINK_DOMAIN', 'APPLE_TEAM_ID', 'ANDROID_SHA256_CERT'],
  },
  {
    id: 'ma-i18n',
    name: 'Localization (i18n) & RTL Pipeline',
    category: 'Navigation & UX',
    priority: 'Recommended',
    description: 'Multi-language translation bundles with plural rules & RTL layout support.',
    functionality: 'Externalizes strings and validates 30% expansion + RTL mirroring.',
    explanation: 'Unlocks global Play Store & App Store reach without layout bugs.',
    setupHint: 'Use i18next/ARB files with safe plain-text interpolation.',
    targetModules: ['app.design_system', 'app.release_qa'],
    keywords: ['localiz', 'i18n', 'rtl', 'translat', 'language', 'global', 'locale'],
    envKeys: ['LOCALIZATION_API_TOKEN'],
  },
  {
    id: 'ma-widgets',
    name: 'Home-Screen Widgets & Live Activities',
    category: 'Native & AI',
    priority: 'Optional',
    description: 'iOS WidgetKit / Dynamic Island & Android Jetpack Glance widgets.',
    functionality: 'Real-time status glances and quick actions outside the main app.',
    explanation: 'Boosts daily retention with native home- and lock-screen presence.',
    setupHint: 'Never display tokens or sensitive user data on locked screens.',
    targetModules: ['app.design_system', 'app.navigation'],
    keywords: ['widget', 'live activity', 'dynamic island', 'lock screen', 'glance', 'home screen'],
    envKeys: ['IOS_APP_GROUP_ID'],
  },
  {
    id: 'ma-edge-ai',
    name: 'On-Device Edge AI + Server Gemini Proxy',
    category: 'Native & AI',
    priority: 'Recommended',
    description: 'ML Kit / Core ML offline inference paired with a secure server AI proxy.',
    functionality: 'Runs OCR/barcode locally and routes heavy reasoning to `/api/*`.',
    explanation: 'Keeps latency low offline while keeping cloud AI keys safely on the server.',
    setupHint: 'Never embed Gemini keys inside the mobile APK/IPA binary.',
    targetModules: ['app.native_bridge', 'app.api_sync'],
    keywords: ['ai', 'gemini', 'ocr', 'ml kit', 'core ml', 'edge', 'voice', 'scan', 'smart'],
    envKeys: ['AI_PROXY_BASE_URL'],
  },
  {
    id: 'ma-fastlane',
    name: 'CI Signing & Store Submit (EAS / Fastlane)',
    category: 'QA & Release',
    priority: 'Essential',
    description: 'Automated AAB/IPA signing and Internal/TestFlight uploads.',
    functionality: 'Reproducible release pipelines without manual cert wrangling.',
    explanation: 'Prevents signing failures when shipping to both stores.',
    setupHint: 'Store API keys strictly in CI secrets.',
    targetModules: ['app.release_qa'],
    keywords: ['store', 'play', 'testflight', 'release', 'build', 'sign', 'aab', 'ipa', 'ci'],
    envKeys: ['EXPO_TOKEN', 'GOOGLE_PLAY_JSON_KEY_PATH', 'ASC_API_KEY_ID'],
  },
  {
    id: 'ma-e2e',
    name: 'Automated Device UI Tests (Maestro)',
    category: 'QA & Release',
    priority: 'Essential',
    description: 'Cross-platform E2E flows across Android emulators & iOS simulators.',
    functionality: 'Automates AC1–AC8 checks before cutting a release candidate.',
    explanation: 'Catches layout clipping and offline regressions before review.',
    setupHint: 'Exports .maestro/smoke_flow.yaml and fails CI on regression.',
    targetModules: ['app.release_qa'],
    keywords: ['test', 'qa', 'ac1', 'ac8', 'simulator', 'emulator', 'verify', 'maestro', 'e2e'],
    envKeys: ['MAESTRO_TEST_EMAIL', 'MAESTRO_TEST_PASSWORD'],
  },
  {
    id: 'ma-crash',
    name: 'Crash & Performance Telemetry',
    category: 'QA & Release',
    priority: 'Recommended',
    description: 'Tracks cold-start time, ANRs, native crashes & JS traces with PII scrubbing.',
    functionality: 'Uploads dSYM/ProGuard maps and tracks 99.5%+ crash-free sessions.',
    explanation: 'Spots device-specific regressions immediately during staged rollout.',
    setupHint: 'Disclose crash diagnostics in Play Data Safety & Privacy Labels.',
    targetModules: ['app.release_qa', 'app.api_sync'],
    keywords: ['crash', 'sentry', 'anr', 'telemetry', 'performance', 'cold start', 'monitoring'],
    envKeys: ['SENTRY_DSN', 'SENTRY_AUTH_TOKEN'],
  },
  {
    id: 'ma-device-cloud',
    name: 'Device Cloud & Automated Store Screenshots',
    category: 'QA & Release',
    priority: 'Recommended',
    description: 'Firebase Test Lab / BrowserStack runs + Fastlane Snapshot/Screengrab.',
    functionality: 'Tests real mid-tier hardware and auto-generates 6.7"/6.5" store screenshots.',
    explanation: 'Eliminates manual screenshot resizing and catches vendor-specific Android bugs.',
    setupHint: 'Use seeded demo data when running automated screenshot lanes.',
    targetModules: ['app.release_qa'],
    keywords: ['device cloud', 'test lab', 'browserstack', 'screenshot', 'snapshot', 'real device'],
    envKeys: ['DEVICE_CLOUD_TOKEN', 'FIREBASE_TEST_LAB_BUCKET'],
  },
  {
    id: 'ma-sec-scan',
    name: 'Binary & Supply-Chain Security Scan',
    category: 'QA & Release',
    priority: 'Essential',
    description: 'OSV-Scanner dependency audit + MobSF static scan on AAB/IPA artifacts.',
    functionality: 'Catches leaked keys, weak TLS, and vulnerable native SDKs before Gate #6.',
    explanation: 'Automates pre-release security hygiene right inside CI/CD.',
    setupHint: 'Exports security_scan.yml in Tab E when enabled.',
    targetModules: ['app.release_qa'],
    keywords: ['security', 'scan', 'mobsf', 'osv', 'secret', 'vulnerability', 'audit', 'supply chain'],
    envKeys: ['MOBSF_API_KEY'],
  },
];
