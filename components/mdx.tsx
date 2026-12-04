// Copyright (c) ModelScope Contributors. All rights reserved.

import type { AnchorHTMLAttributes, ComponentType, VideoHTMLAttributes } from 'react';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';
import { Tab, Tabs, TabsList, TabsTrigger } from 'fumadocs-ui/components/tabs';
import { Callout } from 'fumadocs-ui/components/callout';
import { Step, Steps } from 'fumadocs-ui/components/steps';
import { Card, Cards } from 'fumadocs-ui/components/card';
import { DatasetCatalog, ModelCatalog } from './catalog';
import { CliParams, CliReference, CliSearch } from './cli-reference';
import { CommandBoard } from './scaffolds';
import { asset, basePath as BASE_PATH } from '@/lib/site';

function ArchitectureDiagram({ src, alt }: { src: string; alt: string }) {
  return <img src={`${BASE_PATH}${src}`} alt={alt} className="w-full" />;
}

function DocumentationVideo({ src, poster, ...props }: VideoHTMLAttributes<HTMLVideoElement>) {
  const resolve = (path?: string) => path?.startsWith('/') && !path.startsWith('//') ? asset(path) : path;
  return <video {...props} src={typeof src === 'string' ? resolve(src) : src} poster={resolve(poster)} />;
}

// Pages link to other site sections with root-absolute paths (/zh/docs/...);
// GitHub Pages serves the site under a base path, so prefix those here.
function withBasePath(Link: ComponentType<AnchorHTMLAttributes<HTMLAnchorElement>>) {
  return function SiteLink({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
    const prefixed = typeof href === 'string' && href.startsWith('/') ? `${BASE_PATH}${href}` : href;
    return <Link href={prefixed} {...props} />;
  };
}

export function getMDXComponents(components?: MDXComponents): MDXComponents {
  const merged: MDXComponents = {
    ...defaultMdxComponents,
    DocumentationVideo,
    Tab,
    Tabs,
    TabsList,
    TabsTrigger,
    Callout,
    Step,
    Steps,
    Card,
    Cards,
    ArchitectureDiagram,
    ModelCatalog,
    DatasetCatalog,
    CommandBoard,
    CliReference,
    CliSearch,
    CliParams,
    ...components,
  };
  const Link = merged.a as ComponentType<AnchorHTMLAttributes<HTMLAnchorElement>> | undefined;
  if (Link) merged.a = withBasePath(Link);
  return merged;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
