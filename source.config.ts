// Copyright (c) ModelScope Contributors. All rights reserved.

import { defineDocs, defineConfig } from 'fumadocs-mdx/config';

import manifest from './content-sources.json';

// The release manifest constrains compilation, search, navigation and static routes, not just the sidebar.
function collection(dir: string, pages: string[]) {
  // Root meta always included: it orders top-level folders even with no root-level page.
  const folders = [...new Set(['', ...pages.map((page) => page.split('/').slice(0, -1).join('/'))])];
  return defineDocs({
    dir,
    docs: { files: pages.flatMap((page) => [`${page}.mdx`, `${page}.zh.mdx`]) },
    meta: { files: folders.flatMap((folder) => [`${folder ? folder + '/' : ''}meta.json`, `${folder ? folder + '/' : ''}meta.zh.json`]) },
  });
}

export const docsV5Dev = collection(`content/docs/${manifest.release.version}`, [
  ...manifest.release.docs, ...manifest.release.twinkle,
]);
export const blog = collection('content/blog', manifest.release.blog);
export const webui = collection('content/webui', manifest.release.webui);
export const services = collection('content/services', manifest.release.services);
// The twinkle component reference is version-less and generated wholesale by
// scripts/prepare-content.py, so the collection covers the directory, not a page list.
export const components = defineDocs({
  dir: 'content/components',
  docs: { files: ['**/*.mdx'] },
  meta: { files: ['**/meta.json', '**/meta.zh.json'] },
});

export default defineConfig();
