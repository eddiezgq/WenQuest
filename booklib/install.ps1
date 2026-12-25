# 问渠图书馆 个人版 —— 一键安装 / 更新（Windows 10/11）
# WenQuest Library personal edition — one-step install / update.
# 用法 / Usage（在 PowerShell 里粘贴这两行 / paste these two lines into PowerShell）：
#   $f = "$env:TEMP\wqlib-install.ps1"; iwr -UseBasicParsing https://raw.githubusercontent.com/eddiezgq/WenQuest/main/booklib/install.ps1 -OutFile $f
#   powershell -NoProfile -ExecutionPolicy Bypass -File $f
# 可选参数 / options: -NoVoice -NoHarvest -Root D:\wenquest-library
# 再运行一次就是更新程序；数据（书目、笔记、我的文库）不动。Running it again updates the program; data is kept.
param(
  [string]$Root = "$env:USERPROFILE\wenquest-library",
  [switch]$NoVoice,
  [switch]$NoHarvest,
  [switch]$NoLaunch,
  [switch]$NoKeyPrompt,
  [string]$Branch = "main"
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Repo = "eddiezgq/WenQuest"
$App = Join-Path $Root "app"
$Lib = Join-Path $App "booklib"
function Step($msg) { Write-Host ""; Write-Host "==> $msg" -ForegroundColor Cyan }

Step "1/8 建目录 / folders: $Root"
foreach ($d in @($Root, $App, "$Root\data", "$Root\models", "$Root\logs", "$Root\backups")) {
  New-Item -ItemType Directory -Force -Path $d | Out-Null
}

Step "2/8 找 Python 3.10–3.13 / find Python"
function Find-Python {
  foreach ($v in @("3.12", "3.13", "3.11", "3.10")) {
    try { $p = & py "-$v" -c "import sys; print(sys.executable)" 2>$null; if ($LASTEXITCODE -eq 0 -and $p) { return $p.Trim() } } catch {}
  }
  try {
    $p = & python -c "import sys; print(sys.executable if (3,10) <= sys.version_info[:2] <= (3,13) else '')" 2>$null
    if ($LASTEXITCODE -eq 0 -and $p -and -not $p.Contains("WindowsApps")) { return $p.Trim() }
  } catch {}
  return $null
}
$Py = Find-Python
if (-not $Py) {
  Write-Host "没有合适的 Python，用 winget 装 Python 3.12（只装给当前用户）/ installing Python 3.12 with winget"
  winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "User") + ";" + [Environment]::GetEnvironmentVariable("Path", "Machine")
  $Py = Find-Python
  if (-not $Py) {
    $cand = Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"
    if (Test-Path $cand) { $Py = $cand } else { throw "Python 安装失败，请从 python.org 装 3.12 后重试 / Python install failed" }
  }
}
Write-Host "Python: $Py"

Step "3/8 取程序 / get the program ($Repo, $Branch)"
$git = Get-Command git -ErrorAction SilentlyContinue
if ($git) {
  if (Test-Path (Join-Path $App ".git")) {
    git -C $App fetch --depth 1 origin $Branch; git -C $App reset --hard "origin/$Branch"
  } else {
    if (Test-Path $Lib) { Remove-Item -Recurse -Force $Lib }
    # 只检出图书馆用到的两处，仓库其余部分不下载（里面有 Windows 不认的文件名）
    git clone --no-checkout --depth 1 --filter=blob:none --branch $Branch "https://github.com/$Repo.git" "$App\_tmp"
    git -C "$App\_tmp" sparse-checkout set --no-cone /booklib/ /library/sources.yaml
    git -C "$App\_tmp" checkout $Branch
    Get-ChildItem -Force "$App\_tmp" | Move-Item -Destination $App -Force
    Remove-Item -Recurse -Force "$App\_tmp"
  }
} else {
  # 没有 git：按文件从 GitHub 下载 / no git: download file by file
  $headers = @{ "User-Agent" = "WenQuestLibraryInstaller" }
  function Get-Dir($path) {
    $items = Invoke-RestMethod -Headers $headers "https://api.github.com/repos/$Repo/contents/$($path)?ref=$Branch"
    foreach ($it in $items) {
      $dest = Join-Path $App ($it.path -replace "/", "\")
      if ($it.type -eq "dir") { New-Item -ItemType Directory -Force -Path $dest | Out-Null; Get-Dir $it.path }
      elseif ($it.type -eq "file") {
        New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
        Invoke-WebRequest -Headers $headers -UseBasicParsing $it.download_url -OutFile $dest
      }
    }
  }
  Get-Dir "booklib"
  New-Item -ItemType Directory -Force -Path "$App\library" | Out-Null
  Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/$Repo/$Branch/library/sources.yaml" -OutFile "$App\library\sources.yaml"
}
if (-not (Test-Path "$Lib\wqbooks\__main__.py")) { throw "程序没有取全 / program files missing" }

Step "4/8 Python 环境与依赖 / virtual environment and packages"
$Venv = Join-Path $App "venv"
if (-not (Test-Path "$Venv\Scripts\python.exe")) { & $Py -m venv $Venv }
$VPy = "$Venv\Scripts\python.exe"
$VPyw = "$Venv\Scripts\pythonw.exe"
& $VPy -m pip install --upgrade --quiet pip
& $VPy -m pip install --quiet -r "$Lib\requirements.txt"
if ($LASTEXITCODE -ne 0) { throw "依赖安装失败 / pip install failed" }
if (-not $NoVoice) {
  & $VPy -m pip install --quiet -r "$Lib\requirements-voice.txt"
  if ($LASTEXITCODE -ne 0) { throw "朗读依赖安装失败，可加 -NoVoice 先装其余 / voice packages failed; try -NoVoice" }
}

Step "5/8 下载本机模型（按意思检索 130 MB$(if (-not $NoVoice) {'，朗读 350 MB'})）/ local models"
Push-Location $Lib
try {
  if ($NoVoice) { & $VPy -m wqbooks --home $Root model } else { & $VPy -m wqbooks --home $Root model --voice }
  if ($LASTEXITCODE -ne 0) { throw "模型下载失败，可再运行一次安装 / model download failed, run again" }
} finally { Pop-Location }

Step "6/8 Claude API 密钥（AI 功能用；可以以后再设）/ Claude API key"
$key = [Environment]::GetEnvironmentVariable("ANTHROPIC_API_KEY", "User")
if ($key) { Write-Host "已设置 / already set" }
elseif (-not $NoKeyPrompt -and -not $env:CI -and [Environment]::UserInteractive) {
  $ans = Read-Host "现在设置吗？(y/N) / set it now?"
  if ($ans -match "^[yY]") {
    $sec = Read-Host "粘贴密钥（不显示）/ paste key (hidden)" -AsSecureString
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
    if ($plain) { [Environment]::SetEnvironmentVariable("ANTHROPIC_API_KEY", $plain, "User"); $env:ANTHROPIC_API_KEY = $plain; Write-Host "已保存到用户环境变量 / saved" }
  } else { Write-Host "跳过；不设密钥时检索、阅读照常，AI 功能会提示 / skipped" }
}

Step "7/8 每日收割、每周备份、桌面快捷方式 / daily harvest, weekly backup, shortcut"
$set = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopOnIdleEnd -ExecutionTimeLimit (New-TimeSpan -Hours 12) -AllowStartIfOnBatteries
$act = New-ScheduledTaskAction -Execute $VPyw -Argument "-m wqbooks --home `"$Root`" harvest all" -WorkingDirectory $Lib
Register-ScheduledTask -TaskName "WenQuestLibrary-Harvest" -Action $act -Trigger (New-ScheduledTaskTrigger -Daily -At 3:30am) -Settings $set -Description "问渠图书馆每日收割 / daily harvest" -Force | Out-Null
$act = New-ScheduledTaskAction -Execute $VPyw -Argument "-m wqbooks --home `"$Root`" backup" -WorkingDirectory $Lib
Register-ScheduledTask -TaskName "WenQuestLibrary-Backup" -Action $act -Trigger (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 4:30am) -Settings $set -Description "问渠图书馆每周备份 / weekly backup" -Force | Out-Null
$ws = New-Object -ComObject WScript.Shell
foreach ($dir in @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("Programs"))) {
  $lnk = $ws.CreateShortcut((Join-Path $dir "问渠图书馆.lnk"))
  $lnk.TargetPath = $VPyw
  $lnk.Arguments = "-m wqbooks --home `"$Root`" serve"
  $lnk.WorkingDirectory = $Lib
  $lnk.IconLocation = "$Lib\assets\wqlib.ico"
  $lnk.Description = "问渠图书馆 WenQuest Library"
  $lnk.Save()
}

Step "8/8 首次收割与启动 / first harvest and start"
if (-not $NoHarvest) {
  Start-Process -FilePath $VPyw -ArgumentList "-m wqbooks --home `"$Root`" harvest all" -WorkingDirectory $Lib -WindowStyle Hidden
  Write-Host "首次收割已在后台开始（全部书库要几个小时，可以边收边用；进度在“书库与管理”页）"
  Write-Host "First harvest started in the background (several hours for all sources; see 'Sources & admin')."
}
if (-not $NoLaunch) { Start-Process -FilePath $VPyw -ArgumentList "-m wqbooks --home `"$Root`" serve" -WorkingDirectory $Lib }
Write-Host ""
Write-Host "装好了。以后双击桌面“问渠图书馆”打开；再运行一次本脚本就是更新。" -ForegroundColor Green
Write-Host "Done. Double-click 'WenQuest Library' on the desktop; run this script again to update." -ForegroundColor Green
