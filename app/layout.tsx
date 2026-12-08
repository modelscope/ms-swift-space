// Copyright (c) ModelScope Contributors. All rights reserved.

import type { ReactNode } from 'react';
// Self-hosted Inter Variable: the stylesheet uses non-standard weights (550-800) that only a variable font resolves.
import '@fontsource-variable/inter';
import './global.css';

// The <html>/<body> tags live in app/[lang]/layout.tsx so each page carries
// the correct lang attribute. This root layout only loads global styles.
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
