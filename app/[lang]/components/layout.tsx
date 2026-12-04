// Copyright (c) ModelScope Contributors. All rights reserved.

import type { ReactNode } from 'react';
import { ReadingLayout } from '@/components/reading-layout';
import { componentsSource, sectionTree } from '@/lib/source';

export default async function ComponentsLayout({ params, children }: {
  params: Promise<{ lang: string }>; children: ReactNode;
}) {
  const { lang } = await params;
  return <ReadingLayout section="components" lang={lang} tree={sectionTree(componentsSource, lang)}>{children}</ReadingLayout>;
}
