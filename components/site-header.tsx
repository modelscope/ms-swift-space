// Copyright (c) ModelScope Contributors. All rights reserved.

'use client';

import { useEffect, useRef, useState } from 'react';
import { Languages, Menu, QrCode, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useHomeLayout } from 'fumadocs-ui/layouts/home';
import { LinkItem, type MainItemType, type ButtonItemType } from 'fumadocs-ui/layouts/shared';
import { WechatQr } from '@/components/home/wechat-qr';
import { site } from '@/lib/site';

// lucide has no Discord icon; path from simple-icons, colored via currentColor.
function DiscordIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
    </svg>
  );
}

// Keep Fumadocs search/theme/i18n; only the header arrangement is replaced.
export function SiteHeader() {
  const { slots, navItems } = useHomeLayout();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const main = navItems.filter((item): item is MainItemType | ButtonItemType =>
    item.type === undefined || item.type === 'main' || item.type === 'button');
  const icons = navItems.filter((item) => item.type === 'icon');
  const zh = pathname.startsWith('/zh');
  const wechatLabel = zh ? '微信群' : 'WeChat';

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <header ref={ref} id="nd-nav" className="swift-header">
      <nav className="swift-header-inner" aria-label={zh ? '主导航' : 'Main navigation'}>
        {slots.navTitle && <slots.navTitle className="swift-header-brand" />}
        <div className="swift-header-links">
          {main.map((item, i) => (
            <LinkItem key={i} item={item} className="swift-nav-link">{item.text}</LinkItem>
          ))}
        </div>
        <div className="swift-header-tools">
          {slots.searchTrigger && <slots.searchTrigger.sm hideIfDisabled className="swift-header-icon" />}
          <span className="swift-header-social">
            <span className="swift-tip" data-tip="Discord">
              <a href={site.discord} target="_blank" rel="noreferrer" className="swift-header-icon" aria-label="Discord" title="Discord">
                <DiscordIcon />
              </a>
            </span>
            <WechatQr label={wechatLabel} className="swift-header-icon" side="bottom" title={wechatLabel}>
              <QrCode size={18} aria-hidden="true" />
            </WechatQr>
          </span>
          {icons.map((item, i) => item.type === 'icon' && (
            <span key={i} className="swift-tip swift-header-icon-item" data-tip={item.label}>
              <LinkItem item={item} className="swift-header-icon" aria-label={item.label} title={item.label}>
                {item.icon}
              </LinkItem>
            </span>
          ))}
          <span className="swift-header-divider" aria-hidden="true" />
          {slots.languageSelect && (
            <slots.languageSelect.root className="swift-header-icon" title={zh ? '切换语言' : 'Choose language'}>
              <Languages size={18} aria-hidden="true" />
            </slots.languageSelect.root>
          )}
          {slots.themeSwitch && <slots.themeSwitch className="swift-header-theme" />}
          <button type="button" className="swift-header-icon swift-menu-toggle" aria-expanded={open}
            aria-controls="swift-mobile-menu" aria-label={zh ? '导航菜单' : 'Navigation menu'} onClick={() => setOpen(!open)}>
            {open ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </nav>
      {open && (
        <nav id="swift-mobile-menu" className="swift-mobile-menu" aria-label={zh ? '移动导航' : 'Mobile navigation'}>
          {main.map((item, i) => (
            <LinkItem key={i} item={item} className="swift-nav-link" onClick={() => setOpen(false)}>
              {item.text}
            </LinkItem>
          ))}
          <a href={site.discord} target="_blank" rel="noreferrer" className="swift-nav-link"><DiscordIcon size={16} />Discord</a>
          <WechatQr label={wechatLabel} className="swift-nav-link" side="bottom"><QrCode size={16} aria-hidden="true" />{wechatLabel}</WechatQr>
          {/* The two GitHub icons leave the header on narrow screens so the rest keeps 44px targets beside the wordmark. */}
          {icons.map((item, i) => item.type === 'icon' && (
            <a key={`menu-${i}`} href={item.url} target="_blank" rel="noreferrer" className="swift-nav-link">{item.icon}{item.label}</a>
          ))}
        </nav>
      )}
    </header>
  );
}
