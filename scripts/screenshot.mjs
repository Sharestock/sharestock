/**
 * Screenshots every page at the two widths the design has to survive, and
 * reports the checks that are easy to get wrong by eye: horizontal overflow, and
 * how many separate elements are painted in the accent colour.
 *
 * Run: node scripts/screenshot.mjs [baseUrl] [outDir]
 */

import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const BASE = process.argv[2] ?? 'http://localhost:3002'
const OUT = process.argv[3] ?? '/tmp/shots'
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PORT = 9222

const PAGES = [
  ['home', '/'],
  ['send', '/send'],
  ['docs', '/docs'],
  ['how-it-works', '/how-it-works'],
  ['claim', '/claim'],
]

const WIDTHS = [
  ['390', 390, 844, true],
  ['1440', 1440, 900, false],
]

const ACCENT = 'rgb(240, 185, 11)'

let nextId = 1

await mkdir(OUT, { recursive: true })

const chrome = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`,
  '--headless=new',
  '--hide-scrollbars',
  '--no-first-run',
  '--user-data-dir=/tmp/chrome-shots-profile',
  'about:blank',
])
chrome.stderr.on('data', () => {})

const target = await waitForTarget()
const findings = []

for (const [name, path] of PAGES) {
  for (const [label, width, height, mobile] of WIDTHS) {
    const socket = await connect(target.webSocketDebuggerUrl)
    await send(socket, 'Page.enable')
    await send(socket, 'Runtime.enable')
    await send(socket, 'Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 2,
      mobile,
    })

    const errors = []
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.method === 'Runtime.exceptionThrown') {
        errors.push(message.params.exceptionDetails.text)
      }
    })

    await send(socket, 'Page.navigate', { url: `${BASE}${path}` })
    await waitForLoad(socket)
    await sleep(900)

    const report = await evaluate(
      socket,
      `(() => {
        const doc = document.documentElement
        const accents = [...document.querySelectorAll('*')].filter((el) => {
          const s = getComputedStyle(el)
          if (el.getClientRects().length === 0) return false
          return s.backgroundColor === '${ACCENT}' || s.color === '${ACCENT}'
        }).map((el) => el.tagName.toLowerCase() + ':' + (el.textContent || '').trim().slice(0, 24))
        const overflowing = [...document.querySelectorAll('*')]
          .filter((el) => el.getBoundingClientRect().right > doc.clientWidth + 1)
          .map((el) => el.tagName.toLowerCase() + '.' + (el.className.baseVal ?? el.className ?? '').toString().slice(0, 40))
        return JSON.stringify({
          scrollWidth: doc.scrollWidth,
          clientWidth: doc.clientWidth,
          accents,
          overflowing: overflowing.slice(0, 6),
          // Only images that finished loading and got no pixels are broken; lazy ones mid-flight are not.
          brokenImages: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src),
        })
      })()`,
    )

    const shot = await send(socket, 'Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
    })
    await writeFile(join(OUT, `${name}-${label}.png`), Buffer.from(shot.data, 'base64'))

    findings.push({ page: name, width: label, ...JSON.parse(report), errors })
    socket.close()
  }
}

chrome.kill()

for (const f of findings) {
  const overflow = f.scrollWidth > f.clientWidth ? `OVERFLOW ${f.scrollWidth}>${f.clientWidth}` : 'no overflow'
  console.log(`\n${f.page} @ ${f.width}  ${overflow}`)
  console.log(`  accent elements (${f.accents.length}): ${f.accents.join(' | ') || 'none'}`)
  if (f.overflowing.length) console.log(`  overflowing: ${f.overflowing.join(' | ')}`)
  if (f.brokenImages.length) console.log(`  BROKEN IMAGES: ${f.brokenImages.join(' | ')}`)
  if (f.errors.length) console.log(`  CONSOLE ERRORS: ${f.errors.join(' | ')}`)
}

// ── Minimal CDP client, so this script needs no dependencies ──

async function waitForTarget() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })
      if (res.ok) return await res.json()
    } catch {
      await sleep(200)
    }
  }
  throw new Error('Chrome did not expose a debugging target')
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url)
    socket.addEventListener('open', () => resolve(socket), { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
}

function send(socket, method, params = {}) {
  const id = nextId++
  return new Promise((resolve) => {
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.id === id) {
        socket.removeEventListener('message', onMessage)
        resolve(message.result)
      }
    }
    socket.addEventListener('message', onMessage)
    socket.send(JSON.stringify({ id, method, params }))
  })
}

function waitForLoad(socket) {
  return new Promise((resolve) => {
    const onMessage = (event) => {
      if (JSON.parse(event.data).method === 'Page.loadEventFired') {
        socket.removeEventListener('message', onMessage)
        resolve()
      }
    }
    socket.addEventListener('message', onMessage)
    setTimeout(resolve, 8000)
  })
}

async function evaluate(socket, expression) {
  const result = await send(socket, 'Runtime.evaluate', { expression, returnByValue: true })
  return result.result.value
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
