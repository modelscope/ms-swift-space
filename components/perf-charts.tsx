'use client';

import type { ReactNode } from 'react';
import { useI18n } from 'fumadocs-ui/contexts/i18n';
import data from '@/content/perf-page.json';

type SpeedRow = { task: string; v4: number | null; ray: number | null; remote: number | null };
type DeviationRow = { model: string; pair: string; median: number; max: number; endpoint: number };
type RewardPoint = { label: string; value: number };

const perf = data as { speed: SpeedRow[]; deviation: DeviationRow[]; reward: RewardPoint[] | null };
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

/** Steady-state speed (steps per hour) per task, one bar group per training mode; longer is faster. */
export function SpeedChart() {
  const { locale } = useI18n();
  const zh = locale === 'zh';
  const rows = perf.speed;
  if (!rows.length) return null;
  const speed = (seconds: number | null) => (seconds == null ? null : 3600 / seconds);
  const L = 230, W = 760, H = 34 + rows.length * 34, max = Math.max(...rows.flatMap((r) => MODES.map((m) => speed(r[m.key]) ?? 0)));
  const x = (v: number) => L + (v / max) * (W - L - 70);
  return (
    <Frame title={zh ? '稳态速度（步 / 小时，越长越快）' : 'Steady-state speed (steps per hour, longer is faster)'} note={zh ? 'v4 / ray / remote 同图对照；无记录的形态留空' : 'v4 / ray / remote side by side; unrecorded modes are blank'}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={zh ? '稳态速度' : 'Steady-state speed'} className="w-full">
        {MODES.map((m, i) => (
          <g key={m.key} transform={`translate(${L + i * 90} 12)`}>
            <rect width={10} height={10} y={-5} fill={m.color} /><text x={16} fontSize={11} fill="currentColor">{m.label}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const y = 34 + i * 34;
          return (
            <g key={r.task}>
              <text x={0} y={y + 14} fontSize={11} fill="currentColor">{r.task}</text>
              {MODES.map((m, k) => {
                const v = speed(r[m.key]);
                if (v == null) return <text key={m.key} x={L + 4} y={y + 8 + k * 9} fontSize={10} fill="currentColor" opacity={0.45}>{zh ? '未记录' : 'n/a'}</text>;
                return (
                  <g key={m.key}>
                    <rect x={L} y={y + k * 9} width={x(v) - L} height={7} rx={2} fill={m.color} />
                    <text x={x(v) + 5} y={y + 7 + k * 9} fontSize={10} fill="currentColor">{v.toFixed(v < 10 ? 2 : 1)}</text>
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
  const rows = perf.deviation;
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
  const points = perf.reward;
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
