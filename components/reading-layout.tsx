// Copyright (c) ModelScope Contributors. All rights reserved.

'use client';

import type { CSSProperties, ReactNode } from 'react';
import { BookOpen, Newspaper, Monitor, Network, Blocks, PanelLeft } from 'lucide-react';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { DocsLayout, useDocsLayout } from 'fumadocs-ui/layouts/docs';
import { flattenTree, type Root } from 'fumadocs-core/page-tree';
import { useI18n } from 'fumadocs-ui/contexts/i18n';
import { baseOptions } from '@/lib/layout.shared';
import { site } from '@/lib/site';
import { SiteHeader } from './site-header';

export type SectionKind = 'docs' | 'blog' | 'webui' | 'services' | 'components';
const titles = {
  docs: { en: 'Documentation', zh: '文档', icon: BookOpen },
  blog: { en: 'Blogs', zh: '技术博客', icon: Newspaper },
  webui: { en: 'TrainBench', zh: 'TrainBench', icon: Monitor },
  services: { en: 'Services', zh: '服务化', icon: Network },
  components: { en: 'Components', zh: '组件', icon: Blocks },
};

function ReadingToolbar() {
  const { slots } = useDocsLayout();
  const { locale } = useI18n();
  return (
    <div id="nd-subnav" className="swift-reader-toolbar">
      <slots.sidebar.trigger className="swift-reader-menu" aria-label={locale === 'zh' ? '切换文档导航' : 'Toggle documentation sidebar'}>
        <PanelLeft size={17} aria-hidden="true" />
        <span>{locale === 'zh' ? '目录导航' : 'Browse pages'}</span>
      </slots.sidebar.trigger>
      <span className="swift-reader-toolbar-note">MS-SWIFT × TWINKLE</span>
    </div>
  );
}

// Header sits outside the reading layout; sidebar and TOC keep Fumadocs state and positioning.
export function ReadingLayout({ section, lang, tree, version, banner, children }: {
  section: SectionKind; lang: string; tree: Root; version?: string; banner?: ReactNode; children: ReactNode;
}) {
  const meta = titles[section];
  const Icon = meta.icon;
  const label = lang === 'zh' ? meta.zh : meta.en;
  const root = `/${lang}/${section}${section === 'docs' ? `/${version}` : ''}/`;
  // Webui / services / components have no index page: their entry is the first page of the tree; blog opens its landing.
  const entry = section === 'docs' ? `${root}${site.sections.docs.entry}/` : section === 'blog' ? root : flattenTree(tree.children)[0]?.url ?? root;
  return (
    <HomeLayout {...baseOptions(lang)} slots={{ header: SiteHeader }} className="swift-reading-layout">
      <DocsLayout tree={tree}
        nav={{ title: <span className="swift-sidebar-title"><Icon size={17} />{label}</span>, url: entry }}
        // Every folder starts expanded; readers still collapse them by hand.
        sidebar={{ banner, defaultOpenLevel: 10 }}
        themeSwitch={{ enabled: false }} i18n={false}
        slots={{ header: ReadingToolbar }}
        containerProps={{ className: "swift-docs-shell",
          style: { '--fd-banner-height': 'var(--site-header-height)' } as CSSProperties }}>
        {children}
      </DocsLayout>
    </HomeLayout>
  );
}
