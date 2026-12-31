// Reads city.json, unpacks it and builds the GPU arrays off the main thread.
// Flat frame used everywhere: x to the right (0..9600 m), y forward, bearing 38.7 deg (0..9800 m), z up.
const Q = 0.15, NX = 32, NY = 33, CH = 300;
const post = (type, data = {}, tr = []) => self.postMessage({ type, ...data }, tr);
const hs = x => { x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16; return x >>> 0; };
const rnd = x => hs(x) / 4294967296;

async function unpack(r) {
  const s = atob(r.d), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  const out = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const T = { u1: Uint8Array, u2: Uint16Array, i2: Int16Array, u4: Uint32Array }[r.t], n = r.c, k = T.BYTES_PER_ELEMENT;
  if (!r.s) return k === 1 ? out : new T(out.buffer);
  const v = new Uint8Array(n * k);
  for (let j = 0; j < k; j++) { const o = j * n; for (let i = 0; i < n; i++) v[i * k + j] = out[o + i]; }
  return new T(v.buffer);
}
function undelta(a, w, h) { for (let y = 0; y < h; y++) { let c = 0; const o = y * w; for (let x = 0; x < w; x++) { c = (c + a[o + x]) & 255; a[o + x] = c; } } return a; }

// ear clipping for one simple ring (indices of triangles)
function ears(X, Y, n) {
  const id = []; for (let i = 0; i < n; i++) id.push(i);
  const out = [], cr = (a, b, c) => (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]);
  let guard = n * n;
  while (id.length > 3 && guard-- > 0) {
    let ok = false;
    for (let i = 0; i < id.length; i++) {
      const a = id[(i + id.length - 1) % id.length], b = id[i], c = id[(i + 1) % id.length];
      if (cr(a, b, c) <= 0) continue;
      let inside = false;
      for (const p of id) { if (p === a || p === b || p === c) continue; if (cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0) { inside = true; break; } }
      if (inside) continue;
      out.push(a, b, c); id.splice(i, 1); ok = true; break;
    }
    if (!ok) { out.push(id[0], id[1], id[2]); id.splice(1, 1); }
  }
  if (id.length === 3) out.push(id[0], id[1], id[2]);
  return out;
}

class Buf { // growing byte buffer with fixed record size
  constructor(rec, n) { this.r = rec; this.n = 0; this.a = new ArrayBuffer(rec * n); this.v = new DataView(this.a); }
  next() { if ((this.n + 1) * this.r > this.a.byteLength) { const b = new ArrayBuffer(this.a.byteLength * 1.5 | 0); new Uint8Array(b).set(new Uint8Array(this.a)); this.a = b; this.v = new DataView(b); } return this.r * this.n++; }
  done() { return this.a.slice(0, this.n * this.r); }
}
const NOB = 0x3ffff;      // "belongs to no building"
const M = { WALL: 0, BLANK: 1, RFLAT: 2, RPITCH: 3, PARAPET: 4, CONC: 5, METAL: 6, WALK: 8, DECK: 17, RAIL: 19 };

self.onmessage = async e => {
  try { await build(e.data); } catch (err) { post('error', { message: String(err && err.stack || err) }); }
};
async function build({ url, total, names }) {
  const res = await fetch(url); if (!res.ok) throw new Error('city.json ' + res.status);
  const rd = res.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; post('progress', { p: Math.min(1, got / total) }); }
  const text = await new Blob(parts).text(); parts.length = 0;
  const recs = JSON.parse(text), D = {};
  await Promise.all(recs.map(async r => { D[r.n] = await unpack(r); if (r.delta) undelta(D[r.n], r.w, r.h); }));
  const meta = await (await fetch(names)).json();
  post('stage', { s: 'build' });

  // ---------------------------------------------------------------- buildings
  const N = D.H.length, H = D.H, ty = D.ty, cnt = D.cnt;
  const cstart = new Uint32Array(NX * NY + 1); for (let i = 0; i < NX * NY; i++) cstart[i + 1] = cstart[i] + cnt[i];
  const rings = new Uint8Array(N).fill(1); D.nr.forEach((b, i) => rings[b] = D.nrc[i]);
  const LMN = meta.landmarks.length, NT = N + LMN, tw = 512, th = Math.ceil(NT / tw), info = new Uint32Array(tw * th * 4);
  const wallAt = new Uint32Array(N + 1), quadAt = new Uint32Array(N + 1), propAt = new Uint32Array(N + 1);
  const W = new Buf(12, 780000), U = new Buf(24, 460000), P = new Buf(16, 190000);
  const zmax = new Float32Array(NX * NY), X = new Float64Array(256), Y = new Float64Array(256);
  const quad = (bid, mat, flags, p, dz) => { const o = U.next(), v = U.v; for (let i = 0; i < 8; i++) v.setUint16(o + i * 2, Math.max(0, Math.min(65535, Math.round(p[i]))), true); for (let i = 0; i < 4; i++) v.setUint8(o + 16 + i, Math.max(0, Math.min(255, Math.round(dz[i])))); v.setUint32(o + 20, (bid | mat << 18 | flags << 23) >>> 0, true); };
  const prop = (bid, mat, x, y, z, w, d, h, ang) => { const o = P.next(), v = P.v; v.setUint16(o, x, true); v.setUint16(o + 2, y, true); v.setUint16(o + 4, z * 10, true); v.setUint16(o + 6, ((ang / (2 * Math.PI) % 1 + 1) % 1) * 65535, true); v.setUint8(o + 8, Math.min(255, w * 5)); v.setUint8(o + 9, Math.min(255, d * 5)); v.setUint8(o + 10, Math.min(255, h * 10)); v.setUint8(o + 11, mat); v.setUint32(o + 12, bid, true); };
  let ri = 0, di = 0, pi = 0;
  for (let c = 0; c < NX * NY; c++) {
    const ox = (c % NX) * CH / Q | 0, oy = (c / NX | 0) * CH / Q | 0;
    for (let b = cstart[c]; b < cstart[c + 1]; b++) {
      wallAt[b] = W.n; quadAt[b] = U.n; propAt[b] = P.n;
      const h = H[b] / 10, t = ty[b] & 15, rk = ty[b] >> 4, s1 = rnd(b * 2 + 1), s2 = rnd(b * 2 + 2); if (h > zmax[c]) zmax[c] = h;
      let ax = 0, ay = 0, n0 = 0, box = null;
      for (let r = 0; r < rings[b]; r++) {
        const n = D.nv[ri]; let x = D.fx[ri] - 2000 + ox, y = D.fy[ri] - 2000 + oy; ri++;
        for (let i = 0; i < n; i++) { if (i) { x += D.dx[di]; y += D.dy[di]; di++; } X[i] = x; Y[i] = y; }
        if (r === 0) box = obb(X, Y, n);
        const lim = Math.min(9.5 / Q, .8 * box[4]);
        for (let i = 0; i < n; i++, pi++) {
          const j = (i + 1) % n; if (D.hid[pi >> 3] >> (pi & 7) & 1) continue;
          const k = (i + n - 1) % n, m = (j + 1) % n; // near-straight corners get no outline
          const turn = (a, b2, c2) => { const ux = X[b2] - X[a], uy = Y[b2] - Y[a], vx = X[c2] - X[b2], vy = Y[c2] - Y[b2]; return (ux * vx + uy * vy) > .9 * Math.hypot(ux, uy) * Math.hypot(vx, vy); };
          const o = W.next(), v = W.v; v.setUint16(o, X[i], true); v.setUint16(o + 2, Y[i], true); v.setUint16(o + 4, X[j], true); v.setUint16(o + 6, Y[j], true);
          v.setUint32(o + 8, (b | (turn(k, i, j) ? 1 << 18 : 0) | (turn(i, j, m) ? 1 << 19 : 0) | (i & 63) << 20 | (t === 0 && !((q => q < lim && q > 12)(Math.hypot(X[j] - X[i], Y[j] - Y[i]))) ? 1 << 26 : 0)) >>> 0, true);
        }
        if (r === 0) {
          n0 = n; for (let i = 0; i < n; i++) { ax += X[i]; ay += Y[i]; } ax /= n; ay /= n;
          const pitched = rk >= 2 && box[4] > 6 && box[5] > 6;
          if (pitched) roof(b, rk, box, s1, quad, h);
          else if (n === 4 && convex4(X, Y)) quad(b, t === 2 ? M.RPITCH : M.RFLAT, 15, [X[0], Y[0], X[1], Y[1], X[2], Y[2], X[3], Y[3]], [0, 0, 0, 0]);
          else { const e = ears(X, Y, n); for (let i = 0; i < e.length; i += 3) { const [p, q, s] = [e[i], e[i + 1], e[i + 2]], f = (a, b2) => (a + 1) % n === b2 ? 1 : 0; quad(b, t === 2 ? M.RPITCH : M.RFLAT, f(p, q) | f(q, s) << 1 | f(s, p) << 3, [X[p], Y[p], X[q], Y[q], X[s], Y[s], X[s], Y[s]], [0, 0, 0, 0]); } }
          if (!pitched) furniture(b, t, box, h, s1, s2, prop);
        }
      }
      const o = b * 4; info[o] = (Math.max(0, Math.min(65535, ax)) | 0) | (Math.max(0, Math.min(65535, ay)) | 0) << 16; info[o + 1] = H[b]; info[o + 2] = t | D.src[b] << 8 | rk << 12; info[o + 3] = hs(b + 7);
    }
  }
  wallAt[N] = W.n; quadAt[N] = U.n; propAt[N] = P.n;
  meta.landmarks.forEach((l, i) => { const o = (N + i) * 4; info[o] = (Math.round((l.c[0] + 4800) / Q) | Math.round((l.c[1] + 900) / Q) << 16) >>> 0; info[o + 1] = Math.round(l.h * 10); info[o + 2] = l.ty | 3 << 8; info[o + 3] = hs(N + i + 7); const c = Math.min(NY - 1, (l.c[1] + 900) / CH | 0) * NX + ((l.c[0] + 4800) / CH | 0); zmax[c] = Math.max(zmax[c], l.h); });

  // ---------------------------------------------------------------- landmarks (32-byte quads, 2 cm units around their own origin)
  const LQ = D.lq.length / 12, LA = new ArrayBuffer(LQ * 32), lv = new DataView(LA);
  for (let i = 0; i < LQ; i++) { for (let k = 0; k < 12; k++) lv.setInt16(i * 32 + k * 2, D.lq[i * 12 + k], true); lv.setUint16(i * 32 + 24, D.lu[i * 2], true); lv.setUint16(i * 32 + 26, D.lu[i * 2 + 1], true); lv.setUint8(i * 32 + 28, D.lm[i * 2]); lv.setUint8(i * 32 + 29, D.lm[i * 2 + 1]); }
  let lq0 = 0; for (const l of meta.landmarks) { l.at = lq0; lq0 += l.q; }
  { const E = new Map(), N3 = new Float32Array(LQ * 3), P = (i, k) => [D.lq[i * 12 + k * 3], D.lq[i * 12 + k * 3 + 1], D.lq[i * 12 + k * 3 + 2]], cr = (a, b, c) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); return l > 1e-6 ? n.map(v => v / l) : null; };
    for (let i = 0; i < LQ; i++) { const p = [0, 1, 2, 3].map(k => P(i, k)), n = cr(p[0], p[1], p[2]) || cr(p[0], p[2], p[3]) || [0, 0, 1]; N3.set(n, i * 3); for (let k = 0; k < 4; k++) { const a = p[k].join(), b = p[(k + 1) & 3].join(); if (a === b) continue; const q = D.lm[i * 2 + 1] + '|' + (a < b ? a + '|' + b : b + '|' + a), e = E.get(q); if (e) e.push(i * 4 + k); else E.set(q, [i * 4 + k]); } }
    const fl = new Uint8Array(LQ); for (const e of E.values()) if (e.length > 1) for (const x of e) for (const y of e) { if (x === y) continue; const i = x >> 2, j = y >> 2; if (Math.abs(N3[i * 3] * N3[j * 3] + N3[i * 3 + 1] * N3[j * 3 + 1] + N3[i * 3 + 2] * N3[j * 3 + 2]) > .6) fl[i] |= 1 << (x & 3); } for (let i = 0; i < LQ; i++) lv.setUint8(i * 32 + 30, fl[i]); }

  // ---------------------------------------------------------------- roads, decks, vehicles, lamps
  const roads = [], decks = new Buf(24, 40000), cars = [], lamps = [];
  { const U0 = U; void U0; }
  const dquad = (mat, p, dz) => { const o = decks.next(), v = decks.v; for (let i = 0; i < 8; i++) v.setUint16(o + i * 2, Math.max(0, Math.min(65535, Math.round(p[i]))), true); for (let i = 0; i < 4; i++) v.setUint8(o + 16 + i, Math.max(0, Math.min(255, Math.round(dz[i])))); v.setUint32(o + 20, (NOB | mat << 18 | 0 << 23) >>> 0, true); };
  let rp = 0;
  for (let r = 0; r < D.rn.length; r++) {
    const n = D.rn[r], ord = D.ra[r * 2] & 15, one = D.ra[r * 2] >> 4 & 1, w = D.ra[r * 2 + 1] / 10, px = new Float64Array(n), py = new Float64Array(n), z = new Float64Array(n), u = new Float64Array(n);
    let x = 0, y = 0, high = 0;
    for (let i = 0; i < n; i++, rp++) { x = (x + D.rx[rp]) & 65535; y = (y + D.ry[rp]) & 65535; px[i] = x * Q; py[i] = y * Q; z[i] = D.rz[rp] / 10; if (z[i] > .8) high = 1; if (i) u[i] = u[i - 1] + Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]); }
    const L = u[n - 1], hw = w / 2, nxn = new Float64Array(n), nyn = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let ux = px[i] - px[a], uy = py[i] - py[a], vx = px[b] - px[i], vy = py[b] - py[i]; let l1 = Math.hypot(ux, uy) || 1, l2 = Math.hypot(vx, vy) || 1; ux /= l1; uy /= l1; vx /= l2; vy /= l2; if (i === 0) { ux = vx; uy = vy; } if (i === n - 1) { vx = ux; vy = uy; } let mx = -(uy + vy), my = ux + vx, l = Math.hypot(mx, my) || 1; mx /= l; my /= l; const c = Math.max(.45, mx * -uy + my * ux); nxn[i] = mx / c; nyn[i] = my / c; }
    for (let i = 0; i + 1 < n; i++) roads.push([ord, high, px[i], py[i], px[i + 1], py[i + 1], nxn[i], nyn[i], nxn[i + 1], nyn[i + 1], z[i], z[i + 1], hw, one, u[i], L]);
    if (high) { // deck edges, soffit and piers
      const e = (i, s, k) => [(px[i] + nxn[i] * s * k) / Q, (py[i] + nyn[i] * s * k) / Q]; let nextPier = 18;
      for (let i = 0; i + 1 < n; i++) {
        if (z[i] < .8 && z[i + 1] < .8) continue;
        for (const s of [-1, 1]) { const a = e(i, s, hw + .9), b = e(i + 1, s, hw + .9), A = s < 0 ? a : b, B = s < 0 ? b : a, za = s < 0 ? z[i] : z[i + 1], zb = s < 0 ? z[i + 1] : z[i]; dquad(M.DECK, [...A, ...B, ...B, ...A], [Math.max(0, za - 1.5) * 10, Math.max(0, zb - 1.5) * 10, (zb + .95) * 10, (za + .95) * 10]); dquad(M.DECK, [...B, ...A, ...A, ...B], [Math.max(0, zb - 1.5) * 10, Math.max(0, za - 1.5) * 10, (za + .95) * 10, (zb + .95) * 10]); }
        while (nextPier < u[i + 1]) { if (nextPier >= u[i]) { const f = (nextPier - u[i]) / (u[i + 1] - u[i] || 1), zz = z[i] + (z[i + 1] - z[i]) * f; if (zz > 3.2) pier(px[i] + (px[i + 1] - px[i]) * f, py[i] + (py[i + 1] - py[i]) * f, Math.atan2(py[i + 1] - py[i], px[i + 1] - px[i]), .9, w * .33, zz - 1.4); } nextPier += 36; }
      }
    }
    // traffic: every straight piece carries its own stream
    if (ord >= 2) for (let i = 0; i + 1 < n; i++) {
      const l = u[i + 1] - u[i]; if (l < 14) continue; const dens = [0, 0, .008, .02, .05, .085, .10, .105, .09][ord], k = l * dens * (one ? 1.35 : 1), m = Math.floor(k) + (rnd(r * 977 + i * 31) < k % 1 ? 1 : 0);
      for (let q = 0; q < m; q++) { const h = hs(r * 7919 + i * 131 + q * 17 + 3), f = (h & 1023) / 1023, g = (h >>> 10 & 1023) / 1023, t = (h >>> 20 & 1023) / 1023; const kind = t < .70 ? 0 : t < .93 || ord < 5 ? 1 : 2, fwd = one || f < .5 ? 0 : 1, half = one ? hw : hw - .4; let lat = one ? (g * 2 - 1) * (hw - 1.2) : .9 + g * (half - 1.4); if (kind && !one) lat = Math.max(1.6, lat); cars.push([fwd ? px[i + 1] : px[i], fwd ? py[i + 1] : py[i], fwd ? px[i] : px[i + 1], fwd ? py[i] : py[i + 1], fwd ? z[i + 1] : z[i], fwd ? z[i] : z[i + 1], lat, kind, h]); }
    }
    if (ord >= 4) for (let s = 12, i = 0; s < L; s += 32) { while (i + 2 < n && u[i + 1] < s) i++; const f = (s - u[i]) / (u[i + 1] - u[i] || 1), sd = (Math.round(s / 32) & 1) ? 1 : -1; lamps.push([px[i] + (px[i + 1] - px[i]) * f + nxn[i] * sd * (hw + .8), py[i] + (py[i + 1] - py[i]) * f + nyn[i] * sd * (hw + .8), z[i] + (z[i + 1] - z[i]) * f + 8.5]); }
  }
  function pier(x, y, a, w, d, h) { const c = Math.cos(a), s = Math.sin(a), K = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q]) => [(x + p * c - q * s) / Q, (y + p * s + q * c) / Q]); for (let i = 0; i < 4; i++) { const A = K[i], B = K[(i + 1) % 4]; dquad(M.DECK, [...A, ...B, ...B, ...A], [0, 0, h * 10, h * 10]); } }
  { // metro line 1 viaduct
    const m = D.metro, n = m.length / 3, P2 = i => [m[i * 3] * Q, m[i * 3 + 1] * Q, m[i * 3 + 2] / 10]; let acc = 0;
    for (let i = 0; i + 1 < n; i++) { const [x0, y0, z0] = P2(i), [x1, y1, z1] = P2(i + 1), l = Math.hypot(x1 - x0, y1 - y0) || 1; if (z0 < .5) continue; const nx = -(y1 - y0) / l * 4.6, ny = (x1 - x0) / l * 4.6, a = [(x0 + nx) / Q, (y0 + ny) / Q], b = [(x1 + nx) / Q, (y1 + ny) / Q], c = [(x1 - nx) / Q, (y1 - ny) / Q], d = [(x0 - nx) / Q, (y0 - ny) / Q]; dquad(M.RAIL, [...d, ...c, ...b, ...a], [z0 * 10, z1 * 10, z1 * 10, z0 * 10]); dquad(M.DECK, [...b, ...a, ...a, ...b], [(z1 - 1.9) * 10, (z0 - 1.9) * 10, (z0 + 1.3) * 10, (z1 + 1.3) * 10]); dquad(M.DECK, [...a, ...b, ...b, ...a], [(z0 - 1.9) * 10, (z1 - 1.9) * 10, (z1 + 1.3) * 10, (z0 + 1.3) * 10]); dquad(M.DECK, [...d, ...c, ...c, ...d], [(z0 - 1.9) * 10, (z1 - 1.9) * 10, (z1 + 1.3) * 10, (z0 + 1.3) * 10]); dquad(M.DECK, [...c, ...d, ...d, ...c], [(z1 - 1.9) * 10, (z0 - 1.9) * 10, (z0 + 1.3) * 10, (z1 + 1.3) * 10]); acc += l; if (acc > 34 && z0 > 3) { acc = 0; pier(x0, y0, Math.atan2(y1 - y0, x1 - x0), 1, 1, z0 - 1.9); } }
  }
  const cell = (x, y) => Math.max(0, Math.min(NY - 1, y / CH | 0)) * NX + Math.max(0, Math.min(NX - 1, x / CH | 0));
  const bucket = (list, key) => { const c = new Uint32Array(NX * NY + 1), k = new Uint32Array(list.length); list.forEach((q, i) => { k[i] = key(q); c[k[i] + 1]++; }); for (let i = 0; i < NX * NY; i++) c[i + 1] += c[i]; const at = c.slice(), o = new Uint32Array(list.length); list.forEach((q, i) => { o[at[k[i]]++] = i; }); return [c, o]; };
  // ground roads: wide ones first inside a cell so that they win the overlap ; raised ones are drawn before them
  const mk = L => { L.sort((a, b) => b[0] - a[0]); const [c, o] = bucket(L, r => cell((r[2] + r[4]) / 2, (r[3] + r[5]) / 2)), A = new ArrayBuffer(L.length * 28), v = new DataView(A), q = x => Math.max(0, Math.min(65535, Math.round(x / Q))); o.forEach((j, i) => { const r = L[j], p = i * 28, h = r[12]; v.setUint16(p, q(r[2] + r[6] * -h), true); v.setUint16(p + 2, q(r[3] + r[7] * -h), true); v.setUint16(p + 4, q(r[4] + r[8] * -h), true); v.setUint16(p + 6, q(r[5] + r[9] * -h), true); v.setUint16(p + 8, q(r[4] + r[8] * h), true); v.setUint16(p + 10, q(r[5] + r[9] * h), true); v.setUint16(p + 12, q(r[2] + r[6] * h), true); v.setUint16(p + 14, q(r[3] + r[7] * h), true); v.setUint8(p + 16, r[10] * 10); v.setUint8(p + 17, r[11] * 10); v.setUint8(p + 18, h * 10); v.setUint8(p + 19, r[0] | r[13] << 4); v.setUint16(p + 20, Math.min(65535, r[14] * 4), true); v.setUint16(p + 22, Math.min(65535, Math.hypot(r[4] - r[2], r[5] - r[3]) * 100), true); v.setUint16(p + 24, Math.min(65535, r[15] * 4), true); }); return [c, A]; };
  const [rgc, rga] = mk(roads.filter(r => !r[1])), [rhc, rha] = mk(roads.filter(r => r[1]));
  const [cc, co] = bucket(cars, q => cell(q[0], q[1])), CA = new ArrayBuffer(cars.length * 16), cv = new DataView(CA); co.forEach((j, i) => { const q = cars[j], p = i * 16, u = x => Math.max(0, Math.min(65535, Math.round(x / Q))); cv.setUint16(p, u(q[0]), true); cv.setUint16(p + 2, u(q[1]), true); cv.setUint16(p + 4, u(q[2]), true); cv.setUint16(p + 6, u(q[3]), true); cv.setUint8(p + 8, q[4] * 10); cv.setUint8(p + 9, q[5] * 10); cv.setInt8(p + 10, Math.max(-127, Math.min(127, q[6] * 10))); cv.setUint8(p + 11, q[7]); cv.setUint32(p + 12, q[8], true); });
  const [lc, lo] = bucket(lamps, q => cell(q[0], q[1])), LP = new ArrayBuffer(lamps.length * 8), pv = new DataView(LP); lo.forEach((j, i) => { const q = lamps[j], p = i * 8; pv.setUint16(p, q[0] / Q, true); pv.setUint16(p + 2, q[1] / Q, true); pv.setUint16(p + 4, q[2] * 10, true); pv.setUint16(p + 6, hs(j) & 65535, true); });

  // ---------------------------------------------------------------- trees
  const TN = D.tx.length, TA = new ArrayBuffer(TN * 8), tv = new DataView(TA), tstart = new Uint32Array(NX * NY + 1);
  for (let c = 0, i = 0; c < NX * NY; c++) { tstart[c] = i; for (let k = 0; k < D.tc[c]; k++, i++) { tv.setUint16(i * 8, ((c % NX) * CH + D.tx[i] / 2) / Q, true); tv.setUint16(i * 8 + 2, ((c / NX | 0) * CH + D.ty_[i] / 2) / Q, true); tv.setUint8(i * 8 + 4, D.tr[i]); tv.setUint8(i * 8 + 5, D.th[i]); tv.setUint16(i * 8 + 6, hs(i) & 65535, true); } } tstart[NX * NY] = TN;

  // ---------------------------------------------------------------- ground: R water distance, G green, B built-up share, A light
  const GX = 1920, GY = 1960, g = new Uint8Array(GX * GY * 4), hx = GX / 2;
  for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const o = (y * GX + x) * 4, i = y * GX + x, fx = Math.min(hx - 2, Math.max(0, (x - .5) / 2)), fy = Math.min(GY / 2 - 2, Math.max(0, (y - .5) / 2)), x0 = fx | 0, y0 = fy | 0, u = fx - x0, w = fy - y0, j = y0 * hx + x0, bl = a => (a[j] * (1 - u) + a[j + 1] * u) * (1 - w) + (a[j + hx] * (1 - u) + a[j + hx + 1] * u) * w; g[o] = D.gw[i]; g[o + 1] = D.gg[i]; g[o + 2] = bl(D.gd); g[o + 3] = bl(D.gl); }

  const out = { N, NT, info, tw, th, walls: W.done(), quads: U.done(), props: P.done(), wallAt, quadAt, propAt, cstart, zmax, lm: LA, landmarks: meta.landmarks, names: meta.names, film: meta.film, geo: meta.geo, decks: decks.done(), roadG: rga, roadGc: rgc, roadH: rha, roadHc: rhc, cars: CA, carsC: cc, lamps: LP, lampsC: lc, trees: TA, treesC: tstart, ground: g, GX, GY, H: D.H.slice(), src: D.src.slice(), ty: D.ty.slice() };
  post('ready', { out }, [...new Set(Object.values(out).map(v => v instanceof ArrayBuffer ? v : v && v.buffer).filter(b => b instanceof ArrayBuffer))]);
}
function convex4(X, Y) { for (let i = 0; i < 4; i++) { const a = i, b = (i + 1) % 4, c = (i + 2) % 4; if ((X[b] - X[a]) * (Y[c] - Y[b]) - (Y[b] - Y[a]) * (X[c] - X[b]) <= 0) return false; } return true; }
// smallest box around a ring: centre, unit axis of the long side, long and short size (in 0.15 m units)
function obb(X, Y, n) {
  let best = 1e18, R = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let ux = X[j] - X[i], uy = Y[j] - Y[i]; const l = Math.hypot(ux, uy); if (l < 1) continue; ux /= l; uy /= l;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < n; k++) { const p = X[k] * ux + Y[k] * uy, q = -X[k] * uy + Y[k] * ux; if (p < a0) a0 = p; if (p > a1) a1 = p; if (q < b0) b0 = q; if (q > b1) b1 = q; }
    const A = (a1 - a0) * (b1 - b0); if (A < best) { best = A; const c = (a0 + a1) / 2, d = (b0 + b1) / 2; R = [c * ux - d * uy, c * uy + d * ux, ux, uy, a1 - a0, b1 - b0]; }
  }
  if (!R) return [X[0], Y[0], 1, 0, 6, 6]; if (R[4] < R[5]) R = [R[0], R[1], -R[3], R[2], R[5], R[4]]; return R;
}
function roof(b, rk, [cx, cy, ux, uy, LW, SW], s, quad, h) { // gable, hip or saw-tooth roofs over the box
  const sw = SW * Q, lw = LW * Q, one = (px, py, d, rise, hip, over, mg) => {
    const w = LW / 2 + over / Q, q = d / 2 + over / Q, P = (a, c) => [px + a * ux - c * uy, py + a * uy + c * ux], z = rise * 10, K = [P(-w, -q), P(w, -q), P(w, q), P(-w, q)], R = [P(-w + hip, 0), P(w - hip, 0)];
    quad(b, 3, 5 | (hip ? 10 : 10), [...K[0], ...K[1], ...R[1], ...R[0]], [0, 0, z, z]); quad(b, 3, 15, [...K[2], ...K[3], ...R[0], ...R[1]], [0, 0, z, z]);
    quad(b, mg, 1, [...K[1], ...K[2], ...R[1], ...R[1]], [0, 0, z, z]); quad(b, mg, 1, [...K[3], ...K[0], ...R[0], ...R[0]], [0, 0, z, z]);
  };
  if (rk === 2) one(cx, cy, SW, Math.min(3.2, Math.max(.5, sw * (.13 + .16 * s))), 0, .25, 1);
  else if (rk === 3) one(cx, cy, SW, Math.min(5.5, Math.max(.8, sw * (.2 + .12 * s))), Math.min(SW / 2, LW / 2 - 1), .4, 3);
  else { const nb = Math.min(14, Math.max(2, Math.round(sw / 17))), d = SW / nb; for (let i = 0; i < nb; i++) { const o = (i - (nb - 1) / 2) * d; one(cx - o * uy, cy + o * ux, d, d * Q * .13, 0, .05, 1); } }
}
function furniture(b, t, [cx, cy, ux, uy, LW, SW], h, s1, s2, prop) { // stair cabins, water tanks, plant rooms
  const lw = LW * Q, sw = SW * Q, a = Math.atan2(uy, ux), r = i => rnd(b * 16 + i + 100);
  if (t === 0) {
    if (h > 7.5 && lw > 7 && r(0) < .72) { const o = (r(1) < .5 ? -1 : 1) * (.12 + .24 * r(2)) * LW, hb = 2.3 + .7 * r(3), w = Math.min(2.6 + 2.2 * r(4), lw * .4), d = Math.min(sw * .82, 3.6), x = cx + ux * o, y = cy + uy * o; prop(b, 5, x, y, h, w, d, hb, a); if (r(5) < .62) { const k = (r(6) - .5) * d * .4 / Q; prop(b, 6, x - uy * k, y + ux * k, h + hb + .3, 1.25 + .3 * r(7), 1.25 + .3 * r(7), 1.4, a); } }
    if (lw > 9 && r(8) < .30) prop(b, 7, cx - ux * LW * .27, cy - uy * LW * .27, h + 2.1, lw * .32, sw * .9, .15, a);
  } else if (t !== 2 && lw * sw > 120 && h > 12) {
    const o = (r(0) - .5) * LW * .3; prop(b, 5, cx + ux * o, cy + uy * o, h, Math.min(50, lw * (.18 + .2 * r(1))), Math.min(50, sw * (.3 + .3 * r(2))), 2.8 + 2.5 * r(3) + (h > 60 ? 3 : 0), a);
    if (lw * sw > 220) for (let k = 0; k < 3; k++) { const p = (r(4 + k * 3) - .5) * LW * .6, q = (r(5 + k * 3) - .5) * SW * .55; prop(b, k & 1 ? 6 : 5, cx + ux * p - uy * q, cy + uy * p + ux * q, h, 1.4 + 2.6 * r(6 + k * 3), 1.4 + 2 * r(7 + k), 1.2 + r(8 + k), a); }
  }
}
