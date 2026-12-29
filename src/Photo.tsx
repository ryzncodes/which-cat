import { useState } from 'react'

// Reserve the frame on slow connections. A failed request gets one fresh attempt,
// then a human-written description so everyone can finish the round.
export function Photo({ src, alt }: { src: string; alt: string }) {
  const [attempt, retry] = useState(0)
  const [loaded, setLoaded] = useState(false)
  if (attempt === 2) return <span className="missing">{alt}</span>
  return (
    <img
      key={attempt}
      src={src + (attempt ? '?retry=1' : '')}
      alt={alt}
      draggable={false}
      className={loaded ? '' : 'loadingCat'}
      onLoad={() => setLoaded(true)}
      onError={() => retry((n) => n + 1)}
    />
  )
}
