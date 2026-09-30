export interface Operation {
  /** False once a newer operation has started or the sequence was cancelled. */
  isCurrent(): boolean;
  end(): void;
}

/** Tracks async operations where only the newest may apply its result (e.g. overlapping teleports). */
export class LatestOnly {
  private seq = 0;
  private running = 0;

  get busy(): boolean {
    return this.running === this.seq && this.seq > 0;
  }

  begin(): Operation {
    const id = ++this.seq;
    this.running = id;
    return {
      isCurrent: () => id === this.seq,
      end: () => {
        if (this.running === id) this.running = 0;
      },
    };
  }

  /** Supersedes any running operation without starting a new one. */
  cancel(): void {
    this.seq++;
    this.running = 0;
  }
}
