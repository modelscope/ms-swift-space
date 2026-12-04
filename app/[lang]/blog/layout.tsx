// Copyright (c) ModelScope Contributors. All rights reserved.

import type { ReactNode } from 'react';
import { blogSource, sectionTree } from '@/lib/source';
import { BlogShell } from '@/components/blog-shell';

export default async function BlogLayout({ params, children }: {
  params: Promise<{ lang: string }>; children: ReactNode;
}) {
  const { lang } = await params;
  return <BlogShell lang={lang} tree={sectionTree(blogSource, lang)}>{children}</BlogShell>;
}
