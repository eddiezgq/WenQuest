"""第 27 课两段共用：练习用的管路库（不是标准或厂商数）。"""
import os
from director import L

HEAD = "kind,spec,od_mm,wall_mm,material,density_kg_m3,angle_deg,radius_mm,center_end_mm,thickness_mm,flange_od_mm,min_bend_radius_mm,min_straight_mm,note\n"
ROWS = """pipe,T60,60.3,3.2,{st},7850,,,,,,,,{n}
elbow,T60,,,,,90,76.2,,,,,,{n}
elbow,T60,,,,,45,76.2,,,,,,{n}
tee,T60,,,,,,,64.0,,,,,{n}
flange,T60,,,,,,,,20.0,165,,,{n}
tube,T12,12.0,1.0,{st},7850,,,,,,24.0,30.0,{n}
"""
LIB = HEAD + ROWS.format(st=L("钢", "steel"), n=L("练习", "practice"))


def lib_file():
    d = os.path.join(os.environ.get("WQ_REC", "/tmp"), "pipe")
    os.makedirs(d, exist_ok=True)
    p = os.path.join(d, L("管路库.csv", "piping.csv"))
    open(p, "w", encoding="utf-8").write(LIB)
    return p
