#!/bin/bash
# 第 31 课全套录制（$1 = en 录英文）：
#   wqcad-l31a = CAD 填对应、推送 → 网页批准程序、看工序表 → CAD 换刀再推送 → 网页批准新版、首件放行
#   wqcad-l31b = CAD 读入测头打印结果 → 网页逐件确认、SPC
# 质量平台是本机 WenQuest Ops 演示公司（虚构），每遍录前清空（ops_l31.py reset）。
set -e
LANGARG=$1; SUF=${1:+-en}
F=/home/claude/wenquest/tools/video/fcrec; W=/home/claude/rec/w; S=$W/seg31$SUF; mkdir -p $S $W/answers /tmp/x
export WQO_PW="Owner pass 2026x" WQO_URL=http://localhost:8100
if [ "$1" = en ]; then export WQO_EN=1; else unset WQO_EN; fi
cp $F/l31-printout.txt $W/answers/wqcad-l31-printout$SUF.txt
export WQO_DEMO_TOKEN=$(python3 $F/ops_l31.py reset | tail -1)
cd /home/claude/rec
seg() { ./rec1.sh $1 $LANGARG > /tmp/x/$1$SUF.log 2>&1; if grep -q "FAIL\|EXC" w/director.log; then echo "BAD $1"; exit 1; fi
        cp w/out/wqcad-$1$SUF.mp4 $S/$1.mp4; cp w/out/wqcad-$1$SUF.vtt $S/$1.vtt; }
seg l31a
node $F/web_l31.js approve $S/w_approve.mp4 $LANGARG
seg l31a2
node $F/web_l31.js fp $S/w_fp.mp4 $LANGARG
seg l31b
node $F/web_l31.js probe $S/w_probe.mp4 $LANGARG
python3 $F/cat_rec.py w/out/wqcad-l31a$SUF.mp4 $S/l31a.mp4 $S/w_approve.mp4 $S/l31a2.mp4 $S/w_fp.mp4
python3 $F/cat_rec.py w/out/wqcad-l31b$SUF.mp4 $S/l31b.mp4 $S/w_probe.mp4
python3 $F/ops_l31.py state > $S/state.txt
echo ALLDONE
