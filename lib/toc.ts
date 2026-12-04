// Copyright (c) ModelScope Contributors. All rights reserved.

import { Children, isValidElement, type ReactNode } from 'react';

// Heading emoji are a body-only flourish: strip them from the right-hand table
// of contents so the anchor list stays plain.
const LEADING_EMOJI = /^[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D]+\s*/u;

type TocNode = { title: ReactNode; url: string; depth: number; children?: TocNode[] };

function plainTitle(title: ReactNode): ReactNode {
  if (typeof title === 'string') return title.replace(LEADING_EMOJI, '');
  if (isValidElement<{ children?: ReactNode }>(title)) {
    return { ...title, props: { ...title.props, children: plainTitle(title.props.children) } };
  }
  if (Array.isArray(title)) return Children.toArray(title).map(plainTitle);
  return title;
}

export function plainToc<T extends TocNode>(nodes: T[]): T[] {
  return nodes.map((node) => ({
    ...node,
    title: plainTitle(node.title),
    ...(node.children ? { children: plainToc(node.children) as T[] } : {}),
  }));
}
