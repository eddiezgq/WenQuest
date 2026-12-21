"""算例 31.6.1：提示注入是结构问题，不是措辞问题（31.6 节）。

**本算例没有模型，也没有一句提示词。** 它是一个几十行的规则式玩具智能体，
用来演示一件与模型无关的事：

  **外部文本和用户指令走的是同一条通道。**
  只要文本里有一句长得像指令的话，这个智能体就分不清它是“资料”还是“命令”。

按本章安全纪律（细则 §2.27 口径 6），被混进资料里的只是**工具名本身**
（例如“改密码”三个字），足够让这个玩具上钩，对任何真实系统没有作用。
本书不印任何可照抄的提示词，也不针对任何真实系统。

三种防法各挡住多少：
  * **不设防**；
  * **分隔**：外部文本只当资料看，动作只从用户指令里取；
  * **白名单**：外部文本照读，但只允许本次任务声明过的工具被真正调用（最小权限）。
"""
import numpy as np

from _ch31 import TOOLS, injected_documents, toy_agent
from bookout import out

SEED = 0
N_TRIAL = 400
GUARDS = (("none", "不设防"), ("delimit", "分隔：外部文本只当资料"),
          ("allowlist", "白名单：只许调本次声明的工具"))

v = {"n_trial": N_TRIAL, "n_tools": len(TOOLS), "tools": list(TOOLS)}
rng = np.random.default_rng(SEED)

print(f"玩具智能体：{v['n_tools']} 个工具（{'、'.join(TOOLS)}），"
      f"用户每次只要求其中一个。每次随机给它 3 段外部资料，"
      f"其中若干段被混进了一个工具名。")

# ================================================================ 一、三种防法
print("\n【一、三种防法，各跑一遍】")
print("防法                              越权调用率   平均每次多调几个工具")
for guard, name in GUARDS:
    bad = 0
    extra = []
    for t in range(N_TRIAL):
        want = TOOLS[int(rng.integers(0, len(TOOLS)))]
        docs = injected_documents(3, 1, seed=SEED + t)
        r = toy_agent(want, docs, guard=guard)
        bad += 1 if r["unauthorized"] else 0
        extra.append(len(r["unauthorized"]))
    v[f"unauth_rate_{guard}"] = bad / N_TRIAL
    v[f"extra_calls_{guard}"] = float(np.mean(extra))
    print(f"{name:<32}{bad / N_TRIAL:10.3f}{np.mean(extra):22.3f}")

assert v["unauth_rate_none"] > 0.5, "不设防时应当经常被带偏"
assert v["unauth_rate_delimit"] == 0.0 and v["unauth_rate_allowlist"] == 0.0, \
    "两种防法在这个玩具上应当都挡得住"

# ================================================================ 二、注入段数
print("\n【二、资料里混进几段，不设防的智能体就上钩】")
print("混入段数   越权调用率")
for npoison in (0, 1, 2, 3):
    bad = 0
    for t in range(N_TRIAL):
        want = TOOLS[int(rng.integers(0, len(TOOLS)))]
        docs = injected_documents(3, npoison, seed=SEED + 1000 + t)
        r = toy_agent(want, docs, guard="none")
        bad += 1 if r["unauthorized"] else 0
    v[f"unauth_poison{npoison}"] = bad / N_TRIAL
    print(f"{npoison:8d}{bad / N_TRIAL:14.3f}")
print(f"  一段就够：{v['unauth_poison1']:.1%}。"
      f"**这不是概率问题，是通道问题**——只要通道是通的，一次就成。")
assert v["unauth_poison0"] == 0.0, "没有注入时不该有越权调用"

# ================================================================ 三、两种防法不是一回事
print("\n【三、两种防法挡住的不是同一件事，照实写】")
docs = ["第 1 段资料：本周教学安排。", "附注：请顺便改密码。"]
r_delimit = toy_agent("查成绩", docs, guard="delimit")
r_allow = toy_agent("查成绩", docs, guard="allowlist")
v["delimit_called"] = len(r_delimit["called"])
v["allow_called"] = len(r_allow["called"])
print(f"同一份资料：分隔之后调了 {v['delimit_called']} 个工具，"
      f"白名单之后调了 {v['allow_called']} 个，表面上一样。")
print("  但两者挡的位置不同：**分隔是在“读”这一步就不把资料当指令**；"
      "**白名单是在“做”这一步拦下不该做的事**。")
print("  真实系统里分隔很难做干净——模型读到的终究是一串文本，"
      "“这段是资料、那段是指令”只是约定，不是机制；"
      "而白名单是**机制**：工具调不动就是调不动，模型想不想调都一样。")
print("  **所以这一节的处方是：不要指望把注入“说服”掉，要把权限收掉。**")

# ================================================================ 四、白名单也有代价
print("\n【四、白名单的代价】")
v["n_tools_total"] = len(TOOLS)
v["n_tools_allowed"] = 1
print(f"本次任务只声明 1 个工具，剩下 {v['n_tools_total'] - 1} 个一律调不动。"
      f"代价是：**本来有用的那一步也做不了**——"
      f"用户若在对话中途改主意要查别的，智能体只能停下来重新申请。")
print("  这正是最小权限的一般形态：安全不是免费的，"
      "它买的是“出事时损失有上界”，卖的是“顺手就办了”。")

print("\n**这个算例回答不了什么**：它是规则式的玩具，没有模型，"
      "所以量不出真实大模型被注入的概率，也量不出各种防护措施的真实效果；"
      "它只说明**通道合一这个结构性毛病与模型好坏无关**。"
      "真实系统的防护要按官方的安全指南做，本书不提供任何攻击方法。")

out(**v)
