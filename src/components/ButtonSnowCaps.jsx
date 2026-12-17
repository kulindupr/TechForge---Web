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

// Seeded value-noise field (lattice + bilinear + smoothstep, summed over a
// few octaves) used as a height map for the snow's surface bumps.
function makeFbm(seed) {
  const rand = seededRandom(seed)
  const size = 32
  const lattice = new Float32Array(size * size)
  for (let i = 0; i < lattice.length; i++) lattice[i] = rand()
  const at = (xi, yi) => lattice[(((yi % size) + size) % size) * size + (((xi % size) + size) % size)]
  const smooth = (t) => t * t * (3 - 2 * t)
  function noise2D(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y)
    const tx = smooth(x - xi), ty = smooth(y - yi)
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * tx
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * tx
    return a + (b - a) * ty
  }
  return (x, y, freq) => {
    let total = 0, amp = 0.55, f = freq
    for (let o = 0; o < 4; o++) {
      total += noise2D(x * f, y * f) * amp
      amp *= 0.52
      f *= 2.15
    }
    return total
  }
}

// Builds the mound + drip silhouette as an SVG path, in local pixel space
// with the flat mound baseline at y = moundH — the caller places that line
// flush against the button's own top edge.
function buildOutline(width, height, rand) {
  const overhang = Math.min(12, Math.round(height * 0.28))
  const moundH = Math.round(height * 0.5) + 6
  const dripMax = Math.round(height * 0.55) + 12
  const w = Math.round(width + overhang * 2)
  const totalH = moundH + dripMax
  const baseline = moundH

  const humpCount = Math.max(2, Math.round(w / 38))
  const step = w / humpCount
  let d = `M0,${baseline}`
  for (let i = 0; i < humpCount; i++) {
    const x0 = step * i
    const peakX = x0 + step * 0.5
    const peakY = baseline - (6 + rand() * (moundH - 8))
    const endX = i === humpCount - 1 ? w : x0 + step
    const endY = i === humpCount - 1 ? baseline : baseline - rand() * 4
    d += ` Q${peakX},${peakY} ${endX},${endY}`
  }
  d += ` L${w},${baseline} Z`

  const dripCount = Math.max(1, Math.round(w / 95))
  const drips = []
  for (let i = 0; i < dripCount; i++) {
    const cx = w * ((i + 0.5) / dripCount) + (rand() - 0.5) * step * 0.5
    const len = dripMax * (0.5 + rand() * 0.4)
    const neckH = len * 0.6
    const r = 4 + rand() * 2.5
    drips.push({ cx, neckTop: baseline - 2, neckH, bulbCy: baseline - 2 + neckH + r - 2, r })
  }

  return { d, w, totalH, moundH, overhang, baseline, drips }
}

// Renders the realistic snow texture: a noise height-field lit from the
// upper-left (Lambertian + specular), clipped to the mound/drip silhouette,
// plus a soft contact shadow where it rests on the button.
function renderCapCanvas(width, height, seed) {
  const rand = seededRandom(seed || 'button')
  const outline = buildOutline(width, height, rand)
  const { w, totalH, drips, baseline } = outline
  const dpr = Math.min(window.devicePixelRatio || 1, 2)

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * dpr))
  canvas.height = Math.max(1, Math.round(totalH * dpr))
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  // Soft contact shadow first, underneath everything.
  ctx.save()
  ctx.filter = 'blur(3px)'
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.beginPath()
  ctx.ellipse(w / 2, baseline + 1, w * 0.52, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  for (const dr of drips) {
    ctx.beginPath()
    ctx.ellipse(dr.cx, dr.bulbCy + dr.r * 0.7, dr.r * 0.9, dr.r * 0.4, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // Silhouette mask (mound path + drip rects/bulbs) at device resolution.
  const maskCanvas = document.createElement('canvas')
  maskCanvas.width = canvas.width
  maskCanvas.height = canvas.height
  const maskCtx = maskCanvas.getContext('2d')
  maskCtx.scale(dpr, dpr)
  maskCtx.fillStyle = '#000'
  maskCtx.fill(new Path2D(outline.d))
  for (const dr of drips) {
    maskCtx.beginPath()
    maskCtx.roundRect(dr.cx - 3, dr.neckTop, 6, dr.neckH, 3)
    maskCtx.fill()
    maskCtx.beginPath()
    maskCtx.arc(dr.cx, dr.bulbCy, dr.r, 0, Math.PI * 2)
    maskCtx.fill()
  }
  const maskData = maskCtx.getImageData(0, 0, canvas.width, canvas.height).data

  // Height field sampled once per device pixel, used for bump-mapped lighting.
  const fbm = makeFbm(seed || 'button')
  const dw = canvas.width, dh = canvas.height
  const heights = new Float32Array(dw * dh)
  const noiseFreq = 0.12
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      heights[y * dw + x] = fbm(x / dpr, y / dpr, noiseFreq)
    }
  }

  const out = ctx.createImageData(dw, dh)
  const lx = -0.55, ly = -0.65, lz = 0.65
  const llen = Math.hypot(lx, ly, lz)
  const Lx = lx / llen, Ly = ly / llen, Lz = lz / llen
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const idx = y * dw + x
      const a = maskData[idx * 4 + 3]
      if (a < 8) continue
      const hL = heights[y * dw + Math.max(0, x - 1)]
      const hR = heights[y * dw + Math.min(dw - 1, x + 1)]
      const hU = heights[Math.max(0, y - 1) * dw + x]
      const hD = heights[Math.min(dh - 1, y + 1) * dw + x]
      let nx = -(hR - hL) * 18
      let ny = -(hD - hU) * 18
      let nz = 1
      const nlen = Math.hypot(nx, ny, nz)
      nx /= nlen; ny /= nlen; nz /= nlen

      const diffuse = Math.max(0, nx * Lx + ny * Ly + nz * Lz)
      const hx = Lx, hy = Ly, hz = Lz + 1
      const hlen = Math.hypot(hx, hy, hz)
      const spec = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hlen), 28)

      const shade = 0.58 + diffuse * 0.5
      let r = 222 + shade * 24
      let g = 228 + shade * 22
      let b = 238 + shade * 16
      r += spec * 180
      g += spec * 170
      b += spec * 140
      r = Math.min(255, r); g = Math.min(255, g); b = Math.min(255, b)

      out.data[idx * 4] = r
      out.data[idx * 4 + 1] = g
      out.data[idx * 4 + 2] = b
      out.data[idx * 4 + 3] = a
    }
  }
  ctx.putImageData(out, 0, 0)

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
