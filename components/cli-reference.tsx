// Copyright (c) ModelScope Contributors. All rights reserved.

'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useI18n } from 'fumadocs-ui/contexts/i18n';
import { Flame, Search, X } from 'lucide-react';
import params from '@/content/cli-params.json';

type Token = { t: 'text' | 'code' | 'b'; v: string } | { t: 'link'; v: string; href: string };
type Item = { name: string; important: boolean; v5: boolean; default: Token[] | null; tokens: Token[]; notes: Token[][] };
type Group = { id: string; title: string; subtitle: string | null; items: Item[] };
type ParamSet = { zh?: Group[]; en?: Group[] };

const MAX_RESULTS = 200;
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const copy = {
  zh: {
    placeholder: '搜索参数名或描述，例如 learning_rate、显存、Megatron', results: '个参数匹配',
    default: '默认', important: '重要参数', clear: '清空', empty: '没有匹配的参数。',
  },
  en: {
    placeholder: 'Search parameter names or descriptions', results: 'parameters match',
    default: 'Default', important: 'Important', clear: 'Clear', empty: 'No parameter matches the query.',
  },
};

const FilterContext = createContext<[string, (q: string) => void]>(['', () => {}]);

function Inline({ tokens }: { tokens: Token[] }) {
  return tokens.map((tok, i) => {
    switch (tok.t) {
      case 'code':
        return <code key={i}>{tok.v}</code>;
      case 'b':
        return <strong key={i}>{tok.v}</strong>;
      case 'link':
        return <a key={i} href={tok.href.startsWith('/') ? base + tok.href : tok.href}>{tok.v}</a>;
      default:
        return <span key={i}>{tok.v}</span>;
    }
  });
}

/** Wraps every parameter group of a page and owns the shared filter query. */
export function CliReference({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState('');
  return <FilterContext.Provider value={[query, setQuery]}>{children}</FilterContext.Provider>;
}

export function CliSearch() {
  const { locale } = useI18n();
  const t = copy[locale === 'zh' ? 'zh' : 'en'];
  const [query, setQuery] = useContext(FilterContext);
  const groups = useMemo(() => (params as ParamSet)[locale === 'zh' ? 'zh' : 'en'] ?? [], [locale]);
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = useMemo(() => {
    if (!terms.length) return [];
    const plain = (tokens: Token[]) => tokens.map((tok) => tok.v).join('');
    return groups.flatMap((g) => g.items.filter((item) => {
      const h = [item.name, plain(item.tokens), ...item.notes.map(plain)].join(' ').toLowerCase();
      return terms.every((term) => h.includes(term));
    }).map((item) => ({ group: g, item })));
  }, [groups, terms]);
  return (
    <div className="swift-cli-search" data-active={terms.length > 0}>
      <label className="swift-cli-search-box">
        <Search size={15} aria-hidden="true" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.placeholder} aria-label={t.placeholder} />
        {query && (
          <button type="button" className="swift-catalog-clear" onClick={() => setQuery('')} aria-label={t.clear}>
            <X size={14} />
          </button>
        )}
      </label>
      {terms.length > 0 && (
        <div className="swift-cli-results">
          <p><b>{matches.length}</b> {t.results}</p>
          {matches.length === 0 && <p className="swift-cli-results-empty">{t.empty}</p>}
          <ul>
            {matches.slice(0, MAX_RESULTS).map(({ group, item }) => (
              <li key={`${group.id}/${item.name}`}>
                <span className="swift-cli-results-group">{group.subtitle ? `${group.subtitle} / ` : ''}{group.title}</span>
                <code>{item.name}</code>
                <span className="swift-cli-results-desc">
                  <Inline tokens={item.tokens} />
                  {item.default && <span className="swift-cli-default">{t.default} <Inline tokens={item.default} /></span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** One parameter group; hidden while a search query shows the merged result list instead. */
export function CliParams({ group }: { group: string }) {
  const { locale } = useI18n();
  const t = copy[locale === 'zh' ? 'zh' : 'en'];
  const [query] = useContext(FilterContext);
  const g = useMemo(() => {
    const set = params as ParamSet;
    return (set[locale === 'zh' ? 'zh' : 'en'] ?? set.zh ?? []).find((x) => x.id === group);
  }, [group, locale]);
  if (!g || query) return null;
  return (
    <dl className="swift-cli-params">
      {g.items.map((item) => (
        <div key={item.name} id={`param-${item.name}`} className="swift-cli-item">
          <dt>
            <code>{item.name}</code>
            {item.important && <Flame size={13} className="swift-cli-flame" aria-label={t.important} />}
            {item.v5 && <span className="swift-cli-badge">v5</span>}
          </dt>
          <dd>
            {item.tokens.length > 0 && <p><Inline tokens={item.tokens} /></p>}
            {item.default && <p className="swift-cli-default">{t.default} <Inline tokens={item.default} /></p>}
            {item.notes.map((n, i) => <p key={i} className="swift-cli-note"><Inline tokens={n} /></p>)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
