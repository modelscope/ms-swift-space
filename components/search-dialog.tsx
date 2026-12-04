// Copyright (c) ModelScope Contributors. All rights reserved.

'use client';

import { useStaticSearch } from 'fumadocs-core/search/client';
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
  type SharedProps,
} from 'fumadocs-ui/components/dialog/search';
import { useI18n } from 'fumadocs-ui/contexts/i18n';

// Static search: the index is a JSON file emitted at build time; queries run
// in the browser. No runtime API server exists on GitHub Pages.
export function SwiftSearchDialog(props: SharedProps) {
  const { locale } = useI18n();
  const search = useStaticSearch({
    locale,
    from: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/api/search`,
  });

  return (
    <SearchDialog {...search} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
      </SearchDialogContent>
    </SearchDialog>
  );
}
