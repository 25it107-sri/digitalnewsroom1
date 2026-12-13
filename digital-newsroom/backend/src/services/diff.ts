/** Word-level diff used by the side-by-side version comparison. */
export function diffWords(before: string, after: string) {
  const a = before.split(/(\s+)/);
  const b = after.split(/(\s+)/);
  const m = a.length;
  const n = b.length;
  const table: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }

  const out: { type: 'same' | 'added' | 'removed'; value: string }[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', value: a[i] });
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      out.push({ type: 'removed', value: a[i++] });
    } else {
      out.push({ type: 'added', value: b[j++] });
    }
  }
  while (i < m) out.push({ type: 'removed', value: a[i++] });
  while (j < n) out.push({ type: 'added', value: b[j++] });
  return out;
}
