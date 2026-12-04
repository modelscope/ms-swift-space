// Copyright (c) ModelScope Contributors. All rights reserved.

import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { Brand } from '@/components/brand';
import { GithubIcon } from '@/components/github-icon';
import { i18n } from './i18n';
import { site } from './site';
import { LATEST_VERSION } from './versions';

export function baseOptions(locale: string): BaseLayoutProps {
  const zh = locale === 'zh';
  return {
    nav: {
      title: <Brand height={26} />,
      url: `/${locale}/`,
    },
    links: [
      // Order: the two most consulted pages first, then the section entries.
      { text: zh ? '模型与数据集' : 'Models & Datasets', url: `/${locale}/docs/${LATEST_VERSION}/get-started/models-and-datasets/`, active: 'nested-url' },
      { text: zh ? '命令行参数' : 'CLI Parameters', url: `/${locale}/docs/${LATEST_VERSION}/interfaces/cli/`, active: 'nested-url' },
      { text: zh ? '文档' : 'Docs', url: `/${locale}/docs/${LATEST_VERSION}/${site.sections.docs.entry}/`, active: 'nested-url' },
      { text: 'TrainBench', url: `/${locale}/webui/${site.sections.webui.entry}/`, active: 'nested-url' },
      { text: zh ? '服务化' : 'Services', url: `/${locale}/services/${site.sections.services.entry}/`, active: 'nested-url' },
      { text: zh ? '组件' : 'Components', url: `/${locale}/components/${site.sections.components.entry}/`, active: 'nested-url' },
      // Blog section is not linked yet; the /blog route and content are kept for later.
      {
        type: 'icon',
        url: site.repos.swift,
        text: 'SWIFT GitHub',
        label: 'SWIFT GitHub',
        icon: <GithubIcon className="size-4" />,
        external: true,
      },
      {
        type: 'icon',
        url: site.repos.twinkle,
        text: 'Twinkle GitHub',
        label: 'Twinkle GitHub',
        icon: <GithubIcon className="size-4" />,
        external: true,
      },
    ],
    themeSwitch: { mode: 'light-dark' },
  };
}

export const uiTranslations = {
  en: { displayName: 'English' },
  zh: { displayName: '中文' },
};

export { i18n };
