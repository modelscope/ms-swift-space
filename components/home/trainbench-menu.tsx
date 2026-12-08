// Copyright (c) ModelScope Contributors. All rights reserved.

'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Monitor } from 'lucide-react';
import { site } from '@/lib/site';

// Opens the online-demo menu without navigating; links come from lib/site.ts and are disabled when empty.
export function TrainBenchMenu({ zh }: { zh: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  const items = [
    { key: 'hfSpace', label: 'Hugging Face Space', href: site.trainbench.hfSpace },
    { key: 'studio', label: 'ModelScope Studio', href: site.trainbench.studio },
  ];
  return (
    <div ref={ref} className="swift-hero-menu" data-open={open}>
      {/* Disclosure, not an ARIA menu: the panel holds plain links, so Tab reaches them without roving focus. */}
      <button type="button" className="swift-button swift-button-glass" aria-expanded={open}
        aria-controls="swift-trainbench-panel" onClick={() => setOpen(!open)}>
        <Monitor size={17} />TrainBench<ChevronDown size={14} className="swift-hero-menu-caret" aria-hidden="true" />
      </button>
      <div id="swift-trainbench-panel" className="swift-hero-menu-dropdown">
        <span className="swift-hero-menu-label">{zh ? '在线体验' : 'Try online'}</span>
        {items.map((item) => item.href
          ? <a key={item.key} href={item.href} target="_blank" rel="noreferrer" className="swift-hero-menu-item">{item.label}<ArrowRight size={13} /></a>
          : <span key={item.key} aria-disabled="true" title={zh ? '链接待发布' : 'Link coming soon'} className="swift-hero-menu-item swift-hero-menu-pending">{item.label}</span>)}
      </div>
    </div>
  );
}
