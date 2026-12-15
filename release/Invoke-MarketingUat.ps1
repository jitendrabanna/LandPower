[CmdletBinding()]
param(
  [ValidateSet('Inspect','Deploy','Publish','Restart','Verify')]
  [string] $Step = 'Inspect',
  [ValidatePattern('^[0-9a-f]{40}$')] [string] $Commit,
  [ValidatePattern('^[a-zA-Z0-9_-]{1,140}$')] [string] $Campaign,
  [int] $Revision = -1
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Resolve-Path "$PSScriptRoot/..")
$target = 'administrator@100.114.140.73'
$origin = 'https://appserver1.tail40c713.ts.net:10000'
$local = 'http://127.0.0.1:5183'
$baseline = '172182d6c7945b5e4e27d00d84c7dcb0e294aa84'
$sshOptions = @('-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=12')
$helper = Join-Path $PSScriptRoot 'deploy-marketing-uat.py'
$digest = (Get-FileHash -LiteralPath $helper -Algorithm SHA256).Hash.ToLowerInvariant()
$upload = "lp-b605-$digest.py"
$env:LP_BROWSER = 'msedge'
$browser = Join-Path $HOME '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
if ((-not $env:PLAYWRIGHT_PATH) -and (Test-Path -LiteralPath $browser)) { $env:PLAYWRIGHT_PATH = $browser }
function Invoke-UatServerStep([string] $Mode) {
  # Only the verified script is executed. Never send a credential as an argument.
  Write-Host "UAT $Mode | Transfer the checked release helper using your SSH login."
  scp.exe @sshOptions $helper "${target}:$upload"
  if ($LASTEXITCODE -ne 0) { throw 'SSH file transfer did not complete.' }
  $parameters = "$Mode $Commit"
  if ($Mode -eq 'restart') { $parameters += " $Campaign $Revision" }
  Write-Host 'Sign in to the UAT server. Enter sudo credentials only at the server prompt.'
  ssh.exe -t @sshOptions $target "cd ~ && echo '$digest  $upload' | sha256sum -c - && sudo python3 -I $upload $parameters"
  if ($LASTEXITCODE -ne 0) { throw "UAT $Mode stopped. Review the server report before retrying." }
}
if ($Step -eq 'Inspect') {
  $Commit = $baseline
  Invoke-UatServerStep 'inspect'
  return
}
if (-not $Commit) { throw 'Provide the reviewed full UAT commit.' }
if ($Step -eq 'Deploy') {
  if ((Invoke-RestMethod "$origin/release.json").commit -ne $baseline) { throw 'The installed commit changed. Review before proceeding.' }
  $remote = git ls-remote --heads origin uat
  if ($LASTEXITCODE -ne 0 -or ($remote -split '\s+')[0] -ne $Commit) { throw 'The UAT branch differs from the reviewed commit.' }
  node release/radian-one.mjs plan $local
  if ($LASTEXITCODE -ne 0) { throw 'Campaign preflight failed. No activation attempted.' }
  Invoke-UatServerStep 'deploy'
}
if ((Invoke-RestMethod "$origin/release.json").commit -ne $Commit) { throw 'The requested commit is not live on UAT.' }
if ($Step -in 'Deploy','Publish') {
  if ($Step -eq 'Publish' -and (Read-Host 'Check the retained UAT archive for this build and type BACKUP to resume') -cne 'BACKUP') { throw 'A checked backup is required.' }
  node release/radian-one.mjs apply $local | Tee-Object -Variable result
  if ($LASTEXITCODE -ne 0) { throw 'Publication unconfirmed. Recheck staff status before retrying.' }
  $line = @($result | Where-Object { $_ -match 'VERIFIED [A-Za-z0-9_-]+ [0-9]+$' })[-1]
  if ($line -notmatch 'VERIFIED ([A-Za-z0-9_-]+) ([0-9]+)$') { throw 'Missing public readback.' }
  $Campaign = $Matches[1]
  $Revision = [int]$Matches[2]
}
if (-not $Campaign -or $Revision -lt 0) { throw 'Supply the checked campaign ID and revision.' }
if ($Step -ne 'Verify') { Invoke-UatServerStep 'restart' }
node release/radian-one.mjs verify $Campaign $Revision
if ($LASTEXITCODE -ne 0) { throw 'Fresh guest verification failed.' }
Write-Host "UAT guest verification passed for $Commit $Campaign revision $Revision."
