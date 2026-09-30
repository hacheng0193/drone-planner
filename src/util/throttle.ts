export interface Throttled<A extends unknown[]> {
  (...args: A): void;
  flush(): void;
}

/** Runs at most once per interval, even under a continuous stream of calls (unlike debounce). */
export function throttle<A extends unknown[]>(fn: (...args: A) => void, intervalMs: number): Throttled<A> {
  let last = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: A | undefined;

  const run = () => {
    timer = undefined;
    if (!pending) return;
    const args = pending;
    pending = undefined;
    last = Date.now();
    fn(...args);
  };

  const throttled = ((...args: A) => {
    pending = args;
    const wait = last + intervalMs - Date.now();
    if (wait <= 0) {
      if (timer !== undefined) clearTimeout(timer);
      run();
    } else if (timer === undefined) {
      timer = setTimeout(run, wait);
    }
  }) as Throttled<A>;

  throttled.flush = () => {
    if (timer !== undefined) clearTimeout(timer);
    run();
  };
  return throttled;
}
