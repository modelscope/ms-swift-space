// Copyright (c) ModelScope Contributors. All rights reserved.

import { sectionPage, componentsSource } from '@/lib/source';
import { SectionPage, sectionStaticParams, sectionMetadata } from '@/components/section';

type Params = { lang: string; slug?: string[] };

export default function Page({ params }: { params: Promise<Params> }) {
  return SectionPage({ source: componentsSource, section: 'components', params });
}

export function generateStaticParams() {
  return sectionStaticParams(componentsSource);
}

export function generateMetadata({ params }: { params: Promise<Params> }) {
  return sectionMetadata(componentsSource, params);
}
