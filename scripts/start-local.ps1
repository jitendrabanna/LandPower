param(
  [switch]$NoBrowser,
  [ValidateRange(10, 600)][int]$DatabaseWaitSeconds = 240,
  [string]$NodeExecutable,
  [string]$DockerExecutable
)

$ErrorActionPreference = 'Stop'
$projectDirectory = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
Set-Location -LiteralPath $projectDirectory
$apiUrl = 'http://127.0.0.1:5283/api/catalogue'
$siteUrl = 'http://127.0.0.1:5183/'
$logDirectory = Join-Path $projectDirectory 'verification'
New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
$startupLog = Join-Path $logDirectory 'local-startup.log'
$nodePath = $null

function Write-StartupMessage([string]$Message) {
  Write-Host $Message
  Add-Content -LiteralPath $startupLog -Value ('{0} {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message)
}

function Test-RadiantEndpoint([string]$Url, [string]$Kind) {
  try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 3
    if ($response.StatusCode -ne 200) { return $false }
    if ($Kind -eq 'website') { return $response.Content -match '<title>(Land Power|Radiant Terra)' }
    $catalogue = $response.Content | ConvertFrom-Json
    return $null -ne $catalogue.projects -and $null -ne $catalogue.plots
  } catch { return $false }
}

function Start-RadiantService([int]$Port, [string]$Url, [string]$Kind, [string[]]$NodeArguments) {
  if (Test-RadiantEndpoint $Url $Kind) {
    Write-StartupMessage "Land Power $Kind is already running."
    return
  }
  if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
    throw "Port $Port is occupied but the expected Land Power $Kind is not responding. No process was stopped."
  }
  $process = Start-Process -FilePath $nodePath -ArgumentList $NodeArguments -WorkingDirectory $projectDirectory -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDirectory "local-$Kind.log") -RedirectStandardError (Join-Path $logDirectory "local-$Kind-error.log") -PassThru
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    if (Test-RadiantEndpoint $Url $Kind) {
      Write-StartupMessage "Started Land Power $Kind (process $($process.Id))."
      return
    }
    $process.Refresh()
    if ($process.HasExited) { break }
    Start-Sleep -Milliseconds 500
  }
  throw "Land Power $Kind did not become ready. See verification\local-$Kind-error.log."
}

function Test-DockerReady {
  # Windows PowerShell treats native stderr as a terminating error under Stop.
  # A stopped engine is an expected retry condition, not an aborted launch.
  try {
    & $dockerPath info --format '{{.ServerVersion}}' *> $null
    return $LASTEXITCODE -eq 0
  } catch { return $false }
}

function Start-LocalDatabase {
  $dockerPath = if ($DockerExecutable) { (Resolve-Path -LiteralPath $DockerExecutable).Path } else { (Get-Command docker.exe -ErrorAction Stop).Source }
  if (-not (Test-DockerReady)) {
    Write-StartupMessage 'Starting Docker Desktop; the public website is already available.'
    $dockerStart = Start-Process -FilePath $dockerPath -ArgumentList @('desktop', 'start', '--detach') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDirectory 'local-docker-start.log') -RedirectStandardError (Join-Path $logDirectory 'local-docker-start-error.log') -PassThru
    $deadline = (Get-Date).AddSeconds($DatabaseWaitSeconds)
    do {
      if (Test-DockerReady) { break }
      $dockerStart.Refresh()
      if ($dockerStart.HasExited -and $dockerStart.ExitCode -ne 0) {
        throw 'Docker Desktop could not start. Open Docker Desktop, then run Start-Radiant-Terra.cmd again. See verification\local-docker-start-error.log.'
      }
      Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $deadline)
    if (-not (Test-DockerReady)) { throw "Docker Desktop did not become ready within $DatabaseWaitSeconds seconds. Run the launcher again after Docker is ready." }
  }
  & $dockerPath compose -f compose.database.yml up -d --wait --wait-timeout 90 database
  if ($LASTEXITCODE -ne 0) { throw 'The Land Power database did not become ready. Existing records have been preserved.' }
}

# The sign-in startup shortcut and a manual launch may run at the same time.
# Only one launcher starts services; existing healthy services are always reused.
$startupMutex = New-Object System.Threading.Mutex($false, 'Local\LandPowerLocalStartup')
$ownsMutex = $false
$startupFailed = $false
try {
  try { $ownsMutex = $startupMutex.WaitOne(0) }
  catch [System.Threading.AbandonedMutexException] { $ownsMutex = $true }
  if (-not $ownsMutex) {
    Write-Host 'Land Power startup is already in progress. The website will be available shortly.'
    exit 0
  }
  Write-StartupMessage 'Starting the local Land Power services.'
  $nodePath = if ($NodeExecutable) { (Resolve-Path -LiteralPath $NodeExecutable).Path } else { (Get-Command node.exe -ErrorAction Stop).Source }
  if (-not (Test-Path -LiteralPath (Join-Path $projectDirectory 'node_modules\vite\bin\vite.js'))) {
    throw 'Frontend dependencies are missing. Follow README.md for first-time setup.'
  }
  # Public browsing does not need the database. Bring it up before waiting for Docker.
  Start-RadiantService 5183 $siteUrl 'website' @('"' + (Join-Path $projectDirectory 'node_modules\vite\bin\vite.js') + '"')

  if (-not (Test-RadiantEndpoint $apiUrl 'api')) {
    foreach ($required in @('node_modules\pg\package.json', '.env.server', '.env.database')) {
      if (-not (Test-Path -LiteralPath (Join-Path $projectDirectory $required))) {
        throw "Required database file is missing: $required. See SERVER-BOOKING-HANDOFF.md; no configuration or data was reset."
      }
    }
    Start-LocalDatabase
  }
  Start-RadiantService 5283 $apiUrl 'api' @('--env-file="' + (Join-Path $projectDirectory '.env.server') + '"', '"' + (Join-Path $projectDirectory 'server\index.ts') + '"')
  if (-not (Test-RadiantEndpoint ($siteUrl + 'api/catalogue') 'api')) { throw 'The website is running, but its API connection is unavailable.' }
  Write-StartupMessage "Ready: $siteUrl (also http://localhost:5183/). Customer/employee login: $($siteUrl)portal"
} catch {
  $startupFailed = $true
  Write-StartupMessage ('Startup needs attention: ' + $_.Exception.Message)
  if (Test-RadiantEndpoint $siteUrl 'website') {
    Write-StartupMessage "Public browsing is available at $siteUrl; database sign-in is not yet ready."
  }
} finally {
  if ($ownsMutex) { $startupMutex.ReleaseMutex() }
  $startupMutex.Dispose()
}

if (-not $NoBrowser -and (Test-RadiantEndpoint $siteUrl 'website')) { Start-Process $siteUrl }
if ($startupFailed) { exit 1 }

