import { defineDocs, defineConfig } from 'fumadocs-mdx/config';

import manifest from './content-sources.json';

// 同一发布清单限制编译、搜索、导航和静态路由，不只隐藏 sidebar。
function collection(dir: string, pages: string[]) {
  // The root meta is always included: it orders the top-level folders even when
  // no root-level page is released.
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
// scripts/prepare-content.py (category folders, pages and meta), so the collection is
// defined by the directory instead of a page list in the release manifest.
export const components = defineDocs({
  dir: 'content/components',
  docs: { files: ['**/*.mdx'] },
  meta: { files: ['**/meta.json', '**/meta.zh.json'] },
});

export default defineConfig();
