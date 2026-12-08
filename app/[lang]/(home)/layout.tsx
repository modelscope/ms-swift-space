// Copyright (c) ModelScope Contributors. All rights reserved.

import type { ReactNode } from 'react';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions } from '@/lib/layout.shared';
import { SiteHeader } from '@/components/site-header';

export default async function HomeSectionLayout({
  params,
  children,
}: {
  params: Promise<{ lang: string }>;
  children: ReactNode;
}) {
  const { lang } = await params;
  return (
    <>
      {/* The docs layout ships its own skip link; the home shell has no navigation to skip past, so it gets one here. */}
      <a href="#nd-page" className="swift-skip-link">{lang === 'zh' ? '跳到主要内容' : 'Skip to content'}</a>
      <HomeLayout {...baseOptions(lang)} slots={{ header: SiteHeader }}>
        <div className="swift-home-scroll">{children}</div>
      </HomeLayout>
    </>
  );
}
