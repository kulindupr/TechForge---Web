import { useEffect, useRef } from 'react'

const LAYERS = [
  { count: 0.00009, minR: 0.6, maxR: 1.3, minSpeed: 10, maxSpeed: 22, blur: 0.4, opacity: [0.25, 0.5], maxCount: 90, shape: 'dot' },
  { count: 0.00007, minR: 1.3, maxR: 2.4, minSpeed: 22, maxSpeed: 38, blur: 0.6, opacity: [0.4, 0.7], maxCount: 65, shape: 'dot' },
  { count: 0.00004, minR: 2.4, maxR: 4.2, minSpeed: 36, maxSpeed: 58, blur: 0.5, opacity: [0.65, 0.95], maxCount: 40, shape: 'crystal' },
]

function rand(min, max) {
  return min + Math.random() * (max - min)
}

// Pre-rendered sprite per layer — baking any blur in once avoids an
// expensive ctx.filter pass on every particle, every frame.
function makeSprite(layer) {
  const pad = Math.max(2, layer.blur * 4)
  const size = Math.ceil((layer.maxR + pad) * 2)
  const sprite = document.createElement('canvas')
  sprite.width = size
  sprite.height = size
  const sctx = sprite.getContext('2d')
  const cx = size / 2
  const cy = size / 2

  if (layer.shape === 'crystal') {
    // A real snowflake silhouette — six branched arms, not a shaded ball.
    sctx.filter = `blur(${layer.blur}px)`
    sctx.strokeStyle = 'white'
    sctx.fillStyle = 'white'
    sctx.lineCap = 'round'
    sctx.lineWidth = Math.max(1, layer.maxR * 0.22)
    const armLen = layer.maxR
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i
      const ex = cx + Math.cos(angle) * armLen
      const ey = cy + Math.sin(angle) * armLen
      sctx.beginPath()
      sctx.moveTo(cx, cy)
      sctx.lineTo(ex, ey)
      sctx.stroke()
      // small side branches two-thirds out the arm
      const bx = cx + Math.cos(angle) * armLen * 0.6
      const by = cy + Math.sin(angle) * armLen * 0.6
      const branch = armLen * 0.32
      for (const dir of [-1, 1]) {
        const bAngle = angle + dir * (Math.PI / 4)
        sctx.beginPath()
        sctx.moveTo(bx, by)
        sctx.lineTo(bx + Math.cos(bAngle) * branch, by + Math.sin(bAngle) * branch)
        sctx.stroke()
      }
    }
    sctx.beginPath()
    sctx.arc(cx, cy, layer.maxR * 0.22, 0, Math.PI * 2)
    sctx.fill()
  } else {
    // Soft, symmetric diffuse dot — how distant/mid snow actually reads,
    // not a lit glass sphere.
    const gradient = sctx.createRadialGradient(cx, cy, 0, cx, cy, layer.maxR + pad)
    gradient.addColorStop(0, 'rgba(255,255,255,0.95)')
    gradient.addColorStop(0.6, 'rgba(255,255,255,0.75)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    sctx.fillStyle = gradient
    sctx.beginPath()
    sctx.arc(cx, cy, layer.maxR + pad, 0, Math.PI * 2)
    sctx.fill()
  }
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
    rotation: rand(0, Math.PI * 2),
    rotationSpeed: layer.shape === 'crystal' ? rand(-0.4, 0.4) : 0,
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
        f.rotation += f.rotationSpeed * dt

        if (f.y > height + 20) {
          Object.assign(f, makeFlake(f.layer, width, height, false), { spriteIndex: f.spriteIndex })
        }
        if (f.x > width + 20) f.x = -20
        if (f.x < -20) f.x = width + 20

        const sprite = sprites[f.spriteIndex]
        const drawSize = sprite.size * f.scale
        ctx.globalAlpha = f.opacity
        if (f.rotationSpeed !== 0) {
          ctx.save()
          ctx.translate(f.x, f.y)
          ctx.rotate(f.rotation)
          ctx.drawImage(sprite.canvas, -drawSize / 2, -drawSize / 2, drawSize, drawSize)
          ctx.restore()
        } else {
          ctx.drawImage(sprite.canvas, f.x - drawSize / 2, f.y - drawSize / 2, drawSize, drawSize)
        }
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
