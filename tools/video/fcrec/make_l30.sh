#!/bin/bash
# 第 30 课全套录制：l30a，然后 l30b（CAD 推送 → 网页接受 → 首件（镜头外）→ 网页签字 → CAD 取回）。$1 = en 录英文
set -e
LANGARG=$1; SUF=${1:+-en}
F=/home/claude/wenquest/tools/video/fcrec; W=/home/claude/rec/w; S=$W/seg$SUF; mkdir -p $S
export WQO_PW="Owner pass 2026x" WQO_URL=http://localhost:8100
[ "$1" = en ] && export WQO_EN=1
cd /home/claude/rec
./rec1.sh l30a $LANGARG > /tmp/x/l30a$SUF.log 2>&1; grep -c FAIL w/director.log && exit 1 || true
export WQO_DEMO_TOKEN=$(python3 $F/ops_l30.py reset | tail -1); echo "$WQO_DEMO_TOKEN" > /tmp/x/tok
./rec1.sh l30b $LANGARG > /tmp/x/l30b$SUF.log 2>&1; grep -c FAIL w/director.log && exit 1 || true
cp w/out/wqcad-l30b$SUF.mp4 $S/a.mp4; cp w/out/wqcad-l30b$SUF.vtt $S/a.vtt
node $F/web_l30.js accept $S/w1.mp4 $LANGARG
python3 $F/ops_l30.py fai
WQO_FAI=1 node $F/web_l30.js sign $S/w2.mp4 $LANGARG
./rec1.sh l30c $LANGARG > /tmp/x/l30c$SUF.log 2>&1; grep -c FAIL w/director.log && exit 1 || true
cp w/out/wqcad-l30c$SUF.mp4 $S/c.mp4; cp w/out/wqcad-l30c$SUF.vtt $S/c.vtt
python3 $F/cat_rec.py w/out/wqcad-l30b$SUF.mp4 $S/a.mp4 $S/w1.mp4 $S/w2.mp4 $S/c.mp4
echo ALLDONE
