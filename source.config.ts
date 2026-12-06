// Copyright (c) ModelScope Contributors. All rights reserved.

import { defineDocs, defineConfig } from 'fumadocs-mdx/config';

import manifest from './content-sources.json';
import versions from './content/versions.json';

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

// One collection per docs version. prepare-content.py writes the pages of version
// content/versions.json[i] to content/docs/<id>/; fumadocs-mdx takes named exports only, so
// the slots are fixed and the unused ones stay empty.
function docs(id: string | undefined) {
  return defineDocs({
    dir: `content/docs/${id ?? 'none'}`,
    docs: { files: id ? ['**/*.mdx'] : [] },
    meta: { files: id ? ['**/meta.json', '**/meta.zh.json'] : [] },
  });
}
export const docsV0 = docs(versions[0]?.id);
export const docsV1 = docs(versions[1]?.id);
export const docsV2 = docs(versions[2]?.id);
export const docsV3 = docs(versions[3]?.id);
export const docsV4 = docs(versions[4]?.id);
export const docsV5 = docs(versions[5]?.id);
export const docsV6 = docs(versions[6]?.id);
export const docsV7 = docs(versions[7]?.id);
export const docsV8 = docs(versions[8]?.id);
export const docsV9 = docs(versions[9]?.id);
export const docsV10 = docs(versions[10]?.id);
export const docsV11 = docs(versions[11]?.id);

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
