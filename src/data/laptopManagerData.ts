export type LaptopNavId =
  | 'diagnostics'
  | 'overview'
  | 'system-monitor'
  | 'performance'
  | 'storage'
  | 'applications'
  | 'security'
  | 'battery'
  | 'network'
  | 'windows'
  | 'fix-repair'
  | 'fixer'
  | 'command-center'
  | 'automation'
  | 'telegram'
  | 'logs'
  | 'settings';

export type LaptopRiskLevel = 'safe_auto' | 'requires_approval';

export type LaptopRepairCategory =
  | 'Windows System Repair'
  | 'Performance Repair'
  | 'RAM and Resource Management'
  | 'Disk and Storage Repair'
  | 'Network and Internet Repair'
  | 'Application Error Repair'
  | 'Windows Update Repair'
  | 'Driver Troubleshooting'
  | 'Security Configuration Repair'
  | 'Startup and Boot Troubleshooting';

export interface LaptopAllowlistAction {
  id: string;
  label: string;
  category: LaptopRepairCategory;
  module: LaptopNavId;
  riskLevel: LaptopRiskLevel;
  utility: string;
  commandPreview: string;
  description: string;
  verificationHint: string;
  timeoutSec: number;
  supportsRestorePoint?: boolean;
}

export interface LaptopTelemetrySnapshot {
  capturedAt: string;
  hostname?: string | null;
  osName?: string | null;
  osVersion?: string | null;
  uptimeSeconds?: number | null;
  cpuPercent?: number | null;
  cpuCores?: number | null;
  cpuFreqMhz?: number | null;
  cpuTempC?: number | null;
  ramPercent?: number | null;
  ramUsedGb?: number | null;
  ramTotalGb?: number | null;
  gpuPercent?: number | null;
  gpuTempC?: number | null;
  gpuName?: string | null;
  diskPercent?: number | null;
  diskUsedGb?: number | null;
  diskFreeGb?: number | null;
  diskTotalGb?: number | null;
  batteryPercent?: number | null;
  batteryCharging?: boolean | null;
  batteryHealthPercent?: number | null;
  batteryCycles?: number | null;
  internetConnected?: boolean | null;
  wifiSsid?: string | null;
  latencyMs?: number | null;
  dnsStatus?: string | null;
  defenderEnabled?: boolean | null;
  firewallEnabled?: boolean | null;
  overallHealthScore?: number | null;
  overallHealthLabel?: 'Healthy' | 'Attention' | 'Critical' | 'Unknown';
  processes?: Array<{
    pid: number;
    name: string;
    cpuPercent: number;
    memoryMb: number;
    memoryPercent: number;
    status: string;
  }>;
  startupApps?: Array<{
    name: string;
    command: string;
    location: string;
    enabled: boolean;
  }>;
  installedApps?: Array<{
    name: string;
    version: string;
    publisher?: string;
    availableVersion?: string;
    outdated?: boolean;
  }>;
  services?: Array<{
    name: string;
    displayName: string;
    status: string;
    startType?: string;
  }>;
  eventErrors?: Array<{
    time: string;
    source: string;
    eventId: number;
    level: string;
    message: string;
  }>;
  drivers?: Array<{
    name: string;
    provider?: string;
    version?: string;
    date?: string;
    status: string;
  }>;
  pendingUpdates?: Array<{
    title: string;
    kb?: string;
    severity?: string;
  }>;
  largeFiles?: Array<{
    path: string;
    sizeMb: number;
    modifiedAt: string;
  }>;
  duplicateGroups?: Array<{
    hash: string;
    sizeMb: number;
    paths: string[];
  }>;
  securityAlerts?: Array<{
    id: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    title: string;
    detail: string;
  }>;
  detectedIssues?: Array<{
    id: string;
    category: LaptopRepairCategory;
    severity: 'info' | 'warning' | 'critical';
    title: string;
    rootCause: string;
    recommendedActionId: string;
  }>;
}

export interface LaptopActivityLog {
  id: string;
  timestamp: string;
  kind:
    | 'telemetry'
    | 'diagnosis'
    | 'repair'
    | 'approval'
    | 'command'
    | 'security'
    | 'telegram'
    | 'schedule'
    | 'file';
  severity: 'info' | 'success' | 'warning' | 'error';
  actor: string;
  action: string;
  detail: string;
  status: 'Completed' | 'Blocked' | 'Pending Approval' | 'Failed' | 'Info';
}

export interface LaptopRepairTicket {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  category: LaptopRepairCategory;
  severity: 'low' | 'medium' | 'high' | 'critical';
  rootCause: string;
  actionId: string;
  commandPreview: string;
  riskLevel: LaptopRiskLevel;
  status:
    | 'Detected'
    | 'Awaiting Approval'
    | 'Approved'
    | 'Running'
    | 'Verified Fixed'
    | 'Failed'
    | 'Rejected';
  restorePointCreated?: boolean;
  executionOutput?: string;
  verificationResult?: string;
}

export interface LaptopScheduleItem {
  id: string;
  name: string;
  description: string;
  frequencyLabel: string;
  intervalMinutes: number;
  actionId: string;
  enabled: boolean;
  notifyTelegram: boolean;
  lastRunAt?: string | null;
}

export interface LaptopTelegramSettings {
  notifyCriticalErrors: boolean;
  notifyHighResource: boolean;
  notifyLowDisk: boolean;
  notifyLowBattery: boolean;
  notifySecurityAlerts: boolean;
  notifyRepairResults: boolean;
  notifyScheduledReports: boolean;
  allowAuthorizedCommands: boolean;
}

export interface LaptopCommandResult {
  id: string;
  timestamp: string;
  userCommand: string;
  module: LaptopNavId;
  analysis: string;
  detectedProblem: string;
  recommendedSolution: string;
  proposedActions: Array<{
    actionId: string;
    label: string;
    commandPreview: string;
    riskLevel: LaptopRiskLevel;
    reason: string;
  }>;
  blockedItems: string[];
  executionStatus: string;
  verificationResult: string;
  sourceModel?: string;
}

export interface FixerLlmIntegration {
  key: string;
  provider: string;
  model: string;
  configured: boolean;
  connected: boolean;
  source: 'env-row' | 'server-env' | 'both';
}

export interface FixerLoopStep {
  step: 'Analyze' | 'Plan' | 'Execute' | 'Observe' | 'Evaluate' | 'Correct' | 'Validate' | 'Report';
  status: 'completed' | 'gated' | 'skipped' | 'attention';
  summary: string;
}

export interface FixerRunResult {
  id: string;
  timestamp: string;
  mission: string;
  rootCause: string;
  fixPlan: string;
  selfCorrection: string;
  verificationSummary: string;
  confidence: 'High' | 'Medium' | 'Low';
  loopSteps: FixerLoopStep[];
  proposedActions: Array<{
    actionId: string;
    label: string;
    commandPreview: string;
    riskLevel: LaptopRiskLevel;
    reason: string;
  }>;
  blockedItems: string[];
  llmUsed: {
    key: string;
    provider: string;
    model: string;
  };
}

export const LAPTOP_REPAIR_CATEGORIES: LaptopRepairCategory[] = [
  'Windows System Repair',
  'Performance Repair',
  'RAM and Resource Management',
  'Disk and Storage Repair',
  'Network and Internet Repair',
  'Application Error Repair',
  'Windows Update Repair',
  'Driver Troubleshooting',
  'Security Configuration Repair',
  'Startup and Boot Troubleshooting',
];

export const LAPTOP_EXAMPLE_COMMANDS: string[] = [
  "Analyze my laptop's overall condition.",
  'Why is my laptop running slowly?',
  'Find applications consuming too much RAM.',
  'Check my battery health.',
  'Clean unnecessary temporary files.',
  'Check my internet connection.',
  'Find and fix Windows errors.',
  'Diagnose my laptop and repair detected problems.',
  'Check whether my drivers need updating.',
  'Generate my laptop health report.',
];

export const LAPTOP_ALLOWLIST_ACTIONS: LaptopAllowlistAction[] = [
  {
    id: 'sys_health_snapshot',
    label: 'Full System Health Snapshot',
    category: 'Performance Repair',
    module: 'overview',
    riskLevel: 'safe_auto',
    utility: 'psutil + WMI/CIM',
    commandPreview: 'Read CPU, RAM, GPU, disk, temp, battery, network, OS uptime',
    description: 'Collects live system telemetry without modifying files or settings.',
    verificationHint: 'Confirm snapshot timestamp updated with current laptop values.',
    timeoutSec: 20,
  },
  {
    id: 'proc_top_consumers',
    label: 'Analyze High CPU/RAM Processes',
    category: 'RAM and Resource Management',
    module: 'performance',
    riskLevel: 'safe_auto',
    utility: 'psutil Process Inspector',
    commandPreview: 'List top 25 processes sorted by CPU and working-set memory',
    description: 'Identifies memory-heavy and background apps slowing the laptop.',
    verificationHint: 'Review process list sorted by memory usage.',
    timeoutSec: 15,
  },
  {
    id: 'startup_audit',
    label: 'Audit Startup Applications',
    category: 'Startup and Boot Troubleshooting',
    module: 'performance',
    riskLevel: 'safe_auto',
    utility: 'PowerShell CIM',
    commandPreview: 'Get-CimInstance Win32_StartupCommand',
    description: 'Lists auto-start programs affecting boot time (read-only).',
    verificationHint: 'Confirm startup item count matches Task Manager Startup tab.',
    timeoutSec: 20,
  },
  {
    id: 'temp_cleanup_safe',
    label: 'Clean Approved Temp Directories',
    category: 'Disk and Storage Repair',
    module: 'storage',
    riskLevel: 'safe_auto',
    utility: 'Python Safe Cleaner',
    commandPreview: 'Remove expired files inside %TEMP% only (never user documents)',
    description: 'Safely removes stale temporary cache files inside approved temp directories.',
    verificationHint: 'Compare free storage before and after cleanup.',
    timeoutSec: 60,
  },
  {
    id: 'storage_scan_large',
    label: 'Scan Large & Duplicate Files',
    category: 'Disk and Storage Repair',
    module: 'storage',
    riskLevel: 'safe_auto',
    utility: 'Python SHA-256 Scanner',
    commandPreview: 'Scan approved directories for files > 250 MB and identical hashes',
    description: 'Read-only scan restricted strictly to approved user directories.',
    verificationHint: 'Verify returned paths stay within authorized base folders.',
    timeoutSec: 90,
  },
  {
    id: 'battery_report',
    label: 'Generate Windows Battery Report',
    category: 'Performance Repair',
    module: 'battery',
    riskLevel: 'safe_auto',
    utility: 'powercfg',
    commandPreview: 'powercfg /batteryreport /output <approved_dir>\\battery-report.html',
    description: 'Calculates design capacity vs full-charge capacity and cycle health.',
    verificationHint: 'Confirm battery health percentage and report file generation.',
    timeoutSec: 30,
  },
  {
    id: 'net_diagnostics',
    label: 'Run Non-Destructive Network & DNS Check',
    category: 'Network and Internet Repair',
    module: 'network',
    riskLevel: 'safe_auto',
    utility: 'PowerShell NetTCPIP',
    commandPreview: 'Test-Connection + Resolve-DnsName + Get-NetAdapter',
    description: 'Tests connectivity, Wi-Fi adapter status, latency, and DNS resolution.',
    verificationHint: 'Verify DNS resolution succeeds and latency is reported.',
    timeoutSec: 30,
  },
  {
    id: 'security_audit',
    label: 'Check Windows Defender & Firewall',
    category: 'Security Configuration Repair',
    module: 'security',
    riskLevel: 'safe_auto',
    utility: 'PowerShell Defender',
    commandPreview: 'Get-MpComputerStatus; Get-NetFirewallProfile',
    description: 'Verifies real-time protection, signature age, and firewall profiles.',
    verificationHint: 'Confirm Defender real-time protection and firewall state.',
    timeoutSec: 25,
  },
  {
    id: 'event_log_scan',
    label: 'Analyze Windows Event Viewer Errors',
    category: 'Windows System Repair',
    module: 'windows',
    riskLevel: 'safe_auto',
    utility: 'PowerShell Get-WinEvent',
    commandPreview: 'Get-WinEvent -LogName System,Application -MaxEvents 40 (Error/Critical)',
    description: 'Reads recent critical system and application crash events.',
    verificationHint: 'Review correlated Event IDs and root-cause sources.',
    timeoutSec: 30,
  },
  {
    id: 'driver_update_check',
    label: 'Inspect Drivers & Windows Updates',
    category: 'Driver Troubleshooting',
    module: 'windows',
    riskLevel: 'safe_auto',
    utility: 'PowerShell PnP + CIM',
    commandPreview: 'Get-PnpDevice -Status Error; Get-CimInstance Win32_PnPSignedDriver',
    description: 'Checks driver errors, versions, and pending Windows Update metadata.',
    verificationHint: 'Confirm zero devices in Error status or review flagged drivers.',
    timeoutSec: 40,
  },
  {
    id: 'apps_inventory',
    label: 'Inventory Installed & Outdated Apps',
    category: 'Application Error Repair',
    module: 'applications',
    riskLevel: 'safe_auto',
    utility: 'winget',
    commandPreview: 'winget list --accept-source-agreements; winget upgrade',
    description: 'Reads installed app versions and identifies available updates.',
    verificationHint: 'Confirm outdated count reflects winget upgrade output.',
    timeoutSec: 60,
  },
  {
    id: 'dns_flush',
    label: 'Flush DNS Resolver Cache',
    category: 'Network and Internet Repair',
    module: 'network',
    riskLevel: 'requires_approval',
    utility: 'ipconfig',
    commandPreview: 'ipconfig /flushdns',
    description: 'Clears stale DNS cache entries causing lookup failures or broken sites.',
    verificationHint: 'Re-run Resolve-DnsName to verify hostname resolution.',
    timeoutSec: 20,
  },
  {
    id: 'net_reset_winsock',
    label: 'Reset Network Stack (Winsock)',
    category: 'Network and Internet Repair',
    module: 'network',
    riskLevel: 'requires_approval',
    utility: 'netsh',
    commandPreview: 'netsh winsock reset',
    description: 'Repairs corrupted Windows network sockets; restart required after.',
    verificationHint: 'Confirm network connectivity after reboot.',
    timeoutSec: 30,
    supportsRestorePoint: true,
  },
  {
    id: 'sfc_scannow',
    label: 'Run System File Checker (SFC)',
    category: 'Windows System Repair',
    module: 'fix-repair',
    riskLevel: 'requires_approval',
    utility: 'SFC /scannow',
    commandPreview: 'sfc /scannow',
    description: 'Scans and repairs corrupted protected Windows system files.',
    verificationHint: 'Check CBS.log summary reports zero unrepairable files.',
    timeoutSec: 600,
    supportsRestorePoint: true,
  },
  {
    id: 'dism_restorehealth',
    label: 'Repair Windows Image (DISM)',
    category: 'Windows System Repair',
    module: 'fix-repair',
    riskLevel: 'requires_approval',
    utility: 'DISM',
    commandPreview: 'DISM /Online /Cleanup-Image /RestoreHealth',
    description: 'Repairs the Windows component store before running SFC.',
    verificationHint: 'Confirm DISM reports "The restore operation completed successfully."',
    timeoutSec: 900,
    supportsRestorePoint: true,
  },
  {
    id: 'chkdsk_scan',
    label: 'Online Disk Check (CHKDSK /scan)',
    category: 'Disk and Storage Repair',
    module: 'storage',
    riskLevel: 'requires_approval',
    utility: 'CHKDSK',
    commandPreview: 'chkdsk C: /scan',
    description: 'Checks NTFS filesystem integrity without taking the drive offline.',
    verificationHint: 'Confirm zero filesystem corruption errors found.',
    timeoutSec: 600,
    supportsRestorePoint: true,
  },
  {
    id: 'windows_update_repair',
    label: 'Repair Windows Update Components',
    category: 'Windows Update Repair',
    module: 'windows',
    riskLevel: 'requires_approval',
    utility: 'PowerShell Services',
    commandPreview: 'Restart wuauserv, cryptSvc, bits, msiserver services safely',
    description: 'Resets stalled Windows Update services without deleting user data.',
    verificationHint: 'Confirm all four update services report Running status.',
    timeoutSec: 90,
    supportsRestorePoint: true,
  },
  {
    id: 'defender_quick_scan',
    label: 'Run Windows Defender Quick Scan',
    category: 'Security Configuration Repair',
    module: 'security',
    riskLevel: 'requires_approval',
    utility: 'Windows Defender',
    commandPreview: 'Start-MpScan -ScanType QuickScan',
    description: 'Runs an official Microsoft Defender malware scan on active locations.',
    verificationHint: 'Verify zero active threats in Get-MpThreatDetection.',
    timeoutSec: 300,
  },
  {
    id: 'app_terminate',
    label: 'Close Unresponsive Process (by PID)',
    category: 'Application Error Repair',
    module: 'applications',
    riskLevel: 'requires_approval',
    utility: 'psutil Terminate',
    commandPreview: 'Stop-Process -Id <approved_pid>',
    description: 'Safely terminates an explicitly approved non-system process.',
    verificationHint: 'Confirm PID is no longer present in active process list.',
    timeoutSec: 15,
  },
  {
    id: 'create_restore_point',
    label: 'Create Windows System Restore Point',
    category: 'Windows System Repair',
    module: 'fix-repair',
    riskLevel: 'requires_approval',
    utility: 'PowerShell Checkpoint-Computer',
    commandPreview: 'Checkpoint-Computer -Description "ElFabriX Pre-Repair Backup"',
    description: 'Creates a Windows rollback point before sensitive repairs.',
    verificationHint: 'Verify restore point appears in Get-ComputerRestorePoint.',
    timeoutSec: 120,
  },
];

export const DEFAULT_LAPTOP_SCHEDULES: LaptopScheduleItem[] = [
  {
    id: 'sched-health-30m',
    name: 'System Health Check',
    description: 'Checks CPU, RAM, disk, temperature, battery, and internet connectivity.',
    frequencyLabel: 'Every 30 minutes',
    intervalMinutes: 30,
    actionId: 'sys_health_snapshot',
    enabled: true,
    notifyTelegram: true,
    lastRunAt: null,
  },
  {
    id: 'sched-battery',
    name: 'Battery & Power Monitoring',
    description: 'Tracks charge level, wear percentage, and alerts when battery is low.',
    frequencyLabel: 'Every 60 minutes',
    intervalMinutes: 60,
    actionId: 'battery_report',
    enabled: true,
    notifyTelegram: true,
    lastRunAt: null,
  },
  {
    id: 'sched-storage',
    name: 'Storage Threshold Monitor',
    description: 'Monitors available disk capacity and scans for oversized temp caches.',
    frequencyLabel: 'Every 6 hours',
    intervalMinutes: 360,
    actionId: 'storage_scan_large',
    enabled: true,
    notifyTelegram: true,
    lastRunAt: null,
  },
  {
    id: 'sched-performance',
    name: 'Performance & RAM Audit',
    description: 'Flags runaway CPU or memory-intensive processes before slowdowns worsen.',
    frequencyLabel: 'Every 2 hours',
    intervalMinutes: 120,
    actionId: 'proc_top_consumers',
    enabled: true,
    notifyTelegram: false,
    lastRunAt: null,
  },
  {
    id: 'sched-security',
    name: 'Security & Defender Check',
    description: 'Verifies Windows Defender protection, signature freshness, and firewall.',
    frequencyLabel: 'Every 4 hours',
    intervalMinutes: 240,
    actionId: 'security_audit',
    enabled: true,
    notifyTelegram: true,
    lastRunAt: null,
  },
  {
    id: 'sched-daily-report',
    name: 'Daily System Health Report',
    description: 'Compiles an executive health digest and sends it via Telegram.',
    frequencyLabel: 'Daily (08:00 AM)',
    intervalMinutes: 1440,
    actionId: 'sys_health_snapshot',
    enabled: true,
    notifyTelegram: true,
    lastRunAt: null,
  },
  {
    id: 'sched-weekly-cleanup',
    name: 'Weekly Temp File Cleanup',
    description: 'Clears stale cache files strictly inside approved temporary folders.',
    frequencyLabel: 'Weekly (Sunday)',
    intervalMinutes: 10080,
    actionId: 'temp_cleanup_safe',
    enabled: false,
    notifyTelegram: true,
    lastRunAt: null,
  },
  {
    id: 'sched-backup-monitor',
    name: 'Backup & Event Log Check',
    description: 'Monitors critical Windows Event Viewer errors and restore point readiness.',
    frequencyLabel: 'Daily (06:00 PM)',
    intervalMinutes: 1440,
    actionId: 'event_log_scan',
    enabled: true,
    notifyTelegram: true,
    lastRunAt: null,
  },
];

export const DEFAULT_TELEGRAM_SETTINGS: LaptopTelegramSettings = {
  notifyCriticalErrors: true,
  notifyHighResource: true,
  notifyLowDisk: true,
  notifyLowBattery: true,
  notifySecurityAlerts: true,
  notifyRepairResults: true,
  notifyScheduledReports: true,
  allowAuthorizedCommands: true,
};

export function findAllowlistAction(actionId: string): LaptopAllowlistAction | undefined {
  return LAPTOP_ALLOWLIST_ACTIONS.find((a) => a.id === actionId);
}

export function formatUptime(seconds?: number | null): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds) || seconds < 0) {
    return '—';
  }
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}
