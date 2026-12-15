// 第 30 课 ② 的质量平台那两段：真页面录屏（Playwright，1600×900），画一个看得见的鼠标和点击黄圈，字幕写成 .vtt。
//   node web_l30.js accept 输出.mp4 [en]   ——特性清单页：草稿清单、上下限，点“接受清单”
//   node web_l30.js sign   输出.mp4 [en]   ——首件报告：表 3 逐项判定（7 号不合格），输密码签字
// 环境：WQO_URL（本机质量平台，演示公司，虚构）、WQO_PW（演示账号王丹的密码）、WQO_FAI（sign 段：首件报告号）。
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

  if (what === 'accept') {
    await p.goto(B + '/quality/characteristics'); await wait(1800)
    await say(L('切到质量平台（本机起的演示公司）：〔质量 → 特性清单〕，刚推来的 WQ-PIN-8 是草稿',
      'Over to the quality platform (a demo company on this computer): Quality → Characteristic lists; the WQ-PIN-8 just sent is a draft'))
    await wait(3500)
    await click(p.getByRole('link', { name: 'WQ-PIN-8' }).first())
    await wait(2000)
    await say(L('8 项，编号和图上的气泡一样；上下限是质量平台的程序算的：⌀8 h7 → 7.985–8.000，⌀12 按 ISO 2768-m → 11.8–12.2',
      '8 items numbered like the balloons; the limits come from the platform\'s program: ⌀8 h7 → 7.985–8.000, ⌀12 per ISO 2768-m → 11.8–12.2'))
    const table = p.locator('table').first()
    await moveTo(table); await wait(2500)
    await p.mouse.wheel(0, 380); await wait(4500)
    await say(L('核对无误，点“接受清单”：从这一刻起，检验都按这份清单', 'Checked: Accept the list. From now on every inspection uses it'))
    await wait(1500)
    await click(p.getByRole('button', { name: L('接受清单', 'Accept the list') }))
    await wait(3500)
  } else {
    await p.goto(B + '/quality/fai/' + process.env.WQO_FAI); await wait(2000)
    await say(L('按这份清单写好检验规程、做了首件（不在镜头里）。首件报告表 3：每项由程序判定',
      'The inspection specification and the first article were done off camera. Form 3 of the report: each item judged by the program'))
    const f3 = p.locator('[data-help="fai-form3"]')
    await f3.scrollIntoViewIfNeeded(); await wait(1500)
    await moveTo(f3); await wait(3000)
    await say(L('7 号 ⌀8 h7 实测 8.004，超上限 8.000：不合格；其余 7 项合格', 'Number 7, ⌀8 h7, measured 8.004, over 8.000: fail; the other 7 pass'))
    await wait(5000)
    const pw = p.locator('input[type=password]').first()
    await pw.scrollIntoViewIfNeeded(); await wait(800)
    await say(L('质量工程师输密码签字，报告就固定了', 'The quality engineer signs with a password; the report is then frozen'))
    await click(pw)
    await pw.pressSequentially(process.env.WQO_PW, { delay: 70 })
    await wait(600)
    await click(p.getByRole('button', { name: L('签字', 'Sign the report') }))
    await wait(3500)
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
