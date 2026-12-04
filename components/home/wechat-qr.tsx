// Copyright (c) ModelScope Contributors. All rights reserved.

'use client';

import { QrCode } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from 'fumadocs-ui/components/ui/popover';
import { asset } from '@/lib/site';

// Popover handles collision avoidance, dismissal and focus restoration.
export function WechatQr({ label, className, children, side = 'top', title }: {
  label: string; className?: string; children?: React.ReactNode; side?: 'top' | 'bottom'; title?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger className={className} aria-label={label} title={title}>{children ?? label}</PopoverTrigger>
      <PopoverContent side={side} sideOffset={12} collisionPadding={16} className="w-auto p-3 text-center">
        <img src={asset('/images/wechat.png')} alt={label} width={180} height={180} />
        <span className="mt-2 block text-xs text-fd-muted-foreground">{label}</span>
      </PopoverContent>
    </Popover>
  );
}

// Header entry: hover/focus shows the QR below the icon, positioned in pure CSS.
export function WechatQrIcon({ label }: { label: string }) {
  return (
    <span className="swift-qr">
      <button type="button" className="swift-header-icon" aria-label={label}>
        <QrCode size={18} aria-hidden="true" />
      </button>
      <span className="swift-qr-card">
        <img src={asset('/images/wechat.png')} alt={label} width={180} height={180} />
        <span>{label}</span>
      </span>
    </span>
  );
}
