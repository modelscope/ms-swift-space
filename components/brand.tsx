// Copyright (c) ModelScope Contributors. All rights reserved.

import { asset } from '@/lib/site';

// Brand: the mark from ms-swift asset/logo (the horizontal lockup copied by
// scripts/prepare-content.py, cropped to its 256px icon in logo-mark*.svg) followed by the
// "MS-SWIFT" wordmark set in the site font, so the brand name stays consistent with the copy.
// Mark variants are toggled through CSS because an <img> cannot recolour an svg.

export function Brand({ height = 28, className = '' }: { height?: number; className?: string }) {
  return (
    <span className={`swift-logo ${className}`} style={{ height }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={asset('/images/logo-mark.svg')} alt="" width={height} height={height} className="swift-logo-light" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={asset('/images/logo-mark-white.svg')} alt="" width={height} height={height} className="swift-logo-dark" />
      <span className="swift-logo-word">MS-SWIFT</span>
    </span>
  );
}

/** Favicon links for every page that renders its own <head>. */
export function Favicon() {
  return (
    <>
      <link rel="icon" href={asset('/favicon.ico')} sizes="48x48" />
      <link rel="icon" href={asset('/favicon.svg')} type="image/svg+xml" />
      <link rel="apple-touch-icon" href={asset('/apple-touch-icon.png')} />
    </>
  );
}
