/** `?render=1` turns the app into a bare canvas driven by an external frame-capture script. */
export function isRenderMode(search: string): boolean {
  return new URLSearchParams(search).get('render') === '1';
}

export interface SettleOptions {
  /** Consecutive settled frames required, so tiles that pop in one frame later are caught too. */
  minStableFrames: number;
  timeoutMs: number;
  now?: () => number;
}

/** Renders frames (via `step`) until `isSettled` holds for `minStableFrames` in a row, or time runs out. */
export async function settle(
  isSettled: () => boolean,
  step: () => Promise<void>,
  { minStableFrames, timeoutMs, now = () => performance.now() }: SettleOptions,
): Promise<{ settled: boolean; frames: number }> {
  const start = now();
  let stable = 0;
  let frames = 0;
  while (now() - start < timeoutMs) {
    await step();
    frames++;
    stable = isSettled() ? stable + 1 : 0;
    if (stable >= minStableFrames) return { settled: true, frames };
  }
  return { settled: false, frames };
}
