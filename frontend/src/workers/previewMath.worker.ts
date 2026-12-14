// Lightweight client-side Web Worker for instant offline summary previews
self.onmessage = (event: MessageEvent<{ values: number[] }>) => {
  const vals = event.data.values;
  if (!vals || vals.length === 0) {
    self.postMessage({ count: 0 });
    return;
  }
  let sum = 0;
  let min = vals[0];
  let max = vals[0];
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i];
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const mean = sum / vals.length;
  let sq = 0;
  for (let i = 0; i < vals.length; i++) {
    const d = vals[i] - mean;
    sq += d * d;
  }
  const std = Math.sqrt(sq / Math.max(1, vals.length - 1));
  self.postMessage({ count: vals.length, mean, std, min, max });
};
