#!/bin/bash
# 第三版录屏（问渠 CAD 26.3，带配音）：make_v3.sh l17s [en]
# 环境：R 编好的 26.3（linux-26.yml 的包，usr 目录）；WQCAD_MOD、WQ_ADDONS、WQ_FAP_DIR（freecad-ai-parts）；EXTRA 另加的 Python 目录；WQ_REC 工作目录
H=$(cd "$(dirname "$0")" && pwd); N=$1; S=${2:+-en}
export WQ_REC=${WQ_REC:-/home/claude/rec/w} DISPLAY=:77 FC=wq WQPY=$R/bin/python WQLD=$R/lib FCOV="$EXTRA:$WQ_FAP_DIR:$R" WQ_NARR=1
export WQ_ENTERPRISE_LIB=${WQ_ENTERPRISE_LIB:-$WQ_REC/x/ent}
export FONTCONFIG_PATH=/etc/fonts FONTCONFIG_FILE=/etc/fonts/fonts.conf WQ_APPFONT="${WQ_APPFONT:-Noto Sans CJK SC}" WQ_PATCHED=1
[ -n "$S" ] && export WQ_LANG=en
pgrep -f "Xvfb :77" >/dev/null || (Xvfb :77 -screen 0 1600x900x24 >/dev/null 2>&1 &) ; sleep 1
O=$WQ_REC/out/wqcad-$N$S.mp4; mkdir -p "$WQ_REC/out"
bash "$H/rec.sh" "$H/$N.py" "$O" || exit 1
grep -E "FAIL|EXC" "$WQ_REC/director.log" && exit 1
python3 "$H/narrate.py" "$O" ${2:-zh}
