import { describe, expect, it } from 'vitest';
import { LatestOnly } from '../../src/util/latestOnly';

describe('LatestOnly', () => {
  it('lets only the most recent operation apply its result', () => {
    const seq = new LatestOnly();
    const first = seq.begin();
    const second = seq.begin();
    expect(first.isCurrent()).toBe(false);
    expect(second.isCurrent()).toBe(true);
  });

  it('reports busy only while the current operation is running', () => {
    const seq = new LatestOnly();
    expect(seq.busy).toBe(false);
    const op = seq.begin();
    expect(seq.busy).toBe(true);
    const stale = op;
    const next = seq.begin();
    stale.end(); // a superseded operation finishing must not clear the newer one's busy state
    expect(seq.busy).toBe(true);
    next.end();
    expect(seq.busy).toBe(false);
  });

  it('cancel() supersedes whatever is running (e.g. jumping to a saved shot)', () => {
    const seq = new LatestOnly();
    const op = seq.begin();
    seq.cancel();
    expect(op.isCurrent()).toBe(false);
    expect(seq.busy).toBe(false);
  });
});
