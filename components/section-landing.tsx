// Copyright (c) ModelScope Contributors. All rights reserved.

import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ArrowRight, BookOpen, Boxes, Sparkles, Terminal } from 'lucide-react';
import { PageIntro } from './page-intro';
import { Reveal } from './home/reveal';
import { LATEST_VERSION } from '@/lib/versions';
import { site } from '@/lib/site';

export type LandingEntry = { title: string; description?: string; url: string; slug: string };

const artIcons = [BookOpen, Boxes, Terminal, Sparkles];

function EntryArt({ index, slug }: { index: number; slug: string }) {
  const Icon = artIcons[index % artIcons.length];
  return (
    <div className="swift-entry-art swift-entry-art-blog" aria-hidden="true">
      <div className="swift-entry-art-grid" />
      <svg className="swift-entry-paths" viewBox="0 0 440 150" fill="none">
        <path d="M0 90H95Q115 90 130 75L150 55Q165 40 185 40H260Q280 40 295 55L315 75Q330 90 350 90H440" />
        <path d="M0 120H80Q100 120 120 100L165 55Q180 40 200 40" />
        <path d="M235 110H290Q310 110 330 130H440" />
        <circle cx="96" cy="90" r="3" /><circle cx="350" cy="90" r="3" /><circle cx="292" cy="110" r="3" />
      </svg>
      <span className="swift-entry-art-node"><Icon size={29} /></span>
      <span className="swift-entry-art-label">{slug.replaceAll('-', ' ').toUpperCase()}</span>
      <span className="swift-entry-art-mark">MS-SWIFT / TWINKLE</span>
    </div>
  );
}

export function BlogLanding({ lang, entries }: { lang: string; entries: LandingEntry[] }) {
  const zh = lang === 'zh';
  return (
    <div id="nd-page" className="swift-section-landing swift-section-blog">
      <PageIntro eyebrow="MS-SWIFT / BLOG" icon={<BookOpen size={15} />}
        title={zh ? '技术博客' : 'Blogs'}
        description={zh ? '训练方法、实践经验与背后的架构思考。' : 'Ideas, recipes and the architecture behind training.'} />
      <div className="swift-container swift-section-content">
        <div className="swift-section-subheading">
          <span>{zh ? '探索内容' : 'EXPLORE THE COLLECTION'}</span>
          <span>{zh ? `${entries.length} 篇文章` : `${entries.length} articles`}</span>
        </div>
        <div className="swift-entry-grid">
          {entries.map((entry, i) => (
            <Reveal key={entry.url} className={`swift-entry-card ${i === 0 ? 'swift-entry-featured' : ''}`} delay={i * 45}
              style={{ '--entry-hue': ['#7b69d3', '#6389c6', '#4c9aa1', '#9973b6'][i % 4] } as CSSProperties}>
              <Link href={entry.url} className="swift-entry-card-link">
                <EntryArt index={i} slug={entry.slug} />
                <div className="swift-entry-copy">
                  <span className="swift-entry-kicker">ENGINEERING NOTE</span>
                  <h2>{entry.title}</h2>
                  <p>{entry.description ?? (zh ? '查看完整的方案说明与实践示例。' : 'Read the full write-up and examples.')}</p>
                  <span className="swift-entry-cta">{zh ? '阅读文章' : 'Read the article'}<ArrowRight size={16} /></span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
        <div className="swift-section-bottom">
          <span>MS-SWIFT × TWINKLE</span>
          <Link href={`/${lang}/docs/${LATEST_VERSION}/${site.sections.docs.entry}/`}>{zh ? '查看完整文档' : 'Explore documentation'}<ArrowRight size={14} /></Link>
        </div>
      </div>
    </div>
  );
}
