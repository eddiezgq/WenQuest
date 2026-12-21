#!/bin/bash
# 第 199 轮：第 31 课刀补一节（$1 = en 录英文）
#   wqcad-l31c = CAD 刀补提议（D1 没用上 → 不发；T0202 规则起草 → 发）→ 网页批准 → CAD 已批准刀补回报
# 质量平台是本机 WenQuest Ops 演示公司（虚构），每遍录前清空（ops_l31.py reset + lathe）。
set -e
LANGARG=$1; SUF=${1:+-en}
F=/home/claude/wenquest/tools/video/fcrec; W=/home/claude/rec/w; S=$W/seg31c$SUF; mkdir -p $S $W/answers /tmp/x
export WQO_PW="Owner pass 2026x" WQO_URL=http://localhost:8100
if [ "$1" = en ]; then export WQO_EN=1 FAP_LANG=en H=$W/home_en; else unset WQO_EN; export FAP_LANG=zh H=$W/home; fi
LC_ALL=C.UTF-8 HOME=$H WQ_REC=$W WQ_LANG=$LANGARG /root/mamba/envs/fc/bin/freecadcmd $F/prep_l31c.py > /tmp/x/prep31c$SUF.log 2>&1
grep -a "^saved" /tmp/x/prep31c$SUF.log || { echo "prep failed"; exit 1; }
export WQO_DEMO_TOKEN=$(python3 $F/ops_l31.py reset | tail -1)
python3 $F/ops_l31.py lathe
cd /home/claude/rec
seg() { ./rec1.sh $1 $LANGARG > /tmp/x/$1$SUF.log 2>&1; if grep -q "FAIL\|EXC" w/director.log; then echo "BAD $1"; exit 1; fi
        cp w/out/wqcad-$1$SUF.mp4 $S/$1.mp4; cp w/out/wqcad-$1$SUF.vtt $S/$1.vtt; }
seg l31c
node $F/web_l31.js offset $S/w_offset.mp4 $LANGARG
seg l31c2
python3 $F/cat_rec.py w/out/wqcad-l31c$SUF.mp4 $S/l31c.mp4 $S/w_offset.mp4 $S/l31c2.mp4
python3 $F/ops_l31.py state > $S/state.txt
echo ALLDONE
