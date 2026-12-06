// Copyright (c) ModelScope Contributors. All rights reserved.

import { loader } from 'fumadocs-core/source';
import * as collections from 'fumadocs-mdx:collections/server';
import { versionMeta } from './versions';
import { i18n } from './i18n';

type DocsCollection = typeof collections.docsV0;
const docsCollection = (slot: number): DocsCollection =>
  (collections as unknown as Record<string, DocsCollection>)[`docsV${slot}`];

// Docs are versioned: `latest`, then each release tag. Every version has its own content
// directory and loader; the version id is the first URL segment after /docs/.
export const docVersions = versionMeta.map((v, slot) => ({
  ...v,
  source: loader({ baseUrl: `/docs/${v.id}`, i18n, source: docsCollection(slot).toFumadocsSource() }),
}));

export type DocVersion = (typeof docVersions)[number];

export function versionById(id: string | undefined): DocVersion | undefined {
  return docVersions.find((v) => v.id === id);
}

export const blogSource = loader({
  baseUrl: '/blog',
  i18n,
  source: collections.blog.toFumadocsSource(),
});

export const webuiSource = loader({
  baseUrl: '/webui',
  i18n,
  source: collections.webui.toFumadocsSource(),
});

export const servicesSource = loader({
  baseUrl: '/services',
  i18n,
  source: collections.services.toFumadocsSource(),
});

// Version-less: every docs version links to the same component reference.
export const componentsSource = loader({
  baseUrl: '/components',
  i18n,
  source: collections.components.toFumadocsSource(),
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
