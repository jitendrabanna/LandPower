# Marketing UAT release

This release targets [Land Power UAT](https://appserver1.tail40c713.ts.net:10000/#home) on appserver1. The workstation needs Node 24, Git, Windows OpenSSH, PowerShell and Edge. Set PLAYWRIGHT_PATH to the installed Playwright package if the desktop runtime is unavailable. The local application must be running on http://127.0.0.1:5183. Use the approved employee accounts for local and UAT Marketing. Enter credentials only in their own login windows.

## B6-05 activation

Use the reviewed commit on origin/uat. The service must still run the previous release 172182d6c7945b5e4e27d00d84c7dcb0e294aa84. Run from the repository root. The workstation script checks the selected release and uses the UAT-specific helper in this folder. The historical v17 helper in scripts and the December 15 map migration are inappropriate for this v20 installation.

```powershell
$commit = (git ls-remote --heads origin uat).Split()[0]
.\release\Invoke-MarketingUat.ps1 -Step Inspect
.\release\Invoke-MarketingUat.ps1 -Step Deploy -Commit $commit
```

Inspect confirms the live runtime database, persistent volume, schema checksums, journey storage and public Palm Springs page. It reads campaign metadata only. If storage or venture data is absent, stop for reviewed provisioning. Avoid database resets and demo imports.

Deploy runs the two staff reads and stops on conflicts. It fetches the exact commit, runs the build and checks, and makes a restricted PostgreSQL archive in /var/backups/radiant-terra-uat on the UAT server. It checks the archive contents and fully decodes it without restoring over any database. Retain the archive path, SHA-256 and server log. Only the UAT service is switched. A failed activation restores the previous application. Schema, map, users, other campaigns and inventory are preserved.

After activation, sign in again when prompted. Check the printed backup confirmation before typing CREATE. The application compares the complete expected revision map while holding its transaction lock. Only the missing membership ID with a null expected revision is submitted. A concurrent competing campaign causes a conflict. Existing records keep their IDs and revisions. Normal configured notifications can run through the existing service. The helper checks the public popup before the restart. The server then compares saved hashes of every previous campaign, restarts the service, and checks the selected ID and revision. The workstation runs the fresh-browser checks again.

## Recovery and later deployments

If SSH or the staff flow stops, check the installed commit, retained backup, audit history and operation ID. Establish the current state before retrying. Use the reviewed staff Pause action only if rollback of a newly created UAT campaign is needed. Keep the local campaign active.

```powershell
node release/radian-one.mjs plan http://127.0.0.1:5183
# Resume after confirmed code activation and archive verification
.\release\Invoke-MarketingUat.ps1 -Step Publish -Commit $commit
# If only restart remains, supply the ID and revision from the staff/public readback
.\release\Invoke-MarketingUat.ps1 -Step Restart -Commit $commit -Campaign $id -Revision $revision
# Required after every later UAT restart
.\release\Invoke-MarketingUat.ps1 -Step Verify -Commit $commit -Campaign $id -Revision $revision
```

A release remains incomplete until the anonymous endpoint and the ID-specific response agree, a fresh guest sees the loaded membership artwork and headline, dismissal survives reload, and separate sessions reach Palm Springs and the campaign-aware visit dialog. No visit is submitted. Never import the campaign automatically on startup.
