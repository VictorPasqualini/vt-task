# Registers vt task to start at Windows logon (hidden, restarts itself if it crashes).
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\install-startup.ps1 [-Remove]
param([switch]$Remove)

$name = 'vt-task'
if ($Remove) {
  Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host "Tarefa '$name' removida."
  exit
}

$root = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node).Source
New-Item -ItemType Directory -Force "$root\data" | Out-Null

# Build the interface once so the server has something to serve.
Push-Location $root
& npm run build
Pop-Location

# cmd wrapper only to append output to data\server.log.
$cmd = "/c `"`"$node`" --disable-warning=ExperimentalWarning --env-file-if-exists=.env server/index.js >> data\server.log 2>&1`""
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument $cmd -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -Hidden -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
  -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Force `
  -Description 'vt task: servidor + alertas de WhatsApp' | Out-Null
Write-Host "Tarefa '$name' registrada. Inicia no próximo logon; para iniciar agora: Start-ScheduledTask -TaskName $name"
