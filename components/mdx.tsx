import type { AnchorHTMLAttributes, ComponentType } from 'react';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';
import { Tab, Tabs, TabsList, TabsTrigger } from 'fumadocs-ui/components/tabs';
import { Callout } from 'fumadocs-ui/components/callout';
import { Step, Steps } from 'fumadocs-ui/components/steps';
import { Card, Cards } from 'fumadocs-ui/components/card';
import { PerfReport, type PerfData } from './perf-report';
import { DatasetCatalog, ModelCatalog } from './catalog';
import { CliParams, CliReference, CliSearch } from './cli-reference';
import { DeviationChart, RewardTrajectory, SpeedChart } from './perf-charts';
import { CommandBoard } from './scaffolds';
import perf from '@/content/perf.json';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

function ArchitectureDiagram({ src, alt }: { src: string; alt: string }) {
  return <img src={`${BASE_PATH}${src}`} alt={alt} className="w-full" />;
}

function PerformanceSnapshot({ lang }: { lang: 'en' | 'zh' }) {
  return <PerfReport data={perf as PerfData} zh={lang === 'zh'} />;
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
    Tab,
    Tabs,
    TabsList,
    TabsTrigger,
    Callout,
    Step,
    Steps,
    Card,
    Cards,
    PerformanceSnapshot,
    ArchitectureDiagram,
    ModelCatalog,
    DatasetCatalog,
    CommandBoard,
    CliReference,
    CliSearch,
    CliParams,
    SpeedChart,
    DeviationChart,
    RewardTrajectory,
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
