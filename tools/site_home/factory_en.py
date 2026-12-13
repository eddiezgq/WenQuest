#!/usr/bin/env python3
"""第 190 轮补：美国站“Digital factory”页（/factory/）的英文版。

内容只有一份：site/factory/zh.html（中文原稿，车间仿真；原出 prototypes/虚拟工厂演示.html，换了本站字体、登录与问答脚本）。
本脚本给 zh.html 换上带语言切换的顶栏，并生成英文版 site/factory/index.html（逐条替换下面 PAIRS 里的中文；仿真代码不动）。
两页共用 localStorage "wq-site-lang2"：存的是 zh 就去 zh.html，否则留在英文页。
替换后英文页里若还剩中文（注释以外），脚本报错，不写文件。

    python3 tools/site_home/factory_en.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "site" / "factory"
SRC = OUT / "zh.html"

# 顺序：长的在前；短词只在带上下文的写法里换，不做裸替换
PAIRS = [
    # 讲解步骤
    ("'一座虚拟工厂，只做一种产品：<strong>二级圆柱齿轮减速器</strong>。8 种零件按各自的工艺路线在 11 台设备间流转，装成 4 个部件，再总装、跑合、检验出厂。每个数字都来自工厂的设计与工艺数据。'",
     "'A virtual factory that makes one product: a <strong>two-stage helical gear reducer</strong>. Eight made parts flow through 11 machines along their own routings, build into 4 subassemblies, then final assembly, run-in and inspection. Every number comes from the factory’s design and process data.'"),
    ("'<strong>瓶颈</strong>：看滚齿机前越排越长的队。每台减速器要占用滚齿机 115 分钟，单班最多约 4.2 台；其他设备再快，产量也被它卡住。底部的产能图是按工艺路线算出来的。'",
     "'<strong>Bottleneck</strong>: watch the queue grow in front of the hobbing machine. Each reducer needs 115 minutes on it, so one shift makes at most about 4.2; however fast the other machines are, output is capped here. The capacity chart at the bottom is computed from the routings.'"),
    ("'<strong>质量</strong>：磨床砂轮在逐渐磨损，轴承位尺寸慢慢变大。SPC 在大多数零件超差<strong>之前</strong>就发现异常，安灯亮起，停机修整砂轮。试试关掉“SPC 预警”，看废品怎样成批出现。'",
     "'<strong>Quality</strong>: the grinding wheel wears, and the bearing-seat diameter slowly grows. SPC flags the drift <strong>before</strong> most parts go out of tolerance; the andon lights and the wheel is dressed. Try switching “SPC alarm” off and watch scrap arrive in batches.'"),
    ("'<strong>改进</strong>：SPC 能及时报警，但过程能力仍不足（Cpk 低于 1.0）。工艺变更为“每 3 件预防修整一次”，报警消失，Cpk 稳定在 1.33 以上。这就是一次完整的纠正预防：发现 → 分析 → 变更 → 验证。'",
     "'<strong>Improvement</strong>: SPC catches the drift in time, but capability is still short (Cpk below 1.0). The process changes to “dress every 3 parts”; the alarms stop and Cpk holds above 1.33. That is one full corrective and preventive action: detect → analyse → change → verify.'"),
    ("'<strong>一个参数改变全厂</strong>：换成双头滚刀，滚齿时间减半。可日产能只从 4.2 提高到 4.8 台，因为瓶颈转移到了数控车床。学生在这里学到的是系统思维，而不是单点优化。'",
     "'<strong>One parameter changes the whole plant</strong>: a two-start hob halves hobbing time. Yet daily output only rises from 4.2 to 4.8, because the bottleneck moves to the CNC lathes. The lesson is systems thinking, not optimizing one spot.'"),
    ("'每一道工序完成，<strong>实绩自动回写 ERPNext</strong>：工序卡工时、检验单、不合格记录、完工入库，实际成本随之核算。设计、工艺、计划、车间、质量，一条数据链贯通。'",
     "'As each operation finishes, <strong>actuals are written back to ERPNext</strong>: job-card hours, inspections, nonconformances and finished-goods receipts, with actual cost computed from them. Design, process, planning, shop floor and quality on one chain of data.'"),
    # 日志
    ("'HOB-01 滚齿机故障停机（教师注入），预计 90 分钟'", "'HOB-01 hobbing machine down (injected by the instructor), about 90 minutes'"),
    ("'工艺变更生效：磨外圆每 3 件预防修整砂轮'", "'Process change in effect: dress the OD grinding wheel every 3 parts'"),
    ("'工艺变更：滚齿改用双头滚刀，瓶颈转移到数控车床'", "'Process change: two-start hob for hobbing; the bottleneck moves to the CNC lathes'"),
    ("'开班：按在制品上限 ' + WIP_CAP + ' 台份投料'", "'Shift start: releasing work up to the WIP cap of ' + WIP_CAP + ' sets'"),
    ("'SPC 预警：磨外圆尺寸' + (rising ? '连续 6 点上升' : '超出控制限') + '，安灯亮起，停机修整砂轮'",
     "'SPC alarm on OD grinding size: ' + (rising ? '6 points rising in a row' : 'outside the control limits') + '; andon on, stopping to dress the wheel'"),
    ("dress('SPC 报警后')", "dress('After the SPC alarm: ')"),
    ("dress('按工艺规定预防')", "dress('Preventive, per the process plan: ')"),
    ("why + '修整砂轮 10 分钟'", "why + 'dressing the wheel, 10 minutes'"),
    ("PARTS[job.part].name + '尺寸超差报废，补投一件'", "PARTS[job.part].name + ' out of tolerance, scrapped; one more released'"),
    ("st.name + '故障停机，预计 ' + st.down + ' 分钟'", "st.name + ' down, about ' + st.down + ' minutes'"),
    ("' 修复，恢复生产'", "' repaired, back in production'"),
    ("text.indexOf('磨') >= 0", "text.indexOf('grind') >= 0"),
    # 时钟、步骤、按钮文字
    ("return '第 ' + day + ' 天 ' + String", "return 'Day ' + day + ' ' + String"),
    ("clockText(e.t).replace('第 ', 'D').replace(' 天 ', ' ')", "clockText(e.t).replace('Day ', 'D')"),
    ("'第 ' + (step + 1) + ' / ' + STEPS.length + ' 步'", "'Step ' + (step + 1) + ' / ' + STEPS.length"),
    ("'从头再看' : '下一步'", "'Start over' : 'Next'"),
    ("'SPC 预警：' + (S.spcOn ? '开' : '关')", "'SPC alarm: ' + (S.spcOn ? 'on' : 'off')"),
    ("'每 ' + DRESS_N + ' 件预防修整：' + (S.dressEvery ? '开' : '关')", "'Dress every ' + DRESS_N + ' parts: ' + (S.dressEvery ? 'on' : 'off')"),
    ("paused ? '继续' : '暂停'", "paused ? 'Resume' : 'Pause'"), ("textContent = '继续';", "textContent = 'Resume';"),
    # 设备与零件
    ("name: '带锯床'", "name: 'Band saw'"), ("name: '数控车床'", "name: 'CNC lathe'"), ("name: '热处理炉'", "name: 'Heat treat'"),
    ("'HT-01 装炉 20'", "'HT-01 load 20'"), ("name: '键槽铣床'", "name: 'Keyseat mill'"), ("name: '滚齿机'", "name: 'Gear hobber'"),
    ("name: '立式加工中心'", "name: 'Vertical MC'"), ("name: '卧式加工中心'", "name: 'Horizontal MC'"),
    ("name: '外圆磨床'", "name: 'OD grinder'"), ("name: '检验站'", "name: 'Inspection'"), ("name: '装配工位'", "name: 'Assembly'"),
    ("name: '跑合试验台'", "name: 'Run-in test'"),
    ("name: '输入齿轮轴'", "name: 'Input pinion shaft'"), ("name: '中间轴'", "name: 'Intermediate shaft'"), ("name: '输出轴'", "name: 'Output shaft'"),
    ("name: '大齿轮 z72'", "name: 'Gear z72'"), ("name: '小齿轮 z20'", "name: 'Pinion z20'"), ("name: '大齿轮 z70'", "name: 'Gear z70'"),
    ("name: '箱座'", "name: 'Housing base'"), ("name: '箱盖'", "name: 'Housing cover'"), ("name: '箱体组件'", "name: 'Housing assembly'"),
    ("name: '输入轴组件'", "name: 'Input shaft assembly'"), ("name: '中间轴组件'", "name: 'Intermediate shaft assembly'"),
    ("name: '输出轴组件'", "name: 'Output shaft assembly'"), ("name: '减速器'", "name: 'Reducer'"),
    ("['毛坯库', SRC, '钢材 · 锻坯 · 铸件']", "['Stock', SRC, 'Blanks']"),
    ("['成品库', SINK, '序列号 WQR105-']", "['Shipped', SINK, 'WQR105-']"),
    # 设备状态
    ("s.name + '：加工中 ' + s.busy.length + '/' + s.n + '，排队 ' + s.queue.length + ' 件' +",
     "s.name + ': running ' + s.busy.length + '/' + s.n + ', queue ' + s.queue.length +"),
    ("(s.busy[0] ? '，当前 ' + PARTS", "(s.busy[0] ? ', now: ' + PARTS"),
    ("{ down: '故障 ' + s.down + ' 分', setup: '修整 ' + s.setup + ' 分', run: '加工 ' + s.busy.length + '/' + s.n, idle: '空闲' }",
     "{ down: 'Down ' + s.down + 'm', setup: 'Dress ' + s.setup + 'm', run: 'Run ' + s.busy.length + '/' + s.n, idle: 'Idle' }"),
    ("'排队 ' + s.queue.length", "'Q ' + s.queue.length"),
    # 回写计数
    ("S.jobCards + ' 张'", "S.jobCards + ''"), ("S.qi + ' 张'", "S.qi + ''"), ("S.nc + ' 条'", "S.nc + ''"),
    ("S.done + ' 台'", "S.done + ''"), ("(S.labour / 60).toFixed(1) + ' 小时'", "(S.labour / 60).toFixed(1) + ' h'"),
    # 图表
    (">上公差 +15<", ">USL +15<"), (">下公差 +2<", ">LSL +2<"), ("'  ← 瓶颈'", "'  ← bottleneck'"),
    # 页面静态文字
    ("<title>问渠虚拟工厂</title>", "<title>WenQuest virtual factory · live shop-floor demo</title>"),
    (">问渠虚拟工厂 · 车间实时演示<", ">WenQuest virtual factory · live shop-floor demo<"),
    (">二级圆柱齿轮减速器 WQR-105 · 11 台设备 · 8 种自制零件 → 4 个部件 → 总装出厂<",
     ">Two-stage helical gear reducer WQR-105 · 11 machines · 8 made parts → 4 subassemblies → final assembly and shipping<"),
    ("虚拟车间时间<b id=\"clock\">第 1 天 08:00</b>", "Factory time<b id=\"clock\">Day 1 08:00</b>"),
    (">第 1 / 6 步<", ">Step 1 / 6<"), (">上一步<", ">Back<"), (">下一步<", ">Next<"),
    (">车间平面", ">Shop floor"), (">点设备可看详情<", ">Click a machine for details<"),
    ("\"虚拟车间平面图，设备按状态着色\"", "\"Virtual shop floor, machines colored by state\""),
    ("></i>加工中<", "></i>Running<"), ("></i>空闲<", "></i>Idle<"), ("></i>修整 / 换型<", "></i>Dressing / changeover<"), ("></i>故障<", "></i>Down<"),
    ("></i>轴<", "></i>Shafts<"), ("></i>齿轮<", "></i>Gears<"), ("></i>箱体<", "></i>Housings<"), ("></i>部件 / 整机<", "></i>Subassemblies / reducers<"),
    ('<label for="speed">速度', '<label for="speed">Speed'), (">慢<", ">Slow<"), (" selected>中<", " selected>Medium<"), (">快<", ">Fast<"), (">暂停<", ">Pause<"),
    (">注入故障：滚齿机停机 90 分钟<", ">Inject a fault: hobber down 90 min<"),
    (">SPC 预警：开<", ">SPC alarm: on<"), (">每 3 件预防修整：关<", ">Dress every 3 parts: off<"),
    ('<label for="hob">滚刀', '<label for="hob">Hob'), (">单头<", ">Single-start<"), (">双头（滚齿时间减半）<", ">Two-start (half the hobbing time)<"), (">重新开始<", ">Restart<"),
    (">完工出厂<", ">Shipped<"), ("<small>台</small>", "<small>reducers</small>"), (">实测日产能<", ">Measured output<"),
    ("<small>台 / 班</small>", "<small>per shift</small>"), (">在制品<", ">Work in process<"), ("<small>台份</small>", "<small>sets</small>"),
    (">滚齿机利用率<", ">Hobber utilization<"), (">瓶颈设备<", ">Bottleneck<"), (">磨削过程能力 Cpk<", ">Grinding capability Cpk<"),
    (">近 20 件<", ">last 20 parts<"), (">磨削废品<", ">Grinding scrap<"), (">件（超出公差）<", ">parts (out of tolerance)<"),
    (">SPC · 磨外圆 轴承位直径偏差", ">SPC · OD grinding, bearing-seat diameter deviation"),
    ("\"轴承位直径偏差控制图\"", "\"Control chart of bearing-seat diameter deviation\""),
    (">Ø25 / Ø30 k6，公差 +2 ~ +15 μm。控制限来自过程能力研究（均值 ±3σ）；超出控制限或连续 6 点上升即报警。<",
     ">Ø25 / Ø30 k6, tolerance +2 to +15 μm. Control limits come from the capability study (mean ±3σ); a point outside the limits or 6 rising in a row raises the alarm.<"),
    (">安灯与事件<", ">Andon and events<"), (">各设备单班产能（按工艺路线计算）", ">Capacity per shift by machine (from the routings)"),
    ("<span class=\"r\">台 / 班</span>", "<span class=\"r\">reducers / shift</span>"),
    ("\"各设备单班产能，最短的一条是瓶颈\"", "\"Capacity per shift by machine; the shortest bar is the bottleneck\""),
    (">实时回写 ERPNext<", ">Written back to ERPNext live<"), (">工序卡实绩<", ">Job cards<"), (">质量检验单<", ">Quality inspections<"),
    (">不合格记录<", ">Nonconformances<"), (">完工入库<", ">Finished-goods receipts<"), (">累计实际工时<", ">Actual labor hours<"),
    (">0 张<", ">0<"), (">0 条<", ">0<"), (">0 台<", ">0<"), (">0 小时<", ">0 h<"),
    (">演示中数据写在页面里；接入后由虚拟车间通过 ERPNext 接口写入对应单据，实际成本由 ERPNext 核算。<",
     ">In this demo the data stays in the page; connected, the virtual shop writes the same documents through the ERPNext API and ERPNext computes actual cost.<"),
]

TOP = ('<div id="wq-home" style="background:#0a1216;padding:9px 20px;font:500 13px/1.2 system-ui,\'Noto Sans SC\',sans-serif;display:flex;align-items:center;gap:12px">'
       '<a href="/" style="color:#e9eef0;text-decoration:none">{back}</a>'
       '<a href="{other}" id="wqLang" style="margin-left:auto;color:#e9eef0;text-decoration:none;border:1px solid #2a3a42;border-radius:999px;padding:3px 11px">{label}</a></div>\n'
       '<script>if(window.top!==window.self){{var e=document.getElementById("wq-home");if(e)e.remove();}}'
       'document.getElementById("wqLang")&&document.getElementById("wqLang").addEventListener("click",function(){{try{{localStorage.setItem("wq-site-lang2","{set}")}}catch(e){{}}}});</script>\n')
GO = '<script>try{{if({cond})location.replace("{to}")}}catch(e){{}}</script>\n'


def strip_comments(s):
    s = re.sub(r"/\*.*?\*/", "", s, flags=re.DOTALL)
    s = re.sub(r"<!--.*?-->", "", s, flags=re.DOTALL)
    return re.sub(r"(?<![:\"'])//[^\n]*", "", s)


def main():
    src = SRC.read_text(encoding="utf-8")
    # 去掉旧顶栏与跳转（再跑一遍结果不变）
    src = re.sub(r'<script>try\{if\(localStorage[^\n]*\n', "", src)
    src = re.sub(r'<div id="wq-home".*?</div>\n<script>if\(window\.top[^\n]*\n', "", src, flags=re.DOTALL)
    i = src.index("<body>") + len("<body>")
    zh = src[:i] + "\n" + TOP.format(back="← 问渠 WenQuest", other="./", label="EN", set="en") + src[i:]
    zh = zh.replace("<head>", "<head>" + GO.format(cond='localStorage.getItem("wq-site-lang2")!=="zh"', to="./"), 1)
    en = src
    for a, b in PAIRS:
        if en.count(a) == 0:
            sys.exit(f"原稿里找不到：{a[:60]}")
        en = en.replace(a, b)
    en = en.replace('lang="zh-CN"', 'lang="en"', 1)
    j = en.index("<body>") + len("<body>")
    en = en[:j] + "\n" + TOP.format(back="← WenQuest", other="zh.html", label="中文", set="zh") + en[j:]
    en = en.replace("<head>", "<head>" + GO.format(cond='localStorage.getItem("wq-site-lang2")==="zh"', to="zh.html"), 1)
    left = sorted(set(re.findall(r"[^\s'\"<>]*[一-鿿]+[^\s'\"<>]*", strip_comments(en))) - {"中文", "问渠"})
    left = [x for x in left if "Noto Sans SC" not in x]
    if left:
        sys.exit("英文页还剩中文：" + " / ".join(left[:30]))
    (OUT / "index.html").write_text(en, encoding="utf-8")
    (OUT / "zh.html").write_text(zh, encoding="utf-8")
    print("site/factory/index.html（英文）、zh.html（中文）")


if __name__ == "__main__":
    main()
