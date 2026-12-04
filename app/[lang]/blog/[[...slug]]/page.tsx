// Copyright (c) ModelScope Contributors. All rights reserved.

import { sectionPage, blogSource } from '@/lib/source';
import { SectionPage, sectionStaticParams, sectionMetadata } from '@/components/section';

type Params = { lang: string; slug?: string[] };

export default function Page({ params }: { params: Promise<Params> }) {
  return SectionPage({ source: blogSource, section: 'blog', params });
}

export function generateStaticParams() {
  // The card landing at /<lang>/blog is the section root (no slug), the posts follow.
  return [{ lang: 'zh', slug: undefined }, { lang: 'en', slug: undefined }, ...sectionStaticParams(blogSource)];
}

export function generateMetadata({ params }: { params: Promise<Params> }) {
  return sectionMetadata(blogSource, params);
}
