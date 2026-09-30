const TOKEN_KEY = /^VITE_CESIUM_ION_TOKEN(?:_\d)?$/;

/** VITE_CESIUM_ION_TOKEN plus VITE_CESIUM_ION_TOKEN_1 … _9, trimmed, blanks and duplicates dropped. */
export function ionTokensFromEnv(env: Readonly<Record<string, unknown>>): string[] {
  const tokens = Object.keys(env)
    .filter((k) => TOKEN_KEY.test(k))
    .sort()
    .map((k) => (typeof env[k] === 'string' ? (env[k] as string).trim() : ''))
    .filter((t) => t.length > 0);
  return [...new Set(tokens)];
}

/** Fisher–Yates shuffle into a new array. */
export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
