import type { LightPhase, PhaseSegment } from '../engine/sun';

export const PHASE_COLORS: Record<LightPhase, string> = {
  night: '#1b2238',
  blue: '#2f5fb3',
  golden: '#f0a73a',
  day: '#8fd3ff',
};

export const PHASE_LABELS: Record<LightPhase, string> = {
  night: '夜間',
  blue: '藍調時刻',
  golden: '黃金時刻',
  day: '白天',
};

const pct = (minutes: number) => `${((minutes / 1440) * 100).toFixed(2)}%`;

export function phaseGradient(segments: readonly PhaseSegment[]): string {
  const stops = segments.flatMap((s) => {
    const c = PHASE_COLORS[s.phase];
    return [`${c} ${pct(s.startMin)}`, `${c} ${pct(s.endMin)}`];
  });
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

export function formatMinutes(minutes: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}
