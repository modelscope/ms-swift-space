// Copyright (c) ModelScope Contributors. All rights reserved.

import type { VideoHTMLAttributes } from 'react';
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
  /* No base-path handling for links here: pages pass createRelativeLink's component, which renders
     fumadocs' Link (next/link) and next/link applies basePath itself. Prefixing root-absolute
     links (/zh/...) on top of it produced /ms-swift-space/ms-swift-space/zh/... in every page
     built with SITE_BASE_PATH set. */
  return merged;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
