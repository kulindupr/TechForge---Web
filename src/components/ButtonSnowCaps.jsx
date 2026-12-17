import { useEffect } from 'react'

const SELECTOR = 'a[class~="bg-[#FFC300]"], button[class~="bg-[#FFC300]"], .btn-outline'

// Tiny deterministic PRNG seeded from the button's own text, so a given
// button always gets the same snow pattern (stable across re-renders and
// resizes) without every button looking identical.
function seededRandom(seed) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0
  return () => {
    h = (h * 1664525 + 1013904223) | 0
    return ((h >>> 0) % 10000) / 10000
  }
}

// Flat vector "clip-art" snow cap: a few big rounded dome lobes across the
// top, with pointed icicles hanging in some of the valleys between them —
// one continuous outline, flat bottom at y = moundH so the caller can place
// that line flush against the button's own top edge.
function buildOutline(width, height, rand) {
  const overhang = Math.min(10, Math.round(height * 0.22))
  const moundH = Math.round(height * 0.55) + 8
  const icicleMax = Math.round(height * 0.65) + 10
  const w = Math.round(width + overhang * 2)
  const totalH = moundH + icicleMax
  const baseline = moundH

  const domeCount = Math.max(2, Math.round(w / 70))
  const segment = w / domeCount

  let d = `M0,${baseline}`
  let cursorX = 0
  for (let i = 0; i < domeCount; i++) {
    const x0 = cursorX
    const x1 = i === domeCount - 1 ? w : x0 + segment
    const segW = x1 - x0
    const rx = segW / 2
    const ry = moundH * (0.55 + rand() * 0.35)
    d += ` A${rx},${ry} 0 0,1 ${x1},${baseline}`
    cursorX = x1

    if (i < domeCount - 1 && rand() > 0.15) {
      const dropLen = icicleMax * (0.35 + rand() * 0.55)
      const halfW = 4 + rand() * 3
      d += ` L${x1 - halfW},${baseline + 2}`
      d += ` Q${x1 - halfW * 0.4},${baseline + dropLen * 0.85} ${x1},${baseline + dropLen}`
      d += ` Q${x1 + halfW * 0.4},${baseline + dropLen * 0.85} ${x1 + halfW},${baseline + 2}`
      d += ` L${x1},${baseline}`
    }
  }
  d += ' Z'

  return { d, w, totalH, moundH, overhang, baseline }
}

// Renders the flat clip-art snow sticker: white→pale-blue two-tone fill,
// a bold dark outline stroke, and a soft blurred contact shadow where it
// rests on the button — matching classic "Christmas button" sticker art.
function renderCapCanvas(width, height, seed) {
  const rand = seededRandom(seed || 'button')
  const outline = buildOutline(width, height, rand)
  const { w, totalH, baseline } = outline
  const dpr = Math.min(window.devicePixelRatio || 1, 2)

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * dpr))
  canvas.height = Math.max(1, Math.round(totalH * dpr))
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  ctx.save()
  ctx.filter = 'blur(3px)'
  ctx.fillStyle = 'rgba(0,0,0,0.32)'
  ctx.beginPath()
  ctx.ellipse(w / 2, baseline + 2, w * 0.5, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  const path = new Path2D(outline.d)
  const gradient = ctx.createLinearGradient(0, 0, 0, totalH)
  gradient.addColorStop(0, '#ffffff')
  gradient.addColorStop(0.55, '#ffffff')
  gradient.addColorStop(1, '#c9ddf0')
  ctx.fillStyle = gradient
  ctx.fill(path)

  const lineW = Math.max(1.5, Math.round(height * 0.055 * 10) / 10)
  ctx.lineJoin = 'round'
  ctx.lineWidth = lineW
  ctx.strokeStyle = '#1c3754'
  ctx.stroke(path)

  return { canvas, cssWidth: w, cssHeight: totalH, moundH: outline.moundH, overhang: outline.overhang }
}

function applyCap(el) {
  const rect = el.getBoundingClientRect()
  if (rect.width < 4 || rect.height < 4) return
  const key = `${Math.round(rect.width)}x${Math.round(rect.height)}`
  if (el.dataset.snowCapKey === key) return

  let host = el.querySelector(':scope > .js-snow-cap')
  if (!host) {
    host = document.createElement('canvas')
    host.className = 'js-snow-cap'
    host.style.position = 'absolute'
    host.style.pointerEvents = 'none'
    host.style.zIndex = '11'
    el.prepend(host)
  }

  const cap = renderCapCanvas(rect.width, rect.height, el.textContent.trim())
  const outCtx = host.getContext('2d')
  host.width = cap.canvas.width
  host.height = cap.canvas.height
  host.style.width = `${cap.cssWidth}px`
  host.style.height = `${cap.cssHeight}px`
  host.style.left = `${-cap.overhang}px`
  host.style.top = `${-cap.moundH}px`
  outCtx.drawImage(cap.canvas, 0, 0)
  el.dataset.snowCapKey = key
}

export default function ButtonSnowCaps() {
  useEffect(() => {
    const scan = () => {
      document.querySelectorAll(SELECTOR).forEach(applyCap)
    }

    scan()

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (!document.body.contains(entry.target)) {
          resizeObserver.unobserve(entry.target)
          continue
        }
        applyCap(entry.target)
      }
    })
    const observed = new WeakSet()
    const observeAll = () => {
      document.querySelectorAll(SELECTOR).forEach((el) => {
        if (!observed.has(el)) {
          observed.add(el)
          resizeObserver.observe(el)
        }
      })
    }
    observeAll()

    const mutationObserver = new MutationObserver(() => {
      scan()
      observeAll()
    })
    mutationObserver.observe(document.body, { childList: true, subtree: true })

    return () => {
      resizeObserver.disconnect()
      mutationObserver.disconnect()
    }
  }, [])

  return null
}
