#!/usr/bin/env bash
# The pilot company's demo copy (wenquest-ops PLAN-DEE-4, project lead 2026-12-23 "好"): its own installation next to
# the pilot, so everybody can click anything. Runs on the enterprise server; prints counts only, never names or content.
#   new            install it (test accounts only, no password known to anyone)
#   address        put its address on the list of addresses that get a certificate
#   token <sha>    a token that can only send files, for 3 hours
#   access         the operations manager's demo account gets every right (this demo only)
#   rules <sha>    the company's own numbers for complaints, samples and corrective actions (a file sent with that token), and
#                  a few invented records marked EXAMPLE
#   load <sha>     the prepared demo data (a file sent with that token): database, then the documents that the pilot's
#                  own installation already holds are copied (read only there); the owner signs in as in the pilot
set -euo pipefail
QMS=/opt/wenquest/qms; T=/opt/wenquest/qms-tenants/deedemo; P=qms-deedemo
db() { docker exec -i $P-db-1 psql -v ON_ERROR_STOP=1 -q -U wqo -d wqo -At "$@"; }
case "$1" in
new)
    ! grep -q '^WQO_INSTALLED=.' "$T/.env" 2> /dev/null || { echo "it is there already"; exit 0; }
    if [ -e "$T" ]; then                            # an installation that stopped half way: nothing is in it yet
        docker ps -aq --filter "label=com.docker.compose.project=$P" | xargs -r docker rm -f > /dev/null
        docker volume ls -q --filter "label=com.docker.compose.project=$P" | xargs -r docker volume rm > /dev/null
        rm -rf /opt/wenquest/qms-tenants/deedemo
    fi
    cd $QMS
    (umask 077; : > "$T.log")
    name=$(docker exec -i qms-deevet-hub-1 python -c 'from wqops import company as C; print(C.load("/company/company.yaml")["company"]["name"])')
    ./tenant.sh new deedemo --name "$name (DEMO)" --contact "Demo Owner" --email demo.owner@x.example \
        --lang en --result "$T.signin" > "$T.log" 2>&1 < /dev/null || { tail -n 15 "$T.log"; exit 1; }
    rm -f "$T.signin"                               # nobody uses that password: load replaces it
    sed -i '/^WQO_SMTP_/d; /^WQO_FEEDBACK_TO=/d; /^WQO_MUST_CHANGE=/d' "$T/.env"      # a demo sends no mail
    tail -n 2 "$T.log"; free -m | head -2; df -h /opt/wenquest | tail -1 ;;
address)                                            # its certificate: the name on this server's own list
    e=/opt/wenquest/edge; d=$(sed -n 's/^WQO_DOMAIN=//p' "$T/.env")
    [[ "$d" == deedemo.qms.* ]] || { echo "unexpected address"; exit 1; }
    grep -qxF "$d" $e/allow-local.txt 2> /dev/null || echo "$d" >> $e/allow-local.txt
    python3 $e/bridge-sync.py; ls $e/allow | wc -l; ls $e/allow | grep -c '^deedemo\.qms' ;;
token)
    [[ "$2" =~ ^[0-9a-f]{64}$ ]] || { echo "not a hash"; exit 1; }
    # the one before, if it has not run out: ended first
    db -c "update integration_tokens set revoked_by = 'WenQuest server', revoked_at = now(), revoke_note = 'files sent' where name = 'demo data' and revoked_at is null"
    echo "insert into integration_tokens (name, scopes, token_hash, prefix, created_by, expires_at) values ('demo data',
        '{documents:send}', '$2', 'wqo_upload', 'WenQuest server', now() + interval '3 hours') returning 'until ' || expires_at" | db ;;
ask)                                                # the assistant on the real files: what it answers stays in the demo
    docker exec -i $P-hub-1 python - <<'PY'
import datetime as dt, os, re, time
import psycopg
from psycopg.rows import dict_row
from wqops import company as C
from wqops.hub.ai import agent as AG, drafting as DR, llm as L, quality_tools as QT, record_tool as RT, tools as T
from wqops.hub.ont import api as OA, quality_home as QH
m = C.load("/company/company.yaml")
with psycopg.connect(os.environ["WQO_DB"], row_factory=dict_row, autocommit=True) as c:
    u = c.execute("select * from users where 'owner' = any(roles)").fetchone()
    today = OA.today(m)
    lot = c.execute("select lot_no from iqc_inspections group by 1 order by count(*) desc limit 1").fetchone()["lot_no"]
    ncr = c.execute("select n.name from ncr_records n join iqc_inspections i on i.ncr_id = n.id where i.lot_no = %s limit 1", (lot,)).fetchone()["name"]
    q = QH.build(c, u, today, tz="America/New_York")["lots"]["suppliers"]
    worst = max(q, key=lambda x: x["bad"])
    ask = [("What needs my attention today?", None),
           (f"What do we know about lot {lot}?", ncr),
           (f"Which customers received lot {lot}, and is that list complete?", "EXAMPLE Clinic A"),
           ("Which supplier has the most lots with defects in the last 12 months, and how many?", worst["name"].split()[0]),
           ("According to our procedures, who decides what happens to nonconforming product, and what has to be written down?", None),
           ("What temperature and humidity limits apply in the warehouse, and what do we do when they are exceeded?", "0900")]
    chat = c.execute("insert into ai_chats (email) values (%s) returning id", (u["email"],)).fetchone()["id"]
    c.execute("update ai_chats set title = 'Six questions' where id = %s", (chat,)) if c.execute("select 1 from information_schema.columns where table_name = 'ai_chats' and column_name = 'title'").fetchone() else None
    model = L.from_env()
    for i, (text, want) in enumerate(ask, 1):
        t = time.time()
        ctx = T.Ctx(conn=c, user=u, today=today, manifest=m)
        r = AG.ask(ctx, text, model, [*DR.DRAFT_TOOLS, RT.TOOL, *QT.TOOLS], chat_id=chat)
        a = r["answer"]
        print(i, r["engine"], f"{time.time() - t:.0f} s, verified {r['verified']}, unverified {len(r['unverified'])}, words {len(a.split())},",
              "tools", [f"{x['tool']}{'' if x['ok'] else '!'}" for x in r["tool_calls"]], "documents cited", len(set(re.findall(r"Record:document/(\d+)", a))),
              "expected found", None if want is None else want.lower() in a.lower())
PY
    ;;
access)                                             # project lead 2026-12-23 22:40: this demo account may do everything
    cd "$T"
    exec 9>/tmp/wenquest-deploy.lock; flock -w 1500 9
    python3 - company/company.yaml <<'PY'
import json, sys
p = sys.argv[1]; m = json.load(open(p, encoding="utf-8"))
who = [x for x in m["people"] if x["email"] == "demo.operations.manager@x.example"]
assert len(who) == 1, "no such demo account"
who[0]["roles"] = ["owner", "ops_manager", "quality"]
json.dump(m, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
PY
    docker restart $P-hub-1 > /dev/null; sleep 15
    for i in $(seq 1 30); do docker exec $P-hub-1 python -c "import urllib.request as u; u.urlopen('http://localhost:8000/api/health')" 2> /dev/null && break; sleep 4; done
    db -c "select 'roles ' || array_to_string(roles, ',') || ', password set: ' || (password_hash is not null) from users where email = 'demo.operations.manager@x.example'" \
       -c "select 'people with every right ' || count(*) from users where active and 'owner' = any(roles)" ;;
rules)                                              # project lead 2026-12-24 "按建议": the 4000 procedures' settings
    [[ "$2" =~ ^[0-9a-f]{64}$ ]] || { echo "not a hash"; exit 1; }
    docker exec -i $P-hub-1 python - "/data/files/${2:0:2}/$2" "$2" <<'PY'
import datetime as dt, json, os, sys
import psycopg
from psycopg.rows import dict_row
from wqops import company as C
from wqops.hub.quality import capa_plan as CP, complaints as CMP, first_lot as FL, ncr_lines as NL, samples as S, scars as SC
j = json.load(open(sys.argv[1], encoding="utf-8"))
who = "demo.quality.manager@x.example"
with psycopg.connect(os.environ["WQO_DB"], row_factory=dict_row, autocommit=True) as c, c.transaction():
    CMP.set_settings(c, who, j["complaints"]["risk"], j["complaints"]["ask_device"], j["complaints"]["recipients"])
    d = CMP.deadlines(c)[0]
    CMP.save_deadline(c, who, d["id"], j["deadline"]["label"], j["deadline"]["days"])
    S.set_settings(c, who, j["samples"])
    CP.set_settings(c, who, j["capa"]["approve_plan"], j["capa"]["contain_days"])
    FL.set_restart_months(c, who, j["restart_months"])
    board = [{**{k: v for k, v in b.items() if k != "role"}, "email": f"demo.{b['role']}@x.example"} for b in j["board"]]
    NL.set_settings(c, who, board, NL.settings(c)["scale"])
    n = c.execute("update documents set status = 'obsolete', obsolete_reason = 'settings, not a document' where sha256 = %s "
                  "and status in ('to_classify', 'to_review') returning id", (sys.argv[2],)).rowcount
    today, x, eng = dt.date.today(), j["examples"], "demo.quality.engineer@x.example"
    if not c.execute("select 1 from samples").fetchone():            # once: everything invented says EXAMPLE
        for r in x["samples"]:
            S.create(c, eng, r, today)
        SC.create(c, eng, x["scar"])
        i = CMP.create(c, who, x["complaint"], today=today)["id"]
        CMP.start(c, who, i)
        CMP.update(c, {"email": eng, "roles": ["quality"]}, i, x["complaint_then"], today=today)
    print("samples", c.execute("select count(*) as n from samples").fetchone()["n"], "supplier requests",
          c.execute("select count(*) as n from scars").fetchone()["n"])
    print("risk levels", len(CMP.settings(c)["risk"]["levels"]), "products", len(S.settings(c)["quantities"]), "board", len(board), "file set aside", n)
PY
    ;;
load)
    [[ "$2" =~ ^[0-9a-f]{64}$ ]] || { echo "not a hash"; exit 1; }
    w=$(mktemp -d); trap 'rm -rf "$w"' EXIT; chmod 700 "$w"
    docker exec $P-hub-1 cat "/data/files/${2:0:2}/$2" | base64 -d > "$w/d"
    [ "$(head -c 5 "$w/d")" = PGDMP ] || { echo "that file is not a database"; exit 1; }
    cd "$T"; . ./lib.sh
    exec 9>/tmp/wenquest-deploy.lock; flock -w 1500 9
    here=$(db -c 'select count(*) from schema_migrations')
    ./backup.sh 2>&1 | tail -1                      # what is there now, before it is replaced
    dc stop hub > /dev/null 2>&1
    db -c 'drop schema public cascade' -c 'create schema public' 2> /dev/null
    docker exec -i $P-db-1 pg_restore -U wqo -d wqo --no-owner < "$w/d" 2> /dev/null || true
    echo "migrations: installed $here, data $(db -c 'select count(*) from schema_migrations')"
    # the owner signs in with the same password as in the pilot: its hash goes from one database to the other
    docker exec qms-deevet-db-1 psql -U wqo -d wqo -At -c \
        "select password_hash from users where 'owner' = any(roles) and active and password_hash is not null order by id limit 1" > "$w/h"
    [ -s "$w/h" ] || { echo "no owner in the pilot"; exit 1; }
    printf "update users set password_hash = '%s', must_change = false where email = 'demo.owner@x.example' returning 'owner set'" "$(cat "$w/h")" | db
    python3 - company/company.yaml <<'PY'
import json, sys
p = sys.argv[1]; m = json.load(open(p, encoding="utf-8"))
R = {"Owner": "owner", "Quality Manager": "quality", "Quality Engineer": "quality",
     "Operations Manager": ["owner", "ops_manager", "quality"],              # everything, for the hands-on guide (12-23)
     "President": "ops_manager", "Office Staff": "warehouse", "Warehouse Staff": "warehouse"}
m["people"] = [{"name": f"Demo {n}", "email": f"demo.{n.lower().replace(' ', '.')}@x.example", "roles": [r] if isinstance(r, str) else r,
                "department": "leadership"} for n, r in R.items()]
m["company"]["name"] = "DEMO - " + m["company"]["name"].removeprefix("DEMO - ").removesuffix(" (DEMO)")   # first: the menu cuts long names
json.dump(m, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
PY
    dc up -d hub > /dev/null 2>&1; sleep 20
    db -c "select distinct sha256 from documents" | sort > "$w/want"
    have() { docker exec "$1" sh -c 'cd /data/files && find . -type f' | sed 's#.*/##' | sort; }
    have $P-hub-1 > "$w/a"; have qms-deevet-hub-1 > "$w/b"
    comm -23 "$w/want" "$w/a" | comm -12 - "$w/b" | sed 's#^\(..\)#./\1/\1#' > "$w/copy"
    docker exec -i qms-deevet-hub-1 tar -cf - -C /data/files -T - < "$w/copy" | docker exec -i $P-hub-1 tar -xf - -C /data/files
    have $P-hub-1 > "$w/a"
    comm -13 "$w/want" "$w/a" | grep . | while read -r x; do docker exec $P-hub-1 rm -f "/data/files/${x:0:2}/$x" < /dev/null; done || true
    echo "documents wanted $(wc -l < "$w/want"), copied from the pilot $(wc -l < "$w/copy"), missing $(comm -23 "$w/want" "$w/a" | wc -l)"
    for i in $(seq 1 30); do docker exec $P-hub-1 python -c "import urllib.request as u; u.urlopen('http://localhost:8000/api/health')" 2> /dev/null && break; sleep 4; done
    db -c "select 'people ' || count(*) || ', can sign in ' || count(password_hash) from users where active" \
       -c "select 'inspections ' || count(*) from iqc_inspections" -c "select 'documents ' || status || ' ' || count(*) from documents group by status"
    flock -u 9
    ./backup.sh 2>&1 | tail -1 ;;
esac
