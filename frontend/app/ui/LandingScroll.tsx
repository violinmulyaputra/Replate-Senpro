'use client'

import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger, useGSAP)

const EASE = 'power3.out'
const REVEAL_START = 'top 85%'
const REVEAL_RISE = 28
const STAGGER = 0.09

// Hero masuk sekali saat halaman dibuka.
function animateHeroIntro(): void {
  const intro = gsap.timeline({ defaults: { ease: EASE } })
  intro.from('[data-hero-line]', { yPercent: 105, duration: 0.9, stagger: 0.12 })
  intro.from('[data-hero-item]', { y: 18, opacity: 0, duration: 0.7, stagger: 0.08 }, 0.25)
  intro.fromTo(
    '[data-hero-photo]',
    { clipPath: 'inset(0 0 0 100%)' },
    { clipPath: 'inset(0 0 0 0%)', duration: 1.1, ease: 'power4.inOut' },
    0.1,
  )
  intro.from('[data-hero-photo] img', { scale: 1.15, duration: 1.4 }, 0.1)
  intro.from('[data-hero-card]', { y: 30, opacity: 0, duration: 0.7 }, 0.85)
}

// Foto hero dan foto dapur bergeser pelan mengikuti scroll (desktop saja).
function animateParallax(): void {
  gsap.to('[data-hero-photo] img', {
    yPercent: 8,
    ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 0.5 },
  })
  gsap.fromTo(
    '[data-parallax]',
    { yPercent: -6 },
    {
      yPercent: 6,
      ease: 'none',
      scrollTrigger: { trigger: '.partner', start: 'top bottom', end: 'bottom top', scrub: 0.5 },
    },
  )
}

// Grup kartu dan blok teks muncul bertahap saat masuk layar.
function animateReveals(): void {
  gsap.utils.toArray<HTMLElement>('[data-reveal-group]').forEach((group) => {
    gsap.from(group.children, {
      y: REVEAL_RISE,
      opacity: 0,
      duration: 0.7,
      ease: EASE,
      stagger: STAGGER,
      scrollTrigger: { trigger: group, start: REVEAL_START, once: true },
    })
  })
  gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((block) => {
    gsap.from(block, {
      y: REVEAL_RISE,
      opacity: 0,
      duration: 0.8,
      ease: EASE,
      scrollTrigger: { trigger: block, start: REVEAL_START, once: true },
    })
  })
}

// Foto bulat kategori berputar masuk.
function animateCategoryPhotos(): void {
  gsap.from('[data-category-photo]', {
    rotate: -18,
    scale: 0.85,
    duration: 1,
    ease: EASE,
    stagger: STAGGER,
    // Hapus gaya inline setelah selesai supaya efek hover CSS (scale) tidak tertimpa.
    clearProps: 'transform,scale,rotate,translate',
    scrollTrigger: { trigger: '.category-grid', start: REVEAL_START, once: true },
  })
}

export default function LandingScroll(): null {
  useGSAP(() => {
    const media = gsap.matchMedia()
    media.add('(prefers-reduced-motion: no-preference)', () => {
      animateHeroIntro()
      animateReveals()
      animateCategoryPhotos()
    })
    media.add('(prefers-reduced-motion: no-preference) and (min-width: 901px)', () => {
      animateParallax()
    })
    const images = gsap.utils.toArray<HTMLImageElement>('.landing img')
    const refresh = (): void => ScrollTrigger.refresh()
    images.forEach((image) => image.addEventListener('load', refresh))
    return () => {
      images.forEach((image) => image.removeEventListener('load', refresh))
      media.revert()
    }
  })
  return null
}
