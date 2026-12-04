// Copyright (c) ModelScope Contributors. All rights reserved.

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from 'fumadocs-ui/contexts/i18n';
import { Check, ChevronDown, ExternalLink, Search, Terminal, X } from 'lucide-react';
import catalog from '@/content/catalog.json';
import scaffolds from '@/content/scaffolds.json';
import { CopyButton } from './home/copy';

type Scaffold = {
  id: string; label: string; command: string; variant: string | null;
  task_types: string[]; dataset_tags: string[]; default_dataset: string | null; remote: boolean;
  has_model: boolean; has_dataset: boolean; example: { label: string; href: string | null };
  template: string; template_py: string;
};
type Model = { id: string; type: string; task_type: string; task_types?: string[]; group: 'llm' | 'multimodal' };
type Dataset = { id: string; subset: string; tags: string[] };
type Option = { key: string; label: string; sub: string; task?: string };

const entries = scaffolds as Scaffold[];
const models = catalog.models as Model[];

// The catalog lists a dataset's subsets comma-separated; `--dataset` takes `id` or `id:subset`.
const datasetOptions: (Dataset & { key: string })[] = (catalog.datasets as Dataset[]).flatMap((d) =>
  d.subset === 'default' ? [{ ...d, key: d.id }] : d.subset.split(',').map((s) => ({ ...d, key: `${d.id}:${s.trim()}` })),
);

const DEFAULT_MODEL = 'Qwen/Qwen3.5-4B';
const DEFAULT_SERVER_URL = 'http://127.0.0.1:8000';
// A model whose family task type is causal_lm takes any head the entry lists (via --task_type);
// a family pinned to another task type only fits the entries that list it. A bare encoder backbone
// lists several heads (seq_cls / embedding) and fits an entry listing any of them.
const supports = (model: Model, entry: Scaffold) => (model.task_types ?? [model.task_type]).some((t) => entry.task_types.includes(t));
// mode=remote: the server holds the GPUs, so the local device prefix and the local-engine install
// hints go, and the client flags follow the `swift <cmd>` line.
const remoteize = (template: string, url: string, token: string) => {
  const lines = template.split('\n').filter((l) => !/^(CUDA_VISIBLE_DEVICES=|# )/.test(l));
  const at = lines.findIndex((l) => /^swift \w+ \\$/.test(l));
  lines.splice(at + 1, 0, '    --mode remote \\', `    --server_base_url ${url} \\`);
  if (token) lines.splice(at + 3, 0, `    --server_api_key ${token} \\`);
  return lines.join('\n');
};
// Same switch for the code-style template: the one DistributedConfig line (assignment or dict entry) grows
// the server address and token; the pip / device comments go.
const remoteizePy = (template: string, url: string, token: string) => template
  .split('\n')
  .filter((l) => !/^# (CUDA_VISIBLE_DEVICES|pip install)/.test(l))
  .map((l) => {
    const m = /^(\s*)('distributed_config': |distributed_config = |distributed=)DistributedConfig\(.*\)(,?)$/.exec(l);
    if (!m) return l;
    const [, indent, prefix, comma] = m;
    return [
      `${indent}${prefix}DistributedConfig(`,
      `${indent}    mode='remote',  # twinkle-server holds the model; the driver is one process, no nproc_per_node`,
      `${indent}    server_base_url='${url}',`,
      ...(token ? [`${indent}    server_api_key='${token}',`] : []),
      `${indent})${comma}`,
    ].join('\n');
  })
  .join('\n');

const text = {
  zh: {
    caption: 'swift 命令', runtime: 'bash', cli: '命令行', python: 'Python', model: '模型', dataset: '数据集', command: '命令', variant: '变体', runMode: '运行方式',
    local: '本地', remote: '远端', serverUrl: 'twinkle-server 地址', serverToken: 'token',
    searchModel: '搜索模型 ID 或 model_type', searchDataset: '搜索数据集 ID 或 tag',
    shown: '显示', of: '/', empty: '没有匹配的条目，请调整关键词。', allSubsets: '全部子数据集',
    modelNote: '模型任务类型', greyed: '不支持的命令已置灰', unsupported: '该模型的任务类型不支持此命令',
    datasetTags: '数据集按 tag 过滤', datasetAny: '该命令不限数据集 tag',
    remoteNote: '远端模式由 twinkle-server 持有模型，客户端单进程运行，不使用 torchrun',
    example: '示例', copy: '复制命令', switched: '已切换为该模型可用的命令',
  },
  en: {
    caption: 'swift command', runtime: 'bash', cli: 'CLI', python: 'Python', model: 'Model', dataset: 'Dataset', command: 'Command', variant: 'Variant', runMode: 'Run mode',
    local: 'Local', remote: 'Remote', serverUrl: 'twinkle-server URL', serverToken: 'token',
    searchModel: 'Search model ID or model_type', searchDataset: 'Search dataset ID or tag',
    shown: 'Showing', of: '/', empty: 'No entries match the query.', allSubsets: 'all subsets',
    modelNote: 'Model task type', greyed: 'unsupported commands are greyed out', unsupported: 'The model task type does not support this command',
    datasetTags: 'Datasets filtered by tag', datasetAny: 'No dataset tag restriction',
    remoteNote: 'Remote mode: twinkle-server holds the model; the client is a single process, no torchrun',
    example: 'Example', copy: 'Copy command', switched: 'Switched to a command this model supports',
  },
};

function Picker({ options, value, onChange, placeholder, empty, shown, of, title }: {
  options: Option[]; value: string | null; onChange: (key: string) => void; placeholder: string; empty: string;
  shown: string; of: string; title: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = useMemo(() => {
    const all = options.filter((o) => terms.every((t) => `${o.key} ${o.sub}`.toLowerCase().includes(t)));
    return { all, visible: all.slice(0, 100) };
  }, [options, terms]);
  const current = options.find((o) => o.key === value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    input.current?.focus();
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={root} className="swift-board-picker">
      <button type="button" className="swift-board-select" aria-haspopup="listbox" aria-expanded={open} title={title}
        onClick={() => { setOpen(!open); setQuery(''); }}>
        {current ? <span className="swift-board-value">{current.label}</span> : <span className="swift-board-placeholder">{placeholder}</span>}
        {current?.task && current.task !== 'causal_lm' && <span className="swift-board-task" data-task={current.task}>{current.task}</span>}
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="swift-board-popover">
          <label className="swift-board-search">
            <Search size={14} aria-hidden="true" />
            <input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={placeholder} />
            {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear"><X size={13} /></button>}
          </label>
          <p className="swift-board-count">{shown} {filtered.visible.length} {of} {filtered.all.length}</p>
          <ul role="listbox">
            {filtered.visible.map((o) => (
              <li key={o.key} role="option" aria-selected={o.key === value} onClick={() => { onChange(o.key); setOpen(false); }}>
                <span className="swift-board-option-label">{o.label}</span>
                {o.task && o.task !== 'causal_lm' && <span className="swift-board-task" data-task={o.task}>{o.task}</span>}
                <span className="swift-board-option-sub">{o.sub}</span>
                {o.key === value && <Check size={13} aria-hidden="true" />}
              </li>
            ))}
          </ul>
          {!filtered.all.length && <p className="swift-board-empty">{empty}</p>}
        </div>
      )}
    </div>
  );
}

export function CommandBoard() {
  const { locale } = useI18n();
  const t = text[locale === 'zh' ? 'zh' : 'en'];
  const commands = useMemo(() => [...new Set(entries.map((e) => e.command))], []);
  // The model leads: its task type decides which commands (and variants) stay selectable.
  const [modelId, setModelId] = useState(DEFAULT_MODEL);
  const [datasetKey, setDatasetKey] = useState<string | null>(null);
  const [command, setCommand] = useState(commands[0]);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [mode, setMode] = useState<'local' | 'remote'>('local');
  const [view, setView] = useState<'cli' | 'py'>('cli');
  const [serverUrl, setServerUrl] = useState(DEFAULT_SERVER_URL);
  const [serverToken, setServerToken] = useState('EMPTY');
  const [switched, setSwitched] = useState(false);

  const model = models.find((m) => m.id === modelId) ?? models[0];
  const modelOptions: Option[] = useMemo(() => models.map((m) => ({ key: m.id, label: m.id, sub: m.type, task: m.task_type })), []);
  // Commands that need no model (merge) fit every model; variants list only those the model's task type fits.
  const variants = entries.filter((e) => e.command === command);
  const entry = variants.find((v) => v.id === variantId && (!v.has_model || supports(model, v)))
    ?? variants.find((v) => !v.has_model || supports(model, v)) ?? variants[0];

  // Commands the selected model's task type cannot take stay visible but inert; the note spells that out.
  const someGreyed = commands.some((c) => !entries.filter((e) => e.command === c).some((e) => !e.has_model || supports(model, e)));
  const pickModel = (next: Model) => {
    const stale = entry.has_model && !supports(next, entry);
    setModelId(next.id);
    setSwitched(stale);
    if (stale) {
      const first = entries.find((e) => e.has_model && supports(next, e));
      if (first) { setCommand(first.command); setVariantId(first.id); setDatasetKey(null); }
    }
  };
  const jump = (next: Scaffold) => {
    setCommand(next.command);
    setVariantId(next.id);
    setDatasetKey(null);
    setSwitched(false);
    if (mode === 'remote' && !next.remote) setMode('local');
  };

  const base = entry.default_dataset?.split('#')[0];
  const datasetOptionsFor = useMemo(() => {
    const tagged = entry.dataset_tags.length ? datasetOptions.filter((d) => d.tags.some((tag) => entry.dataset_tags.includes(tag))) : [];
    // Dataset tags are sparse; an entry whose tags match nothing falls back to the full list.
    const list = (tagged.length ? tagged : datasetOptions).map((d) => ({ key: d.key, label: d.key, sub: d.tags.join(', ') }));
    // A default written as `id#N` covers every subset; offer that bare id as its own option.
    return base && !list.some((o) => o.key === base) ? [{ key: base, label: base, sub: t.allSubsets }, ...list] : list;
  }, [entry, base, t.allSubsets]);
  const chosenDataset = datasetOptionsFor.find((d) => d.key === datasetKey)
    ?? datasetOptionsFor.find((d) => d.key === base)
    ?? datasetOptionsFor[0];
  // The table's default dataset keeps its `#N` sample size; a hand-picked one is the bare id[:subset].
  const datasetArg = chosenDataset && entry.default_dataset && chosenDataset.key === base ? entry.default_dataset : chosenDataset?.key;

  const remote = mode === 'remote' && entry.remote;
  const filled = (template: string) => template.replaceAll('<model>', model.id).replaceAll('<dataset>', datasetArg ?? '<dataset>');
  // CLI view and code view of the same entry; remote mode rewrites the device / server part of either.
  const cli = remote ? remoteize(filled(entry.template), serverUrl, serverToken) : filled(entry.template);
  const py = remote ? remoteizePy(filled(entry.template_py), serverUrl, serverToken) : filled(entry.template_py);
  const assembled = view === 'py' ? py : cli;
  // Values filled in by the board are highlighted: every --model / --dataset / server argument (CLI) or
  // the matching keyword value (code).
  const parts = view === 'py'
    ? assembled.split(/(model='[^']*'|dataset=\['[^']*'\]|server_(?:base_url|api_key)='[^']*')/g)
    : assembled.split(/(--(?:teacher_)?model \S+|--dataset '[^']+'|--server_\w+ \S+)/g);

  return (
    <div className="swift-board">
      <div className="swift-board-top">
        <span className="swift-terminal-dots" aria-hidden="true"><i /><i /><i /></span>
        <span className="swift-board-caption"><Terminal size={12} /> {t.caption}</span>
        <span className="swift-board-runtime">{t.runtime}</span>
      </div>
      <div className="swift-board-body">
        <div className="swift-board-row">
          <span className="swift-board-label">{t.model}</span>
          <Picker options={modelOptions} value={model.id} onChange={(key) => pickModel(models.find((m) => m.id === key) ?? model)}
            placeholder={t.searchModel} empty={t.empty} shown={t.shown} of={t.of} title={`${t.modelNote}: ${model.task_type}`} />
        </div>
        {entry.has_dataset && (
          <div className="swift-board-row">
            <span className="swift-board-label">{t.dataset}</span>
            <Picker options={datasetOptionsFor} value={chosenDataset?.key ?? null} onChange={setDatasetKey} placeholder={t.searchDataset}
              empty={t.empty} shown={t.shown} of={t.of} title={t.dataset} />
          </div>
        )}
        <div className="swift-board-row">
          <span className="swift-board-label">{t.command}</span>
          <div className="swift-board-opts" role="tablist">
            {commands.map((c) => {
              // A command the model cannot take stays visible but inert; the first fitting variant opens it.
              const open = entries.filter((e) => e.command === c).find((e) => !e.has_model || supports(model, e));
              return (
                <button key={c} type="button" role="tab" aria-selected={command === c} data-active={command === c} aria-disabled={!open}
                  data-disabled={!open} title={open ? undefined : t.unsupported} onClick={() => open && jump(open)}>
                  <code>{c}</code>
                </button>
              );
            })}
          </div>
        </div>
        {variants.length > 1 && (
          <div className="swift-board-row">
            <span className="swift-board-label">{t.variant}</span>
            <div className="swift-board-opts" role="tablist">
              {variants.map((v) => (
                <button key={v.id} type="button" role="tab" aria-selected={entry.id === v.id} data-active={entry.id === v.id}
                  aria-disabled={v.has_model && !supports(model, v)} data-disabled={v.has_model && !supports(model, v)}
                  title={v.has_model && !supports(model, v) ? t.unsupported : undefined}
                  onClick={() => (!v.has_model || supports(model, v)) && jump(v)}>
                  {v.label}{v.variant && <code>{v.variant}</code>}
                </button>
              ))}
            </div>
          </div>
        )}
        {entry.remote && (
          <div className="swift-board-row">
            <span className="swift-board-label">{t.runMode}</span>
            <div className="swift-board-run">
              <div className="swift-board-opts" role="tablist">
                <button type="button" role="tab" aria-selected={mode === 'local'} data-active={mode === 'local'} onClick={() => setMode('local')}><code>local</code>{t.local}</button>
                <button type="button" role="tab" aria-selected={mode === 'remote'} data-active={mode === 'remote'} onClick={() => setMode('remote')}><code>remote</code>{t.remote}</button>
              </div>
              {mode === 'remote' && (
                <>
                  <input className="swift-board-input swift-board-url" value={serverUrl} onChange={(e) => setServerUrl(e.target.value)} placeholder={DEFAULT_SERVER_URL} aria-label={t.serverUrl} spellCheck={false} />
                  <input className="swift-board-input swift-board-token" value={serverToken} onChange={(e) => setServerToken(e.target.value)} placeholder="EMPTY" aria-label={t.serverToken} spellCheck={false} />
                </>
              )}
            </div>
          </div>
        )}
      </div>
      <div className="swift-board-code">
        <div className="swift-board-codebar">
          <div className="swift-board-opts" role="tablist" aria-label={t.caption}>
            <button type="button" role="tab" aria-selected={view === 'cli'} data-active={view === 'cli'} onClick={() => setView('cli')}><code>bash</code>{t.cli}</button>
            <button type="button" role="tab" aria-selected={view === 'py'} data-active={view === 'py'} onClick={() => setView('py')}><code>python</code>{t.python}</button>
          </div>
          <div className="swift-board-actions">
            {entry.example.href && (
              <a href={entry.example.href} target="_blank" rel="noreferrer">{t.example}: {entry.example.label}<ExternalLink size={12} /></a>
            )}
            <CopyButton text={assembled} label={t.copy} iconOnly />
          </div>
        </div>
        <pre key={entry.id + mode + view} className={view === 'py' ? 'swift-board-scroll' : undefined}><code>{parts.map((p, i) => i % 2 ? <mark key={i}>{p}</mark> : p)}</code></pre>
      </div>
      <div className="swift-board-note">
        {/* The task type only needs spelling out when it rules commands out; the tabs already grey those. */}
        {(switched || someGreyed) && (
          <p>
            {switched && `${t.switched}。`}
            {t.modelNote} <code>{model.task_type}</code>
            {someGreyed && `，${t.greyed}`}
          </p>
        )}
        {entry.has_dataset && (
          <p>{entry.dataset_tags.length
            ? <>{t.datasetTags}：{entry.dataset_tags.map((tag) => <code key={tag}>{tag}</code>)}</>
            : t.datasetAny}</p>
        )}
        {remote && <p>{t.remoteNote}</p>}
      </div>
    </div>
  );
}
