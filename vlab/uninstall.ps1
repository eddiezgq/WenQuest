# 问渠虚拟实验室 个人版 —— 卸载程序（学习进度在浏览器里，不受影响）/ uninstall the WenQuest Virtual Lab
param([string]$Root = "$env:USERPROFILE\wenquest-vlab")
$ErrorActionPreference = "Continue"
Get-CimInstance Win32_Process -Filter "Name='pythonw.exe' OR Name='python.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like "*wqlab*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Unregister-ScheduledTask -TaskName "WenQuestVLab-Update" -Confirm:$false -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "HKCU:\Software\Classes\wqlab" -ErrorAction SilentlyContinue
foreach ($dir in @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("Programs"))) {
  Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $dir "问渠虚拟实验室.lnk")
}
[Environment]::SetEnvironmentVariable("WQLAB_HOME", $null, "User")
Set-Location $env:TEMP
Remove-Item -Recurse -Force (Join-Path $Root "app") -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force (Join-Path $Root "data") -ErrorAction SilentlyContinue
Write-Host "已卸载（实验页可随时重装生成）/ uninstalled"
