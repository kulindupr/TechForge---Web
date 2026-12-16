import { useEffect, useRef } from 'react'

const LAYERS = [
  { count: 0.00009, minR: 0.6, maxR: 1.3, minSpeed: 10, maxSpeed: 22, blur: 0, opacity: [0.25, 0.5] },
  { count: 0.00007, minR: 1.3, maxR: 2.4, minSpeed: 22, maxSpeed: 38, blur: 0.3, opacity: [0.4, 0.7] },
  { count: 0.00004, minR: 2.4, maxR: 4, minSpeed: 36, maxSpeed: 58, blur: 1, opacity: [0.55, 0.9] },
]

function rand(min, max) {
  return min + Math.random() * (max - min)
}

function makeFlake(layer, width, height, seedY) {
  return {
    x: rand(0, width),
    y: seedY ? rand(0, height) : -rand(0, 20),
    r: rand(layer.minR, layer.maxR),
    speed: rand(layer.minSpeed, layer.maxSpeed),
    drift: rand(-14, 14),
    wobble: rand(0, Math.PI * 2),
    wobbleSpeed: rand(0.3, 0.9),
    opacity: rand(layer.opacity[0], layer.opacity[1]),
    rotation: rand(0, Math.PI * 2),
    rotationSpeed: rand(-0.6, 0.6),
    blur: layer.blur,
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
    const densityScale = isMobile ? 0.5 : 1

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let flakes = []
    let rafId = null
    let lastTime = performance.now()
    let running = true

    function resize() {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = width * dpr
      canvas.height = height * dpr
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const area = width * height
      flakes = LAYERS.flatMap((layer) => {
        const n = Math.max(6, Math.round(area * layer.count * densityScale))
        return Array.from({ length: n }, () => makeFlake(layer, width, height, true))
      })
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

        if (f.y > height + 10) {
          Object.assign(f, makeFlake(
            { minR: f.r, maxR: f.r, minSpeed: f.speed, maxSpeed: f.speed, opacity: [f.opacity, f.opacity], blur: f.blur },
            width, height, false,
          ))
        }
        if (f.x > width + 10) f.x = -10
        if (f.x < -10) f.x = width + 10

        ctx.save()
        ctx.translate(f.x, f.y)
        ctx.rotate(f.rotation)
        ctx.globalAlpha = f.opacity
        ctx.filter = f.blur ? `blur(${f.blur}px)` : 'none'
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(0, 0, f.r, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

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

    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      stop()
      window.removeEventListener('resize', resize)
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
