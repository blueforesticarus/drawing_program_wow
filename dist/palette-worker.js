"use strict";

const similarity = 0.025;
const shadowSimilarity = 0.07;
const deepestShadow = 0.08;
const shadowFadeEnd = 0.15;
const planeSize = 64 * 64;
const neighborOffsets = [1, 2, 3].map(radius => {
  const offsets = [];
  for (let z = -radius; z <= radius; z++) {
    for (let y = -radius; y <= radius; y++) {
      for (let x = -radius; x <= radius; x++) offsets.push(x + 64 * y + planeSize * z);
    }
  }
  return offsets;
});
const linearChannels = Float64Array.from({ length: 256 }, (_, byte) => {
  const channel = byte / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
});

function toOKLab(color) {
  const red = linearChannels[color >>> 16];
  const green = linearChannels[(color >>> 8) & 255];
  const blue = linearChannels[color & 255];
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function colorFrequencies(pixels) {
  // A dense histogram bounds memory for large photos with millions of distinct colors.
  const groups = new Map();
  function group(color, count) {
    if (!groups.has(count)) groups.set(count, []);
    groups.get(count).push(color);
  }
  if (pixels.length <= 4_000_000) {
    const counts = new Map();
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue;
      const color = pixels[i] << 16 | pixels[i + 1] << 8 | pixels[i + 2];
      counts.set(color, (counts.get(color) || 0) + 1);
    }
    for (const [color, count] of counts) group(color, count);
  } else {
    const counts = new Uint32Array(1 << 24);
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue;
      counts[pixels[i] << 16 | pixels[i + 1] << 8 | pixels[i + 2]]++;
    }
    for (let color = 0; color < counts.length; color++) {
      if (counts[color]) group(color, counts[color]);
    }
  }
  return groups;
}

function dominantColors(pixels, limit) {
  const frequencies = colorFrequencies(pixels);
  const cells = new Array(planeSize * 64).fill(null);
  const clusters = [];
  for (const frequency of [...frequencies.keys()].sort((a, b) => b - a)) {
    for (const color of frequencies.get(frequency)) {
      const [l, a, b] = toOKLab(color);
      const li = Math.floor(l / similarity);
      const ai = Math.floor((a + .5) / similarity);
      const bi = Math.floor((b + .5) / similarity);
      const cell = li + ai * 64 + bi * planeSize;
      // Oklab's cube root stretches distances between nearly black sRGB values.
      const fade = Math.max(0, Math.min(1, (shadowFadeEnd - l) / (shadowFadeEnd - deepestShadow)));
      const threshold = similarity + (shadowSimilarity - similarity) * fade;
      const thresholdSquared = threshold * threshold;
      const offsets = neighborOffsets[Math.ceil(threshold / similarity) - 1];
      let winner;
      for (const offset of offsets) {
        const candidates = cells[cell + offset];
        if (!candidates) continue;
        for (const candidate of candidates) {
          if (winner && winner.rank < candidate.rank) break;
          const distance = (candidate.l - l) ** 2 + (candidate.a - a) ** 2 + (candidate.b - b) ** 2;
          if (distance <= Math.min(thresholdSquared, candidate.thresholdSquared)) {
            winner = candidate;
            break;
          }
        }
      }
      if (winner) {
        winner.count += frequency;
      } else {
        const cluster = { color, count: frequency, rank: clusters.length, l, a, b, thresholdSquared };
        clusters.push(cluster);
        (cells[cell] ||= []).push(cluster);
      }
    }
  }
  return clusters.sort((a, b) => b.count - a.count || a.rank - b.rank).slice(0, limit)
    .map(({ color }) => "#" + color.toString(16).padStart(6, "0"));
}

self.onmessage = ({ data: { pixels, limit, revision } }) => {
  self.postMessage({ colors: dominantColors(pixels, limit), limit, revision });
};
