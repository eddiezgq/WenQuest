// 第 31 课的质量平台几段：真页面录屏（Playwright，1600×900），画一个看得见的鼠标和点击黄圈，字幕写成 .vtt。
//   node web_l31.js approve 输出.mp4 [en]  ——〔质量 → CAM 程序〕：等批准的 O6001，输密码批准；下面工序表：1 号特性在工序 30 由 T1 做
//   node web_l31.js fp      输出.mp4 [en]  ——换刀后：新版程序批准；“要检查的首件”两条（换刀、换程序），首件合格放行
//   node web_l31.js probe   输出.mp4 [en]  ——测头结果三件逐件确认；〔质量 → SPC〕选 WQ-PB-1 — 1（在机测量）
//   node web_l31.js offset  输出.mp4 [en]  ——刀补提议：六条检查，未知的写理由，输密码批准
// 环境：WQO_URL（本机质量平台，演示公司，虚构）、WQO_PW（演示账号王丹的密码）。
const { chromium } = require('playwright')
const fs = require('fs')
const { execFileSync } = require('child_process')

const [what, out, lang] = process.argv.slice(2)
const EN = lang === 'en'
const B = process.env.WQO_URL || 'http://localhost:8100'
const L = (zh, en) => (EN ? en : zh)

const CURSOR = `
(() => {
  if (window.__wqCursor) return; window.__wqCursor = 1
  const c = document.createElement('div')
  c.style.cssText = 'position:fixed;left:0;top:0;width:18px;height:26px;z-index:2147483647;pointer-events:none;transform:translate(-2px,-2px)'
  c.innerHTML = '<svg width="18" height="26" viewBox="0 0 18 26"><path d="M1 1 L1 21 L6 16 L10 25 L13 24 L9 15 L16 15 Z" fill="#fff" stroke="#000" stroke-width="1.3"/></svg>'
  const add = () => document.body && document.body.appendChild(c)
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', add) : add()
  addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px' }, true)
  addEventListener('mousedown', (e) => {
    const r = document.createElement('div')
    r.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border:5px solid rgba(242,183,5,1);background:rgba(242,183,5,.22);border-radius:50%;left:' + (e.clientX - 16) + 'px;top:' + (e.clientY - 16) + 'px;width:32px;height:32px;transition:all .8s ease-out;opacity:1'
    document.body.appendChild(r)
    requestAnimationFrame(() => { r.style.left = (e.clientX - 38) + 'px'; r.style.top = (e.clientY - 38) + 'px'; r.style.width = '76px'; r.style.height = '76px'; r.style.opacity = '0' })
    setTimeout(() => r.remove(), 900)
  }, true)
})()`

;(async () => {
  const br = await chromium.launch()
  const dir = fs.mkdtempSync('/tmp/wqrec-')
  const ctx = await br.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir, size: { width: 1600, height: 900 } } })
  await ctx.addInitScript((l) => { try { localStorage.setItem('wqo-lang', l) } catch (e) {} }, EN ? 'en' : 'zh')
  await ctx.addInitScript(CURSOR)
  const login = await ctx.request.post(B + '/api/login', { data: { email: 'dana@demo.example', password: process.env.WQO_PW } })
  if (login.status() !== 200) throw new Error('login ' + login.status())
  const p = await ctx.newPage()
  const t0 = Date.now()
  const subs = []
  let until = 0
  const say = async (text) => {           // 和问渠 CAD 录屏一样：上一条没显示够先等，中文每秒 4.5 字、英文 15 字，至少 2.5 秒
    const now = (Date.now() - t0) / 1000
    const start = Math.max(now, until)
    const dur = Math.max(2.5, text.length / (EN ? 15 : 4.5))
    if (start > now) await p.waitForTimeout((start - now) * 1000)
    subs.push([start, start + dur, text]); until = start + dur
  }
  const wait = (ms) => p.waitForTimeout(ms)
  let mx = 800, my = 450
  const moveTo = async (loc) => {
    const b = await loc.boundingBox()
    const x = b.x + b.width / 2, y = b.y + b.height / 2
    await p.mouse.move(x, y, { steps: 25 }); mx = x; my = y
    await wait(300)
  }
  const click = async (loc) => { await moveTo(loc); await p.mouse.down(); await p.mouse.up(); await wait(600) }
  await p.mouse.move(mx, my)

  const pwd = async (loc) => { await click(loc); await loc.pressSequentially(process.env.WQO_PW, { delay: 60 }); await wait(500) }
  const approveTop = async () => {
    const li = p.locator('li', { has: p.getByRole('button', { name: L('批准程序', 'Approve program') }) }).first()
    await li.scrollIntoViewIfNeeded(); await moveTo(li); await wait(1500)
    await pwd(li.locator('input[type=password]'))
    await click(li.getByRole('button', { name: L('批准程序', 'Approve program') }))
    await wait(2500)
  }
  await p.goto(B + '/quality/programs'); await wait(2000)
  if (what === 'approve') {
    await say(L('切到质量平台（本机起的演示公司）：〔质量 → 数控程序〕，刚推来的 O6001 在“待批准”，哈希和问渠 CAM 里的一样',
      'Over to the quality platform (a demo company on this computer): Quality → CAM programs. O6001 is waiting for approval, with the same hash as in WenQuest CAM'))
    await wait(4000)
    await say(L('质量工程师核对后输密码批准：从这一刻起它是受控版本，机床上读回来的程序和它差一个字也不让跑',
      'The quality engineer checks it and approves with a password. It is now the controlled version: a program read back from the machine that differs by one character may not run'))
    await approveTop()
    await wait(2000)
    const ops = p.locator('[data-help="cam-operations"]')
    await ops.scrollIntoViewIfNeeded(); await wait(1200); await moveTo(ops.locator('table')); await wait(800)
    await say(L('工序表：1 号特性（bore20）在工序 30 由 T1 做；接受的特性清单里还有 2 号型腔深度，CAM 没写对应，标出来“没对上”',
      'The operations table: characteristic 1 (bore20) is made in operation 30 by T1. The accepted list also has 2, the pocket depth; CAM did not tie it, so it is flagged'))
    await wait(7000)
  } else if (what === 'fp') {
    await say(L('换刀后推来的新版程序：先批准它', 'The new program sent after the tool change: approve it first'))
    await approveTop()
    const fp = p.locator('[data-help="first-pieces"]')
    await fp.scrollIntoViewIfNeeded(); await wait(1200); await moveTo(fp); await wait(800)
    await say(L('“待检首件”：工序 30 换刀、换程序各一条。首件量完合格，点“首件合格，放行”（不合格就留着，再做一件）',
      'First pieces to check: one for the tool change and one for the program change on operation 30. The first piece measured good: First piece passed releases it (a fail stays open: make another)'))
    await wait(3000)
    for (let k = 0; k < 2; k++) {
      const b = fp.getByRole('button', { name: L('首件合格，放行', 'First piece passed') }).first()
      if (!(await b.count())) break
      await click(b); await wait(1800)
    }
    await say(L('放行了：这道工序又能报合格品', 'Released: good parts can be reported for this operation again'))
    await wait(3500)
  } else if (what === 'probe') {
    const pr = p.locator('[data-help="probe"]')
    await pr.scrollIntoViewIfNeeded(); await wait(1200); await moveTo(pr); await wait(800)
    await say(L('“待确认的在机测量结果”：三件，1 号特性 Ø20 的实测值。上下限 19.95–20.05 和合格与否是质量平台的程序按接受的特性清单判的',
      'On-machine probe results to confirm: three parts, the measured value of characteristic 1, Ø20. The limits 19.95–20.05 and the verdict come from the platform\'s program and the accepted list'))
    await wait(6000)
    await say(L('没给测头不确定度，就按上下限判，并注明。质量人员看过，逐件“确认采用”——确认了才进 SPC、才能作刀补的依据',
      'No probe uncertainty was given, so it is judged on the limits and says so. Quality confirms each part; only confirmed results count for SPC and offsets'))
    for (let k = 0; k < 3; k++) {
      const b = pr.getByRole('button', { name: L('确认采用', 'Confirm results') }).first()
      if (!(await b.count())) break
      await click(b); await wait(1600)
    }
    await p.goto(B + '/quality?tab=spc'); await wait(2200)
    const sel = p.locator('[data-help="spc-pick"] select')
    const opt = await sel.locator('option', { hasText: 'WQ-PB-1' }).first().getAttribute('value')
    await click(sel)
    const label = await sel.locator('option', { hasText: 'WQ-PB-1' }).first().textContent()
    await sel.selectOption({ label: label.trim() }).catch(async () => { await sel.selectOption({ index: 0 }) })
    await wait(2500)
    await say(L('〔质量 → SPC〕选 WQ-PB-1 — 1（在机测量）：三个点就在控制图上', 'Quality → SPC, WQ-PB-1 — 1 (on-machine probe): the three points are on the chart'))
    await wait(6000)
  } else if (what === 'offset') {
    const of = p.locator('[data-help="offsets"]')
    await of.scrollIntoViewIfNeeded(); await wait(1200); await moveTo(of); await wait(800)
    await say(L('切到质量平台：〔质量 → 数控程序〕下面的“刀补提议”——T0202 X −0.032，依据是三条加工记录，六条检查都在。没过的批不了；未知的要写理由',
      'Over to the quality platform: Quality → CAM programs, Offset proposals — T0202 X −0.032, based on three machining records, with the six checks. A failed check cannot be approved; unknown ones need a reason'))
    await wait(5000)
    const li = of.locator('li').first()
    await click(li.locator('input').first())
    await li.locator('input').first().pressSequentially(L('企业还没定 k、单步和累计上限；3 件都偏大 32 μm，在公差带里，补到中间', 'k and step / total limits not set yet; all 3 parts +32 μm, inside the band: bring it to the middle'), { delay: 40 })
    await pwd(li.locator('input[type=password]'))
    await click(li.getByRole('button', { name: L('批准刀补', 'Approve offset') }))
    await wait(2500)
    await say(L('批准了。人在机床上把 T0202 的 X 磨耗改 −0.032，问渠 CAM 不碰机床', 'Approved. A person changes the X wear of T0202 by −0.032 on the machine; WenQuest CAM does not touch the machine'))
    await wait(4000)
  }
  await wait(Math.max(0, until * 1000 - (Date.now() - t0)) + 400)
  const v = p.video()
  await ctx.close(); await br.close()
  const webm = await v.path()
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', webm, '-r', '25', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', out])
  const ts = (x) => new Date(x * 1000).toISOString().substring(11, 23)
  fs.writeFileSync(out.replace(/\.mp4$/, '.vtt'), 'WEBVTT\n\n' + subs.map(([a, b, t], i) => `${i + 1}\n${ts(a)} --> ${ts(b)}\n${t}\n`).join('\n'))
  console.log('ok', out, subs.length)
})().catch((e) => { console.error(e); process.exit(1) })
