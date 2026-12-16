#!/usr/bin/env bash
# 第 196 轮（Eddie 12-16“数据存一天”）：每天清空共用 ERPNext 里各厂的单据（主数据留着）、补期初库存、重启桥接。
# 由学习平台每天 03:30 的备份之后调用（deploy/backup.sh），也可手动运行。
. "$(dirname "$0")/lib.sh"
[ "$(envval FACTORY_INSTALLED)" = 1 ] || { log "数字工厂还没安装，跳过"; exit 0; }
erp_daily_reset
