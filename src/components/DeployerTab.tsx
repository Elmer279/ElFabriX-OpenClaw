import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileJson,
  FileText,
  FolderOutput,
  Globe,
  Loader2,
  Lock,
  Rocket,
  RotateCcw,
  Send,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  DEFAULT_RAW_INPUT,
  type AcceptanceCriterion,
  type GeneratedProjectBlueprint,
  type OptionalIntegration,
  type WorkflowGate,
} from '../data/openClawSpecData';
import {
  AUTO_ZIP_THRESHOLD_OPTIONS,
  downloadFullProjectZip,
  downloadWithAutoZip,
  formatBytes,
  generateHtmlString,
  generateJsonString,
  generateMarkdownString,
  generatePythonScriptString,
  generateTypeScriptString,
  validateDeployAddress,
  type ExportFormat,
  type OutputDestination,
  type ReleasePayload,
} from '../utils/packageExport';
import { downloadJson } from '../utils/export';

interface DeployerTabProps {
  acceptedInput: string;
  integrations: OptionalIntegration[];
  gates: WorkflowGate[];
  acs: AcceptanceCriterion[];
  blueprint?: GeneratedProjectBlueprint | null;
  onApproveGate8: () => void;
  onNavigateTab: (tab: 'input' | 'gates' | 'quality' | 'output') => void;
}

type DeployTarget = 'local' | 'staging' | 'production';

interface DeploymentRecord {
  id: string;
  timestamp: string;
  target: DeployTarget;
  version: string;
  deployAddress: string;
  outputPath: string;
  status: 'Dry-Run Passed' | 'Deployed' | 'Exported' | 'Rolled Back';
  summary: string;
  releaseNote: string;
}

const DEPLOYER_STORAGE_KEY = 'elfabrix-deployer-history-v1';
const DEPLOYER_DEST_STORAGE_KEY = 'elfabrix-deployer-destination-v1';

const TARGET_INFO: Record<
  DeployTarget,
  {
    label: string;
    endpoint: string;
    defaultAddress: string;
    defaultPath: string;
    note: string;
    requiresGate8: boolean;
  }
> = {
  local: {
    label: 'Local Sandbox',
    endpoint: 'localhost · SQLite temp/local DB',
    defaultAddress: 'http://localhost:8080/inquiry-desk',
    defaultPath: './dist/inquiry-desk-local',
    note: 'Safe developer deployment using OutboxSender and mocked Telegram tests.',
    requiresGate8: false,
  },
  staging: {
    label: 'Staging Environment',
    endpoint: 'staging.openclaw.internal · Isolated container',
    defaultAddress: 'https://staging.openclaw.internal/inquiry-desk',
    defaultPath: '/var/www/staging/openclaw-inquiry-desk',
    note: 'Runs AC1–AC8 verification, creates backup snapshots, and keeps live sends mocked.',
    requiresGate8: false,
  },
  production: {
    label: 'Production Release',
    endpoint: 'prod.openclaw.internal · Release Gate #8',
    defaultAddress: 'https://app.openclaw.internal/inquiry-desk',
    defaultPath: '/var/www/production/openclaw-inquiry-desk',
    note: 'Full OpenClaw customer-facing release package. Strictly gated behind Gate #8 human approval.',
    requiresGate8: true,
  },
};

const ADDRESS_PRESETS: Array<{ label: string; address: string }> = [
  { label: 'HTTPS API', address: 'https://deploy.openclaw.internal/api/releases/inquiry-desk' },
  { label: 'SSH Server', address: 'ssh://deploy@openclaw.internal/var/www/inquiry-desk' },
  { label: 'Git Remote', address: 'git@github.com:openclaw/inquiry-desk.git' },
  { label: 'S3 Bucket', address: 's3://openclaw-releases/inquiry-desk' },
];

const RUNTIME_OPTIONS = [
  'OpenClaw Agent Runtime (Python)',
  'Node / Express',
  'Python / Flask',
  'Docker Container',
  'Static Web Host',
  'Cloud VM / VPS',
  'S3 / Object Storage',
];

const DEFAULT_DESTINATION: OutputDestination = {
  outputPath: '/var/www/staging/openclaw-inquiry-desk',
  hostingUrl: 'https://staging.openclaw.internal/inquiry-desk',
  repoBranch: 'github.com/openclaw/inquiry-desk#main',
  runtime: 'OpenClaw Agent Runtime (Python)',
  placementNotes:
    'Place the OpenClaw release archive inside the destination folder, keep workspace/01_plan.md → 07_deploy_manifest.json, openclaw.json, skills/, and MEMORY.md intact, populate .env from .env.example on the host only, keep SQLite DB inside ./data/, and verify backups before switching traffic.',
};

function loadHistory(): DeploymentRecord[] {
  try {
    const raw = localStorage.getItem(DEPLOYER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DeploymentRecord>[];
      if (Array.isArray(parsed)) {
        return parsed.map((rec) => ({
          id: rec.id ?? `dep-${Date.now()}`,
          timestamp: rec.timestamp ?? '',
          target: rec.target ?? 'staging',
          version: rec.version ?? 'v1.0.0',
          deployAddress: rec.deployAddress ?? TARGET_INFO[rec.target ?? 'staging'].defaultAddress,
          outputPath: rec.outputPath ?? TARGET_INFO[rec.target ?? 'staging'].defaultPath,
          status: rec.status ?? 'Dry-Run Passed',
          summary: rec.summary ?? '',
          releaseNote: rec.releaseNote ?? '',
        }));
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function loadSavedDestination(): {
  deployAddress?: string;
  destination?: OutputDestination;
} {
  try {
    const raw = localStorage.getItem(DEPLOYER_DEST_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as {
        deployAddress?: string;
        destination?: OutputDestination;
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {};
}

export function DeployerTab({
  acceptedInput,
  integrations,
  gates,
  acs,
  blueprint = null,
  onApproveGate8,
  onNavigateTab,
}: DeployerTabProps) {
  const savedConfig = useMemo(() => loadSavedDestination(), []);

  const [target, setTarget] = useState<DeployTarget>('staging');
  const [version, setVersion] = useState('v1.0.0-rc1');
  const [releaseNote, setReleaseNote] = useState('');
  const [deployAddress, setDeployAddress] = useState(
    savedConfig.deployAddress ?? TARGET_INFO.staging.defaultAddress
  );
  const [destination, setDestination] = useState<OutputDestination>(
    savedConfig.destination ?? DEFAULT_DESTINATION
  );
  const [inputPreviewMode, setInputPreviewMode] = useState<'accepted' | 'original'>('accepted');
  const [autoZipThreshold, setAutoZipThreshold] = useState<number>(50 * 1024);
  const [downloadingFormat, setDownloadingFormat] = useState<ExportFormat | null>(null);

  const [keepTelegramMocked, setKeepTelegramMocked] = useState(true);
  const [backupBeforeDeploy, setBackupBeforeDeploy] = useState(true);
  const [runTestsFirst, setRunTestsFirst] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [history, setHistory] = useState<DeploymentRecord[]>(loadHistory);
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const latestOriginalInput = useMemo(() => {
    try {
      const saved = localStorage.getItem('elfabrix-openclaw-input-versions-v1');
      if (saved) {
        const versions = JSON.parse(saved) as { accepted?: boolean; original?: string }[];
        if (Array.isArray(versions) && versions.length > 0) {
          const acceptedVer = versions.find((v) => v.accepted && v.original);
          if (acceptedVer?.original) return acceptedVer.original;
          if (versions[0]?.original) return versions[0].original;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_RAW_INPUT;
  }, [acceptedInput]);

  const gate8Approved = gates.some((g) => g.stage === 8 && g.status === 'Completed');
  const completedStagesBeforeGate8 = gates.filter(
    (g) => g.stage < 8 && g.status === 'Completed'
  ).length;
  const passedAcs = acs.filter((a) => a.verdict === 'Pass').length;
  const blockedAcs = acs.filter((a) => a.verdict === 'Blocked').length;
  const gate8Ready =
    completedStagesBeforeGate8 === 7 &&
    acs.length > 0 &&
    passedAcs === acs.length &&
    blockedAcs === 0;
  const enabledIntegrations = integrations.filter((i) => i.enabled);
  const hasAcceptedInput = acceptedInput.trim().length > 0;

  const targetMeta = TARGET_INFO[target];
  const productionBlocked = targetMeta.requiresGate8 && !gate8Approved;
  const addressValidation = useMemo(
    () => validateDeployAddress(deployAddress),
    [deployAddress]
  );

  const persistDestination = (nextAddress: string, nextDest: OutputDestination) => {
    try {
      localStorage.setItem(
        DEPLOYER_DEST_STORAGE_KEY,
        JSON.stringify({ deployAddress: nextAddress, destination: nextDest })
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleAddressChange = (value: string) => {
    setDeployAddress(value);
    persistDestination(value, destination);
  };

  const updateDestination = (patch: Partial<OutputDestination>) => {
    setDestination((prev) => {
      const next = { ...prev, ...patch };
      persistDestination(deployAddress, next);
      return next;
    });
  };

  const handleTargetChange = (env: DeployTarget) => {
    setTarget(env);
    const presetAddress = TARGET_INFO[env].defaultAddress;
    const presetPath = TARGET_INFO[env].defaultPath;
    setDeployAddress(presetAddress);
    setDestination((prev) => {
      const next = {
        ...prev,
        outputPath: presetPath,
        hostingUrl: presetAddress.startsWith('http') ? presetAddress : prev.hostingUrl,
      };
      persistDestination(presetAddress, next);
      return next;
    });
  };

  const showNotice = (text: string, tone: 'success' | 'error' = 'success') => {
    setStatusBanner({ text, tone });
    window.setTimeout(() => {
      setStatusBanner((curr) => (curr?.text === text ? null : curr));
    }, 4200);
  };

  const checklist = [
    {
      id: 'input',
      label: 'Accepted User Input locked',
      detail: hasAcceptedInput
        ? 'Enhanced specification accepted as primary reference'
        : 'Pending acceptance in A. User Input',
      ok: hasAcceptedInput,
      actionLabel: 'Open A. User Input',
      actionTab: 'input' as const,
    },
    {
      id: 'stages',
      label: 'Live Staging pre-release gates (1–7)',
      detail: `${completedStagesBeforeGate8} / 7 stages completed`,
      ok: completedStagesBeforeGate8 === 7,
      actionLabel: 'Open Live Staging',
      actionTab: 'gates' as const,
    },
    {
      id: 'qa',
      label: 'QA Acceptance Criteria (AC1–AC8)',
      detail: `${passedAcs} / ${acs.length} criteria marked Pass`,
      ok: passedAcs === acs.length && acs.length > 0,
      actionLabel: 'Open QA Matrix',
      actionTab: 'quality' as const,
    },
    {
      id: 'gate8',
      label: 'Human Release Approval (Gate #8)',
      detail: gate8Approved
        ? 'Approved by authorized operator'
        : 'Required before Production release or live Telegram send',
      ok: gate8Approved,
      actionLabel: 'Open Live Staging',
      actionTab: 'gates' as const,
    },
  ];

  const envTemplate = useMemo(() => {
    const destPath = destination.outputPath.trim() || targetMeta.defaultPath;
    const lines = [
      `# OpenClaw Inquiry Desk Deployment Environment (${targetMeta.label})`,
      `OPENCLAW_WORKSPACE=${destPath}/workspace`,
      `OPENCLAW_AGENT_CONFIG=${destPath}/openclaw.json`,
      `OPENCLAW_GATE8_REQUIRED=true`,
      `APP_ENV=${target}`,
      `APP_VERSION=${version}`,
      `DEPLOY_ADDRESS=${addressValidation.normalized || deployAddress}`,
      `OUTPUT_DEST_PATH=${destPath}`,
      `HOSTING_URL=${destination.hostingUrl}`,
      `TARGET_RUNTIME=${destination.runtime}`,
      `SQLITE_DB_PATH=${destPath}/data/inquiry_desk_${target}.db`,
      `SENDER_BACKEND=${keepTelegramMocked ? 'outbox' : 'telegram'}`,
      `TELEGRAM_MOCK_MODE=${keepTelegramMocked ? 'true' : 'false'}`,
      'TELEGRAM_BOT_TOKEN=',
      `BACKUP_ENABLED=${backupBeforeDeploy ? 'true' : 'false'}`,
      `BACKUP_DIR=${destPath}/backups`,
    ];
    if (enabledIntegrations.some((i) => i.id.includes('email'))) {
      lines.push('# Email intake (fill on host only — never commit secrets)');
      lines.push('EMAIL_IMAP_HOST=');
      lines.push('EMAIL_IMAP_USER=');
    }
    return lines.join('\n');
  }, [
    addressValidation.normalized,
    backupBeforeDeploy,
    deployAddress,
    destination.hostingUrl,
    destination.outputPath,
    destination.runtime,
    enabledIntegrations,
    keepTelegramMocked,
    target,
    targetMeta.defaultPath,
    targetMeta.label,
    version,
  ]);

  const runCommands = useMemo(() => {
    const destPath = destination.outputPath.trim() || targetMeta.defaultPath;
    const addr = addressValidation.normalized || deployAddress.trim() || targetMeta.defaultAddress;
    const cmds = [
      `# 1. Prepare output destination directory`,
      `mkdir -p "${destPath}" && mkdir -p "${destPath}/data"`,
    ];
    if (runTestsFirst) {
      cmds.push(`# 2. Run AC1–AC8 automated test suite`);
      cmds.push(`python3 -m unittest discover -v`);
    }
    if (backupBeforeDeploy) {
      cmds.push(`# 3. Create pre-deploy SQLite snapshot`);
      cmds.push(
        `mkdir -p "${destPath}/backups" && sqlite3 "${destPath}/data/inquiry_desk_${target}.db" ".backup '${destPath}/backups/pre_${version}.db'"`
      );
    }
    cmds.push(`# 4. Publish package to target address`);
    if (addressValidation.protocol === 'ssh') {
      cmds.push(`scp -r "${destPath}/"* "${addr.replace(/^ssh:\/\//i, '')}"`);
    } else if (addressValidation.protocol === 's3') {
      cmds.push(`aws s3 sync "${destPath}" "${addr}" --delete`);
    } else if (addressValidation.protocol === 'git') {
      cmds.push(`git push "${addr}" HEAD:main`);
    } else if (addressValidation.protocol === 'https' || addressValidation.protocol === 'http') {
      cmds.push(
        `curl -X POST "${addr}" -H "Content-Type: application/json" -d @release-manifest.json`
      );
    } else {
      cmds.push(`cp -r "${destPath}/"* "${addr}"`);
    }
    cmds.push(`# 5. Launch Inquiry Desk (${targetMeta.label})`);
    cmds.push(
      `python3 -m inquiry_desk --env ${target} --sender ${keepTelegramMocked ? 'outbox' : 'telegram'}`
    );
    return cmds.join('\n');
  }, [
    addressValidation.normalized,
    addressValidation.protocol,
    backupBeforeDeploy,
    deployAddress,
    destination.outputPath,
    keepTelegramMocked,
    runTestsFirst,
    target,
    targetMeta.defaultAddress,
    targetMeta.defaultPath,
    targetMeta.label,
    version,
  ]);

  const rollbackCommand = `sqlite3 "${
    destination.outputPath.trim() || targetMeta.defaultPath
  }/data/inquiry_desk_${target}.db" ".restore '${
    destination.outputPath.trim() || targetMeta.defaultPath
  }/backups/pre_${version}.db'" && python3 -m unittest discover -v`;

  const exportWebhookCmd = useMemo(() => {
    const addr = addressValidation.normalized || deployAddress.trim() || targetMeta.defaultAddress;
    if (addressValidation.protocol === 'ssh') {
      return `rsync -avz "${destination.outputPath || './dist'}" "${addr.replace(/^ssh:\/\//i, '')}"`;
    }
    if (addressValidation.protocol === 's3') {
      return `aws s3 cp "openclaw-${version}-bundle.zip" "${addr}/"`;
    }
    if (addressValidation.protocol === 'git') {
      return `git remote set-url deploy "${addr}" && git push deploy main`;
    }
    return `curl -X POST "${addr}" \\\n  -H "Content-Type: application/json" \\\n  -H "X-OpenClaw-Version: ${version}" \\\n  -d @openclaw-deploy-manifest-${target}-${version}.json`;
  }, [
    addressValidation.normalized,
    addressValidation.protocol,
    deployAddress,
    destination.outputPath,
    target,
    targetMeta.defaultAddress,
    version,
  ]);

  const releasePayload: ReleasePayload = useMemo(
    () => ({
      exportedAt: new Date().toISOString(),
      projectName: blueprint?.projectTitle || 'OpenClaw Multi-Agent Inquiry Desk',
      target,
      targetLabel: targetMeta.label,
      version: version.trim() || 'v1.0.0',
      releaseNote:
        releaseNote.trim() ||
        blueprint?.projectSummary ||
        'Standard OpenClaw multi-agent Inquiry Desk release package.',
      deployAddress: addressValidation.normalized || deployAddress.trim(),
      destination,
      acceptedUserInput: acceptedInput,
      originalUserInput: latestOriginalInput,
      gate8Approved,
      safeguards: {
        runTestsFirst,
        backupBeforeDeploy,
        keepTelegramMocked,
      },
      integrations,
      gates,
      acs,
      envTemplate: blueprint?.envTemplate?.trim() || envTemplate,
      runCommands,
      rollbackCommand: blueprint?.rollbackCommand?.trim() || rollbackCommand,
      blueprint,
    }),
    [
      acceptedInput,
      acs,
      addressValidation.normalized,
      backupBeforeDeploy,
      blueprint,
      deployAddress,
      destination,
      envTemplate,
      gate8Approved,
      gates,
      integrations,
      keepTelegramMocked,
      latestOriginalInput,
      releaseNote,
      rollbackCommand,
      runCommands,
      runTestsFirst,
      target,
      targetMeta.label,
      version,
    ]
  );

  // Quick live size estimates for text formats (PDF/DOCX are measured on generation)
  const formatEstimates = useMemo(() => {
    const encoder = new TextEncoder();
    const jsonSize = encoder.encode(generateJsonString(releasePayload)).length;
    const htmlSize = encoder.encode(generateHtmlString(releasePayload)).length;
    const mdSize = encoder.encode(generateMarkdownString(releasePayload)).length;
    const tsSize = encoder.encode(generateTypeScriptString(releasePayload)).length;
    const pySize = encoder.encode(generatePythonScriptString(releasePayload)).length;
    return { jsonSize, htmlSize, mdSize, tsSize, pySize };
  }, [releasePayload]);

  const saveHistory = (next: DeploymentRecord[]) => {
    setHistory(next);
    try {
      localStorage.setItem(DEPLOYER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      showNotice('Clipboard access blocked in this browser.', 'error');
    }
  };

  const handleDeploy = () => {
    if (productionBlocked) return;
    if (!addressValidation.valid) {
      showNotice('Enter a valid Deployment Address before running deploy.', 'error');
      return;
    }
    const record: DeploymentRecord = {
      id: `dep-${Date.now()}`,
      timestamp: new Date().toLocaleString('en-US', {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      target,
      version: version.trim() || 'v1.0.0',
      deployAddress: addressValidation.normalized,
      outputPath: destination.outputPath.trim() || targetMeta.defaultPath,
      status: target === 'production' ? 'Deployed' : 'Dry-Run Passed',
      summary: `${runTestsFirst ? 'Tests queued · ' : ''}${
        backupBeforeDeploy ? 'Backup armed · ' : ''
      }${keepTelegramMocked ? 'OutboxSender (mocked Telegram)' : 'TelegramSender enabled'}`,
      releaseNote: releaseNote.trim() || 'Standard OpenClaw multi-agent Inquiry Desk release package.',
    };
    saveHistory([record, ...history]);
    showNotice(
      target === 'production'
        ? `Production package ${record.version} recorded targeting ${record.deployAddress}.`
        : `${targetMeta.label} check (${record.version}) passed targeting ${record.deployAddress}.`
    );
  };

  const handleRollbackRecord = (id: string) => {
    const next = history.map((rec) =>
      rec.id === id ? { ...rec, status: 'Rolled Back' as const } : rec
    );
    saveHistory(next);
    showNotice('Deployment marked as rolled back.');
  };

  const handleExportToAddress = () => {
    if (!addressValidation.valid) {
      showNotice('Please enter a valid Deployment Address to export to.', 'error');
      return;
    }
    const filename = `openclaw-deploy-manifest-${target}-${version.trim() || 'v1.0.0'}.json`;
    downloadJson(filename, {
      ...JSON.parse(generateJsonString(releasePayload)),
      exportInstruction: {
        protocol: addressValidation.protocol,
        address: addressValidation.normalized,
        command: exportWebhookCmd,
      },
    });
    const record: DeploymentRecord = {
      id: `exp-${Date.now()}`,
      timestamp: new Date().toLocaleString('en-US', {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      target,
      version: version.trim() || 'v1.0.0',
      deployAddress: addressValidation.normalized,
      outputPath: destination.outputPath.trim() || targetMeta.defaultPath,
      status: 'Exported',
      summary: `Exported manifest targeting ${addressValidation.protocol.toUpperCase()} address`,
      releaseNote: releaseNote.trim() || 'Address-targeted export package.',
    };
    saveHistory([record, ...history]);
    showNotice(`Exported ${filename} pointing to ${addressValidation.normalized}`);
  };

  const handleDownloadFormat = async (format: Exclude<ExportFormat, 'zip'>) => {
    setDownloadingFormat(format);
    try {
      const result = await downloadWithAutoZip(format, releasePayload, autoZipThreshold);
      showNotice(
        result.zipped
          ? `Size reached threshold — packaged and downloaded ${result.filename} (${formatBytes(
              result.sizeBytes
            )}) as a ZIP folder.`
          : `Downloaded ${result.filename} (${formatBytes(result.sizeBytes)}).`
      );
    } catch (err) {
      showNotice(
        `Failed to generate ${format.toUpperCase()} export: ${
          err instanceof Error ? err.message : 'unexpected error'
        }`,
        'error'
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleDownloadZipBundle = async () => {
    setDownloadingFormat('zip');
    try {
      const result = await downloadFullProjectZip(releasePayload);
      showNotice(
        `Downloaded full ZIP folder ${result.filename} (${result.fileCount} files · ${formatBytes(
          result.sizeBytes
        )}).`
      );
    } catch (err) {
      showNotice(
        `Failed to build ZIP bundle: ${err instanceof Error ? err.message : 'unexpected error'}`,
        'error'
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  const downloadCards: Array<{
    id: Exclude<ExportFormat, 'zip'>;
    label: string;
    ext: string;
    hint: string;
    icon: React.ReactNode;
    sizeLabel: string;
  }> = [
    {
      id: 'pdf',
      label: 'PDF Report',
      ext: '.pdf',
      hint: 'Printable multi-page release dossier',
      icon: <FileText className="w-4 h-4 text-rose-300" />,
      sizeLabel: 'Auto-ZIP if large',
    },
    {
      id: 'docx',
      label: 'Word Document',
      ext: '.docx',
      hint: 'Editable Microsoft Word / Docs file',
      icon: <FileText className="w-4 h-4 text-sky-300" />,
      sizeLabel: 'Auto-ZIP if large',
    },
    {
      id: 'html',
      label: 'HTML Page',
      ext: '.html',
      hint: 'Standalone styled web deliverable',
      icon: <Globe className="w-4 h-4 text-amber-300" />,
      sizeLabel: formatBytes(formatEstimates.htmlSize),
    },
    {
      id: 'json',
      label: 'JSON Manifest',
      ext: '.json',
      hint: 'Machine-readable API & deploy payload',
      icon: <FileJson className="w-4 h-4 text-emerald-300" />,
      sizeLabel: formatBytes(formatEstimates.jsonSize),
    },
    {
      id: 'md',
      label: 'Markdown',
      ext: '.md',
      hint: 'README & developer handover spec',
      icon: <FileCode2 className="w-4 h-4 text-violet-300" />,
      sizeLabel: formatBytes(formatEstimates.mdSize),
    },
    {
      id: 'ts',
      label: 'TypeScript',
      ext: '.config.ts',
      hint: 'Typed release configuration module',
      icon: <Code2 className="w-4 h-4 text-cyan-300" />,
      sizeLabel: formatBytes(formatEstimates.tsSize),
    },
    {
      id: 'py',
      label: 'Python Script',
      ext: '.py',
      hint: 'Runnable deploy & placement helper',
      icon: <Terminal className="w-4 h-4 text-yellow-300" />,
      sizeLabel: formatBytes(formatEstimates.pySize),
    },
  ];

  const isValidHttpUrl = /^https?:\/\//i.test(addressValidation.normalized);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="panel-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Rocket className="w-4 h-4 text-orange-400" />
            Deployer
            <span className="text-[11px] font-mono font-medium text-orange-300 bg-orange-500/15 border border-orange-400/35 px-2 py-0.5 rounded-md">
              office-deployer
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Managed by the Deployer specialist agent (Gate #8 required for Production). Export to a deployment address, specify output placement, and download store-ready formats or a full ZIP folder.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportToAddress}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#07122a] border border-sky-400/40 text-sky-200 hover:bg-[#0d224c] inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            Export to Address
          </button>
          <button
            type="button"
            onClick={handleDownloadZipBundle}
            disabled={downloadingFormat !== null}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#07122a] border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/15 disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            {downloadingFormat === 'zip' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Archive className="w-3.5 h-3.5" />
            )}
            Download ZIP Folder
          </button>
          <button
            type="button"
            onClick={handleDeploy}
            disabled={productionBlocked}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
          >
            <Rocket className="w-3.5 h-3.5" />
            {target === 'production' ? 'Deploy Release' : 'Run Deploy Check'}
          </button>
        </div>
      </div>

      {statusBanner && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            statusBanner.tone === 'error'
              ? 'bg-rose-500/15 border-rose-400/35 text-rose-100'
              : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-[11px] opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Enhanced Export Deployment Address + Users Input (Output Destination) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Export Address Card */}
        <section className="xl:col-span-6 panel-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-sky-400" />
                Export Deployment Address
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Point the exported release manifest and deploy commands to the exact address where you will deploy the project.
              </p>
            </div>
            {isValidHttpUrl && (
              <span className="text-[10.5px] font-mono text-sky-300 shrink-0 inline-flex items-center gap-1">
                <ExternalLink className="w-3 h-3" />
                {addressValidation.protocol.toUpperCase()}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] font-medium text-slate-300">
              Target Address (URL, SSH, Git, S3, or Path)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={deployAddress}
                onChange={(e) => handleAddressChange(e.target.value)}
                placeholder="https://deploy.example.com/releases/inquiry-desk"
                className={`flex-1 h-10 px-3 rounded-lg bg-[#07122a] border text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none ${
                  addressValidation.valid
                    ? 'border-sky-400/45 focus:border-sky-300'
                    : 'border-rose-400/55 focus:border-rose-300'
                }`}
              />
              <button
                type="button"
                onClick={handleExportToAddress}
                className="h-10 px-4 rounded-lg text-xs font-semibold bg-sky-500/20 border border-sky-400/45 text-sky-100 hover:bg-sky-500/30 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                Export Now
              </button>
            </div>
            <p
              className={`text-[11px] ${
                addressValidation.valid ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {addressValidation.hint}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] text-slate-400 mr-1">Presets:</span>
            {ADDRESS_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleAddressChange(preset.address)}
                className="px-2.5 py-1 rounded-md text-[10.5px] bg-[#07122a] border border-white/12 text-slate-300 hover:text-white hover:border-sky-400/45"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-300">
                Generated Export Command for Address
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('export-json', generateJsonString(releasePayload))}
                  className="text-[11px] text-slate-300 hover:text-white font-medium"
                >
                  {copiedKey === 'export-json' ? 'Copied JSON' : 'Copy JSON'}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('export-cmd', exportWebhookCmd)}
                  className="text-[11px] text-sky-300 hover:text-sky-200 font-medium inline-flex items-center gap-1"
                >
                  {copiedKey === 'export-cmd' ? (
                    <ClipboardCheck className="w-3 h-3 text-emerald-300" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedKey === 'export-cmd' ? 'Copied' : 'Copy Cmd'}
                </button>
              </div>
            </div>
            <pre className="rounded-lg bg-[#050d21] border border-white/10 p-3 text-[11px] leading-relaxed text-sky-200/90 font-mono whitespace-pre-wrap overflow-x-auto">
              {exportWebhookCmd}
            </pre>
          </div>
        </section>

        {/* Users Input — Where to Place the Finished Product / Output */}
        <section className="xl:col-span-6 panel-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <FolderOutput className="w-4 h-4 text-emerald-300" />
                Users Input — Output Placement
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Specify where the finished product and generated output files should be placed and served.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('input')}
              className="text-[11px] font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap shrink-0"
            >
              Edit A. User Input
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Output Destination Path / Folder
              </label>
              <input
                type="text"
                value={destination.outputPath}
                onChange={(e) => updateDestination({ outputPath: e.target.value })}
                placeholder="/var/www/staging/inquiry-desk"
                className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Live Hosting URL / Domain
              </label>
              <input
                type="text"
                value={destination.hostingUrl}
                onChange={(e) => updateDestination({ hostingUrl: e.target.value })}
                placeholder="https://inquiry.company.com"
                className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Repository / Branch
              </label>
              <input
                type="text"
                value={destination.repoBranch}
                onChange={(e) => updateDestination({ repoBranch: e.target.value })}
                placeholder="github.com/org/inquiry-desk#main"
                className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Target Runtime / Platform
              </label>
              <select
                value={destination.runtime}
                onChange={(e) => updateDestination({ runtime: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
              >
                {RUNTIME_OPTIONS.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              Placement Notes &amp; Delivery Instructions
            </label>
            <textarea
              rows={2}
              value={destination.placementNotes}
              onChange={(e) => updateDestination({ placementNotes: e.target.value })}
              placeholder="Explain where to unpack the finished build, attach data volumes, or hand off outputs..."
              className="w-full px-3 py-2 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 resize-y"
            />
          </div>

          {/* Linked Project User Input reference */}
          <div className="pt-2 border-t border-white/[0.07] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-300">
                Linked Project User Input (included in exports)
              </span>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#07122a] border border-white/10">
                {(['accepted', 'original'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setInputPreviewMode(mode)}
                    className={`px-2 py-0.5 rounded text-[10.5px] font-medium ${
                      inputPreviewMode === mode
                        ? 'bg-sky-500/25 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode === 'accepted' ? 'Enhanced' : 'Original'}
                  </button>
                ))}
              </div>
            </div>
            <p className="rounded-lg bg-[#050d21] border border-white/10 px-3 py-2 text-[11px] text-slate-300 line-clamp-2 whitespace-pre-wrap">
              {inputPreviewMode === 'accepted'
                ? acceptedInput.trim() || 'No accepted enhanced input yet — Original Raw will be packaged.'
                : latestOriginalInput}
            </p>
          </div>
        </section>
      </div>

      {/* Multi-Format Download Center (with automatic ZIP for large payloads) */}
      <section className="panel-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Download className="w-4 h-4 text-sky-400" />
              Download Output Package
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Download as PDF, Word (.docx), HTML, JSON, Markdown, TypeScript, or Python. Any file meeting the size threshold is automatically packaged inside a <strong>.zip folder</strong> with placement notes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="text-[11px] text-slate-400 flex items-center gap-1.5">
              Auto-ZIP at:
              <select
                value={autoZipThreshold}
                onChange={(e) => setAutoZipThreshold(Number(e.target.value))}
                className="h-8 px-2 rounded-lg bg-[#07122a] border border-white/15 text-[11px] text-white focus:outline-none focus:border-sky-400"
              >
                {AUTO_ZIP_THRESHOLD_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.bytes}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={handleDownloadZipBundle}
              disabled={downloadingFormat !== null}
              className="h-8 px-3.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {downloadingFormat === 'zip' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Archive className="w-3.5 h-3.5" />
              )}
              Download All (.zip Folder)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
          {downloadCards.map((card) => {
            const isBusy = downloadingFormat === card.id;
            return (
              <button
                key={card.id}
                type="button"
                disabled={downloadingFormat !== null}
                onClick={() => handleDownloadFormat(card.id)}
                className="rounded-xl p-3 bg-[#07122a] border border-white/10 hover:border-sky-400/55 hover:bg-[#0d2148] disabled:opacity-55 text-left transition-all flex flex-col justify-between gap-2 group"
              >
                <div className="flex items-center justify-between gap-1.5">
                  {card.icon}
                  <span className="font-mono text-[10px] text-slate-400 group-hover:text-sky-300">
                    {card.ext}
                  </span>
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">{card.label}</p>
                  <p className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">{card.hint}</p>
                </div>
                <div className="flex items-center justify-between text-[10px] pt-1.5 border-t border-white/[0.06] text-sky-300">
                  <span className="tabular-nums">{card.sizeLabel}</span>
                  {isBusy ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Download className="w-3 h-3" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Environment Selection & Safeguards */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className="xl:col-span-7 panel-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-sky-400" />
              Target Environment &amp; Safeguards
            </h3>
            <span className="text-[11px] font-mono text-slate-400">{targetMeta.endpoint}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(['local', 'staging', 'production'] as DeployTarget[]).map((env) => {
              const info = TARGET_INFO[env];
              const isSelected = target === env;
              return (
                <button
                  key={env}
                  type="button"
                  onClick={() => handleTargetChange(env)}
                  className={`rounded-xl p-3.5 border text-left transition-all ${
                    isSelected
                      ? 'bg-sky-500/18 border-sky-400/60 text-white'
                      : 'bg-[#07122a] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold">{info.label}</span>
                    {info.requiresGate8 && !gate8Approved && (
                      <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    )}
                  </div>
                  <p className="text-[10.5px] text-slate-400 mt-1 line-clamp-2">{info.note}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Release Tag
              </label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="v1.0.0"
                className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Release Note
              </label>
              <input
                type="text"
                value={releaseNote}
                onChange={(e) => setReleaseNote(e.target.value)}
                placeholder="Summary of changes in this build..."
                className="w-full h-9 px-3 rounded-lg bg-[#07122a] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] pt-1 text-xs">
            {[
              {
                label: 'Run unittest suite (AC1–AC8) before deploy',
                checked: runTestsFirst,
                toggle: () => setRunTestsFirst((v) => !v),
              },
              {
                label: 'Create verified SQLite backup snapshot pre-deploy',
                checked: backupBeforeDeploy,
                toggle: () => setBackupBeforeDeploy((v) => !v),
              },
              {
                label: 'Keep TelegramSender mocked (OutboxSender active)',
                checked: keepTelegramMocked,
                toggle: () => setKeepTelegramMocked((v) => !v),
              },
            ].map((item) => (
              <label
                key={item.label}
                className="py-2.5 flex items-center justify-between gap-3 cursor-pointer"
              >
                <span className="text-slate-200">{item.label}</span>
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={item.toggle}
                  className="w-4 h-4 accent-sky-500 rounded"
                />
              </label>
            ))}
          </div>

          {productionBlocked && (
            <div className="px-4 py-3 rounded-xl bg-amber-500/12 border border-amber-400/35 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  {gate8Ready ? (
                    <>
                      All pre-release checks passed. Sign off <strong>Gate #8 (Human Release Approval)</strong> to unlock Production release.
                    </>
                  ) : (
                    <>
                      Production release and <strong>Gate #8 approval</strong> are locked until Stages 1–7 are completed ({completedStagesBeforeGate8}/7) and all AC1–AC8 verdicts pass ({passedAcs}/{acs.length}
                      {blockedAcs > 0 ? `, ${blockedAcs} blocked` : ''}).
                    </>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!gate8Ready && completedStagesBeforeGate8 < 7 && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('gates')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#07122a] border border-sky-400/40 text-sky-200 font-medium hover:bg-[#0d224c] whitespace-nowrap"
                  >
                    Open Live Staging
                  </button>
                )}
                {!gate8Ready && (passedAcs < acs.length || blockedAcs > 0) && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('quality')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#07122a] border border-sky-400/40 text-sky-200 font-medium hover:bg-[#0d224c] whitespace-nowrap"
                  >
                    Open QA &amp; AC1–AC8
                  </button>
                )}
                <button
                  type="button"
                  disabled={!gate8Ready}
                  onClick={onApproveGate8}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/25 border border-amber-400/50 text-amber-100 font-semibold hover:bg-amber-500/35 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  Approve Gate #8
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Pre-Flight Readiness Checklist */}
        <section className="xl:col-span-5 panel-surface rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
            Pre-Flight Readiness Checks
          </h3>

          <div className="divide-y divide-white/[0.06]">
            {checklist.map((chk) => (
              <div key={chk.id} className="py-3 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  {chk.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  ) : (
                    <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">{chk.label}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{chk.detail}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab(chk.actionTab)}
                  className="text-[11px] font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap shrink-0"
                >
                  {chk.actionLabel}
                </button>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-white/[0.08] text-[11px] text-slate-400 flex items-center justify-between tabular-nums">
            <span>Enabled optional integrations</span>
            <span className="font-mono text-sky-300">
              {enabledIntegrations.length} / {integrations.length}
            </span>
          </div>
        </section>
      </div>

      {/* Generated Commands & .env.example */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="panel-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-sky-400" />
              Deployment Commands &amp; Rollback
            </h3>
            <button
              type="button"
              onClick={() => handleCopy('cmds', runCommands)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:border-sky-400/50 inline-flex items-center gap-1"
            >
              {copiedKey === 'cmds' ? (
                <ClipboardCheck className="w-3 h-3 text-emerald-300" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              {copiedKey === 'cmds' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="rounded-xl bg-[#050d21] border border-white/10 p-4 text-[11.5px] leading-relaxed text-slate-200 font-mono whitespace-pre-wrap overflow-x-auto">
            {runCommands}
          </pre>

          <div className="pt-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-rose-200">Rollback Command</span>
              <button
                type="button"
                onClick={() => handleCopy('rollback', rollbackCommand)}
                className="text-[11px] text-sky-300 hover:text-sky-200 font-medium"
              >
                {copiedKey === 'rollback' ? 'Copied' : 'Copy rollback'}
              </button>
            </div>
            <pre className="rounded-lg bg-[#050d21] border border-rose-400/20 p-2.5 text-[11px] text-rose-100/90 font-mono whitespace-pre-wrap overflow-x-auto">
              {rollbackCommand}
            </pre>
          </div>
        </section>

        <section className="panel-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Generated .env.example</h3>
            <button
              type="button"
              onClick={() => handleCopy('env', envTemplate)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#07122a] border border-white/15 text-slate-200 hover:border-sky-400/50 inline-flex items-center gap-1"
            >
              {copiedKey === 'env' ? (
                <ClipboardCheck className="w-3 h-3 text-emerald-300" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              {copiedKey === 'env' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="rounded-xl bg-[#050d21] border border-white/10 p-4 text-[11.5px] leading-relaxed text-emerald-200/90 font-mono whitespace-pre-wrap overflow-x-auto">
            {envTemplate}
          </pre>
        </section>
      </div>

      {/* Deployment History */}
      <section className="panel-surface rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">Deployment History</h3>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {history.length} run{history.length === 1 ? '' : 's'}
          </span>
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl bg-[#07122a] border border-white/[0.08] py-7 text-center text-xs text-slate-400">
            No deployments or exports recorded yet. Set your address and destination above, then export or run a deploy check.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {history.map((rec) => (
              <div
                key={rec.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-sky-300">{rec.version}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-white font-medium">{TARGET_INFO[rec.target].label}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span
                      className={
                        rec.status === 'Deployed'
                          ? 'text-emerald-300 font-semibold'
                          : rec.status === 'Rolled Back'
                          ? 'text-rose-300 font-semibold'
                          : rec.status === 'Exported'
                          ? 'text-amber-300 font-semibold'
                          : 'text-sky-200 font-medium'
                      }
                    >
                      {rec.status}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-slate-400 tabular-nums">{rec.timestamp}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                    {rec.summary} — {rec.releaseNote}
                  </p>
                  <p className="text-[10.5px] font-mono text-slate-500 mt-0.5 truncate">
                    Target: {rec.deployAddress} · Dest: {rec.outputPath}
                  </p>
                </div>

                {rec.status !== 'Rolled Back' && (
                  <button
                    type="button"
                    onClick={() => handleRollbackRecord(rec.id)}
                    className="px-2.5 py-1 rounded-lg border border-white/15 text-[11px] text-slate-200 hover:border-rose-400/45 hover:text-rose-200 inline-flex items-center gap-1 shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Rollback
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
