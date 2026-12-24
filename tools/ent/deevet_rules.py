"""Pilot site: a company's own numbers for complaints, samples and corrective actions, from a file sent privately.
Only where nothing is set yet. Prints counts only."""
import json, os, sys
import psycopg
from psycopg.rows import dict_row
from wqops.hub.quality import capa_plan as CP, complaints as CMP, first_lot as FL, ncr_lines as NL, samples as S
j = json.load(open(sys.argv[1], encoding="utf-8"))
with psycopg.connect(os.environ["WQO_DB"], row_factory=dict_row, autocommit=True) as c, c.transaction():
    who = "WenQuest setup"
    if any(c.execute(f"select 1 from {t}").fetchone() for t in ("complaint_settings", "sample_settings", "capa_settings", "first_lot_settings")):
        sys.exit("settings are there already: nothing changed")
    CMP.set_settings(c, who, j["complaints"]["risk"], j["complaints"]["ask_device"], j["complaints"]["recipients"])
    d = CMP.deadlines(c)[0]
    CMP.save_deadline(c, who, d["id"], j["deadline"]["label"], j["deadline"]["days"])
    S.set_settings(c, who, j["samples"])
    CP.set_settings(c, who, j["capa"]["approve_plan"], j["capa"]["contain_days"])
    FL.set_restart_months(c, who, j["restart_months"])
    n = c.execute("update documents set status = 'obsolete', obsolete_reason = 'settings, not a document' where sha256 = %s "
                  "and status in ('to_classify', 'to_review') returning id", (sys.argv[2],)).rowcount
    print("risk levels", len(CMP.settings(c)["risk"]["levels"]), "products", len(S.settings(c)["quantities"]), "file set aside", n)
