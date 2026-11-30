// Capture /preview-my-plan (temporary route) at a given width.
// usage: node plan-shot.mjs <width> [full]
import fs from 'node:fs'

const BASE = 'http://127.0.0.1:9222'
const WIDTH = Number(process.argv[2] || 1440)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const list = await (await fetch(`${BASE}/json/list`)).json()
const page = list.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data)
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  }
}
await new Promise((r) => (ws.onopen = r))
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const n = ++id
    pending.set(n, resolve)
    ws.send(JSON.stringify({ id: n, method, params }))
  })
const ev = async (expression) => {
  const { result } = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
  })
  return result.result.value
}

await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', {
  width: WIDTH,
  height: 1200,
  deviceScaleFactor: 1,
  mobile: WIDTH < 640,
})
await send('Page.navigate', { url: 'http://127.0.0.1:3000/preview-my-plan/' })
await sleep(9000)

await ev(`(() => {
  const s = document.createElement('style')
  s.textContent = '*, *::before, *::after { animation: none !important; }[style*="opacity: 0"]{opacity:1 !important;transform:none !important}'
  document.head.appendChild(s)
  document.querySelectorAll('[style]').forEach((el) => {
    if (el.style.opacity === '0') {
      el.style.setProperty('opacity', '1', 'important')
      el.style.setProperty('transform', 'none', 'important')
    }
  })
  return true
})()`)
await sleep(500)

const h = await ev('document.documentElement.scrollHeight')
const shot = await send('Page.captureScreenshot', {
  format: 'png',
  captureBeyondViewport: true,
  clip: { x: 0, y: 0, width: WIDTH, height: Math.min(h, 6000), scale: 1 },
})
const out = `.tmp-check/myplan-${WIDTH}.png`
fs.writeFileSync(`D:/VN.solavita/${out}`, Buffer.from(shot.result.data, 'base64'))
console.log('saved', out, 'height', h)

// Text audit: any currency symbol left on the page?
console.log(
  await ev(`(() => {
    const t = document.body.innerText
    return JSON.stringify({
      naira: (t.match(/₦/g) || []).length,
      priceLabels: ['Giá gói', 'Chi phí đầu tư', 'Báo giá của bạn', 'Thời gian hoàn vốn'].filter((s) => t.includes(s)),
      hasQuote: t.includes('Báo giá theo cấu hình'),
    })
  })()`),
)

ws.close()