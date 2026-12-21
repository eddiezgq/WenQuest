#!/usr/bin/env bash
# Switch the platform to new images (engine, gateway, web from one build) and restart the stack.
# Usage: deploy/update.sh [image]     (no image: restart with the current one, e.g. after editing .env)
# Called by the GitHub Actions deploy job; can also be run by hand on the server.
. "$(dirname "$0")/lib.sh"

NEW_IMAGE="${1:-}"
CURRENT=$(envval ENGINE_IMAGE)

if [ -n "$NEW_IMAGE" ] && [ "$NEW_IMAGE" != "$CURRENT" ]; then
    # A new image may upgrade the database; take a backup first if the site is already running.
    if [ -n "$(dc ps -q moodle 2>/dev/null)" ]; then
        # Skipped when a backup is less than an hour old or the disk is too full (round 19); a failed
        # backup is reported but does not stop the deploy.
        log "Backing up before the update..."
        "$(dirname "$0")/backup.sh" --pre-update || log "WARNING: the pre-update backup failed; continuing the update."
    fi
    log "Engine image: ${CURRENT:-none} -> $NEW_IMAGE"
    [ -n "$CURRENT" ] && echo "$CURRENT" >> .deploy-history
    set_images "$NEW_IMAGE"
fi

# 在线文档（第 121 轮）：OnlyOffice 和 Moodle 共用的签名密钥，第一次部署时生成；国内服务器拉不到 Docker Hub，
# 镜像改用基础镜像所在的国内仓库（和 CADDY_IMAGE 同一处，deploy.yml 的国内同步清单里有它）。
[ -n "$(envval DOCS_JWT_SECRET)" ] || { envset DOCS_JWT_SECRET "$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"; log "Online documents key created."; }
docs_ref=$(grep -oE 'onlyoffice/documentserver:[0-9.]+' "$WQ_DIR/docker-compose.yml" | head -n 1 || true)
caddy_img=$(envval CADDY_IMAGE)
if [ -n "$docs_ref" ] && [ "${caddy_img%/caddy:*}" != "$caddy_img" ]; then
    want="${caddy_img%/caddy:*}/${docs_ref#onlyoffice/}"
    [ "$want" = "$(envval DOCS_IMAGE)" ] || { envset DOCS_IMAGE "$want"; log "Online documents image: $want"; }
fi
# （第 121 轮附，11-08：这一段原在拉镜像之后，国内第一次部署时 DOCS_IMAGE 还没设，拉镜像就去了 Docker Hub 而失败，所以挪到这里。）

log "Pulling images..."
# 拉镜像断一次就重来（12-21 国内：拉 db/redis/caddy 时 "short read … unexpected EOF"，一次失败整次上线作废）
pull() { local i; for i in 1 2 3; do dc pull --quiet "$@" && return 0; log "Pull failed (try $i of 3), retrying..."; sleep 15; done; return 1; }
pull --ignore-buildable
pull moodle gateway web animator labcheck voice micro-synth blender
tools_here && pull cam bearing eda

# The web server also serves the digital factory (factory./erp.), reached over this network; create it
# if the factory has not been installed yet, so the web server can start either way.
docker network inspect factory-edge >/dev/null 2>&1 || docker network create factory-edge >/dev/null 2>&1 || true
# The QMS demo network exists on the US server; elsewhere (a new or China server) an empty one lets the web server start.
docker network inspect qms-edge >/dev/null 2>&1 || docker network create qms-edge >/dev/null 2>&1 || true
# 问渠质量 ERP 试点企业的开通交接文件夹（第 97 轮）：网关（uid 10001）写申请、服务器上 deploy 用户的开通程序写结果，
# 两边都要能写、能删，所以 777（只在本机，不对外）。要在 compose 起网关之前建好，否则 Docker 会建成 root 的。
install -d -m 777 "$WQ_DIR/pilot-queue" 2>/dev/null || mkdir -p "$WQ_DIR/pilot-queue"
chmod 777 "$WQ_DIR/pilot-queue" 2>/dev/null || true

# Digital factory course API (factory round 4, C2): copy its read-only key so the gateway can call
# https://factory.<domain>/api/course/*. The factory generates the key on its own deploys.
FACTORY_ENV="${FACTORY_DIR:-$WQ_DIR/factory}/.env"
if [ -r "$FACTORY_ENV" ]; then
    fk=$(grep -E '^WQ_FACTORY_READ_KEY=' "$FACTORY_ENV" | tail -n 1 | cut -d= -f2- || true)
    if [ -n "$fk" ] && [ "$fk" != "$(envval WQ_FACTORY_READ_KEY)" ]; then
        envset WQ_FACTORY_READ_KEY "$fk"
        log "Digital factory read key updated."
    fi
    [ -n "$(envval WQ_FACTORY_URL)" ] || envset WQ_FACTORY_URL "https://factory.$(envval SITE_DOMAIN)"
    # 工程任务单（第 11 轮 2.7（5））：任务单钥匙和班级工厂清单（编号:名称,…），课程里下达任务单时选班级工厂
    tk=$(grep -E '^WQ_FACTORY_TASK_KEY=' "$FACTORY_ENV" | tail -n 1 | cut -d= -f2- || true)
    if [ -n "$tk" ] && [ "$tk" != "$(envval WQ_FACTORY_TASK_KEY)" ]; then
        envset WQ_FACTORY_TASK_KEY "$tk"
        log "Digital factory task key updated."
    fi
    # 设计软件钥匙（第 39 轮第 4 步 / 第 41 轮）：问渠凸轮、缝纫机设计软件提交 CAE 计算
    ck=$(grep -E '^WQ_FACTORY_CAE_KEY=' "$FACTORY_ENV" | tail -n 1 | cut -d= -f2- || true)
    if [ -n "$ck" ] && [ "$ck" != "$(envval WQ_FACTORY_CAE_KEY)" ]; then
        envset WQ_FACTORY_CAE_KEY "$ck"
        log "Digital factory CAE key updated."
    fi
    CLASSES_FILE="$(dirname "$FACTORY_ENV")/classes.names"
    if [ -r "$CLASSES_FILE" ]; then
        cn=$(tr -d '\n' < "$CLASSES_FILE")
        [ "$cn" = "$(envval WQ_FACTORY_CLASSES)" ] || envset WQ_FACTORY_CLASSES "$cn"
    fi
fi

log "Starting services..."
dc up -d --no-build --remove-orphans
# 第 173 轮：美国服务器上不再跑凸轮、轴承、问渠电子（只留企业服务器那一份）；第 187 轮国内也不跑（并进问渠 CAD 安装版）。
# 以前起过的容器删掉，数据卷不动
if ! tools_here; then
    for s in cam bearing eda; do
        ids=$(docker ps -aq --filter "label=com.docker.compose.project.working_dir=$WQ_DIR" --filter "label=com.docker.compose.service=$s")
        [ -z "$ids" ] || { docker rm -f $ids >/dev/null; log "Removed the $s container (it runs inside WenQuest CAD / on the enterprise server now)."; }
    done
fi

# Caddy keeps running with its old settings when only the Caddyfile changed: check the new file and
# load it; a broken file is reported and the running settings are kept, so the site stays up.
if [ -n "$(dc ps -q caddy 2>/dev/null)" ]; then
    if dc exec -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
        dc exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 \
            && log "Web server settings reloaded." || log "WARNING: web server settings could not be reloaded."
    else
        log "WARNING: deploy/Caddyfile has an error; the web server keeps its previous settings:"
        dc exec -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile 2>&1 | tail -5
    fi
fi

# Wait for Moodle to finish installing or upgrading. First install can take several minutes.
log "Waiting for the learning platform to become healthy..."
for _ in $(seq 1 90); do
    status=$(docker inspect -f '{{.State.Health.Status}}' "$(dc ps -q moodle)" 2>/dev/null || echo unknown)
    if [ "$status" = "healthy" ]; then
        log "Learning platform is healthy."
        # 旧版本的镜像不留：每次部署都换一套新标签，原来只清无标签的，国内 11-08 攒到 143 个镜像 84 GB 把盘写满、
        # Moodle 起不来。只删没有容器在用、而且建了一天以上的；回退（rollback.sh）要用时会从镜像仓库重新拉。
        docker image prune -af --filter "until=24h" >/dev/null || true
        docker builder prune -af --filter "until=24h" >/dev/null 2>&1 || true
        exit 0
    fi
    sleep 10
done

log "Learning platform did not become healthy within 15 minutes. Recent logs:"
dc logs --tail 80 moodle
log "To roll back: deploy/rollback.sh"
exit 1
