import Image from 'next/image'

// Wordmark yang sudah di-trim dari public/Replate-logo.png (971x264), jadi tidak perlu trik crop CSS
// yang rawan memotong ekor huruf "R" dan "p".
const WORDMARK_WIDTH = 971
const WORDMARK_HEIGHT = 264

interface LandingLogoProps {
  height?: number
  priority?: boolean
}

export default function LandingLogo({ height = 34, priority = false }: LandingLogoProps): React.JSX.Element {
  return (
    <Image
      className="landing-logo"
      src="/landing/replate-wordmark.png"
      alt="Replate"
      width={WORDMARK_WIDTH}
      height={WORDMARK_HEIGHT}
      style={{ height, width: 'auto' }}
      unoptimized
      preload={priority}
    />
  )
}
