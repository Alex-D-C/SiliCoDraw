/* SiliCoDraw's own code (MIT License, as the editor; not a third-party library): the GIF side of exporting a whole slide as an animated GIF (items 11/12, phase 5).
   It runs in a worker (the editor starts it after checking this file against its pin, LIB_ANIM in figure-editor.html), or, where no worker can start (a page opened
   from disk), on the page itself (self.SDAnim). The bytes are written by the MIT library gifenc 1.0.3 in lib/gifenc/ (its CommonJS build, unchanged, pinned by its own hash), loaded
   here by the address the editor gives once the editor checked it.
   Frames in, bytes out: one palette for all frames (made once from a sample of frames), each frame only the rectangle that changed since the one before (the still parts
   of the slide cost once), the pixels inside it that did not change as the transparent index (they compress to almost nothing), a frame that did not change at all adds
   its delay to the one before. Nothing else goes into the file: no comment, no application block but the loop. */
(function (G) {
  'use strict';
  // the rectangle that changed between two frames of w × h (RGBA): {x, y, w, h}, or null when they are the same
  function diffRect(a, b, w, h) {
    const A = new Uint32Array(a.buffer, a.byteOffset, w * h), B = new Uint32Array(b.buffer, b.byteOffset, w * h);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      const r = y * w; let l = 0;
      while (l < w && A[r + l] === B[r + l]) l++;
      if (l === w) continue;
      let e = w - 1; while (e > l && A[r + e] === B[r + e]) e--;
      if (l < x0) x0 = l; if (e > x1) x1 = e; if (y < y0) y0 = y; y1 = y;
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  // the palette index of each pixel of the rectangle R of a frame px (w wide, RGBA): the nearest of pal ([[r, g, b], …], at most 255 colors), found once per 15-bit
  // color; smooth: Floyd–Steinberg error diffusion (smoother shading, a larger file); prev (the frame before) and tr (the transparent index): a pixel that did not
  // change since prev is tr, so what was there stays
  function index(px, w, R, pal, smooth, prev, tr) {
    const n = pal.length, cache = new Int16Array(32768).fill(-1), out = new Uint8Array(R.w * R.h);
    const near = (r, g, b) => { const k = (r >> 3) << 10 | (g >> 3) << 5 | b >> 3; let c = cache[k]; if (c >= 0) return c;
      const cr = (r >> 3 << 3) + 4, cg = (g >> 3 << 3) + 4, cb = (b >> 3 << 3) + 4; let best = 0, bd = Infinity;
      for (let i = 0; i < n; i++) { const p = pal[i], dr = p[0] - cr, dg = p[1] - cg, db = p[2] - cb, d = 2 * dr * dr + 4 * dg * dg + 3 * db * db; if (d < bd) { bd = d; best = i; } }
      cache[k] = best; return best; };
    const er = smooth ? new Float32Array((R.w + 2) * 3 * 2) : null;   // the error carried to this row and the next (one row of three channels each)
    for (let y = 0; y < R.h; y++) {
      if (er) { er.copyWithin(0, (R.w + 2) * 3); er.fill(0, (R.w + 2) * 3); }
      for (let x = 0; x < R.w; x++) {
        const o = ((R.y + y) * w + R.x + x) * 4, i = y * R.w + x;
        if (prev && prev[o] === px[o] && prev[o + 1] === px[o + 1] && prev[o + 2] === px[o + 2]) { out[i] = tr; continue; }
        let r = px[o], g = px[o + 1], b = px[o + 2];
        if (er) { const e = (x + 1) * 3; r = Math.max(0, Math.min(255, Math.round(r + er[e]))); g = Math.max(0, Math.min(255, Math.round(g + er[e + 1]))); b = Math.max(0, Math.min(255, Math.round(b + er[e + 2]))); }
        const c = near(r, g, b); out[i] = c;
        if (er) { const p = pal[c], d = [r - p[0], g - p[1], b - p[2]], e = (x + 1) * 3, f = (R.w + 2) * 3 + e;
          for (let k = 0; k < 3; k++) { er[e + 3 + k] += d[k] * 7 / 16; er[f - 3 + k] += d[k] * 3 / 16; er[f + k] += d[k] * 5 / 16; er[f + 3 + k] += d[k] / 16; } }
      }
    }
    return out;
  }
  /* the encoder: the one place that speaks to gifenc 1.0.3 (L.gifenc = its exports: GIFEncoder, quantize; checked against its src/index.js). opts = {w, h, smooth,
     loop}. palette(samples): one palette for every frame, quantize()'s 255 colors at most (padded to 255 with black) from every 4th pixel of the sample frames, and a
     256th entry for the transparent index (255), so the color table has 256 entries and index 255 is always in it. frame(px, cs): a frame and its delay in 1/100 s.
     end(): the GIF's bytes. gifenc writes the header, the screen, the global color table and the loop block (NETSCAPE2.0) with the first frame, a graphic control
     block before each frame, and no comment or other block. Its writeFrame always places a frame at 0, 0, so a frame that is only the changed rectangle gets its
     place written into its image descriptor right after (the 8 bytes of the control block, then 0x2C, left, top) */
  function gifStart(opts, L) {
    L = L && L.gifenc; if (!L || typeof L.GIFEncoder !== 'function' || typeof L.quantize !== 'function') throw new Error('no GIF encoder (lib/gifenc/)');
    const W = opts.w, H = opts.h, TR = 255, enc = L.GIFEncoder(); let cols = null, pal = null, prev = null, wait = null, n = 0;
    const put = f => { const at = enc.bytesView().length;
      if (!n) enc.writeFrame(f.idx, f.r.w, f.r.h, { palette: pal, delay: f.cs * 10, repeat: opts.loop || 0, dispose: 1 });   // (gifenc: delay in ms, written as 1/100 s; the first frame carries the palette, as the global table)
      else { enc.writeFrame(f.idx, f.r.w, f.r.h, { delay: f.cs * 10, transparent: true, transparentIndex: TR, dispose: 1 });   // (no palette: the global table; dispose 1 = keep what is there)
        if (f.r.x || f.r.y) { const b = enc.bytesView(), p = at + 8; if (b[p] !== 0x2C) throw new Error('the GIF encoder wrote a frame in a way this version does not know');
          b[p + 1] = f.r.x & 255; b[p + 2] = f.r.x >> 8; b[p + 3] = f.r.y & 255; b[p + 4] = f.r.y >> 8; } }
      n++; };
    return {
      palette(samples) { const k = 4, all = []; for (const s of samples) { const p = new Uint8Array(s.buffer || s); for (let i = 0; i < p.length; i += 4 * k) all.push(p[i], p[i + 1], p[i + 2], 255); }
        cols = L.quantize(new Uint8Array(all), 255).slice(0, 255).map(c => [c[0], c[1], c[2]]); while (cols.length < 255) cols.push([0, 0, 0]); pal = cols.concat([[0, 0, 0]]); },
      frame(px, cs) { px = new Uint8Array(px.buffer || px);
        if (prev) { const r = API.diffRect(prev, px, W, H); if (!r) { wait.cs += cs; return; } put(wait); wait = { idx: API.index(px, W, r, cols, opts.smooth, prev, TR), r, cs }; }
        else wait = { idx: API.index(px, W, { x: 0, y: 0, w: W, h: H }, cols, opts.smooth, null, TR), r: { x: 0, y: 0, w: W, h: H }, cs };
        prev = px; },
      end() { if (wait) put(wait); wait = null; enc.finish(); return enc.bytes(); },
      bytes() { return enc.bytesView().length; }
    };
  }
  const API = G.SDAnim = { diffRect, index, gifStart };   // (gifStart calls them through it: the tests can swap one on the page)
  // in a worker: the editor's messages (start, palette, frame, end), each answered with {t: 'ok', bytes} or {t: 'err', msg}
  if (typeof G.importScripts === 'function' && typeof G.document === 'undefined') {
    let g = null;
    G.onmessage = e => { const m = e.data || {};
      try {
        if (m.t === 'start') { if (!G.gifenc) { G.exports = {}; G.importScripts(m.lib); G.gifenc = G.exports; } g = gifStart(m, G); G.postMessage({ t: 'ok' }); }   // (gifenc's CommonJS build fills `exports`)
        else if (m.t === 'palette') { g.palette(m.px.map(b => new Uint8Array(b))); G.postMessage({ t: 'ok' }); }
        else if (m.t === 'frame') { g.frame(new Uint8Array(m.px), m.cs); G.postMessage({ t: 'ok', bytes: g.bytes() }); }
        else if (m.t === 'end') { const out = g.end(); G.postMessage({ t: 'ok', out, bytes: out.length }, [out.buffer]); }
      } catch (err) { G.postMessage({ t: 'err', msg: String(err && err.message || err) }); }
    };
  }
})(self);
