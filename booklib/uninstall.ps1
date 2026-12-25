# 问渠图书馆 —— 卸载 / uninstall. 数据默认保留；加 -RemoveData 连数据一起删。
param([string]$Root = "$env:USERPROFILE\wenquest-library", [switch]$RemoveData)
$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
foreach ($t in @("WenQuestLibrary-Harvest", "WenQuestLibrary-Backup")) { Unregister-ScheduledTask -TaskName $t -Confirm:$false -ErrorAction SilentlyContinue }
Get-CimInstance Win32_Process -Filter "Name='pythonw.exe'" | Where-Object { $_.CommandLine -like "*wqbooks*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
foreach ($dir in @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("Programs"))) { Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $dir "问渠图书馆.lnk") }
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue (Join-Path $Root "app")
if ($RemoveData) { Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $Root; Write-Host "程序和数据都已删除 / program and data removed" }
else { Write-Host "程序已卸载；数据留在 $Root（书目、笔记、我的文库、备份）/ program removed, data kept" }
