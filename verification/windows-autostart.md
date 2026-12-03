# Land Power automatic local startup — 2 December 2026

The website and API were stopped, and no Windows sign-in startup entry existed. The homepage files were present; localhost was unavailable because no server was listening.

## Changes

- `scripts/start-local.ps1` now starts the public website before waiting for the database. It starts Docker Desktop when needed, waits up to 240 seconds for its engine, starts the existing Compose database and then starts the API. A database startup failure leaves public browsing available and writes a diagnostic to `verification/local-startup.log`.
- Healthy services are reused. A per-session mutex prevents simultaneous launchers from starting duplicate services. Occupied unhealthy ports are reported; unrelated processes are never stopped.
- `scripts/install-startup.ps1` installs the current-user shortcut at `C:\Users\Jitendra\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup\Land Power Local Website.lnk`.
- The shortcut starts hidden Windows PowerShell with `-NoBrowser` and explicit installed Node/Docker paths, so it does not depend on Explorer's inherited PATH. It runs after Jitendra signs in to Windows, including after a restart. No administrator account, stored password, system service or machine-wide setting was added.
- `Start-Radiant-Terra.cmd`, `README.md` and `D:\Radiant Terra\START-HERE.md` reflect the current behavior.

## Checks run

- PowerShell parser checks passed for both scripts.
- The repaired launcher started the stopped website and API in the background and reused the healthy existing database.
- `http://localhost:5183/` returned HTTP 200 with the Land Power title.
- `http://localhost:5183/api/catalogue` returned HTTP 200.
- Employee login from localhost returned HTTP 302 to `http://127.0.0.1:5183/portal?entry=employee`, preserving the existing authenticated origin.
- The installed Startup shortcut was launched and verified through its readiness log. Repeating it preserved both running process IDs instead of starting duplicates.
- The shortcut's target/arguments were read back. No disabled StartupApproved override existed for the new shortcut.
- The final shortcut was tested again after pinning the installed executable paths. Homepage and API both returned HTTP 200.
- A full Windows reboot and a cold Docker Desktop start were not performed. Docker was already running during validation. Frontend/backend business tests were not rerun because application code and schemas were unchanged in this repair.

The website and login services were left running for use. No business data, credentials, schema, deployment, firewall or server authentication settings were changed.

## Use and recovery

After restarting, sign in to Windows and open [the website](http://localhost:5183/). Public browsing starts first; database login can take longer while Docker starts.

For a manual retry, double-click `D:\Radiant Terra\radiant-terra-demo\Start-Radiant-Terra.cmd`. Logs are in `verification/local-startup.log`, `local-website-error.log`, `local-api-error.log` and, when Docker is launched, `local-docker-start-error.log`.

To disable automatic startup, open `shell:startup` and remove only `Land Power Local Website.lnk`. To reinstall it after relocating the project, run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/install-startup.ps1` from the application folder.
