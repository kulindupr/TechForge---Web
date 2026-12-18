import { useEffect, useState } from 'react'
import { DotLottieReact } from '@lottiefiles/dotlottie-react'

export default function WindChimes() {
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(mq.matches)
    const handler = (e) => setReducedMotion(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  if (reducedMotion) return null

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed right-2 top-20 z-40 h-36 w-36 sm:right-6 sm:h-44 sm:w-44"
    >
      <DotLottieReact
        src="/animations/christmas-wind-chimes.lottie"
        loop
        autoplay
      />
    </div>
  )
}
