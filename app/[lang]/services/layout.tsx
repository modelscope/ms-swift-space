// Copyright (c) ModelScope Contributors. All rights reserved.

import type { ReactNode } from 'react';
import { ReadingLayout } from '@/components/reading-layout';
import { servicesSource, sectionTree } from '@/lib/source';

export default async function ServicesLayout({ params, children }: {
  params: Promise<{ lang: string }>; children: ReactNode;
}) {
  const { lang } = await params;
  return <ReadingLayout section="services" lang={lang} tree={sectionTree(servicesSource, lang)}>{children}</ReadingLayout>;
}
