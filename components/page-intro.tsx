// Copyright (c) ModelScope Contributors. All rights reserved.

import type { ReactNode } from 'react';

export function PageIntro({ title, description, children }: {
  title: string; description?: string; children?: ReactNode;
}) {
  return (
    <section className="swift-page-intro">
      <div className="swift-soft-beams" aria-hidden="true"><i /><i /><i /></div>
      <div className="swift-page-intro-inner">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        {children}
      </div>
    </section>
  );
}
