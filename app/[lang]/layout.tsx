// Copyright (c) ModelScope Contributors. All rights reserved.

import type { ReactNode } from 'react';
import { Favicon } from '@/components/brand';
import { i18n } from '@/lib/i18n';
import { Provider } from '@/components/provider';

export function generateStaticParams() {
  return i18n.languages.map((lang) => ({ lang }));
}

export default async function LangLayout({
  params,
  children,
}: {
  params: Promise<{ lang: string }>;
  children: ReactNode;
}) {
  const { lang } = await params;
  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <Favicon />
        <meta name="theme-color" content="#f8f9fb" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#101317" media="(prefers-color-scheme: dark)" />
      </head>
      <body className="flex min-h-screen flex-col">
        <Provider locale={lang}>{children}</Provider>
      </body>
    </html>
  );
}
