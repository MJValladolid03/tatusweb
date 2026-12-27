/* Seguimiento de piel (modo "Piel").
   Sigue puntos de la imagen (lunares, poros, bordes del brazo) con el método
   Lucas-Kanade piramidal y calcula cuánto se ha movido, girado y escalado la zona.
   No necesita librerías: funciona en cualquier parte del cuerpo. */
(function () {
  'use strict';

  const MAX_SIDE = 360;   // la imagen se reduce a este tamaño para ir rápido
  const LEVELS = 3;       // niveles de la pirámide
  const HALF = 7;         // ventana de 15 x 15 píxeles
  const MIN_POINTS = 6;

  function halve(img) {
    const w = img.w >> 1, h = img.h >> 1, d = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * 2 * img.w + x * 2;
        d[y * w + x] = (img.d[i] + img.d[i + 1] + img.d[i + img.w] + img.d[i + img.w + 1]) / 4;
      }
    }
    return { w, h, d };
  }

  function sample(img, x, y) {
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * img.w + x0, d = img.d;
    return d[i] * (1 - fx) * (1 - fy) + d[i + 1] * fx * (1 - fy) +
           d[i + img.w] * (1 - fx) * fy + d[i + img.w + 1] * fx * fy;
  }

  const inside = (img, x, y) => x >= HALF + 2 && y >= HALF + 2 && x < img.w - HALF - 3 && y < img.h - HALF - 3;

  // Devuelve la nueva posición del punto p, o null si se ha perdido
  function track(prev, next, p) {
    const n = (2 * HALF + 1) ** 2;
    const T = new Float32Array(n), Ix = new Float32Array(n), Iy = new Float32Array(n);
    let gx = 0, gy = 0;
    for (let l = LEVELS - 1; l >= 0; l--) {
      const a = prev[l], b = next[l], s = 1 / (1 << l);
      const px = p.x * s, py = p.y * s;
      gx *= 2; gy *= 2;
      if (!inside(a, px, py)) { if (l === 0) return null; continue; }
      let xx = 0, xy = 0, yy = 0, k = 0;
      for (let j = -HALF; j <= HALF; j++) {
        for (let i = -HALF; i <= HALF; i++, k++) {
          const x = px + i, y = py + j;
          T[k] = sample(a, x, y);
          Ix[k] = (sample(a, x + 1, y) - sample(a, x - 1, y)) / 2;
          Iy[k] = (sample(a, x, y + 1) - sample(a, x, y - 1)) / 2;
          xx += Ix[k] * Ix[k]; xy += Ix[k] * Iy[k]; yy += Iy[k] * Iy[k];
        }
      }
      const det = xx * yy - xy * xy;
      if (det < 1e-3) { if (l === 0) return null; continue; }
      for (let it = 0; it < 10; it++) {
        const qx = px + gx, qy = py + gy;
        if (!inside(b, qx, qy)) return null;
        let bx = 0, by = 0, mean = 0;
        k = 0;
        for (let j = -HALF; j <= HALF; j++) {
          for (let i = -HALF; i <= HALF; i++, k++) mean += sample(b, qx + i, qy + j) - T[k];
        }
        mean /= n; // compensa cambios de luz
        k = 0;
        for (let j = -HALF; j <= HALF; j++) {
          for (let i = -HALF; i <= HALF; i++, k++) {
            const diff = T[k] - (sample(b, qx + i, qy + j) - mean);
            bx += diff * Ix[k]; by += diff * Iy[k];
          }
        }
        const dx = (yy * bx - xy * by) / det, dy = (xx * by - xy * bx) / det;
        gx += dx; gy += dy;
        if (dx * dx + dy * dy < 0.001) break;
      }
    }
    return { x: p.x + gx, y: p.y + gy };
  }

  // Busca puntos con textura dentro de un círculo
  function findPoints(img, cx, cy, radius, existing, max) {
    const found = [];
    const x0 = Math.max(HALF + 3, Math.floor(cx - radius)), x1 = Math.min(img.w - HALF - 4, Math.ceil(cx + radius));
    const y0 = Math.max(HALF + 3, Math.floor(cy - radius)), y1 = Math.min(img.h - HALF - 4, Math.ceil(cy + radius));
    const d = img.d, w = img.w;
    for (let y = y0; y <= y1; y += 3) {
      for (let x = x0; x <= x1; x += 3) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > radius * radius) continue;
        let xx = 0, xy = 0, yy = 0;
        for (let j = -2; j <= 2; j++) {
          for (let i = -2; i <= 2; i++) {
            const k = (y + j) * w + x + i;
            const ix = d[k + 1] - d[k - 1], iy = d[k + w] - d[k - w];
            xx += ix * ix; xy += ix * iy; yy += iy * iy;
          }
        }
        const score = (xx + yy - Math.sqrt((xx - yy) ** 2 + 4 * xy * xy)) / 2;
        if (score > 60) found.push({ x, y, score });
      }
    }
    found.sort((a, b) => b.score - a.score);
    const out = existing.slice();
    for (const p of found) {
      if (out.length >= max) break;
      if (out.every(q => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 > 64)) out.push({ x: p.x, y: p.y });
    }
    return out;
  }

  const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

  class SkinTracker {
    constructor() {
      this.canvas = document.createElement('canvas');
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
      this.reset();
    }

    reset() { this.prev = null; this.points = []; }

    pyramid(source) {
      const k = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
      const w = Math.round(source.width * k), h = Math.round(source.height * k);
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w; this.canvas.height = h; this.reset();
      }
      this.ctx.drawImage(source, 0, 0, w, h);
      const rgba = this.ctx.getImageData(0, 0, w, h).data;
      const d = new Float32Array(w * h);
      for (let i = 0; i < d.length; i++) d[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
      const levels = [{ w, h, d }];
      for (let l = 1; l < LEVELS; l++) levels.push(halve(levels[l - 1]));
      this.k = k;
      return levels;
    }

    /* source: canvas con el fotograma; center/radius: zona del tatuaje (píxeles).
       Devuelve { ok, move(x,y), angle, scale } */
    update(source, center, radius) {
      const cur = this.pyramid(source);
      const k = this.k, cx = center.x * k, cy = center.y * k;
      const r = Math.max(30, Math.min(radius * k, MAX_SIDE * 0.45));
      let result = { ok: false };

      if (this.prev && this.points.length >= MIN_POINTS) {
        const from = [], to = [];
        for (const p of this.points) {
          const q = track(this.prev, cur, p);
          if (!q) continue;
          const back = track(cur, this.prev, q);           // comprobación ida y vuelta
          if (!back || Math.hypot(back.x - p.x, back.y - p.y) > 1) continue;
          from.push(p); to.push(q);
        }
        if (from.length >= MIN_POINTS) {
          const angles = [], scales = [];
          for (let i = 0; i < from.length; i++) {
            for (let j = i + 1; j < from.length; j++) {
              const ax = from[j].x - from[i].x, ay = from[j].y - from[i].y;
              const bx = to[j].x - to[i].x, by = to[j].y - to[i].y;
              const la = Math.hypot(ax, ay);
              if (la < 12) continue;
              scales.push(Math.hypot(bx, by) / la);
              angles.push(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
            }
          }
          const scale = Math.min(1.08, Math.max(0.92, median(scales) || 1));
          const angle = median(angles);
          const c = Math.cos(angle) * scale, s = Math.sin(angle) * scale;
          const tx = median(from.map((p, i) => to[i].x - (c * p.x - s * p.y)));
          const ty = median(from.map((p, i) => to[i].y - (s * p.x + c * p.y)));
          // descarta los puntos que no se mueven como el resto
          this.points = to.filter((q, i) => Math.hypot(c * from[i].x - s * from[i].y + tx - q.x, s * from[i].x + c * from[i].y + ty - q.y) < 3);
          result = {
            ok: true, angle, scale,
            move: (x, y) => ({ x: (c * x * k - s * y * k + tx) / k, y: (s * x * k + c * y * k + ty) / k })
          };
        } else {
          this.points = [];
        }
      }

      this.points = this.points.filter(p => Math.hypot(p.x - cx, p.y - cy) < r * 1.3);
      if (this.points.length < 30) this.points = findPoints(cur[0], cx, cy, r, this.points, 45);
      this.prev = cur;
      result.points = this.points.length;
      return result;
    }
  }

  window.SkinTracker = SkinTracker;
})();
