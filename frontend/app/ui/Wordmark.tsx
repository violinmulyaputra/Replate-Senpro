import Image from 'next/image'
export default function Wordmark() {
  return <span className="rp-wordmark"><Image unoptimized loading="eager" src="/Replate-logo.png" alt="Replate" width={150} height={150}/></span>
}
