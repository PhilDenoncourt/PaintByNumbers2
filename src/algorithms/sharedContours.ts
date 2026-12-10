import type { ContourData, Point, RegionInfo } from '../state/types';
import { polygonArea } from '../utils/geometry';
import { douglasPeucker } from './douglasPeucker';

// Clockwise directions in image coordinates. Each lattice edge has two directed sides.
const EAST = 0, SOUTH = 1, WEST = 2, NORTH = 3;
const directions = Array.from({ length: 16 }, (_, mask) =>
  [EAST, SOUTH, WEST, NORTH].filter(d => mask & (1 << d)));

function boundaryGrid(labels: Int32Array, width: number, height: number) {
  const stride = width + 1;
  const edges = new Uint8Array(stride * (height + 1));
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x <= width; x++) {
      const v = y * stride + x;
      const i = y * width + x;
      if (x < width && (y === 0 || y === height || labels[i] !== labels[i - width])) {
        edges[v] |= 1 << EAST;
        edges[v + 1] |= 1 << WEST;
      }
      if (y < height && (x === 0 || x === width || labels[i] !== labels[i - 1])) {
        edges[v] |= 1 << SOUTH;
        edges[v + stride] |= 1 << NORTH;
      }
    }
  }
  return edges;
}

// A pixel can use either diagonal: three boundary samples often become collinear
// when a staircase straightens. A positive triangulation of every pixel and a
// fixed outside frame keep islands, holes and narrow necks intact.
function validCell(a: number, dx: Float32Array, dy: Float32Array, stride: number) {
  const b = a + 1, c = a + stride + 1, d = a + stride;
  const diagonalX = 1 + dx[c] - dx[a], diagonalY = 1 + dy[c] - dy[a];
  const upperArea = (1 + dx[b] - dx[a]) * diagonalY - (dy[b] - dy[a]) * diagonalX;
  const lowerArea = diagonalX * (1 + dy[d] - dy[a]) - diagonalY * (dx[d] - dx[a]);
  if (upperArea > 0.01 && lowerArea > 0.01) return true;
  const otherArea = (1 + dx[b] - dx[a]) * (1 + dy[d] - dy[a]) -
    (dy[b] - dy[a]) * (dx[d] - dx[a]);
  return otherArea > 0.01 && upperArea + lowerArea - otherArea > 0.01;
}

function validAround(v: number, dx: Float32Array, dy: Float32Array, stride: number) {
  const x = v % stride;
  for (const row of [v - stride, v]) {
    if (row < 0 || row >= dx.length - stride) continue;
    if (x > 0 && !validCell(row - 1, dx, dy, stride)) return false;
    if (x < stride - 1 && !validCell(row, dx, dy, stride)) return false;
  }
  return true;
}

function preventFolds(dx: Float32Array, dy: Float32Array, stride: number,
  edges: Uint8Array, fixed: Uint8Array, epsilon: number) {
  const cornerCut = Math.min(0.24, epsilon / Math.SQRT2);
  for (;;) {
    let valid = true;
    for (let top = 0; top < dx.length - stride; top += stride) {
      for (let a = top; a < top + stride - 1; a++) {
        if (validCell(a, dx, dy, stride)) continue;
        for (const v of [a, a + 1, a + stride, a + stride + 1]) {
          const mask = fixed[v] ? 0 : edges[v];
          // Blend back to a local corner cut. Each coordinate stays within a
          // quarter pixel of its original position even in a one-pixel channel.
          const bx = cornerCut * (Number(Boolean(mask & 1)) - Number(Boolean(mask & 4)));
          const by = cornerCut * (Number(Boolean(mask & 2)) - Number(Boolean(mask & 8)));
          dx[v] = (dx[v] + bx) / 2;
          dy[v] = (dy[v] + by) / 2;
        }
        valid = false;
      }
    }
    if (valid) return;
  }
}

function fitBoundaries(edges: Uint8Array, stride: number, step: number[], epsilon: number,
  passes: number, preserveCorners: boolean) {
  const dx = new Float32Array(edges.length), dy = new Float32Array(edges.length);
  const fixed = new Uint8Array(edges.length);
  if (!(epsilon > 0)) return { dx, dy, fixed };
  function advance(v: number, previous: number) {
    const dirs = directions[edges[v]];
    if (dirs.length !== 2) return v;
    const next = v + step[dirs[0]];
    return next === previous ? v + step[dirs[1]] : next;
  }
  function endOfArm(v: number, dir: number, length: number) {
    let previous = v, current = v + step[dir];
    for (let k = 1; k < length; k++) {
      const next = advance(current, previous);
      if (next === current) break;
      previous = current;
      current = next;
    }
    return current;
  }
  // Require a turn on two scales: a single step on a diagonal is not a painted corner.
  for (let v = 0; v < edges.length; v++) {
    const dirs = directions[edges[v]];
    if (!dirs.length) continue;
    const x = v % stride, y = Math.floor(v / stride);
    if (dirs.length !== 2 || x === 0 || x === stride - 1 || y === 0 || v >= edges.length - stride) {
      fixed[v] = 1;
      continue;
    }
    if ((dirs[0] + 2) % 4 === dirs[1]) continue;
    const isCorner = (length: number) => {
      const a = endOfArm(v, dirs[0], length), b = endOfArm(v, dirs[1], length);
      const ax = a % stride - x, ay = Math.floor(a / stride) - y;
      const bx = b % stride - x, by = Math.floor(b / stride) - y;
      const dot = ax * bx + ay * by;
      const lengthA = Math.hypot(ax, ay), lengthB = Math.hypot(bx, by);
      return Math.min(lengthA, lengthB) >= 0.68 * length &&
        dot >= -(preserveCorners ? 0.35 : 0.08) * lengthA * lengthB;
    };
    if (isCorner(3) && isCorner(6)) fixed[v] = 1;
  }

  // Sample a cubic B-spline kernel along each shared boundary. Both incident faces
  // later read the very same fitted vertex. Junctions and detected corners stop the fit.
  const bandwidth = Math.min(10, epsilon * (1.8 + 0.4 * Math.min(5, Math.max(0, passes))));
  const weights: number[] = [];
  let total = 2 / 3;
  for (let k = 1; k < 2 * bandwidth; k++) {
    const u = k / bandwidth;
    const w = u < 1 ? 2 / 3 - u * u + u ** 3 / 2 : (2 - u) ** 3 / 6;
    weights.push(w);
    total += 2 * w;
  }
  for (let v = 0; v < edges.length; v++) {
    if (!edges[v] || fixed[v]) continue;
    const x = v % stride, y = Math.floor(v / stride);
    let sx = 0, sy = 0;
    for (const dir of directions[edges[v]]) {
      let previous = v, current = v + step[dir];
      for (const weight of weights) {
        sx += weight * (current % stride - x);
        sy += weight * (Math.floor(current / stride) - y);
        if (fixed[current]) continue;
        const next = advance(current, previous);
        previous = current;
        current = next;
      }
    }
    const divisor = Math.max(total, Math.hypot(sx, sy) / epsilon);
    dx[v] = sx / divisor;
    dy[v] = sy / divisor;
  }
  // Extend the displacement just inside each face before testing for folds. This gives
  // broad regions room to move and lets neighboring thin features constrain one another.
  for (let sweep = 0; sweep < 2; sweep++) {
    for (let j = stride; j < edges.length - stride; j++) {
      const v = sweep === 0 ? j : edges.length - 1 - j;
      if (edges[v]) continue;
      dx[v] = (dx[v - 1] + dx[v + 1] + dx[v - stride] + dx[v + stride]) / 4;
      dy[v] = (dy[v - 1] + dy[v + 1] + dy[v - stride] + dy[v + stride]) / 4;
    }
  }
  preventFolds(dx, dy, stride, edges, fixed, epsilon);
  // Fair out kinks where the mesh constrained the spline. Accept each move only
  // while all incident faces remain valid; alternate sweep order to avoid drift.
  for (let sweep = 0; sweep < 4; sweep++) {
    for (let j = stride; j < edges.length - stride; j++) {
      const v = sweep % 2 === 0 ? j : edges.length - 1 - j;
      if (!edges[v] || fixed[v]) continue;
      const dirs = directions[edges[v]], a = v + step[dirs[0]], b = v + step[dirs[1]];
      const oldX = dx[v], oldY = dy[v];
      const sx = (2 * oldX + dx[a] + dx[b] + a % stride + b % stride - 2 * (v % stride)) / 4;
      const sy = (2 * oldY + dy[a] + dy[b] + Math.floor(a / stride) + Math.floor(b / stride) - 2 * Math.floor(v / stride)) / 4;
      const scale = Math.max(1, Math.hypot(sx, sy) / epsilon);
      dx[v] = sx / scale;
      dy[v] = sy / scale;
      if (!validAround(v, dx, dy, stride)) { dx[v] = oldX; dy[v] = oldY; }
    }
  }
  return { dx, dy, fixed };
}

// Compact the sampled curves once per shared arc. Verify each shortcut against the
// same mesh as the fit so exports can omit points without cutting across a neighbor.
function compactBoundaries(edges: Uint8Array, stride: number, step: number[],
  dx: Float32Array, dy: Float32Array, fixed: Uint8Array, epsilon: number) {
  const pending = edges.slice(), omitted = new Uint8Array(edges.length);
  const tolerance = Math.min(0.45, epsilon * 0.22);
  function compactArc(vertices: number[]) {
    if (vertices.length < 3) return;
    const points = vertices.map(v => ({ x: v % stride + dx[v], y: Math.floor(v / stride) + dy[v] }));
    const knots = douglasPeucker(points, tolerance);
    let start = 0;
    for (let k = 1; k < knots.length; k++) {
      const end = points.indexOf(knots[k], start + 1);
      const a = points[start], vx = knots[k].x - a.x, vy = knots[k].y - a.y;
      const lengthSq = vx * vx + vy * vy;
      let previousT = 0, valid = lengthSq > 0;
      for (let j = start + 1; valid && j < end; j++) {
        const v = vertices[j], p = points[j];
        const t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / lengthSq;
        valid = t > previousT && t < 1;
        previousT = t;
        dx[v] = a.x + t * vx - v % stride;
        dy[v] = a.y + t * vy - Math.floor(v / stride);
        if (dx[v] ** 2 + dy[v] ** 2 > epsilon ** 2) valid = false;
      }
      for (let j = start + 1; valid && j < end; j++) {
        valid = validAround(vertices[j], dx, dy, stride);
      }
      for (let j = start + 1; j < end; j++) {
        const v = vertices[j];
        if (valid) omitted[v] = 1;
        else {
          dx[v] = points[j].x - v % stride;
          dy[v] = points[j].y - Math.floor(v / stride);
        }
      }
      start = end;
    }
  }
  // Trace open arcs between junctions first. The second scan handles isolated loops.
  for (let pass = 0; pass < 2; pass++) {
    for (let start = 0; start < edges.length; start++) {
      if (pass === 0 && !fixed[start] && directions[edges[start]].length === 2) continue;
      while (pending[start]) {
        const arc = [start];
        let v = start;
        do {
          const dir = directions[pending[v]][0];
          pending[v] &= ~(1 << dir);
          v += step[dir];
          pending[v] &= ~(1 << ((dir + 2) % 4));
          arc.push(v);
        } while (v !== start && !fixed[v] && directions[edges[v]].length === 2);
        compactArc(arc);
      }
    }
  }
  return omitted;
}

export function extractAllContours(labels: Int32Array, regions: RegionInfo[], width: number,
  height: number, epsilon: number, passes = 0, onProgress?: (percent: number) => void,
  preserveCorners = false): ContourData[] {
  const stride = width + 1;
  const step = [1, stride, -1, -stride];
  const edges = boundaryGrid(labels, width, height);
  const strength = Number.isFinite(epsilon) ? Math.max(0, Math.min(5, epsilon)) : 1.5;
  const { dx, dy, fixed } = fitBoundaries(edges, stride, step, strength, passes, preserveCorners);
  const omitted = strength > 0 ? compactBoundaries(edges, stride, step, dx, dy, fixed, strength) : null;
  onProgress?.(50);
  const visited = new Uint8Array(edges.length);
  const rings = new Map<number, Point[][]>();
  for (let start = 0; start < edges.length; start++) {
    for (const first of directions[edges[start]]) {
      if (visited[start] & (1 << first)) continue;
      const x = start % stride - Number(first === SOUTH || first === WEST);
      const y = Math.floor(start / stride) - Number(first === WEST || first === NORTH);
      if (x < 0 || x >= width || y < 0 || y >= height) continue;
      const id = labels[y * width + x];
      const vertices: number[] = [];
      let v = start, dir = first;
      do {
        visited[v] |= 1 << dir;
        if (!omitted?.[v]) vertices.push(v);
        v += step[dir];
        // Take the rightmost turn: diagonally touching pixels remain 4-connected.
        const right = (dir + 1) % 4;
        if (edges[v] & (1 << right)) dir = right;
        else if (!(edges[v] & (1 << dir))) dir = (dir + 3) % 4;
      } while (v !== start || dir !== first);
      const ring = vertices.map(v => ({ x: v % stride + dx[v], y: Math.floor(v / stride) + dy[v] }));
      const compact = ring.filter((p, i) => {
        if (directions[edges[vertices[i]]].length > 2) return true;
        const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
        return (p.x - a.x) * (b.y - p.y) !== (p.y - a.y) * (b.x - p.x);
      });
      if (!rings.has(id)) rings.set(id, []);
      rings.get(id)!.push(compact);
    }
  }
  onProgress?.(100);
  const contours: ContourData[] = [];
  for (const { id, colorIndex } of regions) {
    const loops = rings.get(id);
    if (!loops?.length) continue;
    let outer = 0, largest = polygonArea(loops[0]);
    for (let i = 1; i < loops.length; i++) {
      const area = polygonArea(loops[i]);
      if (area > largest) { outer = i; largest = area; }
    }
    contours.push({ regionId: id, colorIndex, outerRing: loops[outer], holes: loops.filter((_, i) => i !== outer) });
  }
  return contours;
}
