"""Every AI feature the quality system shows, once, with the real model: in a temporary database of its own, with
fictional records only (so what the model answers may be printed). Nothing of the company is read or written."""
import sys
import datetime as dt, io, json, os, shutil, tempfile, time, warnings
import psycopg
warnings.filterwarnings("ignore")
SRC = next(v for k, v in os.environ.items() if v.startswith("postgres"))
base, name = SRC.rsplit("/", 1)
TRY = "ai_walk_try"
URL = f"{base}/{TRY}" + ("?" + name.split("?", 1)[1] if "?" in name else "")
assert URL != SRC and name.split("?")[0] != TRY
files = tempfile.mkdtemp(prefix="aiwalk")
os.environ["WQO_FILES_DIR"], os.environ["WQO_DB"], os.environ["WQO_AI_DAILY"] = files, URL, "0"
T0 = time.time()

def admin(sql):
    with psycopg.connect(SRC, autocommit=True) as c:
        c.execute(sql)

def walk():
    from fastapi.testclient import TestClient
    from wqops import company as C
    from wqops.hub import accounts as A, db as DB
    from wqops.hub.app import create_app
    from wqops.hub.quality import coa as CO, iqc as I
    PW, T = "Fictional pass 2026", dt.date.today()
    P = {"own": ("owner", "Olive Owner"), "qa": ("quality", "Quinn Quality"), "qb": ("quality", "Quentin Second"), "ops": ("ops_manager", "Opal Operations")}
    em = {k: f"{k}@x.example" for k in P}
    m = C.load(C.DEMO_FILE) | {"departments": [], "demo": False}
    m["people"] = [{"name": n, "email": em[k], "roles": [r]} for k, (r, n) in P.items()]
    m["company"] = m["company"] | {"name": "Example Vet Supply", "timezone": "America/New_York"}
    from wqops.hub.ai import llm as L
    ai = L.from_env()
    app = create_app({}, lambda: (m, "ok"), db_url=URL, ai=ai)
    cl = {k: TestClient(app) for k in P}
    cl["own"].__enter__()
    with DB.connect(URL) as c:
        for k in P:
            A.set_password(c, em[k], PW)
    for k in P:
        assert cl[k].post("/api/login", json={"email": em[k], "password": PW}).status_code == 200, k
    res = []

    def go(who, how, url, ok=(200, 201, 202), **kw):
        r = getattr(cl[who], how)(url, **kw)
        if r.status_code not in ok:
            raise RuntimeError(f"{how} {url}: {r.status_code} {r.text[:400]}")
        return r.json()

    def feature(title, fn):
        t = time.time()
        with DB.connect(URL) as c:
            last = c.execute("select coalesce(max(id), 0) n from ai_runs").fetchone()["n"]
        try:
            out = fn()
            how = "ok"
        except Exception as exc:                    # noqa: BLE001 - the next feature is still tried
            out, how = f"{type(exc).__name__}: {str(exc)[:500]}", "FAILED"
        with DB.connect(URL) as c:
            runs = c.execute("select kind, engine, verified, error, output_tokens o from ai_runs where id > %s order by id", (last,)).fetchall() \
                if c.execute("select 1 from information_schema.columns where table_name='ai_runs' and column_name='output_tokens'").fetchone() \
                else c.execute("select kind, engine, verified, error from ai_runs where id > %s order by id", (last,)).fetchall()
        if not runs or any(not str(r["engine"]).startswith("model") or "failed" in str(r["engine"]) for r in runs):
            how = "FAILED" if how == "FAILED" else "NOT BY THE MODEL"
        res.append((title, how, round(time.time() - t)))
        print(f"\n## {title}: {how}, {res[-1][2]} s", [dict(r) for r in runs], flush=True)
        print(out if isinstance(out, str) else json.dumps(out, ensure_ascii=False, default=str)[:1800], flush=True)

    # ---- fictional records
    CP = []
    for item, lot, what in (("TUBE-45", "L2401", "Cuff loses air within a minute; two of ten tubes"), ("TUBE-45", "L2401", "Cuff would not hold pressure, found before use"),
                            ("TUBE-45", "L2402", "Size printed on the pouch does not match the tube inside"), ("MASK-2", "M118", "Strap torn on arrival, carton was crushed")):
        CP.append(go("qa", "post", "/api/complaints", json={"received_on": str(T), "customer": "Fictional Clinic", "description": what, "item_code": item, "lot_no": lot}))
    PROC = {"QP-07 Nonconforming Material.txt": """QP-07 Control of Nonconforming Material
Revision 03   Effective 2026-02-01
1 Purpose: this procedure controls product that does not meet requirements.
2 Responsibilities: Quality owns this procedure.
3 Disposition: the disposition of nonconforming product is decided by at least three people of the material review board.
4 Every nonconformance report states the containment action within 2 business days.
5 A disposition of use as is requires the written reason and the approval of the owner of the company.
6 Nonconformance reports are closed within 45 days of being opened.
""", "QP-11 Calibration.txt": """QP-11 Calibration of Measuring Equipment
Revision 02   Effective 2026-03-15
1 Purpose: measuring equipment used to accept product is calibrated.
2 Gauges are calibrated every 6 months by an accredited laboratory.
3 Internal audits of this process are held once every 12 months.
4 The company does not design product; design and development does not apply because product is bought to the supplier's design.
"""}
    imp = go("own", "post", "/api/docs/imports", files=[("files", (n, b.encode())) for n, b in PROC.items()] + [("files", ("notes 2026.txt", b"Minutes of the weekly quality meeting, 12 January 2026. Present: Quinn, Opal. Topics: open complaints, storage of tubes, new gauge."))])

    def classify():
        go("own", "post", f"/api/docs/imports/{imp['id']}/classify", json={"use_ai": True})
        for _ in range(60):
            v = go("own", "get", f"/api/docs/imports/{imp['id']}")
            if v["status"] not in ("classifying", "reading", "running", "extracting"):
                break
            time.sleep(3)
        with DB.connect(URL) as c:
            return [dict(r) for r in c.execute("select original_name, number, title, revision, doc_type, process, confidence, engine from documents order by id").fetchall()] \
                if c.execute("select 1 from information_schema.columns where table_name='documents' and column_name='engine'").fetchone() else \
                [dict(r) for r in c.execute("select original_name, number, title, revision, doc_type, process, confidence from documents order by id").fetchall()]
    with DB.connect(URL) as c:                        # read again from nothing, so the model and not the rules decides
        c.execute("update documents set doc_type = null, process = null, number = null, title = null, revision = null, confidence = null, status = 'new' where import_id = %s and status in ('new', 'to_review', 'classified')", (imp["id"],)) if os.environ.get("AIWALK_RESET") else None
    feature("file sorting", classify)
    with DB.connect(URL) as c:
        for n, num, title, rev, proc in (("QP-07 Nonconforming Material.txt", "QP-07", "Control of Nonconforming Material", "03", "nonconformance"), ("QP-11 Calibration.txt", "QP-11", "Calibration of Measuring Equipment", "02", None)):
            c.execute("update documents set doc_type = 'procedure', number = %s, title = %s, revision = %s, process = coalesce(%s, process), status = 'effective' where original_name = %s", (num, title, rev, proc, n))
        ids = {r["number"]: r["id"] for r in c.execute("select id, number from documents where status = 'effective'").fetchall()}

    feature("assistant: a question", lambda: {k: v for k, v in go("own", "post", "/api/ai/ask", json={"question": "Which item has the most open complaints, and what do they have in common?"}).items() if k in ("answer", "engine", "verified", "unverified")})

    def chat():
        cid = go("own", "post", "/api/ai/chats", json={})["id"]
        a = go("own", "post", f"/api/ai/chats/{cid}/ask", json={"question": "How many complaints did we receive about lot L2401?"})
        b = go("own", "post", f"/api/ai/chats/{cid}/ask", json={"question": "According to our procedures, how many people decide what happens to nonconforming product, and how soon must containment be written?"})
        d = go("own", "post", f"/api/ai/chats/{cid}/ask", json={"question": "What needs my attention today?"})
        return [str(x.get("answer") or x)[:900] for x in (a, b, d)]
    feature("assistant: a conversation", chat)
    feature("daily brief", lambda: (lambda r: {"engine": r["engine"], "text": r["text"][:1200]})(go("own", "post", "/api/brief/generate")))

    def causes(method):
        a = go("qa", "post", "/api/quality/causes", json={"kind": "complaint", "ref_id": CP[0 if method == "fishbone" else 2]["id"], "method": method})
        r = go("qa", "post", f"/api/quality/causes/{a['id']}/suggest")
        v = go("qa", "get", f"/api/quality/causes/{a['id']}")
        return {"suggested": r.get("suggested"), "items": [(i.get("category") or i.get("level"), i["text"], i.get("refs")) for i in v.get("items", [])]}
    feature("causes: fishbone", lambda: causes("fishbone"))
    feature("causes: five whys", lambda: causes("five_why"))

    def fmea():
        for kind in ("severity", "occurrence", "detection"):
            for rank in (1, 5, 10):
                go("qa", "post", "/api/fmea/scales", json={"kind": kind, "rank": rank, "name": f"r{rank}"})
        f = go("qa", "post", "/api/fmea/files", json={"process": "Receiving inspection of cuffed tubes", "item_code": "TUBE-45"})
        r = go("qa", "post", f"/api/fmea/files/{f['id']}/suggest")
        v = go("qa", "get", f"/api/fmea/files/{f['id']}")
        return {"note": r.get("note"), "dropped": r.get("dropped"), "rows": [(x["step"], x["failure_mode"], x["cause"]) for x in v["rows"]]}
    feature("failure analysis rows", fmea)

    feature("workflow from a procedure", lambda: (lambda p: [{k: i.get(k) for k in ("kind", "action", "what", "quote", "problems", "why")} for i in (p.get("items") or [])] or p)(
        go("own", "post", "/api/quality/workflows/ncr/proposals", json={"document_ids": [ids["QP-07"]]})))

    def setup():
        s = go("own", "get", "/api/qms/iso13485/setup")
        if not s["adopted"]:
            r = cl["own"].post("/api/qms/iso13485/enable", json={"edition": "2016", "password": PW})
            if r.status_code >= 400:
                raise RuntimeError(f"adopt: {r.status_code} {r.text[:200]}")
        p = go("own", "post", "/api/qms/iso13485/setup/proposals", json={"document_ids": [ids["QP-11"]]})
        return [{k: i.get(k) for k in ("kind", "target", "value", "quote", "problems")} for i in (p.get("items") or [])] or p
    feature("set-up from procedures", setup)

    def write():
        from wqops.hub.system import draft_ai as D
        with DB.connect(URL) as c:
            ctl = next(iter(D.draftable(c, "iso13485")))
        r = go("own", "post", f"/api/qms/iso13485/controls/{ctl}/draft")
        with DB.connect(URL) as c:
            b = c.execute("select body from doc_text where document_id = %s", (r["document_id"],)).fetchone()
        return {"control": ctl, "title": r["title"], "text": (b or {}).get("body", "")[:900]}
    feature("a missing procedure drafted", write)

    def ledger():
        import openpyxl
        wb = openpyxl.Workbook(); ws = wb.active
        ws.append(["Out the door 2026"]); ws.append([]); ws.append(["When", "Who got it", "Our ref", "SKU", "Batch", "Pcs"])
        for r in (("11/20/2026", "Clinic A (fictional)", "S-1", "TUBE-45", "L2401", 40), ("06/01/2026", "Clinic B (fictional)", "S-2", "TUBE-45", "L2402", 12)):
            ws.append(r)
        b = io.BytesIO(); wb.save(b)
        i = go("qa", "post", "/api/docs/imports", files=[("files", ("out the door.xlsx", b.getvalue()))])
        with DB.connect(URL) as c:
            did = c.execute("select id from documents where import_id = %s", (i["id"],)).fetchone()["id"]
        v = go("qa", "post", "/api/ledgers", json={"document_id": did, "sheet": "Sheet"})
        return {k: v.get(k) for k in ("target", "engine", "mapping", "confidence", "notes")}
    feature("old spreadsheet recognised", ledger)

    def coa():
        with DB.connect(URL) as c:
            u = {k: c.execute("select * from users where email = %s", (em[k],)).fetchone() for k in P}
            q = I.add_row(c, em["qa"], {"aql": 1.0, "lot_min": 2, "lot_max": 5000, "n": 2, "ac": 0})
            I.set_setting(c, em["qb"], "unverified_reason", False)
            p = I.new_plan(c, em["qa"], "TUBE-45", 1.0, [{"name": "Inner diameter", "kind": "measured", "lsl": 4.35, "usl": 4.65, "unit": "mm"}, {"name": "Cuff leak", "kind": "attribute"}])
            I.enable_plan(c, u["qb"], p["id"], PW)
            I.suppliers = lambda _c: [{"key": "Fictional Tubes Ltd", "name": "Fictional Tubes Ltd"}]
            ins = I.start(c, em["qa"], "TUBE-45", 500, supplier="Fictional Tubes Ltd", lot_no="L2403")
            f = CO.add(c, em["qa"], ins["id"], "coa.txt", b"CERTIFICATE OF ANALYSIS (fictional)\nLot L2403\nI.D. 4.52 mm (spec 4.5 +/- 0.15)\nLeak test of cuff, 30 cmH2O, 5 min: PASS\nEthylene oxide residue: 1.2 ug/g\n")
        v = go("qa", "post", f"/api/iqc/coas/{f['id']}/read")
        return [[(x["printed_name"], x["characteristic"], x["value"], x["passed"]) for x in y["values"]] for y in v["coas"]]
    feature("supplier certificate read", coa)

    def forms():
        s = go("own", "post", "/api/forms/setup", json={"codes": ["leave", "purchase_request"], "approvers": [em["qa"], em["ops"]], "password": PW})
        return s
    try:
        print("forms", str(forms())[:200])
    except RuntimeError as exc:
        print("forms setup:", str(exc)[:400])
    made = {}

    def form():
        made.update(go("ops", "post", "/api/forms/ai-draft", json={"code": "purchase_request", "text": "Please order 3 digital calipers, 150 mm, at 89 dollars each for incoming inspection; needed by the end of next month."}))
        return made
    feature("form filled from a sentence", form)
    feature("form summary", lambda: go("ops", "post", f"/api/forms/docs/{made['id']}/summary"))
    print("\nSUMMARY", len(res), "features;", "model", ai.model, "forced tools", ai.can_force, "; total", round(time.time() - T0), "s")
    for r in res:
        print(" ", *r)

try:
    admin(f"drop database if exists {TRY} with (force)")
    admin(f"create database {TRY}")
    walk()
finally:
    admin(f"drop database if exists {TRY} with (force)")
    shutil.rmtree(files, ignore_errors=True)
    print("temporary database and files removed")
