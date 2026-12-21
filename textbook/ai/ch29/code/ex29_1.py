"""算例 29.1.1：知识追踪对打——深度模型比贝叶斯知识追踪强多少，取决于学生有多不像模型（29.2 节）。

四个预测器，同一批数据、同一个划分：
  ①  贝叶斯知识追踪，**带真参数**（上帝视角，现实里拿不到，只做参照）；
  ②  贝叶斯知识追踪，**参数从训练集估**（`bkt_fit`，这才是能落地的那个）；
  ③  深度知识追踪，带门的循环网络（GRU）；
  ④  深度知识追踪，不带门（对照：结构选错了会怎样）。
再加两个“什么都没学”的基线：只看知识点的平均正确率；只看这个学生此前的平均正确率。

两个世界：
  * ``rich``：学生会遗忘、题目有难易、个体能力不同、知识点有先修——贝叶斯知识追踪**被错误设定**；
  * ``bkt``：数据严格按贝叶斯知识追踪的假设生成——带真参数的它是**理论上界**。

三种划分口径（按题随机、按学生、按时间）各报 AUC、准确率、RMSE；模型只在该划分的训练掩码上训。
稳健性：把题目顺序在每个学生内部打乱，再算一遍 AUC。

【先写下打算证明什么（跑之前）】
  1. rich 世界里，带门的深度模型追平甚至反超“拟合参数的贝叶斯知识追踪”；
  2. bkt 世界里，带真参数的贝叶斯知识追踪最高，深度模型追不上；
  3. 按题随机划分的成绩比按学生划分的虚高；
  4. 打乱顺序后，深度模型掉得比基线多，也比拟合参数的贝叶斯知识追踪多。
"""
import time

import numpy as np

from _ch29 import (DKT, auc, accuracy, bkt_fit, bkt_predict_all, rmse,
                   shuffle_within_student, skill_params, split_masks, make_class, RICH)
from bookout import out

N_STU = 1300          # 每个世界的学生数（默认 2500，为了单个算例 90 秒内跑完而缩小）
EPOCHS = 15           # 深度模型训练轮数（默认 25）
FIT_STU = 500         # 每个知识点拟合参数时最多用的学生数（拟合是纯 Python 循环，慢）
NSK = 8
SPLITS = ("random", "student", "time")
TEST_FRAC = 0.25
v = {"test_frac": TEST_FRAC, "n_students": N_STU, "seq_len": 60, "epochs": EPOCHS, "fit_students": FIT_STU}
t_start = time.time()


def fit_bkt_on(cls, train_mask, seed=0):
    """用训练掩码里的格子，逐知识点估参数。"""
    S, C = cls["skills"], cls["correct"]
    ps = []
    for s in range(NSK):
        seqs = []
        for i in range(S.shape[0]):
            m = (S[i] == s) & train_mask[i]
            if m.any():
                seqs.append(C[i][m])
            if len(seqs) >= FIT_STU:
                break
        q = bkt_fit(seqs, seed=seed)
        ps.append({k: q[k] for k in ("init", "learn", "guess", "slip")})
    return ps


def baselines(cls, train_mask):
    """两个不学习的基线：知识点平均正确率；学生此前平均正确率（拉普拉斯平滑）。"""
    S, C = cls["skills"], cls["correct"]
    n, T = S.shape
    mean_s = np.array([C[train_mask & (S == s)].mean() for s in range(NSK)])
    skill_p = mean_s[S[:, 1:]]
    csum = np.cumsum(C, axis=1)[:, :-1].astype(float)
    cnt = np.arange(1, T)[None, :]
    run_p = (csum + 1.0) / (cnt + 2.0)
    return skill_p, run_p


def metrics(y, p):
    return {"auc": auc(y, p), "acc": accuracy(y, p), "rmse": rmse(y, p)}


def run_world(world, tag):
    cls = make_class(seed=0, n_students=N_STU, world=world)
    masks = split_masks(cls)
    Yt = cls["correct"][:, 1:]
    true_ps = [skill_params(s) for s in range(NSK)]
    P_true = bkt_predict_all(cls, true_ps)
    models = {}
    for sp in SPLITS:
        tr, te = masks[sp]
        tem = te[:, 1:]
        ps_fit = fit_bkt_on(cls, tr)
        P_fit = bkt_predict_all(cls, ps_fit)
        d1 = DKT(NSK, seed=0, gated=True)
        d1.fit(cls["skills"], cls["correct"], tr, epochs=EPOCHS)
        d0 = DKT(NSK, seed=0, gated=False)
        d0.fit(cls["skills"], cls["correct"], tr, epochs=EPOCHS)
        P_g = d1.predict(cls["skills"], cls["correct"])
        P_u = d0.predict(cls["skills"], cls["correct"])
        skp, rp = baselines(cls, tr)
        preds = {"bkt_true": P_true, "bkt_fit": P_fit, "dkt_gated": P_g,
                 "dkt_plain": P_u, "base_skill": skp, "base_run": rp}
        for name, P in preds.items():
            r = metrics(Yt[tem], P[tem])
            for k, x in r.items():
                v[f"{tag}_{sp}_{name}_{k}"] = x
        models[sp] = (ps_fit, d1, d0)
    # ---- 稳健性：学生划分的测试学生，题目顺序打乱后再算一遍
    tr, te = masks["student"]
    tem = te[:, 1:]
    ps_fit, d1, d0 = models["student"]
    sh = shuffle_within_student(cls, seed=0)
    Ysh = sh["correct"][:, 1:]
    skp_s, rp_s = baselines(sh, tr)
    preds_sh = {"bkt_true": bkt_predict_all(sh, true_ps),
                "bkt_fit": bkt_predict_all(sh, ps_fit),
                "dkt_gated": d1.predict(sh["skills"], sh["correct"]),
                "dkt_plain": d0.predict(sh["skills"], sh["correct"]),
                "base_skill": skp_s, "base_run": rp_s}
    for name, P in preds_sh.items():
        a_sh = auc(Ysh[tem], P[tem])
        v[f"{tag}_shuf_{name}_auc"] = a_sh
        v[f"{tag}_shuf_{name}_drop"] = v[f"{tag}_student_{name}_auc"] - a_sh
    return cls, masks, models


print(f"本算例规模：每个世界 {N_STU} 个学生 × 60 题 × {NSK} 个知识点；深度模型 {EPOCHS} 轮；"
      f"拟合参数每个知识点最多用 {FIT_STU} 个学生。测试集：随机划分取 {TEST_FRAC:.0%} 的格子，"
      f"按学生取 {TEST_FRAC:.0%} 的学生，按时间取每人最后 {TEST_FRAC:.0%} 的题。")

cls_r, masks_r, models_r = run_world("rich", "rich")
cls_b, masks_b, models_b = run_world("bkt", "bkt")

NAMES = {"bkt_true": "①贝叶斯知识追踪（真参数，上帝视角）",
         "bkt_fit": "②贝叶斯知识追踪（训练集估参数）",
         "dkt_gated": "③深度知识追踪（带门）",
         "dkt_plain": "④深度知识追踪（不带门）",
         "base_skill": "基线：只看知识点平均",
         "base_run": "基线：只看学生此前平均"}
SPN = {"random": "按题随机", "student": "按学生", "time": "按时间"}


def table(tag, title):
    print(f"\n==== {title} ====")
    for sp in SPLITS:
        print(f"-- 划分：{SPN[sp]}")
        print(f"   {'AUC':>6}{'准确率':>8}{'RMSE':>8}   预测器")
        for k, nm in NAMES.items():
            print(f"   {v[f'{tag}_{sp}_{k}_auc']:6.3f}{v[f'{tag}_{sp}_{k}_acc']:8.1%}"
                  f"{v[f'{tag}_{sp}_{k}_rmse']:8.3f}   {nm}")


table("rich", "rich 世界（有遗忘、题目难易、个体能力、先修）")
table("bkt", "bkt 世界（严格按贝叶斯知识追踪的假设生成）")

print("\n==== 两个世界并排（按学生划分的 AUC）====")
print(f"   {'rich':>6}{'bkt':>8}   预测器")
for k, nm in NAMES.items():
    print(f"   {v[f'rich_student_{k}_auc']:6.3f}{v[f'bkt_student_{k}_auc']:8.3f}   {nm}")

# ---------- 深度模型 vs 拟合参数 BKT 的差，及其噪声（换三个训练种子）
tr, te = masks_r["student"]
tem = te[:, 1:]
Yr = cls_r["correct"][:, 1:]
seed_aucs = [v["rich_student_dkt_gated_auc"]]
for sd in (1, 2):
    d = DKT(NSK, seed=sd, gated=True)
    d.fit(cls_r["skills"], cls_r["correct"], tr, epochs=EPOCHS, seed=sd)
    seed_aucs.append(auc(Yr[tem], d.predict(cls_r["skills"], cls_r["correct"])[tem]))
plain_aucs = [v["rich_student_dkt_plain_auc"]]
for sd in (1, 2):
    d = DKT(NSK, seed=sd, gated=False)
    d.fit(cls_r["skills"], cls_r["correct"], tr, epochs=EPOCHS, seed=sd)
    plain_aucs.append(auc(Yr[tem], d.predict(cls_r["skills"], cls_r["correct"])[tem]))
v["plain_seed_min"], v["plain_seed_max"] = float(min(plain_aucs)), float(max(plain_aucs))
v["plain_seed_spread"] = v["plain_seed_max"] - v["plain_seed_min"]
v["dkt_seed_min"], v["dkt_seed_max"] = float(min(seed_aucs)), float(max(seed_aucs))
v["dkt_seed_spread"] = v["dkt_seed_max"] - v["dkt_seed_min"]
v["rich_gap_dkt_vs_fit"] = v["rich_student_dkt_gated_auc"] - v["rich_student_bkt_fit_auc"]
v["rich_gap_dkt_vs_true"] = v["rich_student_dkt_gated_auc"] - v["rich_student_bkt_true_auc"]
v["bkt_gap_dkt_vs_true"] = v["bkt_student_dkt_gated_auc"] - v["bkt_student_bkt_true_auc"]
v["bkt_gap_dkt_vs_fit"] = v["bkt_student_dkt_gated_auc"] - v["bkt_student_bkt_fit_auc"]
v["rich_gap_plain_vs_gated"] = v["rich_student_dkt_plain_auc"] - v["rich_student_dkt_gated_auc"]
print(f"\n带门深度模型换三个训练种子（rich、按学生）：AUC 从 {v['dkt_seed_min']:.3f} 到 "
      f"{v['dkt_seed_max']:.3f}，种子间波动 {v['dkt_seed_spread']:.3f}——**比这更小的差别不要当真**")
print(f"**不带门**的网络同样换三个种子：AUC 从 {v['plain_seed_min']:.3f} 到 {v['plain_seed_max']:.3f}，"
      f"波动 {v['plain_seed_spread']:.3f}，是带门的 {v['plain_seed_spread'] / max(v['dkt_seed_spread'], 1e-9):.0f} 倍以上——"
      f"结构选错的代价不只是低，还**不稳**")
print(f"rich 世界：带门深度模型 − 拟合参数 BKT = {v['rich_gap_dkt_vs_fit']:+.3f}；"
      f"− 真参数 BKT = {v['rich_gap_dkt_vs_true']:+.3f}；不带门 − 带门 = {v['rich_gap_plain_vs_gated']:+.3f}")
print(f"bkt 世界：带门深度模型 − 真参数 BKT = {v['bkt_gap_dkt_vs_true']:+.3f}；"
      f"− 拟合参数 BKT = {v['bkt_gap_dkt_vs_fit']:+.3f}")

# ---------- 划分口径：随机比按学生虚高多少
for tag in ("rich", "bkt"):
    for k in NAMES:
        v[f"{tag}_inflate_{k}"] = v[f"{tag}_random_{k}_auc"] - v[f"{tag}_student_{k}_auc"]
print("\n==== 按题随机比按学生，AUC 虚高多少（随机 − 按学生）====")
print(f"   {'rich':>6}{'bkt':>8}   预测器")
for k, nm in NAMES.items():
    print(f"   {v[f'rich_inflate_{k}']:+6.3f}{v[f'bkt_inflate_{k}']:+8.3f}   {nm}")

# ---------- 稳健性
print("\n==== 稳健性：题目顺序在每个学生内部打乱（按学生划分的测试学生，AUC）====")
print(f"   rich：原 / 打乱后 / 掉了      bkt：原 / 打乱后 / 掉了    预测器")
for k, nm in NAMES.items():
    print(f"   {v[f'rich_student_{k}_auc']:.3f} / {v[f'rich_shuf_{k}_auc']:.3f} / {v[f'rich_shuf_{k}_drop']:+.3f}"
          f"     {v[f'bkt_student_{k}_auc']:.3f} / {v[f'bkt_shuf_{k}_auc']:.3f} / {v[f'bkt_shuf_{k}_drop']:+.3f}"
          f"    {nm}")

v["elapsed_s"] = time.time() - t_start
print(f"\n（本算例总用时 {v['elapsed_s']:.0f} 秒）")


# ==== 结论与断言（跑完、看过输出之后钉的；原本打算写什么、实测是什么、所以改成怎么写）
GAPS = {k: v[f"rich_student_{k}_auc"] for k in NAMES}
v["gap_rich"] = v["rich_gap_dkt_vs_fit"]
v["gap_bkt"] = v["bkt_gap_dkt_vs_fit"]
v["gap_diff"] = v["gap_rich"] - v["gap_bkt"]
v["bkt_fit_cost_rich"] = v["rich_student_bkt_true_auc"] - v["rich_student_bkt_fit_auc"]
v["bkt_fit_cost_bkt"] = v["bkt_student_bkt_true_auc"] - v["bkt_student_bkt_fit_auc"]
v["inflate_max_abs"] = max(abs(v[f"{t}_inflate_{k}"]) for t in ("rich", "bkt")
                           for k in ("bkt_true", "bkt_fit", "dkt_gated"))
v["drop_learners_min"] = min(v[f"{t}_shuf_{k}_drop"] for t in ("rich", "bkt")
                             for k in ("bkt_true", "bkt_fit", "dkt_gated"))
v["drop_learners_gap"] = max(abs(v[f"{t}_shuf_dkt_gated_drop"] - v[f"{t}_shuf_bkt_fit_drop"])
                             for t in ("rich", "bkt"))
v["drop_skill_base"] = max(abs(v["rich_shuf_base_skill_drop"]), abs(v["bkt_shuf_base_skill_drop"]))

print("\n==== 原本打算写什么、实测是什么、所以改成怎么写 ====")
print(f"[推翻 1] 原本打算写：rich 世界里带门深度模型追平甚至反超拟合参数的 BKT。"
      f"实测：rich 世界里它比拟合参数的 BKT 低 {-v['gap_rich']:.3f}，bkt 世界里低 {-v['gap_bkt']:.3f}，"
      f"两个世界的差距只差 {abs(v['gap_diff']):.3f}（种子间波动 {v['dkt_seed_spread']:.3f}）。"
      f"**哪个世界里深度模型都没追上。**所以改成：在这套合成课程里，“深度模型更强”不成立；"
      f"“被错误设定”的 BKT 并没有因此吃亏——真参数 BKT 在 rich 里的 AUC 仍是 {v['rich_student_bkt_true_auc']:.3f}，"
      f"与拟合参数的 {v['rich_student_bkt_fit_auc']:.3f} 几乎一样（差 {abs(v['bkt_fit_cost_rich']):.3f}）。"
      f"这套 rich 里每题遗忘概率 {RICH['forget']:.1%}、题目难易标准差 {RICH['item_sd']}、个体能力标准差 "
      f"{RICH['ability_sd']}，这个幅度没有大到把 BKT 的优势抹平。"
      f"（这是**这套参数**下的结论：真实数据上有人报告深度模型略好，本算例不能替他们裁决。）")
print(f"[推翻 2] 原本打算写：按题随机划分比按学生划分虚高。实测：三个主要模型的虚高都在 "
      f"{v['inflate_max_abs']:.3f} 以内，等于没有。可能的原因（本算例没有单独验证）：这里每个学生的作答是独立产生的，"
      f"没有“抄最近一题”的捷径可抄；虚高要靠数据里**同一个学生/同一道题在训练与测试两边重复出现**才有"
      f"（真实数据集里常见，这里没有造）。所以改成：**本算例里划分口径没有改变排名，也没有虚高**；"
      f"口径要报，是因为真实数据里它可能虚高，不是因为这里量出了虚高。")
print(f"[推翻 3] 原本打算写：打乱顺序后深度模型比贝叶斯知识追踪掉得更多。实测：带门深度模型掉 "
      f"{v['rich_shuf_dkt_gated_drop']:.3f}，拟合参数 BKT 掉 {v['rich_shuf_bkt_fit_drop']:.3f}（rich），"
      f"两个世界里二者掉的幅度最多相差 {v['drop_learners_gap']:.3f}；而只看知识点平均的基线只掉 {v['drop_skill_base']:.3f}。"
      f"所以改成：**打乱顺序区分的是“建模了学习过程”和“没建模”，不是深度和贝叶斯**——"
      f"两类模型都建模了，掉得一样多；只有靠平均水平的基线几乎不动。"
      f"“深度模型靠捷径、一打乱就塌”这句话在本课程里**没有被量到**。")
print(f"[保住的] 不带门的网络比带门的低 {v['bkt_student_dkt_gated_auc'] - v['bkt_student_dkt_plain_auc']:.3f}"
      f"（bkt 世界）且换种子波动 {v['plain_seed_spread']:.3f}；两个世界里拟合参数的 BKT 与真参数只差 "
      f"{abs(v['bkt_fit_cost_rich']):.3f} / {abs(v['bkt_fit_cost_bkt']):.3f}——能落地的版本几乎不输上帝视角（AUC 上）。")

assert v["rich_gap_dkt_vs_fit"] < 0 and v["bkt_gap_dkt_vs_fit"] < 0, "带门深度模型在两个世界里都没追上拟合参数 BKT"
assert abs(v["gap_diff"]) < 0.02, "差距在两个世界里差不多——“越不像 BKT 深度越占便宜”在此未被量到"
assert v["bkt_student_bkt_true_auc"] >= v["bkt_student_dkt_gated_auc"], "bkt 世界里真参数 BKT 是上界"
assert abs(v["bkt_fit_cost_rich"]) < 0.01 and abs(v["bkt_fit_cost_bkt"]) < 0.01, "拟合参数几乎不输真参数"
assert v["inflate_max_abs"] < 0.02, "按题随机在本数据里没有虚高"
assert v["drop_learners_min"] > 0.03, "建模了学习过程的模型，打乱后都要明显掉"
assert v["drop_learners_gap"] < 0.01, "深度与贝叶斯掉得一样多"
assert v["drop_skill_base"] < 0.01, "只看知识点平均的基线几乎不动"
assert v["rich_student_dkt_gated_auc"] > v["rich_student_dkt_plain_auc"] + 0.01, "带门比不带门好"
# 用时只打印、不断言：全书构建时机器可能被别的任务占满，拿用时当验收条件会让构建
# 偶发失败（第 200 轮的教训）。要控规模就调上面的 N_STUDENTS / SEQ_LEN。

print("\n这个算例回答不了什么：它不能说真实数据集上深度模型是否更强——这里的“真实学生”只比"
      "贝叶斯知识追踪多四件事（遗忘、题目难易、个体能力、先修），真实学生多得多；"
      "没有测“先修关系被模型利用”的程度，也没有给深度模型加题目编号、作答时间等真实系统里的特征；"
      f"AUC 只量排序，不量概率准不准；规模是 {N_STU} 个学生，单次实验，只有带门网络量了种子波动。")

out(**v)
