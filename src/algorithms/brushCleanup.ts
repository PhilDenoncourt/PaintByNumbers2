import { computeInnerDistance } from './regionThickness';

/** Trim low-contrast tips beyond the reach of a brush that fits in the region. */
export function trimBrushTips(labels: Int32Array, width: number, height: number,
  pixels: Uint8ClampedArray, brushWidth: number): boolean {
  if (!(brushWidth > 1) || labels.length === 0) return false;
  const radius = (brushWidth - 1) / 2;
  const distance = computeInnerDistance(labels, width, height);
  const queue = new Int32Array(labels.length);
  const state = new Uint8Array(labels.length); // 0 covered or reassigned, 1 candidate, 2 queued
  let head = 0, tail = 0;
  for (let i = 0; i < labels.length; i++) {
    if (distance[i] >= radius * 3) queue[tail++] = i;
    else state[i] = 1;
  }
  // Dilate the brush-sized interiors back to their original edges. Only material
  // beyond this reach is eligible for reassignment. Growth stays within each label.
  for (let layer = 0; layer < Math.ceil(radius) && head < tail; layer++) {
    const end = tail;
    while (head < end) {
      const i = queue[head++], x = i % width, y = Math.floor(i / width);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
          const j = i + dy * width + dx;
          if (state[j] && labels[j] === labels[i]) { state[j] = 0; queue[tail++] = j; }
        }
      }
    }
  }
  head = 0; tail = 0;
  function enqueue(i: number) {
    if (state[i] !== 1) return;
    state[i] = 2;
    queue[tail++ % queue.length] = i;
  }
  for (let i = 0; i < labels.length; i++) enqueue(i);
  let changed = false;
  const offsets = [1, width, -1, -width];
  while (head < tail) {
    const i = queue[head++ % queue.length], x = i % width, y = Math.floor(i / width);
    state[i] = 1;
    const old = labels[i];
    let target = -1, contacts = 0, ownMask = 0, ownOffset = 0;
    for (let d = 0; d < 4; d++) {
      if ((d === 0 && x + 1 === width) || (d === 1 && y + 1 === height) ||
          (d === 2 && x === 0) || (d === 3 && y === 0)) continue;
      const j = i + offsets[d];
      if (labels[j] === old) { ownMask |= 1 << d; ownOffset += offsets[d]; continue; }
      if (target !== -1 && target !== labels[j]) { contacts = 0; break; }
      target = labels[j];
      // Compare the source pixels across the candidate edge, including alpha. A
      // strong photographic edge protects a feature even when it is sub-brush width.
      const dr = pixels[4 * i] - pixels[4 * j], dg = pixels[4 * i + 1] - pixels[4 * j + 1];
      const db = pixels[4 * i + 2] - pixels[4 * j + 2];
      if (dr * dr + dg * dg + db * db > 32 * 32 || pixels[4 * i + 3] !== pixels[4 * j + 3]) {
        contacts = 0; break;
      }
      contacts++;
    }
    if (contacts < 2) continue;
    // A tip or convex corner can be peeled. Removing a pixel between opposite
    // arms, or between arms whose diagonal is missing, would sever a narrow bridge.
    if (ownMask === 5 || ownMask === 10) continue;
    if ((ownMask & (ownMask - 1)) && labels[i + ownOffset] !== old) continue;
    labels[i] = target;
    state[i] = 0;
    changed = true;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
        enqueue(i + dy * width + dx);
      }
    }
  }
  return changed;
}
