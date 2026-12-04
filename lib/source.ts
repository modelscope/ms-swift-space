// Copyright (c) ModelScope Contributors. All rights reserved.

import { loader } from 'fumadocs-core/source';
import { docsV5Dev, blog, webui, services, components } from 'fumadocs-mdx:collections/server';
import { i18n } from './i18n';

// Docs are versioned. Each version has its own content baseline and loader;
// the version id is the first URL segment after /docs/.
export const docVersions = [
  {
    id: '5.0.0.dev',
    label: '5.0.0.dev',
    note: { en: 'Development version', zh: '开发版本' },
    source: loader({
      baseUrl: '/docs/5.0.0.dev',
      i18n,
      source: docsV5Dev.toFumadocsSource(),
    }),
  },
] as const;

export type DocVersion = (typeof docVersions)[number];
export const LATEST_VERSION = docVersions[0].id;

export function versionById(id: string | undefined): DocVersion | undefined {
  return docVersions.find((v) => v.id === id);
}

export const blogSource = loader({
  baseUrl: '/blog',
  i18n,
  source: blog.toFumadocsSource(),
});

export const webuiSource = loader({
  baseUrl: '/webui',
  i18n,
  source: webui.toFumadocsSource(),
});

export const servicesSource = loader({
  baseUrl: '/services',
  i18n,
  source: services.toFumadocsSource(),
});

// Version-less: every docs version links to the same component reference.
export const componentsSource = loader({
  baseUrl: '/components',
  i18n,
  source: components.toFumadocsSource(),
});

/** All searchable sources (docs of every version + other sections). */
// The blog section is closed for now: its pages stay out of the search index until it reopens.
export const allSources = [...docVersions.map((v) => v.source), webuiSource, servicesSource, componentsSource];

// Pages are authored in zh first; en translations follow at release time. Until
// then an en reader gets the zh page (and the zh page tree) instead of a 404.
export function sectionPage(source: typeof blogSource, slug: string[] | undefined, lang: string) {
  return source.getPage(slug, lang) ?? source.getPage(slug, 'zh');
}

export function sectionTree(source: typeof blogSource, lang: string) {
  const tree = source.getPageTree(lang);
  return tree.children.length ? tree : source.getPageTree('zh');
}
