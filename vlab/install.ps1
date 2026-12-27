# 问渠虚拟实验室 个人版 —— 一键安装 / 更新（Windows 10/11）
# WenQuest Virtual Lab personal edition — one-step install / update.
# 用法 / Usage（在 PowerShell 里粘贴这两行 / paste these two lines into PowerShell）：
#   $f = "$env:TEMP\wqlab-install.ps1"; iwr -UseBasicParsing https://raw.githubusercontent.com/eddiezgq/WenQuest/main/vlab/install.ps1 -OutFile $f
#   powershell -NoProfile -ExecutionPolicy Bypass -File $f
# 可选参数 / options: -Root D:\wenquest-vlab -NoLaunch
# 再运行一次就是更新程序；学习进度在浏览器里，不受影响。Running it again updates the program.
param(
  [string]$Root = "$env:USERPROFILE\wenquest-vlab",
  [switch]$NoLaunch,
  [string]$Branch = "main"
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Repo = "eddiezgq/WenQuest"
$App = Join-Path $Root "app"
function Step($msg) { Write-Host ""; Write-Host "==> $msg" -ForegroundColor Cyan }

Step "1/6 建目录 / folders: $Root"
foreach ($d in @($Root, $App, "$Root\data", "$Root\logs")) { New-Item -ItemType Directory -Force -Path $d | Out-Null }

Step "2/6 找 Python 3.10–3.13 / find Python"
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

Step "3/6 取程序 / get the program ($Repo, $Branch)"
# 先关掉正在运行的实验室服务 / stop the running app before replacing files
Get-CimInstance Win32_Process -Filter "Name='pythonw.exe' OR Name='python.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -like "*wqlab*" -and $_.CommandLine -like "* serve*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
# 只按文件下载实验室用到的几处（不用 git）/ download only the parts the virtual lab needs, file by file
$Stage = Join-Path $App "_new"
if (Test-Path $Stage) { Remove-Item -Recurse -Force $Stage }
New-Item -ItemType Directory -Force -Path $Stage | Out-Null
$headers = @{ "User-Agent" = "WenQuestVLabInstaller" }
function Retry([scriptblock]$do) { for ($n = 1; ; $n++) { try { return & $do } catch { if ($n -ge 5) { throw }; Start-Sleep -Seconds (3 * $n) } } }
function Get-File($path) {
  $dest = Join-Path $Stage ($path -replace "/", "\")
  New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
  Retry { Invoke-WebRequest -Headers $headers -UseBasicParsing "https://raw.githubusercontent.com/$Repo/$Branch/$path" -OutFile $dest } | Out-Null
}
# 文件清单一次取全（GitHub 未登录每小时只能问 60 次接口，逐个目录列会在连着更新两次时超限）
# the whole file list in one API call (unauthenticated GitHub allows 60 calls an hour; listing folder by folder ran out on a second update)
$script:Tree = $null
function Get-Dir($path) {
  if (-not $script:Tree) {
    $t = Retry { Invoke-RestMethod -Headers $headers "https://api.github.com/repos/$Repo/git/trees/$($Branch)?recursive=1" }
    if ($t.truncated) { throw "文件清单太大被截断，请联系维护者 / the file list was truncated" }
    $script:Tree = $t.tree
  }
  foreach ($it in $script:Tree) {
    if ($it.type -eq "blob" -and $it.path.StartsWith("$path/") -and $it.path.Substring($path.Length) -notmatch "/tests/") { Get-File $it.path }
  }
}
Get-Dir "vlab"
Get-Dir "labs/vlab"
foreach ($f in @("plan.yaml", "status.yaml", "names_en.yaml")) { Get-File "labs/registry/$f" }
Get-File "services/gateway/app/production/labs.py"
Get-Dir "services/gateway/app/production/labkit"
Get-Dir "services/gateway/app/production/three"
Get-File "services/gateway/app/library.py"
Get-Dir "textbook/robotics/models"
# 机器人实验（第 212 轮）用数字工厂的标定模型 / the digital factory's calibration model for the robot labs
foreach ($f in @("__init__.py", "calib.py", "runin.py")) { Get-File "factory/digital/sim/$f" }
foreach ($f in @("__init__.py", "wqcr5.py")) { Get-File "factory/digital/cae/$f" }
if (-not (Test-Path "$Stage\vlab\wqlab\__main__.py") -or -not (Test-Path "$Stage\services\gateway\app\production\labkit\kit.js") -or -not (Test-Path "$Stage\factory\digital\sim\calib.py")) { throw "程序没有下载全 / download incomplete" }
foreach ($part in @("vlab", "labs", "services", "textbook", "factory")) {
  robocopy (Join-Path $Stage $part) (Join-Path $App $part) /MIR /R:3 /W:2 /XD __pycache__ /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "替换程序文件失败（robocopy $LASTEXITCODE）/ could not replace program files" }
}
$global:LASTEXITCODE = 0
Remove-Item -Recurse -Force $Stage -ErrorAction SilentlyContinue
# 物理仿真实验用的 MuJoCo 浏览器版（官方 npm 包，约 5 MB，核对 SHA-256；装过同一版本就跳过）
# MuJoCo's official browser build for the physics labs (npm package, ~5 MB, SHA-256 checked; skipped when present)
$MjVer = "3.14.0"; $MjSha = "F845A07AB81303CC6579FEC07136818BED21D44A31C1911340F61E06F4D11EEE"
$MjDir = Join-Path $App "vendor\mujoco\$MjVer"
if (-not (Test-Path "$MjDir\mujoco.wasm")) {
  $tgz = Join-Path $env:TEMP "wqlab-mujoco-$MjVer.tgz"
  Retry { Invoke-WebRequest -Headers $headers -UseBasicParsing "https://registry.npmjs.org/@mujoco/mujoco/-/mujoco-$MjVer.tgz" -OutFile $tgz } | Out-Null
  if ((Get-FileHash $tgz -Algorithm SHA256).Hash -ne $MjSha) { throw "MuJoCo 下载校验不符 / MuJoCo download checksum mismatch" }
  $mjx = Join-Path $env:TEMP "wqlab-mujoco-x"
  if (Test-Path $mjx) { Remove-Item -Recurse -Force $mjx }
  New-Item -ItemType Directory -Force -Path $mjx, $MjDir | Out-Null
  tar -xzf $tgz -C $mjx
  if ($LASTEXITCODE -ne 0) { throw "MuJoCo 解压失败 / could not unpack MuJoCo" }
  Copy-Item "$mjx\package\mujoco.js", "$mjx\package\mujoco.wasm" $MjDir -Force
  Remove-Item -Recurse -Force $mjx, $tgz -ErrorAction SilentlyContinue
}

# 数控与 CAM 实验室用的问渠 CAM 计算包（freecad-ai-parts 钉死的版本，见 vlab/wqlab/cam_pin.json；git 树一次列出、按文件下载）
# WenQuest CAM for the CNC lab: the pinned commit of eddiezgq/freecad-ai-parts, listed once from the git tree, file by file
$Pin = Get-Content -Raw -Encoding UTF8 "$App\vlab\wqlab\cam_pin.json" | ConvertFrom-Json
$CamDir = Join-Path $App ("vendor\cam\" + $Pin.commit.Substring(0, 12))
if (-not (Test-Path "$CamDir\analysis\cam\__init__.py")) {
  $tree = Retry { Invoke-RestMethod -Headers $headers "https://api.github.com/repos/$($Pin.repo)/git/trees/$($Pin.commit)?recursive=1" }
  $want = $tree.tree | Where-Object { $_.type -eq "blob" -and $_.path -notlike "*__pycache__*" -and $_.path -notlike "*/tests/*" } |
    Where-Object { $p = $_.path; $Pin.paths | Where-Object { $p -eq $_ -or $p.StartsWith("$_/") } }
  $camNew = "$CamDir._new"
  if (Test-Path $camNew) { Remove-Item -Recurse -Force $camNew }
  foreach ($f in $want) {
    $dest = Join-Path $camNew ($f.path -replace "/", "\")
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Retry { Invoke-WebRequest -Headers $headers -UseBasicParsing "https://raw.githubusercontent.com/$($Pin.repo)/$($Pin.commit)/$($f.path)" -OutFile $dest } | Out-Null
  }
  if (-not (Test-Path "$camNew\analysis\cam\__init__.py")) { throw "问渠 CAM 计算包没下载全 / WenQuest CAM download incomplete" }
  Move-Item $camNew $CamDir
}

Step "4/6 Python 环境与依赖 / virtual environment and packages"
$Venv = Join-Path $App "venv"
if (-not (Test-Path "$Venv\Scripts\python.exe")) { & $Py -m venv $Venv }
$VPy = "$Venv\Scripts\python.exe"
$VPyw = "$Venv\Scripts\pythonw.exe"
& $VPy -m pip install --upgrade --quiet pip
& $VPy -m pip install --quiet -r "$App\vlab\requirements.txt"
if ($LASTEXITCODE -ne 0) { throw "依赖安装失败 / pip install failed" }

Step "5/6 生成实验页 / build the lab pages"
$env:WQLAB_HOME = "$Root\data"
Push-Location "$App\vlab"
try { & $VPy -m wqlab build; if ($LASTEXITCODE -ne 0) { throw "实验页生成失败 / build failed" } } finally { Pop-Location }

Step "6/6 桌面快捷方式与 wqlab:// 链接（学习平台点“打开虚拟实验”用）/ shortcut and wqlab:// links"
[Environment]::SetEnvironmentVariable("WQLAB_HOME", "$Root\data", "User")
$Icon = "$App\vlab\wqlab\static\wqlab.ico"
$ws = New-Object -ComObject WScript.Shell
foreach ($dir in @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("Programs"))) {
  $final = Join-Path $dir "问渠虚拟实验室.lnk"
  $tmp = Join-Path $dir "WenQuestVirtualLab.lnk"
  Remove-Item -Force -ErrorAction SilentlyContinue $final, $tmp
  $lnk = $ws.CreateShortcut($tmp)
  $lnk.TargetPath = $VPyw
  $lnk.Arguments = "-m wqlab open"
  $lnk.WorkingDirectory = "$App\vlab"
  $lnk.IconLocation = $Icon
  $lnk.Description = "WenQuest Virtual Lab"
  $lnk.Save()
  Rename-Item -Path $tmp -NewName "问渠虚拟实验室.lnk"
}
# 只登记给当前用户（HKCU），不用管理员 / per-user registration, no admin rights needed
$K = "HKCU:\Software\Classes\wqlab"
New-Item -Force -Path "$K\shell\open\command" | Out-Null
Set-ItemProperty -Path $K -Name "(default)" -Value "URL:WenQuest Virtual Lab"
Set-ItemProperty -Path $K -Name "URL Protocol" -Value ""
New-Item -Force -Path "$K\DefaultIcon" | Out-Null
Set-ItemProperty -Path "$K\DefaultIcon" -Name "(default)" -Value $Icon
Set-ItemProperty -Path "$K\shell\open\command" -Name "(default)" -Value "`"$VPyw`" -m wqlab open `"%1`""
# pythonw 找模块靠工作目录：登记一个 .pth，让 wqlab 在哪里启动都能找到 / make wqlab importable from anywhere
$site = & $VPy -c "import sysconfig; print(sysconfig.get_paths()['purelib'])"
Set-Content -Encoding ASCII -Path (Join-Path $site.Trim() "wenquest-vlab.pth") -Value "$App\vlab"

# 每周日 5:10 自动更新一次（跟上平台改过的实验）/ weekly update so local labs follow the platform
$upd = "`$f = `"`$env:TEMP\wqlab-install.ps1`"; iwr -UseBasicParsing https://raw.githubusercontent.com/$Repo/$Branch/vlab/install.ps1 -OutFile `$f; & powershell -NoProfile -ExecutionPolicy Bypass -File `$f -NoLaunch -Root `"$Root`" -Branch $Branch"
$set = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1)
$act = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"$upd`""
Register-ScheduledTask -TaskName "WenQuestVLab-Update" -Action $act -Trigger (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 5:10am) -Settings $set -Description "问渠虚拟实验室每周更新 / weekly update" -Force | Out-Null

if (-not $NoLaunch) { Start-Process -FilePath $VPyw -ArgumentList "-m wqlab open" -WorkingDirectory "$App\vlab" }
Write-Host ""
Write-Host "装好了。以后双击桌面“问渠虚拟实验室”打开；再运行一次本脚本就是更新。" -ForegroundColor Green
Write-Host "Done. Double-click 'WenQuest Virtual Lab' on the desktop; run this script again to update." -ForegroundColor Green
