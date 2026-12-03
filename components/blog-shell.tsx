'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions } from '@/lib/layout.shared';
import { ReadingLayout } from './reading-layout';
import { SiteHeader } from './site-header';

// 博客栏目首页（/<lang>/blog）只有顶栏、占满整页；文章页沿用带侧栏的阅读布局。
export function BlogShell({ lang, tree, children }: { lang: string; tree: Parameters<typeof ReadingLayout>[0]['tree']; children: ReactNode }) {
  const pathname = usePathname();
  if (/^\/[a-z-]+\/blog\/?$/.test(pathname)) {
    return <HomeLayout {...baseOptions(lang)} slots={{ header: SiteHeader }} className="swift-reading-layout swift-blog-landing-layout">{children}</HomeLayout>;
  }
  return <ReadingLayout section="blog" lang={lang} tree={tree}>{children}</ReadingLayout>;
}
