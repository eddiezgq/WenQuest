# 问渠数字工厂 · 本机版一键启动（第 187 轮：自己做实验、数据留在自己电脑上）
# 用法（在 factory\digital 目录里，PowerShell）：
#   .\install-local.ps1                 # 问渠减速器厂
#   .\install-local.ps1 -Plant robot    # 工业园里的某座厂：robot pcb chip sensor motor software computer sewing
# 要先装好 Docker Desktop 并启动。用内置的模拟 ERPNext，不用另装 ERPNext；数据都在本机的 Docker 数据卷里。
param([string]$Plant = "")
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

docker version *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "没找到正在运行的 Docker。请先安装并启动 Docker Desktop：https://www.docker.com/products/docker-desktop/"; exit 1 }

$plantFile = ""
if ($Plant) {
    $plantFile = "/app/plants/wenquest-$Plant.yaml"
    if (-not (Test-Path "..\plants\wenquest-$Plant.yaml")) { Write-Host "没有这座厂：$Plant（看 factory\plants 里的 wenquest-*.yaml）"; exit 1 }
}

# .env：只在没有时写；已有的保留（里面可能有自己的设置）
if (-not (Test-Path .env)) {
    @(
        "WQ_ERPNEXT_API=http://mock-erpnext:8091",
        "WQ_PLANT_FILE=$plantFile",
        "WQ_ONT_EVENT_DAYS=7",
        "WQ_SIM_IDLE_MIN=30"
    ) | Set-Content -Encoding UTF8 .env
} elseif ($Plant) {
    (Get-Content .env) -replace '^WQ_PLANT_FILE=.*', "WQ_PLANT_FILE=$plantFile" | Set-Content -Encoding UTF8 .env
}

docker compose --profile mock up -d --build
if ($LASTEXITCODE -ne 0) { Write-Host "启动没成功，把上面的报错发给老师或 Claude"; exit 1 }
docker compose ps
Write-Host "数字工厂本机版已启动：http://localhost:8100   停止：docker compose down（数据保留）"
Start-Process "http://localhost:8100"
