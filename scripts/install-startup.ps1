# Installs only a current-user sign-in shortcut. No administrator privileges,
# stored credentials, scheduled task, service or machine-wide setting is needed.
$ErrorActionPreference = 'Stop'
$launcher = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'start-local.ps1')).Path
$startupFolder = [Environment]::GetFolderPath('Startup')
$shortcutPath = Join-Path $startupFolder 'Land Power Local Website.lnk'
$powershellPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$nodePath = (Get-Command node.exe -ErrorAction Stop).Source
$dockerPath = (Get-Command docker.exe -ErrorAction Stop).Source
$shell = New-Object -ComObject WScript.Shell
try {
  $shortcut = $shell.CreateShortcut($shortcutPath)
  if ((Test-Path -LiteralPath $shortcutPath) -and $shortcut.Arguments -notlike ('*"' + $launcher + '"*')) {
    throw "A different shortcut already uses $shortcutPath. It was not overwritten."
  }
  $shortcut.TargetPath = $powershellPath
  # Pin installed executable locations so startup does not depend on Explorer's PATH.
  $shortcut.Arguments = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $launcher + '" -NoBrowser -NodeExecutable "' + $nodePath + '" -DockerExecutable "' + $dockerPath + '"'
  $shortcut.WorkingDirectory = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
  $shortcut.Description = 'Start the local Land Power website, Docker database and login API when you sign in to Windows.'
  $shortcut.WindowStyle = 7
  $shortcut.Save()
  Write-Output "Installed current-user Windows sign-in startup: $shortcutPath"
  Write-Output 'To disable automatic startup later, remove this shortcut from your Windows Startup folder (shell:startup).'
} finally {
  if ($shortcut) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shortcut) }
  [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shell)
}
