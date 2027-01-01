# ElFabriX AI Laptop Manager — Local Windows Agent

This local service connects the **ElFabriX AI Laptop Manager** web page to your real Windows laptop hardware, diagnostics, approved folders, and repair utilities.

## Setup (Windows PowerShell)

1. Install Python 3.10+ and run:
   ```powershell
   pip install -r requirements.txt
   ```
2. (Optional) Allow a custom dashboard origin — `https://elfabrix.com` and `https://www.elfabrix.com` are already allowed by default, so no action is needed for the live ElFabriX Dashboard. For any other origin, copy the exact command shown in **ElFabriX AI Laptop Manager → Settings**:
   ```powershell
   $env:LAPTOP_ALLOWED_ORIGIN="https://YOUR-DASHBOARD-URL"
   ```
   When connecting from an `https://` dashboard, approve the browser's one-time **Local Network Access** prompt if asked (Private Network Access headers are built in).
3. (Optional) Set a persistent pairing token:
   ```powershell
   $env:LAPTOP_AGENT_TOKEN="YOUR-STRONG-RANDOM-TOKEN"
   ```
   If omitted, a fresh random token is generated and printed in your terminal on each startup.
4. Start the agent (run PowerShell **as Administrator** only if you plan to approve `SFC /scannow`, `DISM`, `CHKDSK`, restore points, or Windows Update repairs):
   ```powershell
   python laptop_agent.py
   ```
5. Open **ElFabriX AI Laptop Manager → Settings**, enter `http://127.0.0.1:8787`, paste your session token, and click **Connect & Verify Live Telemetry**.

## Security Guarantees

- Strict command allowlist (`shell=False`, no arbitrary shell execution).
- Sensitive repairs require explicit user approval in the dashboard.
- Optional Windows Restore Point before system-modifying repairs.
- File operations confined strictly to `LAPTOP_APPROVED_DIRS` (default: `Downloads`, `Documents`, `Desktop`).
- Every action and blocked attempt is logged to local SQLite (`laptop_manager.db`).
