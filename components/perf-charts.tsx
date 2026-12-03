'use client';

import type { ReactNode } from 'react';
import { useI18n } from 'fumadocs-ui/contexts/i18n';
import data from '@/content/perf-page.json';

type SpeedRow = { task: string; v4: number | null; ray: number | null; remote: number | null };
type DeviationRow = { model: string; pair: string; median: number; max: number; endpoint: number };
type RewardPoint = { label: string; value: number };
type GrpoRow = { mode: string; seconds: number; std: number | null; tokens: number | null; length: number | null; accuracy: number | null };
type PerfData = {
  speed: SpeedRow[]; deviation: DeviationRow[]; reward: RewardPoint[] | null;
  grpo: GrpoRow[] | null; async: { sync: number; async: number } | null;
};

const all = data as Record<string, PerfData>;
const EMPTY: PerfData = { speed: [], deviation: [], reward: null, grpo: null, async: null };

/** Chart data is authored per language; fall back to en when a locale has no page data. */
function usePerf(): PerfData {
  const { locale } = useI18n();
  return all[locale ?? 'en'] ?? all.en ?? EMPTY;
}

const MODES = [
  { key: 'v4', label: 'v4', color: 'var(--perf-v4)' },
  { key: 'ray', label: 'ray', color: 'var(--perf-ray)' },
  { key: 'remote', label: 'remote', color: 'var(--perf-remote)' },
] as const;
const ENDPOINT_LIMIT = 5;

function Frame({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <figure className="swift-card swift-perf-chart">
      <figcaption><b>{title}</b>{note && <span>{note}</span>}</figcaption>
      {children}
    </figure>
  );
}

/** 仅绘制计时范围可比的 SFT；训练计算段与 GRPO 全周期不混画。 */
export function SpeedChart() {
  const { locale } = useI18n();
  const zh = locale === 'zh';
  const rows = usePerf().speed.filter((row) => row.task.includes('SFT'));
  if (!rows.length) return null;
  const L = 150, W = 760, H = 42 + rows.length * 90;
  const max = Math.max(...rows.flatMap((r) => MODES.map((m) => r[m.key] ?? 0)));
  const x = (value: number) => L + value / max * (W - L - 110);
  return (
    <Frame title={zh ? 'SFT 稳态步时（秒，越短越快）' : 'SFT steady step time (seconds, shorter is faster)'}
      note={zh ? '各模型有效 batch 对齐；远程服务与本地训练单独标注' : 'Effective batches matched per model; remote and local execution shown separately'}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={zh ? 'SFT 训练步时' : 'SFT step time'} className="w-full">
        {MODES.map((m, i) => (
          <g key={m.key} transform={`translate(${L + i * 120} 16)`}>
            <rect width={12} height={12} y={-9} fill={m.color} />
            <text x={18} fontSize={13} fill="currentColor">{m.label}</text>
          </g>
        ))}
        {rows.map((row, i) => {
          const top = 42 + i * 90;
          return (
            <g key={row.task}>
              <text x={0} y={top + 32} fontSize={14} fill="currentColor">{row.task.split(/[,，]/)[0]}</text>
              {MODES.map((mode, j) => {
                const seconds = row[mode.key];
                const y = top + j * 24;
                if (seconds == null) return <text key={mode.key} x={L + 4} y={y + 13} fontSize={12} fill="currentColor" opacity={0.5}>{zh ? '未测试' : 'Not tested'}</text>;
                return (
                  <g key={mode.key}>
                    <rect x={L} y={y} width={x(seconds) - L} height={16} rx={3} fill={mode.color} />
                    <text x={x(seconds) + 8} y={y + 13} fontSize={13} fill="currentColor">{seconds.toFixed(2)} s</text>
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

/** Median and endpoint loss deviation of every pair against the 5% endpoint criterion. */
export function DeviationChart() {
  const { locale } = useI18n();
  const zh = locale === 'zh';
  const rows = usePerf().deviation;
  if (!rows.length) return null;
  const L = 190, W = 760, H = 30 + rows.length * 30, X_MAX = Math.max(ENDPOINT_LIMIT, ...rows.map((r) => r.max));
  const x = (v: number) => L + (v / X_MAX) * (W - L - 40);
  return (
    <Frame title={zh ? '逐步 loss 相对偏差（%）' : 'Per-step loss deviation (%)'}
      note={zh ? `实心：中位偏差；空心：终点差；虚线：判据 终点差 < ${ENDPOINT_LIMIT}%` : `filled: median; hollow: endpoint; dashed: criterion endpoint < ${ENDPOINT_LIMIT}%`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={zh ? 'loss 偏差' : 'loss deviation'} className="w-full">
        <line x1={x(ENDPOINT_LIMIT)} x2={x(ENDPOINT_LIMIT)} y1={12} y2={H - 6} stroke="currentColor" strokeDasharray="4 3" opacity={0.5} />
        <text x={x(ENDPOINT_LIMIT) + 4} y={20} fontSize={10} fill="currentColor" opacity={0.7}>{ENDPOINT_LIMIT}%</text>
        {rows.map((r, i) => {
          const y = 30 + i * 30;
          return (
            <g key={`${r.model}/${r.pair}`}>
              <text x={0} y={y + 4} fontSize={11} fill="currentColor">{r.model} · {r.pair}</text>
              <line x1={x(r.median)} x2={x(r.endpoint)} y1={y} y2={y} stroke="var(--perf-ray)" strokeOpacity={0.5} />
              <circle cx={x(r.median)} cy={y} r={5} fill="var(--perf-ray)" />
              <circle cx={x(r.endpoint)} cy={y} r={5} fill="var(--color-fd-card)" stroke="var(--perf-remote)" strokeWidth={2} />
              <text x={x(r.median) - 9} y={y - 7} fontSize={10} fill="currentColor">{r.median.toFixed(3)}</text>
              <text x={x(r.endpoint) + 9} y={y - 7} fontSize={10} fill="currentColor">{r.endpoint.toFixed(3)}</text>
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

/** Reward per five-step bucket of the 122B GRPO run. */
export function RewardTrajectory() {
  const { locale } = useI18n();
  const zh = locale === 'zh';
  const points = usePerf().reward;
  if (!points?.length) return null;
  const W = 560, H = 220, P = 36;
  const x = (i: number) => P + (i / (points.length - 1)) * (W - 2 * P);
  const y = (v: number) => H - P - v * (H - 2 * P);
  return (
    <Frame title={zh ? 'reward 轨迹（每 5 步均值）' : 'Reward trajectory (5-step means)'} note={zh ? 'Qwen3.5-122B-A10B GRPO，50 步' : 'Qwen3.5-122B-A10B GRPO, 50 steps'}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={zh ? 'reward 轨迹' : 'reward trajectory'} className="w-full">
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1={P} x2={W - P} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={0.18} />
            <text x={P - 6} y={y(v) + 4} fontSize={10} fill="currentColor" textAnchor="end">{v}</text>
          </g>
        ))}
        <polyline fill="none" stroke="var(--perf-ray)" strokeWidth={2} points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
        {points.map((p, i) => (
          <g key={p.label}>
            <circle cx={x(i)} cy={y(p.value)} r={3.5} fill="var(--perf-ray)" />
            <text x={x(i)} y={H - P + 16} fontSize={9} fill="currentColor" textAnchor="middle">{p.label}</text>
            <text x={x(i)} y={y(p.value) - 9} fontSize={9} fill="currentColor" textAnchor="middle">{p.value}</text>
          </g>
        ))}
        <text x={W / 2} y={H - 4} fontSize={10} fill="currentColor" textAnchor="middle">steps</text>
      </svg>
    </Frame>
  );
}

/** GRPO four-arm comparison: steady step time (shorter is faster) and length-normalized tokens/s. */
export function GrpoSpeedChart() {
  const { locale } = useI18n();
  const zh = locale === 'zh';
  const rows = usePerf().grpo;
  if (!rows?.length) return null;
  const color = (mode: string) =>
    mode.includes('v4') ? 'var(--perf-v4)' : mode.includes('async') ? 'var(--perf-remote)' : 'var(--perf-ray)';
  // 固定使用无卸载对照，不按实测速度重新挑选基准。
  const base = rows.find((r) => r.mode.includes('v4') && /offload (关|off)/.test(r.mode));
  const sync = rows.find((r) => !r.mode.includes('v4') && !r.mode.includes('async'));
  const asyncRow = rows.find((r) => r.mode.includes('async'));
  const ratio = (a?: number | null, b?: number | null) => (a && b ? (a / b).toFixed(2) : null);
  const stepNote = base && sync && asyncRow
    ? (zh ? `步时加速：同步 ${ratio(base.seconds, sync.seconds)}×，fully_async ${ratio(base.seconds, asyncRow.seconds)}×`
          : `step-time speedup: sync ${ratio(base.seconds, sync.seconds)}×, fully_async ${ratio(base.seconds, asyncRow.seconds)}×`)
    : undefined;
  const tokenNote = base && sync && asyncRow && base.tokens && sync.tokens && asyncRow.tokens
    ? (zh ? `token 吞吐比：同步 ${ratio(sync.tokens, base.tokens)}×，fully_async ${ratio(asyncRow.tokens, base.tokens)}×`
          : `token-throughput ratio: sync ${ratio(sync.tokens, base.tokens)}×, fully_async ${ratio(asyncRow.tokens, base.tokens)}×`)
    : undefined;
  const L = 210, W = 760, RH = 26;
  const panelH = 24 + rows.length * RH;
  const H = panelH * 2 + 12;
  const maxS = Math.max(...rows.map((r) => r.seconds));
  const maxT = Math.max(...rows.map((r) => r.tokens ?? 0));
  const panel = (top: number, title: string, value: (r: GrpoRow) => number | null, max: number,
    label: (r: GrpoRow) => string) => (
    <g transform={`translate(0 ${top})`}>
      <text x={0} y={12} fontSize={12} fill="currentColor" fontWeight={600}>{title}</text>
      {rows.map((r, i) => {
        const y = 24 + i * RH;
        const v = value(r);
        const x = v == null ? L : L + (v / max) * (W - L - 130);
        return (
          <g key={r.mode}>
            <text x={0} y={y + 11} fontSize={11} fill="currentColor">{r.mode}</text>
            {v != null && <rect x={L} y={y} width={Math.max(x - L, 2)} height={14} rx={2} fill={color(r.mode)} />}
            <text x={x + 6} y={y + 11} fontSize={10} fill="currentColor">{label(r)}</text>
          </g>
        );
      })}
    </g>
  );
  return (
    <Frame title={zh ? 'GRPO 四组配置对照（Qwen3.5-35B-A3B，GSM8K，15 步）' : 'GRPO four-arm comparison (Qwen3.5-35B-A3B, GSM8K, 15 steps)'}
      note={[stepNote, tokenNote].filter(Boolean).join(zh ? '；' : '; ')}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={zh ? 'GRPO 速度对照' : 'GRPO speed comparison'} className="w-full">
        {panel(0, zh ? '稳态步时（s/步，越短越快）' : 'Steady step time (s/step, shorter is faster)',
          (r) => r.seconds, maxS, (r) => `${r.seconds.toFixed(2)}${r.std != null ? ` ± ${r.std.toFixed(2)}` : ''} s`)}
        {panel(panelH + 12, zh ? 'token 吞吐（tokens/s，越长越快）' : 'Token throughput (tokens/s, longer is faster)',
          (r) => r.tokens, maxT, (r) => (r.tokens != null ? `${r.tokens.toFixed(1)} tok/s` : ''))}
      </svg>
    </Frame>
  );
}

/** Trainer idle ratio, sync vs fully_async: the overlap evidence. */
export function AsyncOverlapChart() {
  const { locale } = useI18n();
  const zh = locale === 'zh';
  const idle = usePerf().async;
  if (!idle) return null;
  const rows = [
    { label: zh ? 'v5 同步' : 'v5 sync', value: idle.sync, color: 'var(--perf-ray)' },
    { label: 'fully_async', value: idle.async, color: 'var(--perf-remote)' },
  ];
  const L = 120, W = 560, H = 24 + rows.length * 30, max = Math.max(...rows.map((r) => r.value));
  const x = (v: number) => L + (v / max) * (W - L - 70);
  return (
    <Frame title={zh ? 'trainer 空闲率（稳态均值，越低重叠越充分）' : 'Trainer idle ratio (steady-state mean, lower means more overlap)'}
      note={zh ? '空闲 = trainer 等待 rollout 交付的时间占比' : 'idle = share of time the trainer waits for rollout delivery'}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={zh ? 'trainer 空闲率' : 'trainer idle ratio'} className="w-full">
        {rows.map((r, i) => {
          const y = 24 + i * 30;
          return (
            <g key={r.label}>
              <text x={0} y={y + 12} fontSize={11} fill="currentColor">{r.label}</text>
              <rect x={L} y={y} width={Math.max(x(r.value) - L, 2)} height={16} rx={2} fill={r.color} />
              <text x={x(r.value) + 6} y={y + 12} fontSize={11} fill="currentColor">{r.value.toFixed(1)}%</text>
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}
