import { useEffect } from 'react'

const SELECTOR = 'a[class~="bg-[#FFC300]"], button[class~="bg-[#FFC300]"], .btn-outline'

// Tiny deterministic PRNG seeded from the button's own text, so a given
// button always gets the same hump/drip pattern (stable across re-renders
// and resizes) without every button looking identical.
function seededRandom(seed) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0
  return () => {
    h = (h * 1664525 + 1013904223) | 0
    return ((h >>> 0) % 10000) / 10000
  }
}

// Builds the cap at 1:1 pixel scale (no CSS stretching, so nothing gets
// distorted) with the mound's flat bottom edge exactly at local y = moundH
// — the caller then places that line flush against the button's own top.
function buildCapSvg(width, height, seed) {
  const rand = seededRandom(seed || 'button')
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
  let drips = ''
  for (let i = 0; i < dripCount; i++) {
    const cx = Math.round(w * ((i + 0.5) / dripCount) + (rand() - 0.5) * step * 0.5)
    const len = Math.round(dripMax * (0.5 + rand() * 0.4))
    const neckH = Math.round(len * 0.6)
    const r = Math.round(4 + rand() * 2.5)
    drips += `<rect x="${cx - 3}" y="${baseline - 2}" width="6" height="${neckH}" rx="3" fill="url(#g)"/>`
    drips += `<circle cx="${cx}" cy="${baseline - 2 + neckH + r - 2}" r="${r}" fill="url(#g)"/>`
  }

  return {
    width: w,
    height: totalH,
    moundH,
    overhang,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${totalH}" viewBox="0 0 ${w} ${totalH}">` +
      `<defs>` +
      `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e7eef7"/></linearGradient>` +
      `<filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.5"/></filter>` +
      `</defs>` +
      `<g filter="url(#f)">${drips}<path d="${d}" fill="url(#g)"/></g>` +
      `</svg>`,
  }
}

function applyCap(el) {
  const rect = el.getBoundingClientRect()
  if (rect.width < 4 || rect.height < 4) return
  const key = `${Math.round(rect.width)}x${Math.round(rect.height)}`
  if (el.dataset.snowCapKey === key) return

  let host = el.querySelector(':scope > .js-snow-cap')
  if (!host) {
    host = document.createElement('div')
    host.className = 'js-snow-cap'
    host.style.position = 'absolute'
    host.style.pointerEvents = 'none'
    host.style.zIndex = '11'
    el.prepend(host)
  }

  const cap = buildCapSvg(rect.width, rect.height, el.textContent.trim())
  host.innerHTML = cap.svg
  host.style.width = `${cap.width}px`
  host.style.height = `${cap.height}px`
  host.style.left = `${-cap.overhang}px`
  host.style.top = `${-cap.moundH}px`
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
