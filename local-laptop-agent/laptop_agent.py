"""
ElFabriX AI Laptop Manager — Secure Local Windows Execution Agent
Connects the ElFabriX web dashboard to real laptop telemetry, diagnostics,
safe file management, and allowlisted repair utilities via Python, PowerShell,
WMI/CIM, psutil, and SQLite audit logging.

Run on Windows:
    pip install -r requirements.txt
    set LAPTOP_ALLOWED_ORIGIN=https://your-dashboard-url.run.app
    python laptop_agent.py
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import platform
import secrets
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

try:
    import psutil
except ImportError:
    print("Missing dependency: psutil. Install with: pip install psutil", file=sys.stderr)
    sys.exit(1)

PORT = int(os.environ.get("LAPTOP_AGENT_PORT", "8787"))
HOST = os.environ.get("LAPTOP_AGENT_HOST", "127.0.0.1")
AGENT_TOKEN = os.environ.get("LAPTOP_AGENT_TOKEN", "").strip()
if not AGENT_TOKEN:
    AGENT_TOKEN = secrets.token_urlsafe(32)
    print("\n[ElFabriX Local Agent] Generated ephemeral session token (paste in Dashboard > Settings):")
    print(f"  {AGENT_TOKEN}\n")

def _normalize_origin(raw: str) -> str:
    cleaned = raw.strip().rstrip("/")
    if not cleaned:
        return ""
    parsed = urlparse(cleaned)
    if parsed.scheme and parsed.netloc:
        return f"{parsed.scheme.lower()}://{parsed.netloc.lower()}"
    return cleaned.lower()


ALLOWED_ORIGINS = {
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    # Production dashboard origins — allowed out of the box so the
    # "Connect & Verify Live Telemetry" pairing works without extra env setup.
    "https://elfabrix.com",
    "https://www.elfabrix.com",
}
extra_origin = os.environ.get("LAPTOP_ALLOWED_ORIGIN", "").strip()
if extra_origin:
    for item in extra_origin.split(","):
        normalized = _normalize_origin(item)
        if normalized:
            ALLOWED_ORIGINS.add(normalized)

USER_HOME = Path.home()
raw_approved = os.environ.get("LAPTOP_APPROVED_DIRS", "").strip()
if raw_approved:
    APPROVED_DIRS = [Path(p.strip()).resolve() for p in raw_approved.split(";") if p.strip()]
else:
    APPROVED_DIRS = [
        (USER_HOME / "Downloads").resolve(),
        (USER_HOME / "Documents").resolve(),
        (USER_HOME / "Desktop").resolve(),
    ]

DB_PATH = Path(os.environ.get("LAPTOP_DB_PATH", str(Path(__file__).parent / "laptop_manager.db")))
IS_WINDOWS = platform.system().lower() == "windows"


def init_db() -> None:
    conn = sqlite3.connect(DB_PATH)
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS activity_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                kind TEXT NOT NULL,
                severity TEXT NOT NULL,
                action TEXT NOT NULL,
                detail TEXT NOT NULL,
                status TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS repair_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                action_id TEXT NOT NULL,
                approved INTEGER NOT NULL,
                restore_point INTEGER NOT NULL,
                return_code INTEGER,
                output TEXT,
                verification TEXT
            )
            """
        )
        conn.commit()
    finally:
        conn.close()


def log_event(kind: str, severity: str, action: str, detail: str, status: str) -> None:
    ts = datetime.now(timezone.utc).isoformat()
    conn = sqlite3.connect(DB_PATH)
    try:
        conn.execute(
            "INSERT INTO activity_logs (timestamp, kind, severity, action, detail, status) VALUES (?, ?, ?, ?, ?, ?)",
            (ts, kind, severity, action[:160], detail[:2000], status),
        )
        conn.commit()
    finally:
        conn.close()


def run_cmd(argv: List[str], timeout: int = 30) -> Tuple[int, str, str]:
    try:
        proc = subprocess.run(
            argv,
            shell=False,
            capture_output=True,
            text=True,
            timeout=timeout,
            encoding="utf-8",
            errors="replace",
        )
        return proc.returncode, proc.stdout.strip(), proc.stderr.strip()
    except subprocess.TimeoutExpired:
        return 124, "", f"Command timed out after {timeout}s."
    except FileNotFoundError as exc:
        return 127, "", f"Utility not found: {exc}"
    except Exception as exc:
        return 1, "", str(exc)


def run_ps(script: str, timeout: int = 30) -> Tuple[int, str, str]:
    if not IS_WINDOWS:
        return 127, "", "PowerShell Windows diagnostics require a Windows laptop."
    return run_cmd(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
        timeout=timeout,
    )


def resolve_authorized_path(raw_path: str) -> Optional[Path]:
    try:
        target = Path(raw_path).resolve()
    except Exception:
        return None
    target_str = str(target)
    cmp_target = target_str.lower() if IS_WINDOWS else target_str
    for base in APPROVED_DIRS:
        base_str = str(base)
        cmp_base = base_str.lower() if IS_WINDOWS else base_str
        if cmp_target == cmp_base or cmp_target.startswith(cmp_base + os.sep):
            return target
    return None


def get_gpu_metrics() -> Dict[str, Any]:
    rc, out, _ = run_cmd(
        ["nvidia-smi", "--query-gpu=name,utilization.gpu,temperature.gpu", "--format=csv,noheader,nounits"],
        timeout=5,
    )
    if rc == 0 and out:
        first_line = out.splitlines()[0]
        parts = [p.strip() for p in first_line.split(",")]
        if len(parts) >= 3:
            try:
                return {
                    "gpuName": parts[0],
                    "gpuPercent": float(parts[1]),
                    "gpuTempC": float(parts[2]),
                }
            except ValueError:
                pass
    return {"gpuName": None, "gpuPercent": None, "gpuTempC": None}


def get_cpu_temp() -> Optional[float]:
    if IS_WINDOWS:
        rc, out, _ = run_ps(
            "Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction SilentlyContinue | "
            "Select-Object -First 1 -ExpandProperty CurrentTemperature",
            timeout=6,
        )
        if rc == 0 and out.strip().isdigit():
            kelvin_tenths = int(out.strip())
            celsius = (kelvin_tenths / 10.0) - 273.15
            if 0 < celsius < 120:
                return round(celsius, 1)
        return None
    try:
        temps = psutil.sensors_temperatures()
        if temps:
            for entries in temps.values():
                if entries:
                    return round(entries[0].current, 1)
    except Exception:
        pass
    return None


def get_network_metrics() -> Dict[str, Any]:
    connected = False
    latency_ms: Optional[float] = None
    dns_status = "Unknown"
    wifi_ssid: Optional[str] = None

    try:
        socket.gethostbyname("www.msftconnecttest.com")
        dns_status = "Healthy"
    except Exception:
        dns_status = "DNS Failed"

    try:
        t0 = time.perf_counter()
        with socket.create_connection(("1.1.1.1", 443), timeout=3):
            latency_ms = round((time.perf_counter() - t0) * 1000, 1)
            connected = True
    except Exception:
        connected = False

    if IS_WINDOWS:
        rc, out, _ = run_cmd(["netsh", "wlan", "show", "interfaces"], timeout=5)
        if rc == 0:
            for line in out.splitlines():
                if line.strip().startswith("SSID") and "BSSID" not in line and ":" in line:
                    wifi_ssid = line.split(":", 1)[1].strip() or None
                    break

    return {
        "internetConnected": connected,
        "latencyMs": latency_ms,
        "dnsStatus": dns_status,
        "wifiSsid": wifi_ssid,
    }


def get_security_metrics() -> Dict[str, Any]:
    if not IS_WINDOWS:
        return {"defenderEnabled": None, "firewallEnabled": None, "securityAlerts": []}
    script = (
        "$mp = Get-MpComputerStatus -ErrorAction SilentlyContinue; "
        "$fw = Get-NetFirewallProfile -ErrorAction SilentlyContinue; "
        "@{ defender = [bool]$mp.RealTimeProtectionEnabled; "
        "firewall = [bool](($fw | Where-Object { $_.Enabled }).Count -gt 0) } | ConvertTo-Json -Compress"
    )
    rc, out, _ = run_ps(script, timeout=12)
    alerts = []
    if rc == 0 and out:
        try:
            data = json.loads(out)
            if not data.get("defender"):
                alerts.append({
                    "id": "alert-defender-off",
                    "severity": "critical",
                    "title": "Windows Defender Real-Time Protection Off",
                    "detail": "Enable Microsoft Defender real-time protection immediately.",
                })
            if not data.get("firewall"):
                alerts.append({
                    "id": "alert-firewall-off",
                    "severity": "high",
                    "title": "Windows Firewall Profile Disabled",
                    "detail": "Verify Domain, Private, and Public firewall profiles are enabled.",
                })
            return {
                "defenderEnabled": bool(data.get("defender")),
                "firewallEnabled": bool(data.get("firewall")),
                "securityAlerts": alerts,
            }
        except json.JSONDecodeError:
            pass
    return {"defenderEnabled": None, "firewallEnabled": None, "securityAlerts": alerts}


def get_top_processes(limit: int = 20) -> List[Dict[str, Any]]:
    procs = []
    for p in psutil.process_iter(["pid", "name", "cpu_percent", "memory_info", "memory_percent", "status"]):
        try:
            info = p.info
            mem_mb = (info["memory_info"].rss / (1024 * 1024)) if info.get("memory_info") else 0.0
            procs.append({
                "pid": int(info["pid"]),
                "name": str(info.get("name") or "unknown"),
                "cpuPercent": round(float(info.get("cpu_percent") or 0.0), 1),
                "memoryMb": round(mem_mb, 1),
                "memoryPercent": round(float(info.get("memory_percent") or 0.0), 1),
                "status": str(info.get("status") or "running"),
            })
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    procs.sort(key=lambda item: (item["memoryMb"], item["cpuPercent"]), reverse=True)
    return procs[:limit]


def get_battery_health() -> Optional[float]:
    if not IS_WINDOWS:
        return None
    script = (
        "$b = Get-CimInstance -Namespace root/wmi -ClassName BatteryStaticData -ErrorAction SilentlyContinue | Select-Object -First 1; "
        "$f = Get-CimInstance -Namespace root/wmi -ClassName BatteryFullChargedCapacity -ErrorAction SilentlyContinue | Select-Object -First 1; "
        "if ($b.DesignedCapacity -gt 0 -and $f.FullChargedCapacity -gt 0) { "
        "[math]::Round(($f.FullChargedCapacity / $b.DesignedCapacity) * 100, 1) }"
    )
    rc, out, _ = run_ps(script, timeout=8)
    if rc == 0 and out.strip():
        try:
            val = float(out.strip())
            if 0 < val <= 120:
                return val
        except ValueError:
            pass
    return None


def compute_health_and_issues(snap: Dict[str, Any]) -> Tuple[int, str, List[Dict[str, Any]]]:
    score = 100
    issues: List[Dict[str, Any]] = []

    cpu = snap.get("cpuPercent") or 0
    ram = snap.get("ramPercent") or 0
    disk = snap.get("diskPercent") or 0
    battery_health = snap.get("batteryHealthPercent")

    if cpu >= 90:
        score -= 22
        issues.append({
            "id": "issue-cpu-high",
            "category": "Performance Repair",
            "severity": "critical",
            "title": f"High CPU Usage ({cpu}%)",
            "rootCause": "One or more active processes are saturating CPU cores.",
            "recommendedActionId": "proc_top_consumers",
        })
    elif cpu >= 75:
        score -= 10

    if ram >= 88:
        score -= 20
        issues.append({
            "id": "issue-ram-high",
            "category": "RAM and Resource Management",
            "severity": "warning",
            "title": f"High Memory Usage ({ram}%)",
            "rootCause": "Background apps or browser tabs are consuming available RAM.",
            "recommendedActionId": "proc_top_consumers",
        })

    if disk >= 90:
        score -= 20
        issues.append({
            "id": "issue-disk-low",
            "category": "Disk and Storage Repair",
            "severity": "critical",
            "title": f"Low Storage Space ({disk}% used)",
            "rootCause": "Primary drive has minimal free headroom for updates and paging.",
            "recommendedActionId": "temp_cleanup_safe",
        })
    elif disk >= 80:
        score -= 8

    if snap.get("internetConnected") is False:
        score -= 18
        issues.append({
            "id": "issue-net-down",
            "category": "Network and Internet Repair",
            "severity": "critical",
            "title": "Internet Connectivity Unavailable",
            "rootCause": "Adapter, DNS resolver, or upstream router check failed.",
            "recommendedActionId": "net_diagnostics",
        })

    if snap.get("defenderEnabled") is False:
        score -= 25
        issues.append({
            "id": "issue-defender",
            "category": "Security Configuration Repair",
            "severity": "critical",
            "title": "Windows Defender Disabled",
            "rootCause": "Real-time malware protection is turned off.",
            "recommendedActionId": "security_audit",
        })

    if battery_health is not None and battery_health < 75:
        score -= 10
        issues.append({
            "id": "issue-battery-wear",
            "category": "Performance Repair",
            "severity": "warning",
            "title": f"Battery Wear Detected ({battery_health}% health)",
            "rootCause": "Full-charge capacity has degraded below 75% of design capacity.",
            "recommendedActionId": "battery_report",
        })

    score = max(0, min(100, score))
    label = "Healthy" if score >= 80 else ("Attention" if score >= 55 else "Critical")
    return score, label, issues


def collect_telemetry() -> Dict[str, Any]:
    cpu = round(psutil.cpu_percent(interval=0.25), 1)
    freq = psutil.cpu_freq()
    vm = psutil.virtual_memory()
    disk_root = "C:\\" if IS_WINDOWS else "/"
    disk = psutil.disk_usage(disk_root)
    batt = psutil.sensors_battery()
    gpu = get_gpu_metrics()
    net = get_network_metrics()
    sec = get_security_metrics()

    snap: Dict[str, Any] = {
        "capturedAt": datetime.now(timezone.utc).isoformat(),
        "hostname": platform.node(),
        "osName": platform.system(),
        "osVersion": platform.platform(),
        "uptimeSeconds": int(time.time() - psutil.boot_time()),
        "cpuPercent": cpu,
        "cpuCores": psutil.cpu_count(logical=True),
        "cpuFreqMhz": round(freq.current, 0) if freq else None,
        "cpuTempC": get_cpu_temp(),
        "ramPercent": round(vm.percent, 1),
        "ramUsedGb": round(vm.used / (1024 ** 3), 2),
        "ramTotalGb": round(vm.total / (1024 ** 3), 2),
        "gpuName": gpu["gpuName"],
        "gpuPercent": gpu["gpuPercent"],
        "gpuTempC": gpu["gpuTempC"],
        "diskPercent": round(disk.percent, 1),
        "diskUsedGb": round(disk.used / (1024 ** 3), 2),
        "diskFreeGb": round(disk.free / (1024 ** 3), 2),
        "diskTotalGb": round(disk.total / (1024 ** 3), 2),
        "batteryPercent": round(batt.percent, 1) if batt else None,
        "batteryCharging": bool(batt.power_plugged) if batt else None,
        "batteryHealthPercent": get_battery_health(),
        "batteryCycles": None,
        "internetConnected": net["internetConnected"],
        "wifiSsid": net["wifiSsid"],
        "latencyMs": net["latencyMs"],
        "dnsStatus": net["dnsStatus"],
        "defenderEnabled": sec["defenderEnabled"],
        "firewallEnabled": sec["firewallEnabled"],
        "securityAlerts": sec["securityAlerts"],
        "processes": get_top_processes(20),
    }
    score, label, issues = compute_health_and_issues(snap)
    snap["overallHealthScore"] = score
    snap["overallHealthLabel"] = label
    snap["detectedIssues"] = issues
    return snap


def scan_large_and_duplicates(min_mb: float = 250.0) -> Dict[str, Any]:
    large: List[Dict[str, Any]] = []
    by_size: Dict[int, List[Path]] = {}
    for base in APPROVED_DIRS:
        if not base.exists():
            continue
        for root, _, files in os.walk(base):
            for fname in files:
                fpath = Path(root) / fname
                try:
                    stat = fpath.stat()
                except OSError:
                    continue
                size_mb = stat.st_size / (1024 * 1024)
                if size_mb >= min_mb:
                    large.append({
                        "path": str(fpath),
                        "sizeMb": round(size_mb, 1),
                        "modifiedAt": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
                    })
                if stat.st_size >= 1024 * 1024:
                    by_size.setdefault(stat.st_size, []).append(fpath)

    large.sort(key=lambda x: x["sizeMb"], reverse=True)
    duplicates: List[Dict[str, Any]] = []
    for size, paths in by_size.items():
        if len(paths) < 2:
            continue
        hashes: Dict[str, List[str]] = {}
        for p in paths[:20]:
            try:
                h = hashlib.sha256()
                with open(p, "rb") as fh:
                    while chunk := fh.read(65536):
                        h.update(chunk)
                hashes.setdefault(h.hexdigest()[:16], []).append(str(p))
            except OSError:
                continue
        for digest, group in hashes.items():
            if len(group) > 1:
                duplicates.append({
                    "hash": digest,
                    "sizeMb": round(size / (1024 * 1024), 2),
                    "paths": group,
                })
    return {"largeFiles": large[:30], "duplicateGroups": duplicates[:20]}


def clean_temp_directories() -> Dict[str, Any]:
    temp_dir = Path(tempfile.gettempdir()).resolve()
    removed_files = 0
    reclaimed_bytes = 0
    cutoff = time.time() - 86400  # older than 24h only
    for item in temp_dir.iterdir():
        try:
            if item.is_file() and item.stat().st_mtime < cutoff:
                size = item.stat().st_size
                item.unlink()
                removed_files += 1
                reclaimed_bytes += size
        except OSError:
            continue
    return {
        "removedFiles": removed_files,
        "reclaimedMb": round(reclaimed_bytes / (1024 * 1024), 2),
        "tempDir": str(temp_dir),
    }


def execute_allowlisted_action(
    action_id: str,
    approved: bool,
    create_restore_point: bool,
    params: Dict[str, Any],
) -> Tuple[int, Dict[str, Any]]:
    SAFE_ACTIONS = {
        "sys_health_snapshot",
        "proc_top_consumers",
        "startup_audit",
        "temp_cleanup_safe",
        "storage_scan_large",
        "battery_report",
        "net_diagnostics",
        "security_audit",
        "event_log_scan",
        "driver_update_check",
        "apps_inventory",
    }
    APPROVAL_ACTIONS = {
        "dns_flush",
        "net_reset_winsock",
        "sfc_scannow",
        "dism_restorehealth",
        "chkdsk_scan",
        "windows_update_repair",
        "defender_quick_scan",
        "app_terminate",
        "create_restore_point",
    }

    if action_id not in SAFE_ACTIONS and action_id not in APPROVAL_ACTIONS:
        log_event("security", "warning", f"Blocked unauthorized action: {action_id}", "Action not on allowlist.", "Blocked")
        return 403, {"error": f"Action '{action_id}' is not permitted by the allowlist."}

    if action_id in APPROVAL_ACTIONS and not approved:
        log_event("approval", "warning", f"Approval required: {action_id}", "Execution paused pending user approval.", "Pending Approval")
        return 403, {"error": f"Action '{action_id}' requires explicit user approval."}

    restore_created = False
    if create_restore_point and action_id in {"sfc_scannow", "dism_restorehealth", "chkdsk_scan", "net_reset_winsock", "windows_update_repair"}:
        rp_rc, _, _ = run_ps(
            'Checkpoint-Computer -Description "ElFabriX Pre-Repair Backup" -RestorePointType MODIFY_SETTINGS',
            timeout=120,
        )
        restore_created = rp_rc == 0

    rc = 0
    output = ""
    verification = ""
    payload: Dict[str, Any] = {}

    if action_id == "sys_health_snapshot":
        payload = collect_telemetry()
        output = f"Captured live telemetry at {payload['capturedAt']}"
        verification = f"Health score {payload['overallHealthScore']}/100 ({payload['overallHealthLabel']})."
    elif action_id == "proc_top_consumers":
        procs = get_top_processes(25)
        payload = {"processes": procs}
        output = f"Enumerated {len(procs)} top CPU/RAM processes."
        verification = f"Top consumer: {procs[0]['name']} ({procs[0]['memoryMb']} MB)" if procs else "No processes returned."
    elif action_id == "startup_audit":
        rc, out, err = run_ps("Get-CimInstance Win32_StartupCommand | Select-Object Name,Command,Location | ConvertTo-Json -Compress", 20)
        output = out or err
        verification = "Startup audit completed." if rc == 0 else "Startup audit unavailable on this OS."
    elif action_id == "temp_cleanup_safe":
        payload = clean_temp_directories()
        output = f"Removed {payload['removedFiles']} stale temp files ({payload['reclaimedMb']} MB) from {payload['tempDir']}."
        verification = "Verified cleanup stayed strictly inside temp directory."
    elif action_id == "storage_scan_large":
        payload = scan_large_and_duplicates()
        output = f"Found {len(payload['largeFiles'])} large files and {len(payload['duplicateGroups'])} duplicate groups."
        verification = "Scan confined strictly to approved directories."
    elif action_id == "battery_report":
        out_dir = APPROVED_DIRS[0] if APPROVED_DIRS else Path.home()
        report_path = out_dir / "elfabrix-battery-report.html"
        rc, out, err = run_cmd(["powercfg", "/batteryreport", "/output", str(report_path)], timeout=30)
        health = get_battery_health()
        payload = {"batteryHealthPercent": health, "reportPath": str(report_path) if rc == 0 else None}
        output = out or err or f"Battery report saved to {report_path}"
        verification = f"Battery health: {health}%" if health is not None else "Report check completed."
    elif action_id == "net_diagnostics":
        net = get_network_metrics()
        payload = net
        output = json.dumps(net)
        verification = f"Connected={net['internetConnected']}, DNS={net['dnsStatus']}, Latency={net['latencyMs']}ms"
    elif action_id == "security_audit":
        sec = get_security_metrics()
        payload = sec
        output = json.dumps(sec)
        verification = f"Defender={sec['defenderEnabled']}, Firewall={sec['firewallEnabled']}"
    elif action_id == "event_log_scan":
        rc, out, err = run_ps(
            "Get-WinEvent -FilterHashtable @{LogName='System','Application'; Level=1,2} -MaxEvents 25 -ErrorAction SilentlyContinue | "
            "Select-Object TimeCreated,ProviderName,Id,LevelDisplayName,Message | ConvertTo-Json -Compress",
            30,
        )
        output = out or err
        verification = "Event Viewer error scan completed." if rc == 0 else "Unavailable on non-Windows host."
    elif action_id == "driver_update_check":
        rc, out, err = run_ps(
            "Get-PnpDevice -Status Error -ErrorAction SilentlyContinue | Select-Object FriendlyName,InstanceId,Status | ConvertTo-Json -Compress",
            30,
        )
        output = out or err
        verification = "Driver health check completed." if rc == 0 else "Unavailable on non-Windows host."
    elif action_id == "apps_inventory":
        rc, out, err = run_cmd(["winget", "upgrade", "--accept-source-agreements"], timeout=60)
        output = out or err
        verification = "winget outdated software check completed." if rc == 0 else "winget not available."
    elif action_id == "dns_flush":
        rc, out, err = run_cmd(["ipconfig", "/flushdns"], timeout=20)
        net_verify = get_network_metrics()
        output = out or err
        verification = f"Post-flush DNS check: {net_verify['dnsStatus']}"
    elif action_id == "net_reset_winsock":
        rc, out, err = run_cmd(["netsh", "winsock", "reset"], timeout=30)
        output = out or err
        verification = "Restart Windows laptop to complete Winsock reset."
    elif action_id == "sfc_scannow":
        rc, out, err = run_cmd(["sfc", "/scannow"], timeout=600)
        output = out or err
        verification = "SFC completed — review summary for unrepairable files." if rc == 0 else f"SFC exited {rc}."
    elif action_id == "dism_restorehealth":
        rc, out, err = run_cmd(["DISM", "/Online", "/Cleanup-Image", "/RestoreHealth"], timeout=900)
        output = out or err
        verification = "DISM completed successfully." if rc == 0 else f"DISM exited {rc}."
    elif action_id == "chkdsk_scan":
        rc, out, err = run_cmd(["chkdsk", "C:", "/scan"], timeout=600)
        output = out or err
        verification = "Online disk check completed." if rc == 0 else f"CHKDSK exited {rc}."
    elif action_id == "windows_update_repair":
        rc, out, err = run_ps(
            "Restart-Service wuauserv,cryptSvc,bits,msiserver -Force -ErrorAction Stop; "
            "Get-Service wuauserv,cryptSvc,bits,msiserver | Select-Object Name,Status | ConvertTo-Json -Compress",
            90,
        )
        output = out or err
        verification = "Update services restarted and verified." if rc == 0 else f"Service restart exited {rc}."
    elif action_id == "defender_quick_scan":
        rc, out, err = run_ps("Start-MpScan -ScanType QuickScan", 300)
        output = out or err or "Microsoft Defender quick scan completed."
        verification = "Verified quick scan execution." if rc == 0 else f"Scan exited {rc}."
    elif action_id == "app_terminate":
        pid = params.get("pid")
        if not isinstance(pid, int) or pid <= 4:
            return 400, {"error": "Valid non-system integer PID is required."}
        try:
            proc = psutil.Process(pid)
            proc_name = proc.name()
            proc.terminate()
            proc.wait(timeout=5)
            output = f"Terminated process {proc_name} (PID {pid})."
            verification = f"Confirmed PID {pid} is no longer active."
        except Exception as exc:
            rc = 1
            output = str(exc)
            verification = f"Could not verify termination of PID {pid}."
    elif action_id == "create_restore_point":
        rc, out, err = run_ps(
            'Checkpoint-Computer -Description "ElFabriX Manual Restore Point" -RestorePointType MODIFY_SETTINGS',
            120,
        )
        restore_created = rc == 0
        output = out or err or "Windows restore point created."
        verification = "Restore point created." if rc == 0 else "Run agent as Administrator on Windows."

    conn = sqlite3.connect(DB_PATH)
    try:
        conn.execute(
            "INSERT INTO repair_history (timestamp, action_id, approved, restore_point, return_code, output, verification) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                datetime.now(timezone.utc).isoformat(),
                action_id,
                1 if approved else 0,
                1 if restore_created else 0,
                rc,
                output[:4000],
                verification[:1000],
            ),
        )
        conn.commit()
    finally:
        conn.close()

    log_event(
        "repair" if action_id in APPROVAL_ACTIONS else "diagnosis",
        "success" if rc == 0 else "error",
        action_id,
        verification or output[:300],
        "Completed" if rc == 0 else "Failed",
    )

    return 200, {
        "ok": rc == 0,
        "actionId": action_id,
        "returnCode": rc,
        "restorePointCreated": restore_created,
        "output": output[:4000],
        "verification": verification,
        "data": payload,
    }


class LaptopAgentHandler(BaseHTTPRequestHandler):
    def _set_cors(self) -> None:
        raw_origin = self.headers.get("Origin", "")
        origin = _normalize_origin(raw_origin)
        if origin and origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", raw_origin.rstrip("/"))
            self.send_header("Vary", "Origin")
            if self.headers.get("Access-Control-Request-Private-Network", "").lower() == "true":
                self.send_header("Access-Control-Allow-Private-Network", "true")
        elif origin:
            print(
                f"[ElFabriX Local Agent] Blocked CORS origin '{origin}'. "
                f"Restart with LAPTOP_ALLOWED_ORIGIN={origin}",
                file=sys.stderr,
            )
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Max-Age", "600")

    def _send_json(self, status: int, body: Dict[str, Any]) -> None:
        encoded = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(encoded)))
        self._set_cors()
        self.end_headers()
        self.wfile.write(encoded)

    def _is_authorized(self) -> bool:
        auth = self.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return False
        token = auth[7:].strip()
        return hmac.compare_digest(token, AGENT_TOKEN)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._set_cors()
        self.end_headers()

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path == "/health":
            self._send_json(200, {
                "ok": True,
                "service": "ElFabriX Local Laptop Agent",
                "os": platform.system(),
                "hostname": platform.node(),
                "connected_agents": ["ag-fixer (Fixer / claw-fix-01)"],
            })
            return

        if not self._is_authorized():
            self._send_json(401, {"error": "Unauthorized. Provide valid Bearer token."})
            return

        if path == "/telemetry":
            snap = collect_telemetry()
            self._send_json(200, snap)
            return

        if path == "/logs":
            conn = sqlite3.connect(DB_PATH)
            try:
                rows = conn.execute(
                    "SELECT id, timestamp, kind, severity, action, detail, status FROM activity_logs ORDER BY id DESC LIMIT 100"
                ).fetchall()
            finally:
                conn.close()
            self._send_json(200, {
                "logs": [
                    {
                        "id": r[0],
                        "timestamp": r[1],
                        "kind": r[2],
                        "severity": r[3],
                        "action": r[4],
                        "detail": r[5],
                        "status": r[6],
                    }
                    for r in rows
                ]
            })
            return

        if path == "/approved-dirs":
            self._send_json(200, {"approvedDirs": [str(d) for d in APPROVED_DIRS]})
            return

        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        if not self._is_authorized():
            self._send_json(401, {"error": "Unauthorized. Provide valid Bearer token."})
            return

        path = urlparse(self.path).path
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(min(length, 1024 * 1024)).decode("utf-8") if length > 0 else "{}"
            body = json.loads(raw) if raw.strip() else {}
        except Exception:
            self._send_json(400, {"error": "Invalid JSON body."})
            return

        if path == "/execute":
            action_id = str(body.get("actionId") or "").strip()
            approved = bool(body.get("approved", False))
            create_restore_point = bool(body.get("createRestorePoint", False))
            params = body.get("params") if isinstance(body.get("params"), dict) else {}
            status_code, result = execute_allowlisted_action(action_id, approved, create_restore_point, params)
            self._send_json(status_code, result)
            return

        if path == "/files/list":
            raw_dir = str(body.get("path") or (APPROVED_DIRS[0] if APPROVED_DIRS else ""))
            resolved = resolve_authorized_path(raw_dir)
            if not resolved or not resolved.exists() or not resolved.is_dir():
                self._send_json(403, {"error": "Directory outside authorized folders or not found."})
                return
            items = []
            for entry in sorted(resolved.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))[:200]:
                try:
                    stat = entry.stat()
                    items.append({
                        "name": entry.name,
                        "path": str(entry),
                        "isDir": entry.is_dir(),
                        "sizeMb": round(stat.st_size / (1024 * 1024), 2) if entry.is_file() else 0,
                        "modifiedAt": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
                    })
                except OSError:
                    continue
            self._send_json(200, {"path": str(resolved), "items": items})
            return

        if path == "/files/mkdir":
            parent = resolve_authorized_path(str(body.get("parentPath") or ""))
            name = str(body.get("name") or "").strip()
            if not parent or not name or os.sep in name or "/" in name or ".." in name:
                self._send_json(400, {"error": "Invalid folder name or unauthorized parent path."})
                return
            target = resolve_authorized_path(str(parent / name))
            if not target:
                self._send_json(403, {"error": "Target escapes authorized directory."})
                return
            target.mkdir(parents=False, exist_ok=True)
            log_event("file", "info", "Create folder", str(target), "Completed")
            self._send_json(200, {"ok": True, "path": str(target)})
            return

        if path == "/files/move":
            src = resolve_authorized_path(str(body.get("sourcePath") or ""))
            dst_dir = resolve_authorized_path(str(body.get("destDir") or ""))
            if not src or not dst_dir or not src.exists() or not dst_dir.is_dir():
                self._send_json(403, {"error": "Source or destination outside authorized folders."})
                return
            target = resolve_authorized_path(str(dst_dir / src.name))
            if not target:
                self._send_json(403, {"error": "Destination escapes authorized directory."})
                return
            shutil.move(str(src), str(target))
            log_event("file", "info", "Move file", f"{src} -> {target}", "Completed")
            self._send_json(200, {"ok": True, "path": str(target)})
            return

        self._send_json(404, {"error": "Not found"})

    def log_message(self, format: str, *args: Any) -> None:
        return


def main() -> None:
    init_db()
    server = ThreadingHTTPServer((HOST, PORT), LaptopAgentHandler)
    print(f"[ElFabriX Local Agent] Listening on http://{HOST}:{PORT}")
    print(f"[ElFabriX Local Agent] SQLite audit DB: {DB_PATH}")
    print(f"[ElFabriX Local Agent] Approved dirs: {[str(d) for d in APPROVED_DIRS]}")
    print(f"[ElFabriX Local Agent] Allowed CORS origins: {sorted(ALLOWED_ORIGINS)}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[ElFabriX Local Agent] Shutting down.")
        server.server_close()


if __name__ == "__main__":
    main()
