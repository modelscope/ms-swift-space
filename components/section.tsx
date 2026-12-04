// Copyright (c) ModelScope Contributors. All rights reserved.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DocsBody, DocsPage, DocsTitle } from 'fumadocs-ui/page';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import { getMDXComponents } from '@/components/mdx';
import { sectionPage, sectionTree, type blogSource as BlogSource } from '@/lib/source';
import { editOptionsFromUrl } from '@/lib/edit-url';
import { findNeighbour, flattenTree } from 'fumadocs-core/page-tree';
import type { SectionKind } from './reading-layout';
import { BlogLanding } from './section-landing';
import { plainToc } from '@/lib/toc';

// All section collections share the same defineDocs schema, so one concrete
// loader type describes them all (a bare ReturnType<typeof loader> loses it).
type Source = typeof BlogSource;
type Params = { lang: string; slug?: string[] };

// Shared renderer for the blog / webui / services sections: the docs reading
// layout without the version dimension. Sections have no index page: webui and
// services open their first page; blog opens its card landing (`/<lang>/blog`).
export async function SectionPage({ source, section, params }: {
  source: Source; section: Exclude<SectionKind, 'docs'>; params: Promise<Params>;
}) {
  const { lang, slug } = await params;
  const tree = sectionTree(source, lang);
  if (section === 'blog' && !slug?.length) {
    // Both landings list every post in the zh (authored-first) order; a post with an en
    // translation shows its en title, a zh-only one is served in zh on the en landing too.
    const entries = flattenTree(source.getPageTree('zh').children).flatMap((node) => {
      const authored = source.getPageByUrl(node.url, 'zh');
      if (!authored || !authored.slugs.length) return [];
      const child = source.getPage(authored.slugs, lang) ?? authored;
      return [{ title: child.data.title, description: child.data.description, url: `/${lang}/blog/${child.slugs.join('/')}`, slug: child.slugs.join('/') }];
    });
    return <BlogLanding lang={lang} entries={entries} />;
  }
  const page = sectionPage(source, slug, lang);
  if (!page) notFound();
  const MDX = page.data.body;
  const editUrl = (page.data as { editUrl?: string }).editUrl;

  return (
    <DocsPage className="swift-reading-page" toc={plainToc(page.data.toc)} full={page.data.full}
      editOnGithub={editOptionsFromUrl(editUrl)} footer={{ items: findNeighbour(tree, page.url) }}>
      <div className="swift-reading-meta"><span>{section.toUpperCase()}</span><span>MS-SWIFT × TWINKLE</span></div>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsBody>
        <MDX components={getMDXComponents({ a: createRelativeLink(source, page) })} />
      </DocsBody>
    </DocsPage>
  );
}

export function sectionStaticParams(source: Source) {
  const all = source.generateParams('slug', 'locale').map((p) => ({ slug: p.slug, lang: p.locale }));
  // zh pages without an en translation are also exported under /en (see sectionPage).
  const en = new Set(all.filter((p) => p.lang === 'en').map((p) => (p.slug ?? []).join('/')));
  const zhOnly = all.filter((p) => p.lang === 'zh' && !en.has((p.slug ?? []).join('/')));
  return [...all, ...zhOnly.map((p) => ({ slug: p.slug, lang: 'en' }))];
}

export async function sectionMetadata(source: Source, params: Promise<Params>): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!slug?.length) return { title: lang === 'zh' ? '技术博客' : 'Blogs' };
  const page = sectionPage(source, slug, lang);
  if (!page) return {};
  return { title: page.data.title, description: page.data.description };
}
