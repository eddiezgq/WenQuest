# shellcheck shell=bash
# 数字工厂服务器脚本的公共部分。只供 source，不单独运行。
# 服务器目录默认 /opt/wenquest/factory（学习平台在上一级 /opt/wenquest）。
set -euo pipefail

FD="${FACTORY_DIR:-/opt/wenquest/factory}"
LEARN_DIR="${LEARN_DIR:-$(dirname "$FD")}"
cd "$FD"
mkdir -p library        # 零件库文件；先建好，免得 docker 以 root 身份建目录

# 从 .env 读一项（不 source，值里可能有空格）
envval() {
    local f="${2:-.env}" line
    line=$(grep -E "^$1=" "$f" 2>/dev/null | tail -n 1 || true)
    printf '%s' "${line#*=}"
}

envset() {
    touch .env
    if grep -qE "^$1=" .env; then
        sed -i "s|^$1=.*|$1=$2|" .env
    else
        printf '%s=%s\n' "$1" "$2" >> .env
    fi
}

learnval() { envval "$1" "$LEARN_DIR/.env"; }

dc() {
    local args=() f
    local def="docker-compose.yml"
    [ -f docker-compose.classes.yml ] && def="$def docker-compose.classes.yml"     # 班级工厂（第 10 轮）
    for f in ${FACTORY_COMPOSE:-$def}; do args+=(-f "$f"); done
    docker compose -p wq-factory "${args[@]}" "$@"
}

class_ids() { cat classes.ids 2>/dev/null || true; }      # 班级工厂编号（部署时由 classes.yaml 生成）

log() { printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"; }

# 在 ERPNext 里执行一个 Python 函数（bench execute），输出其返回值
bench_exec() {
    dc exec -T erp-backend bench --site "${ERP_SITE:-frontend}" execute "$@"
}

# 另建一座工厂（演示工厂第 9 轮、班级工厂第 10 轮共用）：历史库、ERPNext 站点、设置向导、钥匙、导数据、单点登录。可重复执行
# 用法：site_setup <显示名> <ERPNext 站点> <历史库> <站点入口服务> <枢纽内部地址> <工作台网址> <ERPNext 网址> <.env 前缀> <导数据参数> <服务…>
site_setup() {
    local label=$1 site=$2 db=$3 front=$4 hubint=$5 pub=$6 erppub=$7 pre=$8 seedopt=$9
    shift 9
    local year keys setup i
    [ -n "$(envval "${pre}_SECRET")" ] || envset "${pre}_SECRET" "$(tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 32 || true)"
    [ -n "$(envval "${pre}_ERP_OAUTH_SECRET")" ] || envset "${pre}_ERP_OAUTH_SECRET" "$(tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 40 || true)"
    # 第 134 轮：按清单起的厂换了清单（公司变了，如缝纫机厂从“示例缝纫机厂”换成“问渠缝纫机厂”）——旧站点里没有这家公司：
    # 删掉这座厂的 ERPNext 站点和历史库，按新清单重建（只在公司对不上时发生；其他厂、其他部署不受影响）
    if [ -n "${SETUP_COMPANY:-}" ] && dc exec -T erp-backend test -d "sites/$site"; then
        setup=$(ERP_SITE=$site bench_exec frappe.is_setup_complete 2>/dev/null | tail -n 1 || true)
        if [ "$setup" = "true" ] || [ "$setup" = "True" ] || [ "$setup" = "1" ]; then
            local has
            has=$(ERP_SITE=$site bench_exec frappe.db.exists --args "['Company', '$SETUP_COMPANY']" 2>/dev/null | tail -n 1 || true)
            if [ -z "$has" ] || [ "$has" = "None" ]; then
                log "$label：清单换了公司（$SETUP_COMPANY），重建 ERPNext 站点和历史库..."
                dc exec -T erp-backend bench drop-site "$site" --force --no-backup \
                    --root-login root --root-password "$(envval ERP_DB_ROOT_PASSWORD)" || true
                dc exec -T db psql -U wq -d wq_factory -c "drop database if exists $db with (force)" >/dev/null || true
                envset "${pre}_SEEDED" 0; envset "${pre}_ERP_API_KEY" ""; envset "${pre}_ERP_API_SECRET" ""
            fi
        fi
    fi
    dc exec -T db psql -U wq -d wq_factory -tAc "select 1 from pg_database where datname='$db'" | grep -q 1 \
        || { log "$label：新建历史库 $db..."; dc exec -T db psql -U wq -d wq_factory -c "create database $db" >/dev/null; }
    if ! dc exec -T erp-backend test -d "sites/$site"; then
        log "$label：新建 ERPNext 站点 $site（约 3–5 分钟）..."
        dc exec -T erp-backend bench new-site --mariadb-user-host-login-scope='%' \
            --admin-password="$(envval ERP_ADMIN_PASSWORD)" \
            --db-root-username=root --db-root-password="$(envval ERP_DB_ROOT_PASSWORD)" \
            --install-app erpnext "$site"
    fi
    setup=$(ERP_SITE=$site bench_exec frappe.is_setup_complete 2>/dev/null | tail -n 1 || true)
    if [ "$setup" != "true" ] && [ "$setup" != "True" ] && [ "$setup" != "1" ]; then
        log "$label：完成 ERPNext 设置向导..."
        year=$(date +%Y)
        ERP_SITE=$site bench_exec frappe.desk.page.setup_wizard.setup_wizard.initialize_system_settings_and_user --kwargs \
            "{'system_settings_data': {'language': 'en', 'country': 'United States', 'currency': 'USD', 'time_zone': 'America/New_York'}, 'user_data': {}}"
        ERP_SITE=$site bench_exec frappe.desk.page.setup_wizard.setup_wizard.setup_complete --kwargs \
            "{'args': {'language': 'English', 'country': 'United States', 'timezone': 'America/New_York', 'currency': 'USD',
              'company_name': '${SETUP_COMPANY:-问渠减速器厂 WenQuest Gearbox}', 'company_abbr': '${SETUP_ABBR:-WQ}', 'chart_of_accounts': 'Standard',
              'fy_start_date': '$year-01-01', 'fy_end_date': '$year-12-31', 'setup_demo': 0, 'enable_telemetry': 0}}"
    fi
    dc exec -T erp-backend bench --site "$site" set-config host_name "$erppub" >/dev/null
    if [ -z "$(envval "${pre}_ERP_API_KEY")" ]; then
        log "$label：生成 ERPNext 钥匙..."
        keys=$(ERP_SITE=$site bench_exec frappe.core.doctype.user.user.generate_keys --args "['Administrator']" | tail -n 1)
        envset "${pre}_ERP_API_KEY" "$(printf '%s' "$keys" | python3 -c 'import json,sys; print(json.load(sys.stdin)["api_key"])')"
        envset "${pre}_ERP_API_SECRET" "$(printf '%s' "$keys" | python3 -c 'import json,sys; print(json.load(sys.stdin)["api_secret"])')"
    fi
    dc up -d "$front"
    local seedargs=(python seed.py --url "http://$front:8080" --user Administrator --password "$(envval ERP_ADMIN_PASSWORD)"
                    --factory-url "$pub")
    if [ "$(envval "${pre}_SEEDED")" != 1 ]; then
        log "$label：导入工厂数据（${SEED_PLANT:-问渠减速器厂}）..."
        for i in 1 2 3 4 5 6; do
            # shellcheck disable=SC2086
            if dc run --rm ${SEED_PLANT:+-e WQ_PLANT_FILE=$SEED_PLANT} seed "${seedargs[@]}" $seedopt; then envset "${pre}_SEEDED" 1; break; fi
            log "导入没成功，20 秒后重试（第 $i 次）..."; sleep 20
        done
    elif [ -n "${SEED_PLANT:-}" ]; then
        # 第 71 轮：清单加了物料（如轮式人形 WQ-H1）——已建好的、按清单起的班级工厂每次部署补齐缺的物料、物料清单、工艺、检验模板
        # （seed.py 按名称查，已有的跳过；不带 --opening-stock，不动库存）
        dc run --rm -e WQ_PLANT_FILE="$SEED_PLANT" seed "${seedargs[@]}" > "/tmp/wq-seedup-$site.log" 2>&1 \
            && log "$label：清单里新加的物料已补进 ERPNext。" || { log "警告：$label 清单物料没补齐（下次部署再试）："; tail -5 "/tmp/wq-seedup-$site.log"; }
    fi
    dc run --rm ${SEED_PLANT:+-e WQ_PLANT_FILE=$SEED_PLANT} seed "${seedargs[@]}" --erp-sso-only --sso-secret "$(envval "${pre}_ERP_OAUTH_SECRET")" \
        --hub-internal "$hubint" > "/tmp/wq-sso-$site.log" 2>&1 \
        && log "$label：单点登录已配置。" || { log "警告：$label 单点登录没配置成功："; tail -5 "/tmp/wq-sso-$site.log"; }
    dc up -d "$@"                 # 钥匙刚生成时让它们带上新配置
}

# 企业版演示工厂（第 9 轮）
demo_setup() {
    local domain
    domain=$(envval SITE_DOMAIN)
    # 第 9 轮用的 .env 名字（WQ_DEMO_*，DEMO_SEEDED）沿用
    [ "$(envval DEMO_SEEDED)" = 1 ] && envset WQ_DEMO_SEEDED 1
    site_setup 演示工厂 demo wq_demo erp-frontend-demo http://wqf-hub-demo:8100 "https://demo.$domain" \
        "https://demo-erp.$domain" WQ_DEMO "--opening-stock --teach-stock" hub-demo sim-demo bridge-demo bus-demo
}

# 班级（小组）工厂（第 10 轮）：class_setup <编号>
# 第 196 轮（Eddie 12-16“工厂共用 erp”）：不再各建 ERPNext 站点——在主站点（frontend，erp.<域名>）里建这座厂的公司，
# 按公司导数据；单点登录、钥匙都用主站点的。公司名、缩写由 classes.py --companies 给（全站不重名）。可重复执行。
class_setup() {
    local id=$1 up line co abbr country cur plant
    up=$(printf '%s' "$1" | tr '[:lower:]' '[:upper:]')
    line=$(awk -F'\t' -v id="$id" '$1 == id' classes.companies 2>/dev/null | head -n 1 || true)
    [ -n "$line" ] || { log "班级工厂 $id：classes.companies 里没有这座厂"; return 1; }
    co=$(printf '%s' "$line" | cut -f2); abbr=$(printf '%s' "$line" | cut -f3)
    country=$(printf '%s' "$line" | cut -f4); cur=$(printf '%s' "$line" | cut -f5); plant=$(printf '%s' "$line" | cut -f6)
    [ -n "$(envval "WQ_C_${up}_SECRET")" ] || envset "WQ_C_${up}_SECRET" "$(tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 32 || true)"
    dc exec -T db psql -U wq -d wq_factory -tAc "select 1 from pg_database where datname='wq_c_$id'" | grep -q 1 \
        || { log "班级工厂 $id：新建历史库 wq_c_$id..."; dc exec -T db psql -U wq -d wq_factory -c "create database wq_c_$id" >/dev/null; }
    erp_company "$co" "$abbr" "$country" "$cur" || return 1
    local seedargs=(python seed.py --url "http://erp-frontend:8080" --user Administrator --password "$(envval ERP_ADMIN_PASSWORD)"
                    --company "$co" --factory-url "https://$id.factory.$(envval SITE_DOMAIN)")
    if [ "$(envval "WQ_C_${up}_SEEDED_SHARED")" != 1 ]; then
        log "班级工厂 $id：导入工厂数据到公司 $co..."
        local i ok=0
        for i in 1 2 3 4 5 6; do
            # shellcheck disable=SC2086
            if dc run --rm ${plant:+-e WQ_PLANT_FILE=$plant} seed "${seedargs[@]}" --opening-stock --teach-stock; then ok=1; break; fi
            log "导入没成功，20 秒后重试（第 $i 次）..."; sleep 20
        done
        [ "$ok" = 1 ] || return 1
        envset "WQ_C_${up}_SEEDED_SHARED" 1
    elif [ -n "$plant" ]; then          # 清单加了物料：补齐（已有的跳过，不动库存）
        dc run --rm -e WQ_PLANT_FILE="$plant" seed "${seedargs[@]}" > "/tmp/wq-seedup-c-$id.log" 2>&1 \
            && log "班级工厂 $id：清单里新加的物料已补进 ERPNext。" || { log "警告：班级工厂 $id 清单物料没补齐（下次部署再试）："; tail -5 "/tmp/wq-seedup-c-$id.log"; }
    fi
    dc up -d "hub-c-$id" "sim-c-$id" "bridge-c-$id" "bus-c-$id"
}

# 第 196 轮：在主站点里建一家公司（ERPNext 建公司时自带科目表、默认仓库、成本中心）。已有就跳过
erp_company() {
    local co=$1 abbr=$2 country=$3 cur=$4 has
    has=$(bench_exec frappe.db.exists --args "['Company', '$co']" 2>/dev/null | tail -n 1 || true)
    if [ -n "$has" ] && [ "$has" != "None" ]; then return 0; fi
    log "共用 ERPNext：新建公司 $co（$abbr）..."
    bench_exec frappe.client.insert --kwargs "{'doc': {'doctype': 'Company', 'company_name': '$co', 'abbr': '$abbr',
        'default_currency': '$cur', 'country': '$country', 'create_chart_of_accounts_based_on': 'Standard Template',
        'chart_of_accounts': 'Standard'}}" >/dev/null
}

# 第 196 轮：旧的“每座班级厂一个 ERPNext 站点”（c-<编号>）删掉，腾出数据库和硬盘；各厂已改连主站点
erp_drop_class_sites() {
    local s dropped=0
    for s in $(dc exec -T erp-backend bash -c 'ls -d sites/c-* 2>/dev/null | xargs -rn1 basename' | tr -d '\r'); do
        dropped=1
        log "删旧的班级工厂 ERPNext 站点 $s..."
        dc exec -T erp-backend bench drop-site "$s" --force --no-backup \
            --root-login root --root-password "$(envval ERP_DB_ROOT_PASSWORD)" >/dev/null || log "警告：$s 没删掉"
    done
    [ "$dropped" = 1 ] || return 0
    for s in $(class_ids); do
        local up; up=$(printf '%s' "$s" | tr '[:lower:]' '[:upper:]')
        envset "WQ_C_${up}_ERP_API_KEY" ""; envset "WQ_C_${up}_ERP_API_SECRET" ""; envset "WQ_C_${up}_SEEDED" 0
    done
    # 旧的各厂 ERPNext 前端容器已不在服务配置里，按名字删
    docker ps -aq --filter "name=wq-factory-erp-frontend-c-" | xargs -r docker rm -f >/dev/null 2>&1 || true
}

# 第 196 轮（“数据存一天”）：每天把共用 ERPNext 里各公司的单据清空（ERPNext 自带的“交易删除记录”，物料、BOM、
# 客户、供应商等主数据都在），再按清单补期初库存，最后重启各厂桥接（清掉缓存）。由学习平台每天 03:30 的备份之后调用
# 等 ERPNext 后台队列里的“交易删除记录”都不在排队、运行中；$1 = 最多等几秒。没等到返回 1，剩下几条在 $left
erp_wait_deletions() {
    local t=0
    while :; do
        # bench execute 结果为 0 时什么都不打印，所以空也算 0（12-17 起每天白等 30 分钟）
        left=$(bench_exec frappe.db.count --args "['Transaction Deletion Record', {'status': ['in', ['Queued', 'Running']]}]" </dev/null 2>/dev/null | tail -n 1 || true)
        left=${left:-0}
        [ "$left" = 0 ] && return 0
        [ "$t" -ge "$1" ] && return 1
        sleep 10; t=$((t + 10))
    done
}

erp_daily_reset() {
    local id co plant list=/tmp/wq-erp-companies.tsv
    # 主厂的公司是 install.sh 设置向导建的；班级厂的公司由 classes.py --companies 给
    { printf 'main\t问渠减速器厂 WenQuest Gearbox\t\t\t\t\n'; cat classes.companies 2>/dev/null; } > "$list"
    # 一家一家来：ERPNext 同一时间只让一条“交易删除记录”排队或运行，前一家没删完就插下一家会被拒
    # （12-21 第一次全清时隔一家失败一家）。插入失败时把 ERPNext 的报错末行写进日志
    local out left n=0 bad=0
    while IFS=$'\t' read -r id co _ _ _ _; do
        [ -n "$co" ] || continue
        log "共用 ERPNext：清空 $co 的单据..."
        # 直接以“已提交”插入：ERPNext 走自己的提交流程，把删除排进后台队列
        # </dev/null：docker compose exec / run 会读标准输入，把清单后面几行吃掉（12-17 起每天只清了主厂）
        if ! out=$(bench_exec frappe.client.insert --kwargs "{'doc': {'doctype': 'Transaction Deletion Record', 'company': '$co', 'docstatus': 1}}" </dev/null 2>&1); then
            log "警告：$co 的单据清空没开始：$(printf '%s' "$out" | grep -v '^\s*$' | tail -n 1 | cut -c1-200)"
            bad=$((bad + 1))
            continue
        fi
        n=$((n + 1))
        erp_wait_deletions 600 || log "警告：$co 的单据清空 10 分钟没跑完，接着清下一家"
    done < "$list"
    erp_wait_deletions 1200 || log "警告：还有 $left 条单据清空没跑完，照样补期初库存"
    log "共用 ERPNext：单据清空排了 $n 家，没开始 $bad 家"
    while IFS=$'\t' read -r id co _ _ _ plant; do
        [ -n "$co" ] || continue
        # shellcheck disable=SC2086
        dc run --rm ${plant:+-e WQ_PLANT_FILE=$plant} seed python seed.py --url "http://erp-frontend:8080" --user Administrator \
            --password "$(envval ERP_ADMIN_PASSWORD)" --company "$co" --opening-stock --teach-stock </dev/null > "/tmp/wq-reset-$id.log" 2>&1 \
            || { log "警告：$co 期初库存没补上："; tail -3 "/tmp/wq-reset-$id.log"; }
    done < "$list"
    # shellcheck disable=SC2046
    dc restart bridge $(dc config --services 2>/dev/null | grep '^bridge-c-' || true) >/dev/null 2>&1 || true
    log "共用 ERPNext：每日清空完成"
}
