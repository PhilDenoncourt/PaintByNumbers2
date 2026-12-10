/** A small bilateral kernel flattens local texture before palette assignment. */
export function smoothPhotoTexture(pixels: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const output = new Uint8ClampedArray(pixels);
  const colorWeights = new Float32Array(3 * 255 * 255 + 1);
  for (let d = 0; d < colorWeights.length; d++) {
    colorWeights[d] = Math.exp(-d / (2 * 24 * 24));
  }

  const kernel = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const distance = dx * dx + dy * dy;
      if (distance > 0 && distance <= 4) {
        kernel.push({ dx, dy, offset: 4 * (dy * width + dx), weight: Math.exp(-distance / 4) });
      }
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      let r = pixels[i], g = pixels[i + 1], b = pixels[i + 2], sum = 1;
      for (const { dx, dy, offset, weight } of kernel) {
        if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
        const j = i + offset;
        if (pixels[j + 3] !== pixels[i + 3]) continue;
        const dr = pixels[j] - pixels[i];
        const dg = pixels[j + 1] - pixels[i + 1];
        const db = pixels[j + 2] - pixels[i + 2];
        const w = weight * colorWeights[dr * dr + dg * dg + db * db];
        r += w * pixels[j];
        g += w * pixels[j + 1];
        b += w * pixels[j + 2];
        sum += w;
      }
      output[i] = r / sum;
      output[i + 1] = g / sum;
      output[i + 2] = b / sum;
    }
  }
  return output;
}
