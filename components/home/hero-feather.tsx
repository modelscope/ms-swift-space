// Copyright (c) ModelScope Contributors. All rights reserved.

'use client';

import { useEffect, useRef, type CSSProperties } from 'react';

const PIN_DISTANCE = 112;
const HANDOFF_HALF = 20;
const FEATHER_DISTANCE = 78;
const HANDOFF_START = PIN_DISTANCE - HANDOFF_HALF;
const HANDOFF_END = PIN_DISTANCE + HANDOFF_HALF;

export function HeroFeather({ light, dark }: { light: string; dark: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const feather = ref.current;
    const page = feather?.closest<HTMLElement>('.swift-home');
    const wrapper = page?.parentElement;
    if (!feather || !page || !wrapper?.classList.contains('swift-home-scroll')) return;

    const motion = window.matchMedia('(min-width: 769px) and (hover: hover) and (prefers-reduced-motion: no-preference)');
    let frame = 0;
    let lastScroll = -1;

    const update = () => {
      frame = 0;
      const scroll = Math.max(0, Math.min(window.scrollY, HANDOFF_END));
      if (scroll === lastScroll) return;
      lastScroll = scroll;

      // Scroll-driven easing: slow start, faster middle, settles before the handoff; reversible.
      const t = Math.min(scroll / HANDOFF_START, 1);
      const ease = t * (0.45 + t * (2.1 - 1.55 * t));
      feather.style.setProperty('--feather-shift', `${FEATHER_DISTANCE * ease}px`);

      // Ease off the sticky top constraint so page speed ramps smoothly back to native scrolling.
      const handoff = Math.max(0, scroll - HANDOFF_START);
      const release = handoff < 2 * HANDOFF_HALF ? handoff ** 2 / (4 * HANDOFF_HALF) : 0;
      page.style.setProperty('--home-scroll-release', `${release}px`);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const measure = () => {
      const top = wrapper.getBoundingClientRect().top + window.scrollY;
      wrapper.style.setProperty('--home-scroll-top', `${top}px`);
    };
    const disable = () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', measure);
      cancelAnimationFrame(frame);
      frame = 0;
      lastScroll = -1;
      delete wrapper.dataset.heroMotion;
      wrapper.style.removeProperty('--home-scroll-top');
      wrapper.style.removeProperty('--home-scroll-distance');
      page.style.removeProperty('--home-scroll-release');
      feather.style.removeProperty('--feather-shift');
      feather.style.removeProperty('--feather-distance');
    };
    const sync = () => {
      if (!motion.matches) {
        disable();
        return;
      }
      measure();
      wrapper.style.setProperty('--home-scroll-distance', `${PIN_DISTANCE}px`);
      feather.style.setProperty('--feather-distance', `${FEATHER_DISTANCE}px`);
      wrapper.dataset.heroMotion = '';
      update();
      window.addEventListener('resize', measure);
      window.addEventListener('scroll', onScroll, { passive: true });
    };

    sync();
    motion.addEventListener('change', sync);
    return () => {
      motion.removeEventListener('change', sync);
      disable();
    };
  }, []);
  return (
    <div ref={ref} className="swift-hero-feather" aria-hidden="true"
      style={{ '--hero-feather-light': light, '--hero-feather-dark': dark } as CSSProperties} />
  );
}
