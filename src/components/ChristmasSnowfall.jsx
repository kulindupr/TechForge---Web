import { useEffect, useRef } from 'react'

const LAYERS = [
  { count: 0.00009, minR: 0.6, maxR: 1.3, minSpeed: 10, maxSpeed: 22, blur: 0, opacity: [0.25, 0.5], maxCount: 90 },
  { count: 0.00007, minR: 1.3, maxR: 2.4, minSpeed: 22, maxSpeed: 38, blur: 1, opacity: [0.4, 0.7], maxCount: 65 },
  { count: 0.00004, minR: 2.4, maxR: 4, minSpeed: 36, maxSpeed: 58, blur: 2, opacity: [0.55, 0.9], maxCount: 40 },
]

function rand(min, max) {
  return min + Math.random() * (max - min)
}

// Pre-rendered soft-edged sprite per layer — baking the blur in once avoids
// an expensive ctx.filter pass on every particle, every frame.
function makeSprite(layer) {
  const pad = layer.blur * 3
  const size = Math.ceil((layer.maxR + pad) * 2)
  const sprite = document.createElement('canvas')
  sprite.width = size
  sprite.height = size
  const sctx = sprite.getContext('2d')
  const cx = size / 2
  const cy = size / 2
  const edge = Math.max(0, layer.maxR / (layer.maxR + pad))

  // Offset the highlight toward the top-left to shade the flake like a lit
  // sphere, giving it a 3D, volumetric look instead of a flat disc.
  const hl = layer.maxR * 0.3
  const gradient = sctx.createRadialGradient(
    cx - hl, cy - hl, 0,
    cx, cy, layer.maxR + pad,
  )
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.95)')
  gradient.addColorStop(edge * 0.75, 'rgba(216,226,240,0.8)')
  gradient.addColorStop(edge, 'rgba(176,190,212,0.45)')
  gradient.addColorStop(1, 'rgba(176,190,212,0)')
  sctx.fillStyle = gradient
  sctx.beginPath()
  sctx.arc(cx, cy, layer.maxR + pad, 0, Math.PI * 2)
  sctx.fill()
  return { canvas: sprite, size }
}

function makeFlake(layer, width, height, seedY) {
  return {
    x: rand(0, width),
    y: seedY ? rand(0, height) : -rand(0, 20),
    scale: rand(layer.minR, layer.maxR) / layer.maxR,
    speed: rand(layer.minSpeed, layer.maxSpeed),
    drift: rand(-14, 14),
    wobble: rand(0, Math.PI * 2),
    wobbleSpeed: rand(0.3, 0.9),
    opacity: rand(layer.opacity[0], layer.opacity[1]),
    layer,
  }
}

export default function ChristmasSnowfall() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const isMobile = window.innerWidth < 768
    const densityScale = isMobile ? 0.45 : 1
    const sprites = LAYERS.map(makeSprite)

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1 : 1.5)
    let flakes = []
    let rafId = null
    let lastTime = performance.now()
    let running = true
    let resizeTimer = null

    function buildFlakes() {
      const area = width * height
      flakes = LAYERS.flatMap((layer, i) => {
        const n = Math.min(layer.maxCount, Math.max(6, Math.round(area * layer.count * densityScale)))
        return Array.from({ length: n }, () => ({ ...makeFlake(layer, width, height, true), spriteIndex: i }))
      })
    }

    function resize() {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1 : 1.5)
      canvas.width = width * dpr
      canvas.height = height * dpr
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      buildFlakes()
    }

    function debouncedResize() {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(resize, 150)
    }

    function tick(now) {
      if (!running) return
      const dt = Math.min((now - lastTime) / 1000, 0.05)
      lastTime = now

      ctx.clearRect(0, 0, width, height)

      for (const f of flakes) {
        f.y += f.speed * dt
        f.wobble += f.wobbleSpeed * dt
        f.x += (f.drift + Math.sin(f.wobble) * 10) * dt

        if (f.y > height + 20) {
          Object.assign(f, makeFlake(f.layer, width, height, false), { spriteIndex: f.spriteIndex })
        }
        if (f.x > width + 20) f.x = -20
        if (f.x < -20) f.x = width + 20

        const sprite = sprites[f.spriteIndex]
        const drawSize = sprite.size * f.scale
        ctx.globalAlpha = f.opacity
        ctx.drawImage(sprite.canvas, f.x - drawSize / 2, f.y - drawSize / 2, drawSize, drawSize)
      }
      ctx.globalAlpha = 1

      rafId = requestAnimationFrame(tick)
    }

    function start() {
      if (rafId) return
      lastTime = performance.now()
      rafId = requestAnimationFrame(tick)
    }
    function stop() {
      if (rafId) cancelAnimationFrame(rafId)
      rafId = null
    }

    function handleVisibility() {
      if (document.hidden) {
        running = false
        stop()
      } else {
        running = true
        start()
      }
    }

    resize()
    start()

    window.addEventListener('resize', debouncedResize)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      stop()
      clearTimeout(resizeTimer)
      window.removeEventListener('resize', debouncedResize)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999]"
    />
  )
}
