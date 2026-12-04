// Copyright (c) ModelScope Contributors. All rights reserved.

'use client';

import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useI18n } from 'fumadocs-ui/contexts/i18n';
import { ExternalLink, Search, X } from 'lucide-react';
import catalog from '@/content/catalog.json';

type Model = {
  id: string; ms: string | null; type: string; template: string; task_type: string; requires: string[];
  megatron: boolean; tags: string[]; hf: string | null; group: 'llm' | 'multimodal';
};
type Dataset = { id: string; ms: string | null; subset: string; size: string; tokens: string; tags: string[]; hf: string | null };
type Entry = Model | Dataset;

// Hub for model / dataset links: ModelScope by default, switchable to Hugging Face
// and remembered across pages.
type Hub = 'ms' | 'hf';
const HUB_KEY = 'swift-hub';
const hubListeners = new Set<() => void>();
const readHub = (): Hub => (typeof window !== 'undefined' && localStorage.getItem(HUB_KEY) === 'hf' ? 'hf' : 'ms');
const subscribeHub = (listener: () => void) => { hubListeners.add(listener); return () => { hubListeners.delete(listener); }; };
function setHub(hub: Hub) {
  localStorage.setItem(HUB_KEY, hub);
  hubListeners.forEach((l) => l());
}
function HubToggle() {
  const hub = useSyncExternalStore(subscribeHub, readHub, () => 'ms' as Hub);
  return (
    <div className="swift-catalog-hub" role="radiogroup" aria-label="Hub">
      {([['ms', 'ModelScope'], ['hf', 'Hugging Face']] as const).map(([key, label]) => (
        <button key={key} type="button" role="radio" aria-checked={hub === key} data-active={hub === key} onClick={() => setHub(key)}>{label}</button>
      ))}
    </div>
  );
}
// The entry title links to the selected hub; the icon links to the other one.
function CatalogHead({ hub, ms, hf, id }: { hub: Hub; ms: string | null; hf: string | null; id: string }) {
  const primary = hub === 'hf' ? hf ?? ms : ms ?? hf;
  const secondary = hub === 'hf' ? ms : hf;
  const label = hub === 'hf' ? 'ModelScope' : 'Hugging Face';
  return (
    <div className="swift-catalog-head">
      {primary ? <a href={primary} target="_blank" rel="noreferrer">{id}</a> : <span>{id}</span>}
      <span className="swift-catalog-links">
        {secondary && <a href={secondary} target="_blank" rel="noreferrer" aria-label={label} title={label}><ExternalLink size={13} /></a>}
      </span>
    </div>
  );
}

const PAGE_SIZE = 60;
const MAX_TAG_CHIPS = 16;

const copy = {
  zh: {
    searchModel: '搜索模型 ID，model_type，模板，任务类型或 tag', searchDataset: '搜索数据集 ID，子数据集或 tag',
    all: '全部', llm: '大语言模型', multimodal: '多模态大模型', megatronOnly: '仅 Megatron', series: '个模型系列', taskType: '任务类型',
    megatronSupported: '个支持 Megatron', shown: '显示', of: '/', models: '个模型', datasets: '个数据集',
    more: '显示更多', empty: '没有匹配的条目，请调整关键词或过滤条件。', size: '条'
  },
  en: {
    searchModel: 'Search model ID, model_type, template, task type or tag', searchDataset: 'Search dataset ID, subset or tag',
    all: 'All', llm: 'Large language models', multimodal: 'Multimodal models', megatronOnly: 'Megatron only', series: 'model series', taskType: 'Task type',
    megatronSupported: 'support Megatron', shown: 'Showing', of: 'of', models: 'models', datasets: 'datasets',
    more: 'Show more', empty: 'No entries match the query or filters.', size: 'rows'
  },
};
const text = copy as Record<string, Record<string, string>>;

function useCatalog<T extends Entry>(entries: T[], haystack: (e: T) => string) {
  const [query, setQuery] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = useMemo(() => entries.filter((e) => {
    const h = haystack(e);
    return tags.every((t) => e.tags.includes(t)) && terms.every((t) => h.includes(t));
  }), [entries, haystack, tags, terms]);
  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    entries.forEach((e) => e.tags.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1)));
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, MAX_TAG_CHIPS);
  }, [entries]);
  return { query, setQuery, tags, setTags, limit, setLimit, filtered, tagCounts };
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="swift-catalog-chip" data-active={active} onClick={onClick}>{children}</button>
  );
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="swift-catalog-search">
      <Search size={15} aria-hidden="true" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {value && (
        <button type="button" className="swift-catalog-clear" onClick={() => onChange('')} aria-label="Clear">
          <X size={14} />
        </button>
      )}
    </label>
  );
}

function Tags({ counts, selected, onToggle }: { counts: [string, number][]; selected: string[]; onToggle: (t: string) => void }) {
  if (!counts.length) return null;
  return (
    <div className="swift-catalog-tags">
      {counts.map(([tag, n]) => (
        <Chip key={tag} active={selected.includes(tag)} onClick={() => onToggle(tag)}>
          {tag}<span>{n}</span>
        </Chip>
      ))}
    </div>
  );
}

function More({ shown, total, label, onMore }: { shown: number; total: number; label: string; onMore: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  if (shown >= total) return null;
  // The button moves below the new rows; scroll so the first new card takes its place.
  const expand = () => {
    const top = ref.current?.getBoundingClientRect().top ?? 0;
    onMore();
    requestAnimationFrame(() => {
      const card = ref.current?.parentElement?.querySelector('.swift-catalog-grid')?.children[shown];
      if (card) window.scrollBy({ top: card.getBoundingClientRect().top - top });
    });
  };
  return (
    <button ref={ref} type="button" className="swift-catalog-more" onClick={expand}>
      {label}（{total - shown}）
    </button>
  );
}

export function ModelCatalog() {
  const { locale } = useI18n();
  const t = text[locale === 'zh' ? 'zh' : 'en'];
  const models = catalog.models as Model[];
  const [group, setGroup] = useState<'all' | 'llm' | 'multimodal'>('all');
  const [megatronOnly, setMegatronOnly] = useState(false);
  // Task type filters by the model family's pinned head (the docs table's Task Type column).
  const [task, setTask] = useState<string | null>(null);
  const taskCounts = useMemo(() => {
    const order: string[] = [];
    models.forEach((m) => { if (!order.includes(m.task_type)) order.push(m.task_type); });
    return order.map((tt) => [tt, models.filter((m) => m.task_type === tt).length] as [string, number]);
  }, [models]);
  const scoped = useMemo(() => models.filter((m) => (group === 'all' || m.group === group) && (!megatronOnly || m.megatron) && (!task || m.task_type === task)), [models, group, megatronOnly, task]);
  const { query, setQuery, tags, setTags, limit, setLimit, filtered, tagCounts } = useCatalog(
    scoped, (m) => [m.id, m.type, m.template, m.task_type, ...m.tags, ...m.requires].join(' ').toLowerCase(),
  );
  const series = useMemo(() => new Set(scoped.map((m) => m.type)).size, [scoped]);
  const megatron = scoped.filter((m) => m.megatron).length;
  const reset = () => { setLimit(PAGE_SIZE); };
  const visible = filtered.slice(0, limit);
  const hub = useSyncExternalStore(subscribeHub, readHub, () => 'ms' as Hub);

  return (
    <div className="swift-catalog">
      <div className="swift-catalog-bar">
        <SearchBox value={query} onChange={(v) => { setQuery(v); reset(); }} placeholder={t.searchModel} />
        <HubToggle />
        <div className="swift-catalog-seg" role="tablist">
          {([['all', t.all, models.length], ['llm', t.llm, models.filter((m) => m.group === 'llm').length], ['multimodal', t.multimodal, models.filter((m) => m.group === 'multimodal').length]] as const).map(([key, label, n]) => (
            <button key={key} type="button" role="tab" aria-selected={group === key} data-active={group === key}
              onClick={() => { setGroup(key); reset(); }}>{label}<span>{n}</span></button>
          ))}
        </div>
        <label className="swift-catalog-switch">
          <input type="checkbox" checked={megatronOnly} onChange={(e) => { setMegatronOnly(e.target.checked); reset(); }} />
          {t.megatronOnly}
        </label>
      </div>
      <div className="swift-catalog-tags">
        <span className="swift-catalog-tags-label">{t.taskType}</span>
        {taskCounts.map(([tt, n]) => (
          <Chip key={tt} active={task === tt} onClick={() => { setTask(task === tt ? null : tt); reset(); }}>{tt}<span>{n}</span></Chip>
        ))}
      </div>
      <Tags counts={tagCounts} selected={tags} onToggle={(tag) => { setTags((s) => s.includes(tag) ? s.filter((x) => x !== tag) : [...s, tag]); reset(); }} />
      <div className="swift-catalog-summary">
        {t.shown} <b>{filtered.length}</b> {t.of} {scoped.length} {t.models}
        <span>{series} {t.series}</span><span>{megatron} {t.megatronSupported}</span>
      </div>
      {visible.length ? (
        <div className="swift-catalog-grid">
          {visible.map((m) => (
            <article key={m.id} className="swift-catalog-card">
              <CatalogHead hub={hub} ms={m.ms} hf={m.hf} id={m.id} />
              <div className="swift-catalog-chips">
                <span className="swift-catalog-type">{m.type}</span>
                <span className="swift-catalog-template">{m.template}</span>
                <span className="swift-catalog-task" data-task={m.task_type}>{m.task_type}</span>
                {m.megatron && <span className="swift-catalog-ok">Megatron</span>}
              </div>
              {m.requires.length > 0 && <div className="swift-catalog-requires">{m.requires.join(', ')}</div>}
              {m.tags.length > 0 && (
                <div className="swift-catalog-tagrow">
                  {m.tags.map((tag) => (
                    <button key={tag} type="button" className="swift-catalog-tag" onClick={() => { setTags([tag]); reset(); }}>{tag}</button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="swift-catalog-empty">{t.empty}</p>
      )}
      <More shown={visible.length} total={filtered.length} label={t.more} onMore={() => setLimit((n) => n + PAGE_SIZE)} />
    </div>
  );
}

export function DatasetCatalog() {
  const { locale } = useI18n();
  const t = text[locale === 'zh' ? 'zh' : 'en'];
  const datasets = catalog.datasets as Dataset[];
  const { query, setQuery, tags, setTags, limit, setLimit, filtered, tagCounts } = useCatalog(
    datasets, (d) => [d.id, d.subset, ...d.tags].join(' ').toLowerCase(),
  );
  const reset = () => setLimit(PAGE_SIZE);
  const visible = filtered.slice(0, limit);
  const hub = useSyncExternalStore(subscribeHub, readHub, () => 'ms' as Hub);

  return (
    <div className="swift-catalog">
      <div className="swift-catalog-bar">
        <SearchBox value={query} onChange={(v) => { setQuery(v); reset(); }} placeholder={t.searchDataset} />
        <HubToggle />
      </div>
      <Tags counts={tagCounts} selected={tags} onToggle={(tag) => { setTags((s) => s.includes(tag) ? s.filter((x) => x !== tag) : [...s, tag]); reset(); }} />
      <div className="swift-catalog-summary">
        {t.shown} <b>{filtered.length}</b> {t.of} {datasets.length} {t.datasets}
      </div>
      {visible.length ? (
        <div className="swift-catalog-grid">
          {visible.map((d) => (
            <article key={`${d.id}/${d.subset}`} className="swift-catalog-card">
              <CatalogHead hub={hub} ms={d.ms} hf={d.hf} id={d.id} />
              <div className="swift-catalog-chips">
                <span className="swift-catalog-type">{d.subset}</span>
                <span className="swift-catalog-template">{d.size} {t.size}</span>
                {d.tokens !== '-' && <span className="swift-catalog-tokens">{d.tokens}</span>}
              </div>
              {d.tags.length > 0 && (
                <div className="swift-catalog-tagrow">
                  {d.tags.map((tag) => (
                    <button key={tag} type="button" className="swift-catalog-tag" onClick={() => { setTags([tag]); reset(); }}>{tag}</button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="swift-catalog-empty">{t.empty}</p>
      )}
      <More shown={visible.length} total={filtered.length} label={t.more} onMore={() => setLimit((n) => n + PAGE_SIZE)} />
    </div>
  );
}
