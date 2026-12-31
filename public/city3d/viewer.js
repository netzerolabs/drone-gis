// Interactive city: camera, streaming of the 300 m cells, looks and wipes, building replay, places, picking.
{
const $ = id => document.getElementById(id), T = window.CITY_TEST || {};
const cv = $('gl'), ov = $('ov'), g2 = ov.getContext('2d');
const gl = cv.getContext('webgl2', { antialias: !T.noaa, stencil: true, depth: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!T.keep });
const DOMX = 9600, DOMY = 9800, NX = 32, NY = 33, CH = 300, Q = .15, NOB = 0x3ffff, D2R = Math.PI / 180;
const [SCAN, BLOCK, DAY, RAIN, SUNSET, NIGHT, DATA, GOM, SONMAI, ANIME] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const NAMES = ['Quét', 'Khối xám', 'Nắng sớm', 'Mưa chiều', 'Hoàng hôn', 'Đêm', 'Độ cao', 'Gốm men lam', 'Sơn mài', 'Anime'];
const STRIPS = [BLOCK, DAY, RAIN, SUNSET, NIGHT, SONMAI, GOM, ANIME];
const coarse = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const HI = T.hi ?? !(coarse || Math.min(innerWidth, innerHeight) < 620);
const OPT = { taps: HI ? 4 : 1, march: HI ? 10 : 7, S0: HI ? 4096 : 2048, S1: HI ? 2048 : 1536, city: HI ? 4096 : 2048 };
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const eio = u => { u = clamp(u, 0, 1); return u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2; }, eout = u => 1 - (1 - clamp(u, 0, 1)) ** 3;
const vn = (n, d = 0) => n.toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
const hs = x => { x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16; return x >>> 0; }, hf = x => (hs(x) >>> 8) / 16777216;

// ---------------------------------------------------------------- places (map metres), framing: heading, tilt, distance, height of the aim point
const PLACES = [
  ['bitexco', 'Bitexco', 5081, 1590, 262.5, 8, 13, 760, 120], ['cho-ben-thanh', 'Chợ Bến Thành', 4476, 1180, 24, 62, 30, 420, 6], ['nguyen-hue', 'UBND, phố đi bộ Nguyễn Huệ', 4473, 1772, 41, 118, 20, 560, 12], ['nha-hat', 'Nhà hát Thành phố', 4646, 1930, 28, -52, 26, 330, 8],
  ['duc-ba', 'Nhà thờ Đức Bà', 4116, 1911, 60.5, 28, 24, 420, 16], ['dinh-doc-lap', 'Dinh Độc Lập', 3960, 1441, 26, -38, 24, 520, 8], ['saigon-centre', 'Saigon Centre', 4692, 1443, 193.7, 24, 15, 640, 90], ['marina', 'Saigon Marina IFC', 4659, 2729, 240, 38, 14, 720, 110],
  ['cau-ba-son', 'Cầu Ba Son', 5069, 2667, 113, -24, 13, 720, 40], ['cau-di-bo', 'Cầu đi bộ', 5266, 2079, 31, -20, 17, 520, 10], ['thao-cam-vien', 'Thảo Cầm Viên', 4072, 3011, 14, 40, 26, 720, 0], ['sala', 'Khu Sala, Thủ Thiêm', 6649, 2836, 30, -62, 17, 1500, 20],
  ['landmark-81', 'Landmark 81', 4955, 4789, 461.2, 16, 11, 1010, 210], ['cau-sai-gon', 'Cầu Sài Gòn', 5122, 5485, 16, 58, 17, 900, 10], ['thao-dien', 'Thảo Điền', 5856, 6664, 20, -140, 20, 1500, 10], ['thanh-da', 'Bán đảo Thanh Đa', 3545, 6215, 20, 170, 26, 2600, 0]];
const TAGS = [['Bitexco', 5081, 1590, 262.5, '262,5 m', 9], ['Landmark 81', 4955, 4789, 461.2, '461,2 m', 10], ['Cầu Ba Son', 5069, 2667, 113, '113 m', 8], ['Saigon Marina IFC', 4659, 2729, 240, '240 m', 7], ['Saigon Centre', 4692, 1443, 193.7, '193,7 m', 6], ['Nhà thờ Đức Bà', 4116, 1911, 60.5, '60,5 m', 6], ['Chợ Bến Thành', 4476, 1180, 26.5, '', 6], ['Dinh Độc Lập', 3960, 1441, 26, '', 5], ['Nhà hát Thành phố', 4646, 1930, 28, '', 4], ['UBND Thành phố', 4473, 1772, 41, '', 3], ['Cầu đi bộ', 5266, 2079, 31, '', 5], ['Thảo Cầm Viên', 4072, 3011, 15, '', 3], ['Cầu Sài Gòn', 5122, 5485, 18, '', 4], ['Thảo Điền', 5856, 6664, 25, '', 4], ['Khu Sala', 6649, 2836, 30, '', 4], ['Bán đảo Thanh Đa', 3545, 6215, 12, '', 4]];

// ---------------------------------------------------------------- state
let City = null, look = DAY, W = 1, H = 1, res = 1, frameNo = 0, now0 = performance.now(), clock = 0;
const cam = { x: 4870, y: 2900, z: 0, yaw: 3, pitch: 9, dist: 2050, fov: 62 }, V = {};          // aim point, heading, tilt, distance
const aim = { ...cam }; let fly = null, spin = 0, curved = 1, curveNow = 1, labels = true, split = null, strips = null, wipe = null, replay = null, film = null, picked = null, lift = 0;
let OW = 1, OH = 1, OK = 1;            // overlay canvas: size, and its pixels per css pixel

// ---------------------------------------------------------------- WebGL helpers
const par = gl && gl.getExtension('KHR_parallel_shader_compile'), PR = new Map();
function compile(vs, fs) { const p = gl.createProgram(), a = gl.createShader(gl.VERTEX_SHADER), b = gl.createShader(gl.FRAGMENT_SHADER); gl.shaderSource(a, vs); gl.shaderSource(b, fs); gl.compileShader(a); gl.compileShader(b); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); return { p, a, b, u: {}, ok: false }; }
function ready(o) { if (o.ok) return true; if (par && !gl.getProgramParameter(o.p, par.COMPLETION_STATUS_KHR)) return false; if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) { const m = [gl.getShaderInfoLog(o.a), gl.getShaderInfoLog(o.b), gl.getProgramInfoLog(o.p)].join('\n'); console.error('SHADER', o.key, m); throw new Error('shader ' + o.key + ' ' + m.slice(0, 600)); } o.ok = true; return true; }
function loc(o, n) { return n in o.u ? o.u[n] : (o.u[n] = gl.getUniformLocation(o.p, n)); }
function prog(key, make) { let o = PR.get(key); if (!o) { o = compile(...make()); o.key = key; PR.set(key, o); } return o; }
const city = (l, k, b) => prog(`${l}/${k}/${b ? 1 : 0}`, () => citySource(l, k, { shadows: LK[l].E > 0, taps: OPT.taps, march: OPT.march, band: b }));
const sky = l => prog('sky' + l, () => skySource(l, { shadows: false, taps: 1, march: 1 }));
const KINDS = [0, 1, 2, 3, 4, 5, 6, 7];
const need = (l, b) => { let ok = true; for (const k of KINDS) { const o = city(l, k, b); if (!ready(o)) ok = false; } if (!ready(sky(l))) ok = false; return ok; };
function tex(w, h, int, fmt, type, data, filt, wrap, mip) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, int, w, h, 0, fmt, type, data); if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return t; }
function buf(d) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; }
const bind = (u, t) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); };

// attribute layouts: [location, size, type, integer?, offset]
const US = 0x1403, UB = 0x1401, UI = 0x1405, SS = 0x1402, SB = 0x1400;
const LAY = { 0: [12, [[0, 4, US, 0], [1, 1, UI, 8]]], 1: [24, [[0, 4, US, 0], [1, 4, US, 8], [2, 4, UB, 16], [3, 1, UI, 20]]], 2: [32, [[0, 3, SS, 0], [1, 3, SS, 6], [2, 3, SS, 12], [3, 3, SS, 18], [4, 2, US, 24], [5, 3, UB, 28]]], 4: [28, [[0, 4, US, 0], [1, 4, US, 8], [2, 4, UB, 16], [3, 3, US, 20]]], 5: [8, [[1, 2, US, 0], [2, 2, UB, 4], [3, 1, US, 6]]], 6: [16, [[0, 4, US, 0], [1, 2, UB, 8], [2, 2, SB, 10], [3, 1, UI, 12]]], 7: [16, [[0, 4, US, 0], [1, 4, UB, 8], [2, 1, UI, 12]]], 8: [8, [[0, 4, US, 0]]] };
const VAO = {}, MODE = { 0: [5, 4], 1: [5, 4], 2: [5, 4], 4: [5, 4], 5: [4, 0], 6: [4, 30], 7: [4, 30] };
function stream(kind, b, key, mesh) { const v = gl.createVertexArray(); gl.bindVertexArray(v); let ix = 0; if (mesh) { buf(mesh.v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.i, gl.STATIC_DRAW); ix = mesh.i.length; } for (const [l] of LAY[kind][1]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); } VAO[key] = { v, b, kind, ix }; gl.bindVertexArray(null); }
function point(s, first) { const [st, at] = LAY[s.kind]; gl.bindBuffer(gl.ARRAY_BUFFER, s.b); for (const [l, n, t, o] of at) gl.vertexAttribIPointer(l, n, t, st, first * st + o); }
function draw(key, first, n) { const s = VAO[key]; if (n <= 0) return; point(s, first); if (s.ix) gl.drawElementsInstanced(gl.TRIANGLES, s.ix, gl.UNSIGNED_SHORT, 0, n); else gl.drawArraysInstanced(MODE[s.kind][0], 0, MODE[s.kind][1], n); stats.tri += n * (s.ix ? s.ix / 3 : s.kind > 5 ? 10 : 2); stats.calls++; }
const stats = { tri: 0, calls: 0 };

// ---------------------------------------------------------------- camera
function view(c, w = W, h = H) {
  const o = {}, y = c.yaw * D2R; o.F = [Math.sin(y), Math.cos(y)]; o.R = [o.F[1], -o.F[0]]; o.asp = w / h; o.w = w; o.h = h;
  if (c.eye) { [o.x, o.y, o.z] = c.eye; o.K = 1 / (5000 * Math.max(1, o.z / 600)); o.pit = c.pit * D2R; }
  else {
    const p = c.pitch * D2R, g = Math.cos(p) * c.dist; o.x = c.x - o.F[0] * g; o.y = c.y - o.F[1] * g; o.z = Math.max(5, c.z + Math.sin(p) * c.dist + lift);
    o.K = curveNow / (5000 * Math.max(1, o.z / 600)) * (1 - sstep(1500, 4200, o.z)) * (1 - sstep(30, 62, c.pitch)); const q = local(o, c.x, c.y, c.z); o.pit = Math.atan2(q[2], Math.max(q[1], 1e-3));
  }
  o.t = Math.tan((w < h ? Math.min(74, c.fov * 1.14) : c.fov) * D2R / 2); const cp = Math.cos(o.pit), sp = Math.sin(o.pit), n = clamp(o.z * .04, 1.5, 40), fa = 24000, r = (c.roll || 0) * D2R, cr = Math.cos(r), sr = Math.sin(r);
  const R0 = [1, 0, 0], U0 = [0, -sp, cp], R = R0.map((v, i) => v * cr + U0[i] * sr), U = U0.map((v, i) => v * cr - R0[i] * sr), Fv = [0, cp, sp], tx = o.t * o.asp, a = (fa + n) / (fa - n);
  o.m = new Float32Array([R[0] / tx, U[0] / o.t, a * Fv[0], Fv[0], R[1] / tx, U[1] / o.t, a * Fv[1], Fv[1], R[2] / tx, U[2] / o.t, a * Fv[2], Fv[2], 0, 0, -2 * fa * n / (fa - n), 0]); o.Rv = R; o.Uv = U; o.Fv = Fv; o.tx = tx; o.pix = 2 * o.t / h; return o;
}
function local(o, x, y, z) { const dx = x - o.x, dy = y - o.y, a = dx * o.F[0] + dy * o.F[1], l = dx * o.R[0] + dy * o.R[1]; if (o.K < 1e-7) return [l, a, z - o.z]; const t = a * o.K, s = Math.sin(t), c = Math.cos(t), h = Math.sin(t / 2); return [l, s / o.K - z * s, 2 * h * h / o.K + z * c - o.z]; }
function proj(o, x, y, z) { const p = local(o, x, y, z), d = p[0] * o.Fv[0] + p[1] * o.Fv[1] + p[2] * o.Fv[2]; if (d < 2) return null; return [(.5 + .5 * (p[0] * o.Rv[0] + p[1] * o.Rv[1] + p[2] * o.Rv[2]) / d / o.tx) * o.w, (.5 - .5 * (p[0] * o.Uv[0] + p[1] * o.Uv[1] + p[2] * o.Uv[2]) / d / o.t) * o.h, d]; }
function ground(o, px, py) { // map point under a pixel, on the rolled-up ground
  const u = (px / o.w * 2 - 1) * o.tx, v = (1 - py / o.h * 2) * o.t, d = [0, 1, 2].map(i => o.Fv[i] + o.Rv[i] * u + o.Uv[i] * v), K = o.K, h = o.z, a = K * (d[1] * d[1] + d[2] * d[2]), b = -2 * d[2] * (1 - h * K), c = h * (h * K - 2), D = Math.sqrt(Math.max(0, b * b - 4 * a * c));
  let s = b > 0 ? -2 * c / (b + D) : a > 1e-12 ? (-b + D) / (2 * a) : 1e9; s = Math.min(s, 14000); const w = d[1] * s, t = K > 1e-7 ? Math.atan2(w * K, 1 - K * (d[2] * s + h)) / K : w, l = d[0] * s; return [o.x + o.R[0] * l + o.F[0] * t, o.y + o.R[1] * l + o.F[1] * t];
}
function freeFrom(o, c) { let py = o.h / 2, g, D; do { g = ground(o, o.w / 2, py); D = Math.hypot(g[0] - o.x, g[1] - o.y); py += o.h * .03; } while (D > Math.max(2600, o.z * 9) && py < o.h * .92); return { x: clamp(g[0], 0, DOMX), y: clamp(g[1], 0, DOMY), z: 0, yaw: c.yaw, pitch: clamp(Math.atan2(o.z, D) / D2R, 4, 89), dist: Math.hypot(D, o.z), fov: 62, roll: 0 }; }
const roofAt = (x, y) => { if (!City || !City.hm) return 0; const [n, m, a] = City.hm, i = x / DOMX * n | 0, j = y / DOMY * m | 0; return i < 0 || j < 0 || i >= n || j >= m ? 0 : a[j * n + i]; };

// ---------------------------------------------------------------- visible cells
const vis = new Int32Array(NX * NY), visD = new Float32Array(NX * NY);
function cull(o, rc, band) {
  let n = 0; const xl = (rc[0] * 2 - 1) * o.tx, xr = (rc[2] * 2 - 1) * o.tx, yb = (rc[1] * 2 - 1) * o.t, yt = (rc[3] * 2 - 1) * o.t, kl = Math.hypot(1, xl), kr = Math.hypot(1, xr), kb = Math.hypot(1, yb), kt = Math.hypot(1, yt);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const c = j * NX + i, zm = City.zmax[c], cx = i * CH + 150, cy = j * CH + 150, r = Math.hypot(222, zm / 2);
    if (band) { const d = Math.hypot(cx - band[0], cy - band[1]); if (d + 230 < band[2] || d - 230 > band[3]) continue; }
    const p = local(o, cx, cy, zm / 2), d = p[1] * o.Fv[1] + p[2] * o.Fv[2]; if (d < -r || d > 15000) continue;
    const x = p[0] * o.Rv[0] + p[1] * o.Rv[1] + p[2] * o.Rv[2], y = p[0] * o.Uv[0] + p[1] * o.Uv[1] + p[2] * o.Uv[2];
    if ((x - xl * d) < -r * kl || (x - xr * d) > r * kr || (y - yb * d) < -r * kb || (y - yt * d) > r * kt) continue;
    vis[n] = c; visD[c] = Math.max(1, d - 150); n++;
  }
  const a = vis.subarray(0, n); a.sort((p, q) => visD[p] - visD[q]); return a;
}
const NEAR = HI ? 1 : .62;
const lod = d => HI ? mix(1, .55, sstep(3600, 8000, d)) : mix(1, .38, sstep(1500, 5200, d));
function runs(list, count, emit) { // neighbouring cells drawn whole become one call
  let s = -1, e = -1; for (let k = 0; k < list.length; k++) { const [a, b] = count(list[k]); if (b <= a) continue; if (a === e) e = b; else { if (e > s) emit(s, e - s); s = a; e = b; } } if (e > s) emit(s, e - s);
}

// ---------------------------------------------------------------- shadows: one map of the whole city per sun, one sharper map near the camera
const SH = new Map(); let shUse = 0;
function depthTex(n, bits) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, bits === 16 ? gl.DEPTH_COMPONENT16 : gl.DEPTH_COMPONENT24, n, n); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return { t, f, n }; }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function lightMat(S, c, ru, rv) { const U = nrm(cross([0, 0, 1], S)), Vv = cross(S, U), rs = 9000, cu = dot(c, U), cvv = dot(c, Vv), cs = dot(c, S); return { U, V: Vv, cu, cv: cvv, ru, rv, m: new Float32Array([U[0] / ru, Vv[0] / rv, -S[0] / rs, 0, U[1] / ru, Vv[1] / rv, -S[1] / rs, 0, U[2] / ru, Vv[2] / rv, -S[2] / rs, 0, -cu / ru, -cvv / rv, cs / rs, 1]) }; }
const toTex = m => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) { o[c * 4] = m[c * 4] * .5 + m[c * 4 + 3] * .5; o[c * 4 + 1] = m[c * 4 + 1] * .5 + m[c * 4 + 3] * .5; o[c * 4 + 2] = m[c * 4 + 2] * .5 + m[c * 4 + 3] * .5; o[c * 4 + 3] = m[c * 4 + 3]; } return o; };
const depthProg = k => prog('depth' + k, () => [HEAD + `#define K ${k}\n` + VS_COMMON + VS[k], FS_DEPTH]);
function flatUniforms(p, m) { gl.useProgram(p.p); gl.uniformMatrix4fv(loc(p, 'uVP'), false, m); gl.uniform3f(loc(p, 'uCam'), 0, 0, 0); gl.uniform2f(loc(p, 'uF'), 0, 1); gl.uniform1f(loc(p, 'uK'), 0); gl.uniform4f(loc(p, 'uWave'), 0, 0, -1, 1); gl.uniform1i(loc(p, 'uInfo'), 0); gl.uniform2fv(loc(p, 'uOrg[0]'), City.org); gl.uniform1i(loc(p, 'uFirst'), City.N); }
function shadowPass(fb, L, near) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb.f); gl.viewport(0, 0, fb.n, fb.n); gl.disable(gl.SCISSOR_TEST); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 2.5); bind(0, City.tInfo);
  const list = []; for (let c = 0; c < NX * NY; c++) { if (!near) { list.push(c); continue; } const x = (c % NX) * CH + 150, y = (c / NX | 0) * CH + 150, zm = City.zmax[c]; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < 8; i++) { const p = [x + (i & 1 ? 160 : -160), y + (i & 2 ? 160 : -160), i & 4 ? zm : 0], u = dot(p, L.U) - L.cu, v = dot(p, L.V) - L.cv; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } if (u1 > -L.ru && u0 < L.ru && v1 > -L.rv && v0 < L.rv) list.push(c); }
  const go = (k, key, count) => { const p = depthProg(k); if (!p.ok) ready(p); flatUniforms(p, L.m); gl.bindVertexArray(VAO[key].v); runs(list, count, (a, n) => draw(key, a, n)); };
  const C = City; go(0, 'walls', c => [C.wallAt[C.cstart[c]], C.wallAt[C.cstart[c + 1]]]); go(1, 'quads', c => [C.quadAt[C.cstart[c]], C.quadAt[C.cstart[c + 1]]]); if (near) { go(5, 'treesLo', c => [C.treesC[c], C.treesC[c + 1]]); go(7, 'props', c => [C.propAt[C.cstart[c]], C.propAt[C.cstart[c + 1]]]); }
  { const p = depthProg(2); if (!p.ok) ready(p); flatUniforms(p, L.m); gl.bindVertexArray(VAO.lm.v); draw('lm', 0, C.LQ); } { const p = depthProg(1); flatUniforms(p, L.m); gl.bindVertexArray(VAO.decks.v); draw('decks', 0, C.DQ); }
  gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindVertexArray(null);
}
function sunMaps(l, o, still) {
  const S = LK[l].sun, key = S.map(v => v.toFixed(3)).join(); let s = SH.get(key);
  if (!s) { if (SH.size >= (strips || film ? 4 : 2)) { const old = [...SH.entries()].sort((a, b) => a[1].use - b[1].use)[0]; SH.delete(old[0]); s = old[1]; s.far = null; s.near = null; } else s = { a: depthTex(OPT.S0, 16), b: depthTex(OPT.S1, 24) }; SH.set(key, s); }
  s.use = ++shUse;
  if (!s.far) { const c = [DOMX / 2, DOMY / 2, 0], L0 = lightMat(S, c, 1, 1); let ru = 0, rv = 0; for (let i = 0; i < 8; i++) { const p = [i & 1 ? DOMX : 0, i & 2 ? DOMY : 0, i & 4 ? 480 : 0]; ru = Math.max(ru, Math.abs(dot(p, L0.U) - L0.cu)); rv = Math.max(rv, Math.abs(dot(p, L0.V) - L0.cv)); } const L = lightMat(S, c, ru, rv); shadowPass(s.a, L, false); s.far = toTex(L.m); }
  const r = clamp(o.z * 1.7 + 260, 380, 1700), st = sstep(38, 66, -o.pit / D2R), cx = mix(o.x + o.F[0] * r * .74, cam.x, st), cy = mix(o.y + o.F[1] * r * .74, cam.y, st);
  if (!s.near || (!still && (Math.hypot(cx - s.nx, cy - s.ny) > s.nr * .16 || Math.abs(r / s.nr - 1) > .3))) { const el = S[2], L = lightMat(S, [cx, cy, 0], r, r * Math.max(.3, el) + 150); shadowPass(s.b, L, true); s.near = toTex(L.m); s.nx = cx; s.ny = cy; s.nr = r; shDone++; }
  return s;
}

// ---------------------------------------------------------------- one pass = one look inside a rectangle of the screen and, for ground sweeps, a ring of the map
function setCommon(p, o, l, ps) {
  gl.useProgram(p.p); gl.uniformMatrix4fv(loc(p, 'uVP'), false, o.m); gl.uniform3f(loc(p, 'uCam'), o.x, o.y, o.z); gl.uniform2f(loc(p, 'uF'), o.F[0], o.F[1]); gl.uniform1f(loc(p, 'uK'), o.K); gl.uniform1f(loc(p, 'uT'), clock % 3600); gl.uniform1f(loc(p, 'uPix'), o.pix);
  const w = ps.wave || [0, 0, -1, 1, 1, 1, 0]; gl.uniform4f(loc(p, 'uWave'), w[0], w[1], w[2], w[3]); gl.uniform4f(loc(p, 'uWav2'), w[4], w[5], w[6], 0); const s = ps.scan || [0, 0, -1]; gl.uniform4f(loc(p, 'uScan'), s[0], s[1], s[2], 0); if (ps.band) gl.uniform4f(loc(p, 'uBand'), ...ps.band);
  gl.uniform1f(loc(p, 'uFlash'), l === RAIN ? flash : 0); gl.uniform1f(loc(p, 'uLine'), clamp(devicePixelRatio * res * .95, 1, 2.2)); gl.uniform1i(loc(p, 'uInfo'), 0); gl.uniform1i(loc(p, 'uNoise'), 1); gl.uniform1i(loc(p, 'uGround'), 2); gl.uniform1i(loc(p, 'uCity'), 3); gl.uniform1i(loc(p, 'uS0'), 4); gl.uniform1i(loc(p, 'uS1'), 5); gl.uniform2f(loc(p, 'uRes'), 1 / W, 1 / H);
  if (ps.sun) { gl.uniformMatrix4fv(loc(p, 'uL0'), false, ps.sun.far); gl.uniformMatrix4fv(loc(p, 'uL1'), false, ps.sun.near); }
}
let flash = 0;
function pass(o, ps) {
  const l = ps.look, C = City, r = ps.rect || [0, 0, 1, 1], b = !!ps.band; if (r[2] - r[0] < 1e-4 || r[3] - r[1] < 1e-4) return;
  gl.enable(gl.SCISSOR_TEST); const X0 = Math.round(r[0] * W), X1 = Math.round(r[2] * W), Y0 = Math.round(r[1] * H), Y1 = Math.round(r[3] * H); gl.scissor(X0, Y0, X1 - X0, Y1 - Y0);
  const list = cull(o, r, ps.band), near = [], mid = []; for (const c of list) { if (visD[c] < 1500 * NEAR) near.push(c); if (visD[c] < (HI ? 7000 : 3400)) mid.push(c); }
  const flat = list.slice().sort(), front = list.length > 28 ? [...list.subarray(0, 28), ...list.slice(28).sort()] : list; mid.sort((a, b) => a - b);
  if (ps.sun) { bind(4, ps.sun.a.t); bind(5, ps.sun.b.t); } else { bind(4, C.dummy.t); bind(5, C.dummy.t); }
  const P = k => { const p = city(l, k, b); setCommon(p, o, l, ps); return p; }, few = (at, c) => { const a = C.cstart[c], n = C.cstart[c + 1] - a; return [at[a], at[a + Math.ceil(n * lod(visD[c]))]]; };
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST);
  gl.disable(gl.CULL_FACE); { const p = P(2); gl.uniform2fv(loc(p, 'uOrg[0]'), C.org); gl.uniform1i(loc(p, 'uFirst'), C.N); gl.bindVertexArray(VAO.lm.v); draw('lm', 0, C.LQ); }
  gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
  P(0); gl.bindVertexArray(VAO.walls.v); runs(front, c => few(C.wallAt, c), (a, n) => draw('walls', a, n));
  P(1); gl.bindVertexArray(VAO.quads.v); runs(front, c => few(C.quadAt, c), (a, n) => draw('quads', a, n)); gl.disable(gl.CULL_FACE); gl.bindVertexArray(VAO.decks.v); draw('decks', 0, C.DQ); gl.enable(gl.CULL_FACE);
  if (near.length) { P(7); gl.bindVertexArray(VAO.props.v); runs(near, c => [C.propAt[C.cstart[c]], C.propAt[C.cstart[c + 1]]], (a, n) => draw('props', a, n)); P(6); gl.bindVertexArray(VAO.cars.v); runs(near, c => [C.carsC[c], C.carsC[c + 1]], (a, n) => draw('cars', a, n)); }
  P(5); { const g = [[], [], []]; for (const c of mid) g[visD[c] < 380 * NEAR ? 0 : visD[c] < 1300 * NEAR ? 1 : 2].push(c); ['treesHi', 'treesLo', 'treesFar'].forEach((key, i) => { gl.bindVertexArray(VAO[key].v); runs(g[i], i < 2 ? c => [C.treesC[c], C.treesC[c + 1]] : c => { const a = C.treesC[c], n = C.treesC[c + 1] - a; return [a, a + Math.ceil(n * lod(visD[c] * 1.3))]; }, (a, n) => draw(key, a, n)); }); }
  // roads, then ground: the stencil keeps the first road that claimed a pixel and lets the ground fill the rest
  gl.enable(gl.STENCIL_TEST); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); gl.stencilFunc(gl.ALWAYS, 1, 255); P(4); gl.disable(gl.CULL_FACE); gl.bindVertexArray(VAO.roadH.v); runs(flat, c => [C.roadHc[c], C.roadHc[c + 1]], (a, n) => draw('roadH', a, n)); gl.stencilFunc(gl.NOTEQUAL, 1, 255); gl.bindVertexArray(VAO.roadG.v); runs(flat, c => [C.roadGc[c], C.roadGc[c + 1]], (a, n) => draw('roadG', a, n));
  gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); P(3); gl.bindVertexArray(C.empty); gl.drawArrays(gl.TRIANGLES, 0, 96 * 98 * 6); gl.disable(gl.STENCIL_TEST);
  if (!ps.band || ps.sky) { const p = sky(l); setCommon(p, o, l, ps); gl.uniform4f(loc(p, 'uRay'), o.tx, o.t, o.pit, 0); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  gl.depthMask(false); gl.enable(gl.BLEND);
  if (l === ANIME && !ps.band) { const p = prog('cloud', () => [VS_CLOUD, FS_CLOUD]); setCommon(p, o, l, ps); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 44); }
  const glow = l === NIGHT ? 1 : l === RAIN ? .42 : l === SUNSET ? .20 : 0;
  if (glow && !(ps.wave && ps.wave[2] >= 0)) { gl.blendFuncSeparate(gl.ONE_MINUS_DST_COLOR, gl.ONE, gl.ONE, gl.ONE); let p = prog('lamp', () => [VS_LAMP, FS_GLOW]); setCommon(p, o, l, ps); gl.uniform1f(loc(p, 'uH'), H / o.t); gl.uniform1f(loc(p, 'uGain'), glow * .62); gl.bindVertexArray(VAO.lamps.v); const far = flat.filter(c => visD[c] < (HI ? 6500 : 4200)); const pts = (key, at) => runs(far, at, (a, n) => { point(VAO[key], a); gl.drawArraysInstanced(gl.POINTS, 0, 1, n); }); pts('lamps', c => [C.lampsC[c], C.lampsC[c + 1]]); if (l !== SUNSET) { p = prog('beam', () => [VS_BEAM, FS_GLOW]); setCommon(p, o, l, ps); gl.uniform1f(loc(p, 'uH'), H / o.t); gl.uniform1f(loc(p, 'uGain'), glow * .72); gl.bindVertexArray(VAO.cars.v); pts('cars', c => [C.carsC[c], C.carsC[c + 1]]); } }
  if (l === RAIN && !ps.band) { const p = prog('rain', () => [VS_FULL, FS_RAINS]); gl.useProgram(p.p); gl.uniform1f(loc(p, 'uT'), clock % 3600); gl.uniform2f(loc(p, 'uRes'), W, H); gl.disable(gl.DEPTH_TEST); gl.blendFuncSeparate(gl.ONE_MINUS_DST_COLOR, gl.ONE, gl.ZERO, gl.ONE); gl.bindVertexArray(C.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  gl.disable(gl.BLEND); gl.depthMask(true); gl.bindVertexArray(null);
}

// ---------------------------------------------------------------- glow: only frames that hold a glowing look go through these targets
const GLOWS = [SCAN, RAIN, SUNSET, NIGHT]; let PP = null; const half = gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
function target(w, h, hdr) { const t = tex(w, h, hdr ? gl.RGBA16F : gl.RGBA8, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null, gl.LINEAR, gl.CLAMP_TO_EDGE), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; }
function glowTargets() {
  if (PP && PP.w === W && PP.h === H) return PP; if (PP) { for (const q of [PP.full, PP.a, PP.b, PP.c, PP.d]) { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); } gl.deleteRenderbuffer(PP.col); gl.deleteRenderbuffer(PP.dep); gl.deleteFramebuffer(PP.ms); }
  const n = T.noaa ? 0 : Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), w = Math.max(1, W >> 2), h = Math.max(1, H >> 2), hd = !!half; PP = { w: W, h: H, full: target(W, H), a: target(w, h, hd), b: target(w, h, hd), c: target(w >> 1 || 1, h >> 1 || 1, hd), d: target(w >> 1 || 1, h >> 1 || 1, hd), ms: gl.createFramebuffer(), col: gl.createRenderbuffer(), dep: gl.createRenderbuffer() };
  gl.bindRenderbuffer(gl.RENDERBUFFER, PP.col); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, W, H); gl.bindRenderbuffer(gl.RENDERBUFFER, PP.dep); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH24_STENCIL8, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, PP.ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, PP.col); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, PP.dep); return PP;
}
function glow() {
  const P = PP, full = (key, fs, dst, a, dx, dy, b, c) => { const p = prog(key, () => [VS_FULL, fs]); ready(p); gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : W, dst ? dst.h : H); gl.useProgram(p.p); bind(6, a.t); gl.uniform1i(loc(p, 'uA'), 6); gl.uniform2f(loc(p, 'uD'), dx, dy); if (b) { bind(7, b.t); bind(8, c.t); gl.uniform1i(loc(p, 'uB'), 7); gl.uniform1i(loc(p, 'uC'), 8); } gl.drawArrays(gl.TRIANGLES, 0, 3); };
  gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, P.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.full.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_STENCIL_ATTACHMENT]); gl.bindVertexArray(City.empty);
  full('bright', FS_BRIGHT, P.a, P.full, 2 / W, 2 / H); full('blur', FS_BLUR, P.b, P.a, 1 / P.a.w, 0); full('blur', FS_BLUR, P.a, P.b, 0, 1 / P.a.h); full('blur', FS_BLUR, P.c, P.a, 1.4 / P.c.w, 0); full('blur', FS_BLUR, P.d, P.c, 0, 1.4 / P.c.h); full('blur', FS_BLUR, P.c, P.d, 2.6 / P.c.w, 0); full('blur', FS_BLUR, P.d, P.c, 0, 2.6 / P.c.h); full('mix', FS_MIX, null, P.full, 0, 0, P.a, P.d); gl.bindVertexArray(null);
}

// ---------------------------------------------------------------- data arrives from the worker
function crown(sub) { // unit crown for the trees: sub 0 eight sides, 1 twenty, 2 eighty
  const t = (1 + Math.sqrt(5)) / 2; let V, F; if (!sub) { V = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; F = [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [1, 0, 5], [2, 1, 5], [3, 2, 5], [0, 3, 5]]; }
  else { V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(nrm); F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]; }
  if (sub > 1) { const M = new Map(), mid = (a, b) => { const k = a < b ? a * 100 + b : b * 100 + a; if (!M.has(k)) { M.set(k, V.length); V.push(nrm(V[a].map((v, i) => v + V[b][i]))); } return M.get(k); }; F = F.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]; }); }
  return { v: new Float32Array(V.flat()), i: new Uint16Array(F.flat()) };
}
function upload(o) {
  const C = City = { ...o }; C.LQ = o.lm.byteLength / 32; C.DQ = o.decks.byteLength / 24; C.org = new Float32Array(30); o.landmarks.forEach((l, i) => { C.org[i * 2] = l.o[0] + 4800; C.org[i * 2 + 1] = l.o[1] + 900; }); C.zmax = o.zmax.map(z => Math.max(z, 14)); C.nameOf = new Map(o.names); C.H = o.H;
  const r = new Uint8Array(65536); for (let i = 0; i < 65536; i++) r[i] = hs(i + 1) & 255;
  C.tInfo = tex(o.tw, o.th, gl.RGBA32UI, gl.RGBA_INTEGER, gl.UNSIGNED_INT, o.info, gl.NEAREST, gl.CLAMP_TO_EDGE); C.tNoise = tex(256, 256, gl.R8, gl.RED, gl.UNSIGNED_BYTE, r, gl.LINEAR, gl.REPEAT); C.tGround = tex(o.GX, o.GY, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, o.ground, gl.LINEAR, gl.CLAMP_TO_EDGE, true); C.ground = null; C.dummy = depthTex(1, 16);
  C.empty = gl.createVertexArray(); const tb = buf(o.trees), db = buf(o.decks);
  stream(0, buf(o.walls), 'walls'); stream(1, buf(o.quads), 'quads'); stream(1, db, 'decks'); stream(2, buf(o.lm), 'lm'); stream(4, buf(o.roadG), 'roadG'); stream(4, buf(o.roadH), 'roadH'); stream(5, tb, 'treesHi', crown(2)); stream(5, tb, 'treesLo', crown(1)); stream(5, tb, 'treesFar', crown(0)); stream(6, buf(o.cars), 'cars'); stream(7, buf(o.props), 'props'); stream(8, buf(o.lamps), 'lamps');
  C.wv = new DataView(o.walls); const n = 480, m = 490, hm = new Uint16Array(n * m); for (let b = 0; b < o.N; b++) { const h = o.H[b] / 10; for (let w = o.wallAt[b]; w < o.wallAt[b + 1]; w++) { const i = C.wv.getUint16(w * 12, true) * Q / 20 | 0, j = C.wv.getUint16(w * 12 + 2, true) * Q / 20 | 0, k = Math.min(m - 1, j) * n + Math.min(n - 1, i); if (h > hm[k]) hm[k] = h; } } for (const l of o.landmarks) { const i = (l.c[0] + 4800) / 20 | 0, j = (l.c[1] + 900) / 20 | 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) hm[(j + a) * n + i + b] = Math.max(hm[(j + a) * n + i + b], l.h); } C.hm = [n, m, hm];
  C.rank = o.H.slice().sort(); o.quads = o.props = o.roadG = o.roadH = o.cars = o.lamps = o.trees = o.lm = o.decks = null; bake();
}
function bake() { // heights from above, then open sky and mean height around every point
  const n = OPT.city, C = City, hT = tex(n, n, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR, gl.CLAMP_TO_EDGE), f = gl.createFramebuffer(), rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, n, n);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, hT, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); gl.viewport(0, 0, n, n); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); bind(0, C.tInfo);
  const m = new Float32Array([1 / 4800, 0, 0, 0, 0, 1 / 4900, 0, 0, 0, 0, -1 / 300, 0, -1, -1, 1, 1]); for (const k of [1, 2]) { const p = prog('height' + k, () => [HEAD + `#define K ${k}\n` + VS_COMMON + VS[k], FS_HEIGHT]); ready(p); flatUniforms(p, m); const key = k === 1 ? 'quads' : 'lm'; gl.bindVertexArray(VAO[key].v); draw(key, 0, k === 1 ? C.quadAt[C.N] : C.LQ); }
  gl.bindTexture(gl.TEXTURE_2D, hT); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); C.tCity = tex(n, n, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, C.tCity, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null);
  const p = prog('bake', () => [VS_FULL, FS_BAKE]); ready(p); gl.useProgram(p.p); bind(1, hT); gl.uniform1i(loc(p, 'uH'), 1); gl.uniform2f(loc(p, 'uTex'), n, n); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(C.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, C.tCity); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteRenderbuffer(rb); gl.deleteTexture(hT); gl.bindVertexArray(null);
}

// ---------------------------------------------------------------- what to draw now
let want = DAY, intro = null; const SEC = () => now0 / 1000;
const line = []; // scan lines on screen: [vertical?, position 0..1]
const tall = () => H > W * 1.05;
function stripSet(a, sc) { const w = 1 / 8, out = []; for (let j = 0; j < 8; j++) { const e0 = a < 1 ? a * j * w : j * w, e1 = j === 7 ? 1 : a < 1 ? a * (j + 1) * w : (j + 1) * w; let p = e0 + sc, q = e1 + sc; if (a >= 1) { p %= 1; q = p + w; } out.push([STRIPS[j], p, Math.min(1, q)]); if (q > 1 + 1e-6) out.push([STRIPS[j], 0, q - 1]); } return out.filter(s => s[2] - s[1] > 1e-4); }
const rectOf = (p, q) => tall() ? [0, 1 - q, 1, 1 - p] : [p, 0, q, 1];
function sweep(from, to, u, dir, c, wave) { // ground sweep: the front crosses the map
  const R = 11500, r = dir === 'N' ? u * u * R : (1 - u) * (1 - u) * R, A = { look: dir === 'N' ? to : from, band: [c[0], c[1], 0, r] }, B = { look: dir === 'N' ? from : to, band: [c[0], c[1], r, 1e9], sky: true }; if (wave) (dir === 'N' ? B : A).wave = wave; return [A, B];
}
function passes(o) {
  line.length = 0; const t = SEC();
  if (film) return filmPasses(o, film.t);
  if (replay) return replayPasses(o, t - replay.t0);
  if (strips) { const a = eio((t - strips.t0) / 1.1), f = tall() ? 1 - barH / innerHeight : 1, s = stripSet(a, 0).map(([l, p, q]) => [l, p * f, q > .999 ? 1 : q * f]); s.forEach(([, p]) => p > 0 && line.push([!tall(), p])); strips.s = s; return s.map(([l, p, q]) => ({ look: need(l, false) ? l : look, rect: rectOf(p, q) })); }
  if (split && need(split.a, false)) { line.push([true, split.x]); return [{ look: split.a, rect: [0, 0, split.x, 1] }, { look, rect: [split.x, 0, 1, 1] }]; }
  if (wipe) {
    const u = (t - wipe.t0) / wipe.d; if (u >= 1) { wipe = null; } else {
      if (wipe.dir === 'N' || wipe.dir === 'F') return sweep(wipe.from, wipe.to, eio(u * .8 + .1), wipe.dir, [o.x, o.y]);
      const e = eio(u), x = wipe.dir === 'L' ? e : 1 - e; line.push([true, x]); const A = { look: wipe.to }, B = { look: wipe.from }; if (wipe.dir === 'L') { A.rect = [0, 0, x, 1]; B.rect = [x, 0, 1, 1]; } else { B.rect = [0, 0, x, 1]; A.rect = [x, 0, 1, 1]; } if (wipe.scan) B.scan = wipe.scan; return [A, B];
    }
  }
  return [{ look, scan: intro ? [intro.c[0], intro.c[1], intro.r] : null }];
}
function setLook(n) {
  if (!City || film) return; if (replay) endReplay(); if (split && split.side === 'L') { split.a = n; mark(); return; }
  if (strips) { strips = null; if (need(n, false)) look = n; wipe = null; }
  want = n; if (n === SCAN && !split && !calm && need(SCAN, false)) { const o = view(cam); wipe = null; look = SCAN; intro = { t0: SEC(), c: ground(o, W / 2, H * .96), r: 0 }; } mark();
}
function endModes() { strips = null; split = null; wipe = null; intro = null; picked = null; card(); }
function step() { // start the wipe as soon as the shaders of the new look are ready
  if (!City || film || replay || strips) return; if (intro && intro.first && SEC() - intro.t0 < 2.4 && !calm) return; if (want === look || wipe || !need(want, false)) return;
  const from = look, to = want, d = split ? 'none' : to === NIGHT ? 'N' : to === RAIN ? 'F' : to > from ? 'L' : 'R', ring = d === 'N' || d === 'F'; look = to; mark(); if (d === 'none' || calm) { intro = null; return; }
  const ok = ring && !intro && need(from, true) && need(to, true); wipe = { from, to, t0: SEC(), d: ok ? 1.5 : .68, dir: ok ? d : to > from ? 'L' : 'R', scan: intro && from === SCAN ? [intro.c[0], intro.c[1], 1e6] : null }; intro = null;
}
// shaders of the other looks are built quietly in the background
const warm = []; let warmAt = 0;
function warmUp() { if (!City || T.nowarm || now0 < warmAt || ptr.size || film || replay || fly || now0 - lastIn < (par ? 350 : 1600)) return; warmAt = now0 + 120; if (!warm.length) { if (warm.done) return; warm.done = 1; for (const l of [NIGHT, SONMAI, ANIME, BLOCK, SUNSET, GOM, DATA, RAIN, SCAN, DAY]) warm.push([l, false]); for (const l of [SCAN, BLOCK, DAY, NIGHT, RAIN]) warm.push([l, true]); } if (need(...warm[0])) warm.shift(); }

// ---------------------------------------------------------------- replay: scan, then the agents build outwards, then the look returns
const RT = 5.6, RE = .5, RD = 9800;
function startReplay() { if (!City || film) return; closeAll(); const o = view(cam, OW, OH), c = ground(o, OW / 2, OH * .93), to = look === SCAN ? DAY : look; endModes(); replay = { t0: 0, c, to, from: look, cast: casting(c, RT, RE, 0, RD, () => o, OK) }; replay.t0 = SEC(); mark(); }
function replayPasses(o, t) {
  const c = replay.c, S = { look: SCAN, scan: [c[0], c[1], t < .5 ? 0 : 40 + ((t - .45) / 2.5) ** 1.9 * 11500] };
  replay.hold = false; if (!need(SCAN, false)) { replay.hold = true; replay.t0 = SEC(); return [{ look: replay.from }]; }
  if (t < .5) { const e = eio(t / .5); line.push([true, e]); return [{ ...S, rect: [0, 0, e, 1] }, { look: replay.from, rect: [e, 0, 1, 1] }]; }
  if (t < 2.9) return [S]; if (!(need(BLOCK, true) && need(SCAN, true) && need(BLOCK, false))) { replay.hold = true; replay.t0 = SEC() - 2.85; return [{ look: SCAN }]; }
  const tb = t - 2.9, wave = [c[0], c[1], tb, RT, RD, RE, 0], fr = RD * (tb / RT) ** (1 / RE) + 25; replay.tb = tb;
  if (tb < RT) return [{ look: BLOCK, band: [c[0], c[1], 0, fr], wave }, { look: SCAN, band: [c[0], c[1], fr, 1e9], sky: true }];
  if (tb < RT + 1.1) return [{ look: BLOCK, wave }]; const to = replay.to;
  if (to === BLOCK) { if (tb > RT + 3) endReplay(); return [{ look: BLOCK, wave }]; } if (!need(to, false)) { replay.t0 += .02; return [{ look: BLOCK, wave }]; }
  const u = (tb - RT - 1.1) / 1.5; if (u >= 1) { endReplay(); return [{ look }]; } if (need(to, true)) return sweep(BLOCK, to, eio(u * .85 + .1), 'N', c, wave);
  const e = eio(u); line.push([true, e]); return [{ look: to, rect: [0, 0, e, 1] }, { look: BLOCK, wave, rect: [e, 0, 1, 1] }];
}
function endReplay() { look = want = replay.to; replay = null; $('now').hidden = true; mark(); }

// ---------------------------------------------------------------- the film, flown live
const TR = [[9.69, .62, DAY, 'L'], [12.55, 1.15, RAIN, 'F'], [15.69, .62, SUNSET, 'R'], [18.55, 1.3, NIGHT, 'N'], [21.72, .56, DATA, 'L'], [24.72, .56, GOM, 'R'], [27.72, .56, SONMAI, 'L'], [30.72, .56, ANIME, 'R']], FIN = 33.45, FD0 = 640, FDM = 7400, FT = 5.5, FE = .46;
function filmCam(t) { const F = City.film, k = clamp(t * 10, 0, F.length - 1.001), i = k | 0, u = k - i, a = F[i], b = F[i + 1], m = j => mix(a[j], b[j], u); return { eye: [m(0), m(1), m(2)], yaw: m(3), pit: m(4), roll: m(5), fov: m(6) }; }
function filmPasses(o, t) {
  const c = [4810, 600], tb = t - 4, wave = tb >= 0 && tb < 8 ? [c[0], c[1], tb, FT, FDM, FE, FD0] : null, cur = TR.filter(q => t >= q[0]); film.tb = tb;
  if (t < 4) return [{ look: SCAN, scan: [c[0], c[1], FD0 + (Math.max(0, t) / 3.3) ** 1.9 * 8600] }];
  if (t >= FIN) { const a = eio((t - FIN) / 1.2); let sc = 0; for (let k = 0; k < 8; k++) sc += eio((t - 34.8 - .5 * k) / .4) / 8; const s = stripSet(a, sc); s.forEach(([, p]) => p > 0 && line.push([!tall(), p])); film.cap = s; return s.map(([l, p, q]) => ({ look: l, rect: rectOf(p, q) })); }
  film.cap = null; if (!cur.length) { const fr = FD0 + FDM * Math.max(0, tb / FT) ** (1 / FE) + 25; if (tb >= FT || !need(BLOCK, true) || !need(SCAN, true)) return [{ look: BLOCK, wave }]; return [{ look: BLOCK, band: [c[0], c[1], 0, fr], wave }, { look: SCAN, band: [c[0], c[1], fr, 1e9], sky: true }]; }
  const [t0, d, to, dir] = cur[cur.length - 1], from = cur.length > 1 ? cur[cur.length - 2][2] : BLOCK, u = (t - t0) / d; look = to; if (u >= 1) return [{ look: to, wave: tb < 8 ? wave : null }];
  if ((dir === 'N' || dir === 'F') && need(from, true) && need(to, true)) return sweep(from, to, eio(u * .8 + .1), dir, [o.x, o.y]);
  const e = eio(u), x = dir === 'R' ? 1 - e : e; line.push([true, x]); const A = { look: to, wave }, B = { look: from, wave }; if (dir === 'R') { B.rect = [0, 0, x, 1]; A.rect = [x, 0, 1, 1]; } else { A.rect = [0, 0, x, 1]; B.rect = [x, 0, 1, 1]; } return [A, B];
}
async function startFilm() {
  if (!City || film) return; closeAll(); replay = null; endModes(); fly = null; $('wait').hidden = false; document.body.classList.add('film');
  const all = [[SCAN, 0], [BLOCK, 0], [DAY, 0], [RAIN, 0], [SUNSET, 0], [NIGHT, 0], [DATA, 0], [GOM, 0], [SONMAI, 0], [ANIME, 0], [SCAN, 1], [BLOCK, 1], [DAY, 1], [RAIN, 1], [SUNSET, 1], [NIGHT, 1]]; const go = () => { let ok = 0; for (const [l, b] of all) if (need(l, !!b)) ok++; $('waitN').textContent = Math.round(ok / all.length * 100) + '%'; if (!document.body.classList.contains('film')) return; if (ok < all.length) { setTimeout(go, 90); return; } $('wait').hidden = true; film = { t: 0, last: performance.now(), cast: null }; intro = null; film.cast = casting([4810, 600], FT, FE, FD0, FDM, s => view(filmCam(4 + s), OW, OH), OK);  }; go();
}
function stopFilm() { document.body.classList.remove('film'); $('wait').hidden = $('now').hidden = true; if (film) { const c = filmCam(film.t); lift = 0; Object.assign(cam, freeFrom(view(c), c)); Object.assign(aim, cam); want = look = film.t < 4 ? SCAN : film.t < 9.7 ? BLOCK : film.t >= FIN ? SONMAI : look; if (look === SCAN) want = DAY; film = null; } mark(); }

// ---------------------------------------------------------------- agents: who builds what, and when
const AGC = ['#e0407f', '#7c63d6', '#ee8431', '#249c92', '#4f9f46', '#3a74df'], AGL = ['cao ốc', 'nhà phố', 'mái nhà', 'ô phố', 'mái nhà', 'nhà phố'];
const cellCol = (x, y) => { const a = Math.floor(x / 210), b = Math.floor(y / 230); return hf((Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(5, 83492791)) >>> 0) * 4.99 + 1 | 0; };
function casting(c, TT, e, d0, D, camAt, px) {
  const C = City, N = C.N, ts = new Float32Array(N), I = C.info, cams = [], cand = [[], [], [], [], [], []], per = [[], [], [], [], [], []], cells = new Map(); let tot = new Float32Array(N);
  for (let b = 0; b < N; b++) {
    const x = (I[b * 4] & 65535) * Q, y = (I[b * 4] >>> 16) * Q, h = C.H[b] / 10, t = TT * (Math.max(0, Math.hypot(x - c[0], y - c[1]) - d0) / D) ** e + hf(b * 3 + 1) * .55; ts[b] = tot[b] = t; const k = h >= 60 ? 0 : cellCol(x, y); if (k === 3) { const q = (x / 210 | 0) * 1000 + (y / 230 | 0), m = cells.get(q); if (m === undefined || t < m) cells.set(q, t); } else per[k].push(t);
    if (h < 6 || t < .15 || t > TT + .1) continue; const i = t * 10 | 0, v = cams[i] || (cams[i] = camAt(i / 10 + .05)), p = proj(v, x, y, 0); if (!p || p[0] < 30 * px || p[0] > v.w - 40 * px || p[1] < 40 * px || p[1] > v.h - 30 * px) continue; const q = proj(v, x, y, h); if (!q) continue; const z = p[1] - q[1]; if (z < 7 * px || z > v.h * .62) continue; cand[k].push([b, t, p[0], p[1], z]);
  }
  tot.sort(); const cnt = per.map(a => new Float32Array(a).sort()); cnt[3] = new Float32Array([...cells.values()]).sort(); const wide = innerWidth > 760, A = (wide ? [[1, .18], [2, .34], [0, .5], [3, .6], [4, .78], [5, .9], [0, .72, 1], [1, .66, 1], [5, .3, 1]] : [[1, .2], [0, .5], [3, .8], [5, .35, 1], [2, .66, 1]]).map(([k, lane, bare]) => ({ k, lane, bare, L: [] })), act = [], used = new Set();
  const st = A.map((_, i) => .15 + i * .09); for (let guard = 0; guard < 900; guard++) {
    let j = 0; for (let i = 1; i < A.length; i++) if (st[i] < st[j]) j = i; if (st[j] > TT) break; const a = A[j], pr = a.L[a.L.length - 1], lo = st[j] + (pr ? .62 : 0); let best = null, bs = -1e9;
    for (const q of cand[a.k]) { if (q[1] < lo || q[1] > lo + .7 || used.has(q[0])) continue; const s = Math.min(q[4], 150 * px) / (150 * px) - (pr ? Math.hypot(q[2] - pr[2], q[3] - pr[3]) / (800 * px) : 0) - Math.abs(q[2] / OW - a.lane) * 1.1 - (q[1] - lo) * .4; if (s <= bs) continue; let bad = false; for (const z of act) if (Math.abs(z[0] - q[1]) < .6 && Math.abs(z[1] - q[2]) < (a.bare ? 60 : 150) * px && Math.abs(z[2] - q[3]) < 52 * px) { bad = true; break; } if (!bad) { bs = s; best = q; } }
    if (!best) { st[j] += .4; continue; } used.add(best[0]); a.L.push(best); act.push([best[1], best[2], best[3]]); st[j] = best[1];
  }
  return { A, cnt, tot, foot: new Map() };
}
const below = (a, t) => { let l = 0, r = a.length; while (l < r) { const m = l + r >> 1; if (a[m] < t) l = m + 1; else r = m; } return l; };
const rise = a => { const u = clamp(a / .85, 0, 1); return a <= 0 ? 0 : 1 - (1 - u) ** 3 + (u < 1 ? .05 * Math.sin(u * Math.PI) : 0); };
function footprint(b) { const C = City, o = []; for (let w = C.wallAt[b]; w < C.wallAt[b + 1]; w++) o.push([C.wv.getUint16(w * 12, true) * Q, C.wv.getUint16(w * 12 + 2, true) * Q, C.wv.getUint16(w * 12 + 4, true) * Q, C.wv.getUint16(w * 12 + 6, true) * Q]); return o; }
const F_ = (w, s) => `${w} ${s}px "Be Vietnam Pro",system-ui,sans-serif`;
function wireframe(o, foot, h, col, a, lw, under) { g2.beginPath(); for (const [x, y, u, v] of foot) { const p = proj(o, x, y, 0), q = proj(o, u, v, 0), r = proj(o, x, y, h), s = proj(o, u, v, h); if (!p || !q || !r || !s) return; g2.moveTo(p[0], p[1]); g2.lineTo(q[0], q[1]); g2.moveTo(r[0], r[1]); g2.lineTo(s[0], s[1]); g2.moveTo(p[0], p[1]); g2.lineTo(r[0], r[1]); } if (under) { g2.strokeStyle = `rgba(255,255,255,${.6 * a})`; g2.lineWidth = lw * 2; g2.stroke(); } g2.globalAlpha = a; g2.strokeStyle = col; g2.lineWidth = lw; g2.stroke(); g2.globalAlpha = 1; }
function pill(x, y, s, col, a, k) { g2.font = F_(600, 13 * k); const w = g2.measureText(s).width + 14 * k, h = 22 * k; g2.globalAlpha = a; g2.fillStyle = col; g2.beginPath(); g2.roundRect(x, y, w, h, 5 * k); g2.fill(); g2.fillStyle = '#fff'; g2.fillText(s, x + 7 * k, y + 15.6 * k); g2.globalAlpha = 1; return w; }
const ARW = [[0, 0], [0, 20.5], [4.8, 16.1], [8.2, 23.6], [12.2, 21.8], [8.8, 14.5], [15.2, 14.2]];
function agents(o, R, t, k) { // k = canvas pixels per css pixel
  const { A, cnt, foot } = R.cast, C = City, out = t > (R === film ? FT : RT) + .2 ? 1 - clamp((t - (R === film ? FT : RT) - .2) / .4, 0, 1) : 1, pos = b => [(C.info[b * 4] & 65535) * Q, (C.info[b * 4] >>> 16) * Q, C.H[b] / 10], cur = [];
  for (const a of A) for (const [b, tk] of a.L) { const u = t - tk; if (u > -.42 && u < .95) { if (!foot.has(b)) foot.set(b, footprint(b)); wireframe(o, foot.get(b), pos(b)[2], AGC[a.k], Math.min(1, (u + .42) / .16) * (1 - sstep(.45, .95, u)) * out, 1.5 * k, true); } if (u >= 0 && u < .34) { const p = proj(o, ...pos(b).slice(0, 2), 0); if (p) { g2.strokeStyle = AGC[a.k]; g2.globalAlpha = (1 - u / .34) * out; g2.lineWidth = 1.6 * k; g2.beginPath(); g2.arc(p[0], p[1], (3 + 17 * eout(u / .34)) * k, 0, 7); g2.stroke(); g2.globalAlpha = 1; } } }
  const tip = (b, tk) => { const p = pos(b); return proj(o, p[0], p[1], p[2] * rise(t - tk)); };
  for (const a of A) { const L = a.L; if (!L.length || t < L[0][1] - .7) continue; let j = -1; while (j + 1 < L.length && L[j + 1][1] <= t) j++; let p, q = null; const al = clamp((t - L[0][1] + .7) / .25, 0, 1) * out; if (j < 0) { p = tip(L[0][0], L[0][1]); if (!p) continue; const u = sstep(-.7, -.08, t - L[0][1]); p = [p[0] + 30 * k * (1 - u), p[1] - 60 * k * (1 - u)]; } else if (j === L.length - 1) p = tip(L[j][0], L[j][1]); else { const t0 = L[j][1] + Math.min(.42, .45 * (L[j + 1][1] - L[j][1])), t1 = L[j + 1][1] - .05, u = eio((t - t0) / Math.max(.05, t1 - t0)), m = tip(L[j][0], L[j][1]); q = tip(L[j + 1][0], L[j + 1][1]); if (!m || !q) continue; p = [mix(m[0], q[0], u), mix(m[1], q[1], u)]; if (u <= 0 || u >= 1) q = null; } if (p) cur.push([p[0], p[1], a, al, q]); }
  for (const [x, y, a, al, q] of cur) if (q) { g2.setLineDash([.1, 5 * k]); g2.lineCap = 'round'; g2.lineWidth = 1.8 * k; g2.strokeStyle = `rgba(255,255,255,${.85 * al})`; g2.beginPath(); g2.moveTo(x, y); g2.lineTo(q[0], q[1]); g2.stroke(); g2.setLineDash([]); }
  const box = []; for (const [x, y, a, al] of cur) if (!a.bare) { const s = `${AGL[a.k]} ${vn(below(cnt[a.k], t - .25))}`; g2.font = F_(600, 13 * k); const w = g2.measureText(s).width + 14 * k, h = 22 * k, opt = [[11 * k, 18 * k], [-w, 19 * k], [12 * k, -h - 3 * k], [-w, -h - 3 * k], [14 * k, 42 * k]]; let best = opt[0], bs = 1e9; opt.forEach((q, i) => { const r = [x + q[0], y + q[1], w, h]; let c = i * .06 + (r[0] < 4 || r[0] + w > o.w - 4 || r[1] < 4 || r[1] + h > o.h - 4 ? 3 : 0) + (a.side === i ? -.35 : 0); for (const z of box) c += Math.max(0, Math.min(r[0] + w, z[0] + z[2]) - Math.max(r[0], z[0])) * Math.max(0, Math.min(r[1] + h, z[1] + z[3]) - Math.max(r[1], z[1])) / (w * h) * 2; if (c < bs) { bs = c; best = q; a.side = i; } }); a.o = a.o ? [mix(a.o[0], best[0], .25), mix(a.o[1], best[1], .25)] : best; box.push([x + a.o[0], y + a.o[1], w, h]); pill(x + a.o[0], y + a.o[1], s, AGC[a.k], al, k); }
  for (const [x, y, a, al] of cur) { g2.globalAlpha = al; g2.beginPath(); ARW.forEach(([u, v], i) => g2[i ? 'lineTo' : 'moveTo'](x + u * k, y + v * k)); g2.closePath(); g2.lineJoin = 'round'; g2.strokeStyle = '#fff'; g2.lineWidth = 3.2 * k; g2.stroke(); g2.fillStyle = AGC[a.k]; g2.fill(); g2.globalAlpha = 1; }
}

// ---------------------------------------------------------------- the picked building: read back its number from one pixel, then outline it on the model
let pfb = null;
function camUniforms(p, o) { gl.useProgram(p.p); gl.uniformMatrix4fv(loc(p, 'uVP'), false, o.m); gl.uniform3f(loc(p, 'uCam'), o.x, o.y, o.z); gl.uniform2f(loc(p, 'uF'), o.F[0], o.F[1]); gl.uniform1f(loc(p, 'uK'), o.K); gl.uniform4f(loc(p, 'uWave'), 0, 0, -1, 1); gl.uniform1i(loc(p, 'uInfo'), 0); gl.uniform2fv(loc(p, 'uOrg[0]'), City.org); gl.uniform1i(loc(p, 'uFirst'), City.N); bind(0, City.tInfo); }
function pickAt(cx, cy) {
  const o = view(cam), px = Math.floor(cx / innerWidth * W), py = Math.floor((1 - cy / innerHeight) * H), C = City;
  if (!pfb) { pfb = gl.createFramebuffer(); const t = tex(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.NEAREST, gl.CLAMP_TO_EDGE), rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 1, 1); gl.bindFramebuffer(gl.FRAMEBUFFER, pfb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, pfb); gl.viewport(-px, -py, W, H); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
  const list = [...cull(o, [(px - 1) / W, (py - 1) / H, (px + 2) / W, (py + 2) / H])], P = k => { const p = prog('pick' + k, () => [HEAD + `#define K ${k}\n` + VS_COMMON + VS[k], FS_PICK]); ready(p); camUniforms(p, o); };
  P(2); gl.bindVertexArray(VAO.lm.v); draw('lm', 0, C.LQ); P(0); gl.bindVertexArray(VAO.walls.v); runs(list, c => [C.wallAt[C.cstart[c]], C.wallAt[C.cstart[c + 1]]], (a, n) => draw('walls', a, n)); P(1); gl.bindVertexArray(VAO.quads.v); runs(list, c => [C.quadAt[C.cstart[c]], C.quadAt[C.cstart[c + 1]]], (a, n) => draw('quads', a, n));
  const d = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); const b = (d[0] | d[1] << 8 | d[2] << 16) - 1; return b >= 0 && b < C.NT ? b : -1;
}
function drawMark(o, b, a) {
  const C = City; gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1.5, -3);
  const P = k => { const p = prog('mark' + k, () => [HEAD + `#define K ${k}\n` + VS_COMMON + VS[k], FS_MARK]); ready(p); camUniforms(p, o); gl.uniform4f(loc(p, 'uCol'), .91, .196, .235, .34 * a); gl.uniform2f(loc(p, 'uPx'), clamp(devicePixelRatio * res * 1.1, 1, 2.4), a); };
  if (b >= C.N) { const l = C.landmarks[b - C.N]; P(2); gl.bindVertexArray(VAO.lm.v); draw('lm', l.at, l.q); } else { P(0); gl.bindVertexArray(VAO.walls.v); draw('walls', C.wallAt[b], C.wallAt[b + 1] - C.wallAt[b]); P(1); gl.bindVertexArray(VAO.quads.v); draw('quads', C.quadAt[b], C.quadAt[b + 1] - C.quadAt[b]); }
  gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.BLEND); gl.depthMask(true); gl.bindVertexArray(null);
}
const centre = b => { const C = City; if (b >= C.N) { const l = C.landmarks[b - C.N]; return [l.c[0] + 4800, l.c[1] + 900, l.h]; } return [(C.info[b * 4] & 65535) * Q, (C.info[b * 4] >>> 16) * Q, C.H[b] / 10]; };
function facts(b) { // what the card says about a building
  const C = City, [x, y, h] = centre(b), lm = b >= C.N ? C.landmarks[b - C.N] : null, src = lm ? 3 : C.src[b], H10 = Math.round(h * 10), g = C.geo, lon = g.lon[0] * x + g.lon[1] * y + g.lon[2], lat = g.lat[0] * x + g.lat[1] * y + g.lat[2];
  const from = src === 3 ? (!lm && (H10 === 1880 || H10 === 1780) ? 'Suy ra từ các tháp cùng cụm, chưa có số công bố riêng.' : 'Số công bố.') : src === 1 ? 'Theo OpenStreetMap.' : src === 2 ? 'Tính từ số tầng ghi trong dữ liệu.' : h >= 88 ? 'Phỏng đoán. Ảnh vệ tinh 2023 chỉ đo được tới khoảng 98 m, toà thật có thể cao hơn.' : 'Ước lượng từ ảnh vệ tinh 2023, có thể lệch vài mét.';
  const all = C.rank, n = all.length; let l = 0, r = n; while (l < r) { const m = l + r >> 1; if (all[m] < H10) l = m + 1; else r = m; } const q = Math.floor(l / n * 1000) / 10;
  return { b, x, y, h, name: lm ? lm.n : C.nameOf.get(b) || '', from, exact: src === 3 || src === 1, rank: l >= n - 1 ? 'Cao nhất trong vùng này' : q >= 1 ? `Cao hơn ${vn(Math.min(q, 99.9), q > 99 ? 1 : 0)}% số nhà trong vùng` : 'Thuộc nhóm thấp nhất vùng', at: `${vn(lat, 4)}° B  ${vn(lon, 4)}° Đ` };
}
function select(b) { stopSpin(); picked = b >= 0 ? { ...facts(b), t0: SEC() } : null; card(); mark(); }
function card() {
  const e = $('card'); if (!picked) { e.hidden = true; return; } e.hidden = false; $('cName').textContent = picked.name || 'Nhà không có tên trong dữ liệu'; $('cH').textContent = `${picked.exact ? '' : '≈ '}${vn(picked.h, picked.h % 1 && picked.h >= 10 ? 1 : picked.h < 10 ? 1 : 0)} m`; $('cFrom').textContent = picked.from; $('cRank').textContent = picked.rank; $('cAt').textContent = picked.at;
}

// ---------------------------------------------------------------- overlay: tags, scan lines, agents, names of the strips
const F_SB = s => `600 ${s}px "Be Vietnam Pro",system-ui,sans-serif`, F_MD = s => `500 ${s}px "Be Vietnam Pro",system-ui,sans-serif`, INK = '#14161b', RED = '#e8323c';
const lab = TAGS.map(() => ({ a: 0, o: null, hid: 0 })); let hits = [], blocked = [], tick = 0;
function behind(o, x, y, z) { const p = local(o, x, y, z), D = Math.hypot(...p), n = 26, R = o.K > 1e-7 ? 1 / o.K : 0; if (D < 60) return false; for (let i = 1; i < n; i++) { const s = i / n; if (D * (1 - s) < 70) break; let a = p[1] * s, h = p[2] * s + o.z; const l = p[0] * s; if (R) { const c = R - h, q = Math.hypot(a, c); h = R - q; a = Math.atan2(p[1] * s, c) * R; } if (roofAt(o.x + o.R[0] * l + o.F[0] * a, o.y + o.R[1] * l + o.F[1] * a) > h + 4) return true; } return false; }
function bracket(x, y, k, a) { const r = 5.5 * k; g2.globalAlpha = a; g2.fillStyle = 'rgba(255,255,255,.92)'; g2.fillRect(x - r, y - r, 2 * r, 2 * r); g2.strokeStyle = RED; g2.lineWidth = 1.7 * k; g2.strokeRect(x - r, y - r, 2 * r, 2 * r); g2.fillStyle = RED; g2.fillRect(x - 1.2 * k, y - 1.2 * k, 2.4 * k, 2.4 * k); g2.globalAlpha = 1; }
function plate(x, y, w, h, a) { g2.globalAlpha = a; g2.shadowColor = 'rgba(10,12,18,.28)'; g2.shadowBlur = 9 * OK; g2.shadowOffsetY = 2 * OK; g2.fillStyle = 'rgba(255,255,255,.97)'; g2.fillRect(x, y, w, h); g2.shadowColor = 'transparent'; g2.shadowBlur = 0; g2.shadowOffsetY = 0; g2.globalAlpha = 1; }
function tagSize(t, v, k) { g2.font = F_SB(13.5 * k); const a = g2.measureText(t).width; g2.font = F_MD(13.5 * k); return [a, v ? g2.measureText(v).width + 8 * k : 0]; }
const over = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])) / (a[2] * a[3]);
function tags(o, k, on) {
  const small = OW / k < 640, max = small ? 5 : 9, q = []; tick++; const pk = picked && picked.name ? picked.name : '';
  TAGS.forEach((t, i) => { const L = lab[i]; L.on = false; if (!on) return; const p = proj(o, t[1], t[2], t[3]); if (!p || p[0] < 8 * k || p[0] > OW - 8 * k || p[1] < 40 * k || p[1] > OH - 60 * k) return; const d = Math.hypot(p[2], 0); if (d > (t[3] > 100 ? 7600 : 4300)) return; if ((tick + i) % 8 === 0) L.hid = behind(o, t[1], t[2], t[3]) ? 1 : 0; if (L.hid) return; q.push({ i, p, s: t[5] * 110 - d * .08 + (L.a > .3 ? 90 : 0) }); });
  q.sort((a, b) => b.s - a.s); const box = []; let n = 0;
  for (const e of q) { if (n >= max) break; const t = TAGS[e.i], L = lab[e.i], [tw, vw] = tagSize(t[0], t[4], k), w = tw + vw + 18 * k, h = 26 * k, [x, y] = e.p, opt = [[-14 * k, -34 * k - h], [-w + 14 * k, -34 * k - h], [18 * k, -20 * k - h], [-w - 18 * k, -20 * k - h], [-14 * k, -64 * k - h]]; let best = null, bs = .22;
    opt.forEach((s, j) => { const r = [x + s[0], y + s[1], w, h]; let c = j * .02 - (L.j === j ? .06 : 0); if (r[0] < 6 * k || r[0] + w > OW - 6 * k || r[1] < 6 * k) c += 1; for (const z of box) c += over(r, z) * 3; for (const z of blocked) c += over(r, z) * 3; if (c < bs) { bs = c; best = s; L.j = j; } }); if (!best) continue;
    L.on = true; L.o = L.o && L.a > .05 ? [mix(L.o[0], best[0], .2), mix(L.o[1], best[1], .2)] : best; L.p = e.p; L.s = [w, h, tw]; box.push([x + best[0] - 4 * k, y + best[1] - 4 * k, w + 8 * k, h + 8 * k], [x - 8 * k, y - 8 * k, 16 * k, 16 * k]); n++; }
  hits = []; TAGS.forEach((t, i) => { const L = lab[i]; L.a = calm ? +L.on : clamp(L.a + (L.on ? .09 : -.12), 0, 1); if (L.a <= 0 || !L.p) return; if (!L.on) { const p = proj(o, t[1], t[2], t[3]); if (!p) { L.a = 0; return; } L.p = p; } const [x, y] = L.p, [w, h, tw] = L.s, bx = x + L.o[0], by = y + L.o[1], cx = clamp(x, bx + 8 * k, bx + w - 8 * k); g2.globalAlpha = L.a; g2.strokeStyle = 'rgba(20,22,27,.75)'; g2.lineWidth = 1 * k; g2.beginPath(); g2.moveTo(cx, by + h); g2.lineTo(x, y - 6 * k); g2.stroke(); plate(bx, by, w, h, L.a); g2.globalAlpha = L.a; g2.fillStyle = INK; g2.font = F_SB(13.5 * k); g2.fillText(t[0], bx + 9 * k, by + 18 * k); if (t[4]) { g2.fillStyle = RED; g2.font = F_MD(13.5 * k); g2.fillText(t[4], bx + 17 * k + tw, by + 18 * k); } g2.globalAlpha = 1; bracket(x, y, k, L.a); if (L.a > .5) hits.push([bx / k - 4, by / k - 9, w / k + 8, h / k + 18, i], [x / k - 14, y / k - 14, 28, 28, i]); });
}
function scanLine(vert, p, k) { const a = vert ? p * OW : 0, b = vert ? 0 : p * OH, w = 2.6 * k; const g = vert ? g2.createLinearGradient(a - 16 * k, 0, a + 16 * k, 0) : g2.createLinearGradient(0, b - 16 * k, 0, b + 16 * k); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.38)'); g.addColorStop(1, 'rgba(255,255,255,0)'); g2.fillStyle = g; if (vert) g2.fillRect(a - 16 * k, 0, 32 * k, OH); else g2.fillRect(0, b - 16 * k, OW, 32 * k); g2.fillStyle = '#fff'; if (vert) g2.fillRect(a - w / 2, 0, w, OH); else g2.fillRect(0, b - w / 2, OW, w); }
function stripNames(s, k) { for (const [l, p, q] of s) { if (q - p < .06) continue; g2.font = F_SB(13.5 * k); const n = NAMES[l] + (need(l, false) ? '' : ' …'), w = g2.measureText(n).width + 34 * k, h = 27 * k; let x, y; if (tall()) { x = !film && p < .01 ? $('top').getBoundingClientRect().right * k + 10 * k : 12 * k; y = (q * OH) - h - 10 * k; if (y + h > OH - (film ? 0 : barH) * k) y = OH - (film ? 10 : barH + 10) * k - h; if (y < p * OH + 6 * k) continue; } else { x = p * OW + 10 * k; y = OH - (film ? 24 : barH + 14) * k - h; if (w > (q - p) * OW - 14 * k) continue; } plate(x, y, w, h, 1); bracket(x + 14 * k, y + h / 2, k * .8, 1); g2.fillStyle = INK; g2.font = F_SB(13.5 * k); g2.fillText(n, x + 26 * k, y + 18.6 * k); } }
let barH = 150;
function overlay() {
  const k = OK, c = film ? filmCam(film.t) : cam, o = view(c, OW, OH); g2.setTransform(1, 0, 0, 1, 0, 0); g2.clearRect(0, 0, OW, OH); g2.textBaseline = 'alphabetic';
  for (const [v, p] of line) if (p > .001 && p < .999) scanLine(v, p, k);
  if (replay && replay.cast && replay.tb !== undefined && replay.tb < RT + .8) agents(o, replay, replay.tb, k); if (film && film.tb !== undefined && film.tb < FT + .8 && film.tb > -.8) agents(o, film, film.tb, k);
  const quiet = replay || strips || split || (film && (film.t < 5.4 || film.t > 9.5)) || (intro && SEC() - intro.t0 < 1.6); tags(o, k, labels && !quiet && !document.body.classList.contains('wait'));
  if (strips && strips.s) stripNames(strips.s, k); if (film && film.cap) stripNames(film.cap, k);
  if (picked && !replay && !film) { const p = proj(o, picked.x, picked.y, picked.h); if (p) bracket(p[0], p[1], k * 1.15, 1); }
}

// ---------------------------------------------------------------- moving about
const keys = new Set(), ptr = new Map(); let ges = null, vel = [0, 0], lastIn = performance.now(), touched = false, tap = { t: 0, x: 0, y: 0 };
const cw = () => innerWidth, ch = () => innerHeight, cssView = () => view(cam, cw(), ch()), set = o => { Object.assign(cam, o); Object.assign(aim, o); };
const poke = () => { lastIn = performance.now(); if (!touched) { touched = true; spin = 0; hideHint(); } };
function fence(c) { c.x = clamp(c.x, 0, DOMX); c.y = clamp(c.y, 0, DOMY); c.dist = clamp(c.dist, 70, 13000); c.pitch = clamp(c.pitch, 3.5, 89); }
function gnd(o, x, y, lim) { const g = ground(o, x, y), dx = g[0] - o.x, dy = g[1] - o.y, D = Math.hypot(dx, dy); return D > lim ? [o.x + dx * lim / D, o.y + dy * lim / D] : g; }
function rebase() { if (cam.z > 1) { const k = cam.k, o = view(cam), f = freeFrom(o, cam); set({ x: f.x, y: f.y, z: 0, pitch: f.pitch, dist: f.dist }); cam.k = k; } }
let spinNext = 0; const stopSpin = () => { if (spin || spinNext) { spin = spinNext = 0; $('cSpin').setAttribute('aria-pressed', 'false'); } };
function begin() { // the set of fingers changed
  const p = [...ptr.values()]; vel = [0, 0]; if (!p.length) { ges = null; return; } Object.assign(aim, cam); fly = null; stopSpin();
  if (p.length === 1) { const q = p[0]; if (q.orbit) { ges = { m: 'orbit', x: q.x, y: q.y, yaw: cam.yaw, pitch: cam.pitch }; return; } rebase(); const o = cssView(), lim = cam.dist * 3.4 + 300; ges = { m: 'pan', g: gnd(o, q.x, q.y, lim), lim, t: performance.now(), x: q.x, y: q.y }; return; }
  const [a, b] = p, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; ges = { m: 'two', d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), mx, my, c: { ...cam }, g: gnd(cssView(), mx, my, cam.dist * 3.4 + 300), k: '', t: performance.now() };
}
function moved(e) {
  const q = ptr.get(e.pointerId); if (!q) return; q.x = e.clientX; q.y = e.clientY; q.far = Math.max(q.far, Math.hypot(q.x - q.x0, q.y - q.y0)); if (!ges || film) return; poke(); const p = [...ptr.values()];
  if (ges.m === 'orbit') { set({ yaw: ges.yaw + (q.x - ges.x) * .28, pitch: clamp(ges.pitch + (q.y - ges.y) * .2, 3.5, 89) }); return; }
  if (ges.m === 'pan') { if (q.far < 4) return; const o = cssView(), g = gnd(o, q.x, q.y, ges.lim), t = performance.now(), x = cam.x, y = cam.y; const n = { ...cam, x: cam.x + ges.g[0] - g[0], y: cam.y + ges.g[1] - g[1] }; fence(n); set({ x: n.x, y: n.y }); const dt = Math.max(4, t - ges.t) / 1000; ges.t = t; vel = [mix(vel[0], (cam.x - x) / dt, .35), mix(vel[1], (cam.y - y) / dt, .35)]; return; }
  if (p.length < 2) return; const [a, b] = p, d = Math.hypot(b.x - a.x, b.y - a.y), an = Math.atan2(b.y - a.y, b.x - a.x), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; let da = an - ges.a; da = Math.atan2(Math.sin(da), Math.cos(da)); const dy = my - ges.my, sp = Math.max(Math.abs(d - ges.d), Math.abs(da) * d / 2);
  if (!ges.k) { if (Math.abs(dy) > 9 && Math.abs(dy) > 1.5 * sp && Math.abs(mx - ges.mx) < Math.abs(dy)) ges.k = 'tilt'; else if (sp > 9 || Math.abs(mx - ges.mx) > 12) ges.k = 'zoom'; else return; }
  if (ges.k === 'tilt') { set({ pitch: clamp(ges.c.pitch + dy * .17, 3.5, 89) }); return; }
  set({ dist: clamp(ges.c.dist * ges.d / Math.max(d, 20), 70, 13000), yaw: ges.c.yaw - da / D2R }); const g = gnd(cssView(), mx, my, cam.dist * 3.4 + 300), n = { ...cam, x: cam.x + ges.g[0] - g[0], y: cam.y + ges.g[1] - g[1] }; fence(n); set({ x: n.x, y: n.y });
}
function lifted(e) {
  const q = ptr.get(e.pointerId); if (!q) return; ptr.delete(e.pointerId); const t = performance.now(), quick = t - q.t < 320 && q.far < 9, two = ges && ges.m === 'two' && !ges.k && t - ges.t < 320 && ptr.size === 1; const v = ges && ges.m === 'pan' && t - ges.t < 70 ? vel : [0, 0]; begin();
  if (e.type === 'pointercancel') return; if (two) { ptr.clear(); ges = null; zoomAt(q.x, q.y, 2); return; } if (!ptr.size) { vel = v; if (quick) onTap(q.x, q.y); }
}
function zoomAt(x, y, f) { poke(); if (!City || film) return; rebase(); const g = gnd(cssView(), x, y, cam.dist * 3.4 + 300), d = clamp(cam.dist * f, 70, 13000), r = d / cam.dist, c = { ...cam, x: g[0] + (cam.x - g[0]) * r, y: g[1] + (cam.y - g[1]) * r, dist: d }; fence(c); flyTo(c, .45); }
function onTap(x, y) {
  if (!City) return; if (film) { stopFilm(); return; } if (!$('places').hidden) { closeAll(); return; } if (replay) return; const t = performance.now();
  if (t - tap.t < 330 && Math.hypot(x - tap.x, y - tap.y) < 26) { tap.t = 0; select(-1); zoomAt(x, y, .48); return; } tap = { t, x, y };
  if (strips && strips.s) { const p = tall() ? y / ch() : x / cw(), s = strips.s.find(q => p >= q[1] && p < q[2]); if (s) setLook(s[0]); return; }
  for (const [a, b, w, h, i] of hits) if (x >= a && x <= a + w && y >= b && y <= b + h) { const p = PLACES.find(p => Math.hypot(p[2] - TAGS[i][1], p[3] - TAGS[i][2]) < 30); if (p) { goPlace(p); return; } }
  select(pickAt(x, y));
}
function flyTo(b, d) {
  const a = { x: cam.x, y: cam.y, z: cam.z, yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }; b = { x: a.x, y: a.y, z: a.z, yaw: a.yaw, pitch: a.pitch, dist: a.dist, ...pickCam(b) }; b.yaw = a.yaw + ((b.yaw - a.yaw) % 360 + 540) % 360 - 180; vel = [0, 0]; stopSpin();
  if (calm) { set(b); fly = null; mark(); return; } const D = Math.hypot(b.x - a.x, b.y - a.y); fly = { a, b, t0: SEC(), d: d || clamp(1.15 + Math.log2(1 + D / 350) * .62, 1.3, 4.6), hop: d ? 0 : Math.max(0, D * .5 - Math.max(a.dist, b.dist) * .4) };
}
const pickCam = b => { const o = {}; for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'dist']) if (b[k] !== undefined) o[k] = b[k]; return o; };
function goPlace(p) { closeAll(); if (film || replay) return; const k = cw() < ch() ? 1.22 : 1; flyTo({ x: p[2], y: p[3], z: p[8], yaw: p[5], pitch: p[6], dist: p[7] * k }); select(-1); try { history.replaceState(null, '', '#' + p[0]); } catch (e) { } }
function goBuilding(b) { const [x, y, h] = centre(b); closeAll(); flyTo({ x, y, z: h * .42, yaw: cam.yaw, pitch: h > 60 ? 15 : 24, dist: clamp(h * 3.4 + 210, 240, 1500) * (cw() < ch() ? 1.2 : 1) }); select(b); }
function move(dt) {
  if (fly) { const u = clamp((SEC() - fly.t0) / fly.d, 0, 1), e = u < .5 ? 8 * u ** 4 : 1 - (-2 * u + 2) ** 4 / 2, s = fly.hop ? e : eout(u), a = fly.a, b = fly.b, up = fly.hop * 4 * s * (1 - s); set({ x: mix(a.x, b.x, s), y: mix(a.y, b.y, s), z: mix(a.z, b.z, s), yaw: mix(a.yaw, b.yaw, s), dist: Math.exp(mix(Math.log(a.dist), Math.log(b.dist), s)) + up, pitch: clamp(mix(a.pitch, b.pitch, s) + 26 * 4 * s * (1 - s) * sstep(300, 3000, fly.hop), 3.5, 89) }); if (u >= 1) { fly = null; if (spinNext) { spin = spinNext; spinNext = 0; } if (touched) lastIn = performance.now(); } }
  else {
    if (keys.size) { const f = (keys.has('up') - keys.has('down')), r = (keys.has('right') - keys.has('left')), v = Math.max(cam.dist, 160) * .85 * dt, s = Math.sin(cam.yaw * D2R), c = Math.cos(cam.yaw * D2R); if (f || r) { if (cam.z > 1) rebase(); aim.x += (s * f + c * r) * v; aim.y += (c * f - s * r) * v; } aim.yaw += (keys.has('rr') - keys.has('rl')) * 62 * dt; aim.pitch += (keys.has('tu') - keys.has('td')) * 36 * dt; aim.dist *= Math.exp((keys.has('out') - keys.has('in')) * 1.5 * dt); }
    if (!ptr.size && (vel[0] || vel[1])) { aim.x += vel[0] * dt; aim.y += vel[1] * dt; const f = Math.exp(-dt * 4.6); vel = [vel[0] * f, vel[1] * f]; if (Math.hypot(...vel) < cam.dist * .004) vel = [0, 0]; }
    if (spin) aim.yaw += spin * dt; fence(aim); const q = 1 - Math.exp(-dt * 13); for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'dist']) cam[k] = Math.abs(aim[k] - cam[k]) < 1e-4 ? aim[k] : mix(cam[k], aim[k], q);
  }
  const p = cam.pitch * D2R, g = Math.cos(p) * cam.dist, s = Math.sin(cam.yaw * D2R), c = Math.cos(cam.yaw * D2R), x = cam.x - s * g, y = cam.y - c * g, z = cam.z + Math.sin(p) * cam.dist; let top = 0; for (const d of [-22, 0, 26]) top = Math.max(top, roofAt(x + s * d, y + c * d), roofAt(x + c * d, y - s * d)); const w = Math.max(0, Math.min(top + 9, 300) - z); lift += (w - lift) * (1 - Math.exp(-dt * (w > lift ? 9 : 1.8))); if (lift < .05) lift = 0; curveNow += (curved - curveNow) * (1 - Math.exp(-dt * 5)); if (Math.abs(curved - curveNow) < .002) curveNow = curved;
}

// ---------------------------------------------------------------- frame loop
let dirty = true, lastTs = 0, lastDraw = 0, seen = '', cap = 1; const perf = { n: 0, a: new Float32Array(24), ok: 0 };
const mark = () => { dirty = true; ui(); };
function resize() {
  const c = cw(), h = ch(), dpr = Math.min(devicePixelRatio || 1, T.dpr || 2), k = Math.min(1, Math.sqrt((HI ? 3.4e6 : 2.5e6) / (c * h * dpr * dpr))) * (T.res || res); W = Math.max(2, Math.round(c * dpr * k)); H = Math.max(2, Math.round(h * dpr * k)); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  OK = Math.min(devicePixelRatio || 1, 2); OW = Math.round(c * OK); OH = Math.round(h * OK); if (ov.width !== OW || ov.height !== OH) { ov.width = OW; ov.height = OH; } areas(); dirty = true;
}
function areas() { barH = innerHeight - $('bar').getBoundingClientRect().top; blocked = ['top', 'side', 'bar', 'card', 'legend'].map(i => $(i)).filter(e => e && !e.hidden && e.offsetWidth).map(e => { const r = e.getBoundingClientRect(); return [(r.left - 8) * OK, (r.top - 6) * OK, (r.width + 16) * OK, (r.height + 12) * OK]; }); }
function adapt(ms) { // resolution follows the machine: the middle one of 24 frame times decides, so single hitches do not count
  if (T.res) return; perf.a[perf.n++] = ms; const slow = perf.n > 3 && perf.n < 24 && Math.min(...perf.a.subarray(0, perf.n)) > 90; if (perf.n < 24 && !slow) return; const m = slow ? 99 : perf.a.sort()[12]; perf.n = 0;
  if (m > 21.5 && res > .42) { cap = res; res = Math.max(.42, res * (m > 42 ? .74 : .87)); perf.ok = 0; resize(); } else if (m < 17.7 && res < 1 && ++perf.ok > 5) { const r = Math.min(1, res * 1.12); perf.ok = 0; if (r < cap * .98 || cap === 1) { res = r; resize(); } else cap = Math.min(1, cap * 1.05); }
}
function drawFrame(still) {
  const o = film ? view(filmCam(film.t)) : view(cam), ps = passes(o); let fresh = 0; stats.tri = stats.calls = 0; bind(1, City.tNoise); bind(2, City.tGround); bind(3, City.tCity);
  for (const p of ps) if (LK[p.look].E > 0) { const n = SH.size, was = shDone; p.sun = sunMaps(p.look, o, still || fresh > 0); if (shDone !== was || SH.size !== n) fresh++; }
  const lit = !T.noglow && ps.some(p => GLOWS.includes(p.look)); if (lit) glowTargets();
  gl.bindFramebuffer(gl.FRAMEBUFFER, lit ? PP.ms : null); gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST); gl.depthMask(true); gl.stencilMask(255); gl.clearColor(.02, .025, .035, 0); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); bind(0, City.tInfo); bind(1, City.tNoise); bind(2, City.tGround); bind(3, City.tCity);
  for (const p of ps) pass(o, p); if (picked && !replay && !film) drawMark(o, picked.b, Math.min(1, (SEC() - picked.t0) / .25)); if (lit) glow(); overlay();
}
function frame(ts) {
  requestAnimationFrame(frame); now0 = performance.now(); const dt = Math.min(.1, (ts - lastTs) / 1000 || .016); if (!City || document.hidden || T.manual) { lastTs = ts; return; }
  const busy = fly || film || replay || wipe || intro || ptr.size || keys.size || vel[0] || vel[1] || split && split.x !== split.to || strips && SEC() - strips.t0 < 1.4 || Math.abs(cam.dist - aim.dist) > .5 || want !== look, idle = !busy && !spin && now0 - lastIn > 2200;
  if (calm && !busy && !dirty && !warm.length) return; if (idle && ts - lastDraw < 30) return; const gap = ts - lastDraw; lastDraw = ts; lastTs = ts; dirty = false; if (!calm) clock += dt;
  if (film) { film.t += dt; if (film.t >= 41.9) { stopFilm(); return; } } else move(dt);
  if (intro) { const t = SEC() - intro.t0; intro.r = calm ? 1e6 : 40 + (Math.max(0, t) / 2.4) ** 1.9 * 11500; if (t > 5 && want === look) intro = null; } if (split) { split.x += (split.to - split.x) * (split.drag ? 1 : 1 - Math.exp(-dt * 9)); if (Math.abs(split.to - split.x) < .001) split.x = split.to; }
  if (!calm && look === RAIN && !film) { if (clock > bolt) { boltAt = clock; bolt = clock + 9 + Math.random() * 9; } const u = clock - boltAt; flash = u < .9 ? .5 * Math.exp(-u * 5) * (1 - Math.exp(-u * 40)) : 0; } else flash = film && film.t > 14.4 && film.t < 15.8 ? .55 * Math.exp(-(film.t - (film.t > 15.4 ? 15.4 : 14.48)) * 5) : 0;
  try { step(); warmUp(); drawFrame(false); } catch (e) { fail('Trình duyệt này không vẽ được bản đồ.', e); throw e; }
  if (!idle) adapt(Math.min(gap, 400)); if (split) placeSplit(); if (!(++uiN % 6)) live();
}
let bolt = 6, boltAt = -9, uiN = 0, shDone = 0;

// ---------------------------------------------------------------- interface
const press = (e, on) => e.setAttribute('aria-pressed', on ? 'true' : 'false'), plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const lookBtn = NAMES.map((n, i) => { const b = document.createElement('button'), im = document.createElement('span'), tx = document.createElement('span'); b.type = 'button'; b.className = 'look'; b.id = 'look-' + LOOKS[i].toLowerCase(); im.className = 'pic'; im.style.backgroundPositionX = `${i / 9 * 100}%`; tx.textContent = n; b.append(im, tx); b.addEventListener('click', () => { poke(); setLook(i); b.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'nearest', inline: 'center' }); }); $('looks').append(b); return b; });
function ui() {
  const cur = split && split.side === 'L' ? split.a : want; lookBtn.forEach((b, i) => { press(b, !strips && i === cur); b.classList.toggle('busy', City && !strips && i === cur && !need(i, false)); });
  press($('bPlaces'), !$('places').hidden); press($('bBuild'), !!replay); press($('bSplit'), !!split); press($('bStrips'), !!strips); $('bFlat').textContent = curved ? 'Phẳng' : 'Cong'; $('bFlat').setAttribute('aria-label', curved ? 'Trải phẳng mặt đất' : 'Uốn cong mặt đất như trong phim');
  $('split').hidden = !split; if (split) { $('sa').textContent = NAMES[split.a]; $('sb').textContent = NAMES[want]; press($('sa'), split.side === 'L'); press($('sb'), split.side === 'R'); }
  const data = !film && !replay && !strips && (look === DATA || split && split.a === DATA); if ($('legend').hidden === !!data) { $('legend').hidden = !data; } document.body.classList.toggle('building', !!replay); if (OW > 1) areas();
}
function live() { // small things that follow the camera
  const az = -(cam.yaw + 38.7); $('needle').style.transform = `rotate(${az.toFixed(1)}deg)`; const flat = cam.pitch > 70; if (seen !== flat) { seen = flat; $('bTilt').textContent = flat ? '3D' : '2D'; $('bTilt').setAttribute('aria-label', flat ? 'Nghiêng về góc nhìn 3D' : 'Nhìn thẳng từ trên xuống'); }
  for (const b of lookBtn) if (b.classList.contains('busy')) { ui(); break; } const R = film || replay; $('now').hidden = !R; if (R) { const n = film ? (film.t < 4 ? SCAN : film.t < 9.69 ? BLOCK : film.t >= FIN ? -1 : look) : replay.tb === undefined ? SCAN : replay.tb < RT + 2 ? BLOCK : replay.to, tb = R.tb, c = R.cast && tb > 0 && tb < (film ? 5.6 : RT + 1.4) ? below(R.cast.tot, tb - .25) : 0; $('nowL').textContent = n < 0 ? '' : NAMES[n]; $('nowC').textContent = R.hold ? 'đang chuẩn bị…' : c ? `đã dựng ${vn(Math.min(City.N, c))} nhà` : ''; if (n < 0) $('now').hidden = true; }
}
function placeSplit() { if (!split) return; const x = split.x * cw(); $('sh').style.left = x + 'px'; $('sa').style.right = cw() - x + 12 + 'px'; $('sb').style.left = x + 12 + 'px'; $('sh').setAttribute('aria-valuenow', Math.round(split.x * 100)); }
function toggleSplit() { if (!City || film) return; const on = !split; if (replay) endReplay(); if (strips) strips = null; if (on) { wipe = null; if (look !== want && need(want, false)) look = want; split = { a: look === BLOCK ? DAY : BLOCK, x: 0, to: .5, side: 'R' }; if (calm) split.x = .5; } else split = null; mark(); placeSplit(); }
function toggleStrips() { if (!City || film) return; const on = !strips; if (replay) endReplay(); split = null; wipe = null; select(-1); strips = on ? { t0: SEC(), s: null } : null; mark(); }
function closeAll() { if (!$('places').hidden) { $('places').hidden = true; $('q').value = ''; list(''); } mark(); }
let hintT = 0; function hideHint() { $('hint').classList.add('off'); clearTimeout(hintT); }
const row = (n, v, f) => { const b = document.createElement('button'), a = document.createElement('span'), c = document.createElement('span'); b.type = 'button'; a.textContent = n; c.textContent = v; c.className = 'num'; b.append(a, c); b.addEventListener('click', () => { poke(); f(); cv.focus({ preventScroll: true }); }); const li = document.createElement('li'); li.append(b); return li; };
let index = null;
function list(q) {
  const ul = $('plist'), f = []; q = plain(q.trim()); if (!q) for (const p of PLACES) f.push(row(p[1], p[4] >= 60 ? vn(p[4], p[4] % 1 ? 1 : 0) + ' m' : '', () => goPlace(p)));
  else { if (!index) { const m = new Map(); const put = (b, n) => { const c = centre(b), k = n + '|' + (c[0] / 160 | 0) + '|' + (c[1] / 160 | 0), o = m.get(k); if (!o || c[2] > o.h) m.set(k, { b, n, s: plain(n), h: c[2] }); }; City.landmarks.forEach((l, i) => put(City.N + i, l.n)); for (const [b, n] of City.names) put(b, n); index = [...m.values()].sort((a, b) => b.h - a.h); } const w = q.split(/\s+/), r = index.filter(e => w.every(t => e.s.includes(t))); r.sort((a, b) => b.s.startsWith(q) - a.s.startsWith(q)); for (const e of r.slice(0, 40)) f.push(row(e.n, vn(e.h, e.h < 10 ? 1 : 0) + ' m', () => goBuilding(e.b))); if (!r.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = 'Không thấy tên này trong dữ liệu.'; f.push(li); } }
  ul.replaceChildren(...f); ul.scrollTop = 0;
}
const click = (i, f) => $(i).addEventListener('click', () => { poke(); f(); });
click('bPlaces', () => { const p = $('places'); if (p.hidden) { list(''); p.hidden = false; select(-1); if (!coarse) $('q').focus(); mark(); } else closeAll(); }); click('pClose', () => { closeAll(); $('bPlaces').focus(); }); $('q').addEventListener('input', e => list(e.target.value)); $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const b = $('plist').querySelector('button'); if (b) b.click(); } });
click('bBuild', () => { if (replay) endReplay(); else startReplay(); }); click('bSplit', toggleSplit); click('bStrips', toggleStrips); click('bFilm', startFilm); click('stop', stopFilm); click('cancel', stopFilm); click('cClose', () => select(-1)); click('cSpin', () => { if (spin || spinNext) { stopSpin(); return; } const [x, y, h] = centre(picked.b); flyTo({ x, y, z: h * .42, pitch: clamp(cam.pitch, 10, 38), dist: clamp(cam.dist, h * 2.1 + 160, 1600) }, 1.2); if (calm) return; spinNext = 9; press($('cSpin'), true); });
click('north', () => { flyTo({ yaw: -38.7 }, .7); }); click('bTilt', () => { const f = cam.pitch > 70; rebase(); flyTo(f ? { pitch: 24 } : { pitch: 89, dist: Math.max(cam.dist, 900) }, .9); }); click('bFlat', () => { curved = curved ? 0 : 1; if (calm) curveNow = curved; mark(); }); click('zin', () => zoomAt(cw() / 2, ch() / 2, .62)); click('zout', () => zoomAt(cw() / 2, ch() / 2, 1.6)); click('bAbout', () => { closeAll(); $('about').showModal(); }); click('aClose', () => $('about').close()); $('about').addEventListener('click', e => { if (e.target === $('about')) $('about').close(); });
click('sa', () => { split.side = 'L'; mark(); }); click('sb', () => { split.side = 'R'; mark(); });
{ const h = $('sh'); h.addEventListener('pointerdown', e => { h.setPointerCapture(e.pointerId); split.drag = true; poke(); }); h.addEventListener('pointermove', e => { if (split && split.drag) { split.x = split.to = clamp(e.clientX / cw(), .02, .98); placeSplit(); dirty = true; } }); for (const t of ['pointerup', 'pointercancel']) h.addEventListener(t, () => { if (split) split.drag = false; }); h.addEventListener('keydown', e => { const d = { ArrowLeft: -.03, ArrowRight: .03 }[e.key]; if (d && split) { split.to = clamp(split.to + d, .02, .98); e.preventDefault(); e.stopPropagation(); poke(); } }); }
cv.addEventListener('pointerdown', e => { if (!City) return; cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true }); if (film) { stopFilm(); return; } poke(); const m = e.pointerType === 'mouse'; if (m && e.button === 1) e.preventDefault(); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: 0, t: performance.now(), orbit: m && (e.button || e.ctrlKey || e.shiftKey || e.metaKey) }); if (ptr.size === 2) [...ptr.values()][0].far = 99; begin(); });
cv.addEventListener('pointermove', moved); for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, lifted); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { e.preventDefault(); if (!City || film) return; poke(); if (fly) { fly = null; Object.assign(aim, cam); } const f = Math.exp(clamp(e.deltaY * (e.deltaMode ? 26 : 1), -160, 160) * (e.ctrlKey ? .009 : .0021)); if (aim.z > 1 && f > 1) rebase(); const g = gnd(cssView(), e.clientX, e.clientY, cam.dist * 3.4 + 300), d = clamp(aim.dist * f, 70, 13000), r = d / aim.dist; aim.x = g[0] + (aim.x - g[0]) * r; aim.y = g[1] + (aim.y - g[1]) * r; aim.dist = d; fence(aim); }, { passive: false });
const KEY = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', KeyQ: 'rl', KeyE: 'rr', KeyR: 'tu', KeyF: 'td', Equal: 'in', NumpadAdd: 'in', Minus: 'out', NumpadSubtract: 'out' };
addEventListener('keydown', e => { if (!City || e.target.matches('input') || $('about').open || e.ctrlKey || e.metaKey || e.altKey) { if (e.key === 'Escape' && e.target.matches('input')) closeAll(); return; } if (e.key === 'Escape') { if (film || document.body.classList.contains('film')) stopFilm(); else if (!$('places').hidden) closeAll(); else if (replay) endReplay(); else select(-1); return; } if (film) return; const onUi = e.target.closest && e.target.closest('#bar,#places,#side'), k = KEY[e.code]; if (k && !(onUi && e.code.startsWith('Arrow'))) { poke(); if (fly) { fly = null; Object.assign(aim, cam); } keys.add(k); e.preventDefault(); return; } if (/^Digit\d$/.test(e.code)) { poke(); setLook((+e.code[5] + 9) % 10); } });
addEventListener('keydown', e => { if (e.key === 'Tab') document.body.classList.add('kb'); }, true); addEventListener('pointerdown', () => document.body.classList.remove('kb'), true);
addEventListener('keyup', e => { const k = KEY[e.code]; if (k) keys.delete(k); }); addEventListener('blur', () => keys.clear()); addEventListener('resize', resize); addEventListener('hashchange', () => { const p = PLACES.find(p => '#' + p[0] === location.hash); if (p && City) goPlace(p); }); document.addEventListener('visibilitychange', () => { if (document.hidden && film) stopFilm(); });
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('Bộ xử lý đồ hoạ vừa dừng bản đồ.', null); });

// ---------------------------------------------------------------- start
let dead = false;
function fail(msg, e) { if (dead) return; dead = true; City = null; $('load').hidden = false; $('load').classList.add('bad'); $('lT').textContent = msg; $('lS').textContent = 'Thử tải lại trang. Nếu vẫn không được, mở bằng Chrome, Edge hoặc Safari bản mới trên máy khác.'; $('again').hidden = false; if (e) console.error(e); }
$('again').addEventListener('click', () => location.reload());
function boot() {
  if (!gl) { fail('Trình duyệt này không có WebGL 2.', null); return; } const TOTAL = 176831; { const p = PLACES.find(p => '#' + p[0] === location.hash); if (p) set({ x: p[2], y: p[3], z: p[8], yaw: p[5], pitch: p[6], dist: p[7] * (cw() < ch() ? 1.22 : 1) }); else home(); }
  try { need(SCAN, false); need(DAY, false); } catch (e) { fail('Trình duyệt này không vẽ được bản đồ.', e); return; }
  const w = new Worker('worker.js'); w.onerror = e => fail('Không tải được dữ liệu thành phố.', e.message || e); w.onmessage = ({ data: m }) => {
    if (m.type === 'progress') { $('lN').textContent = vn(Math.round(TOTAL * m.p)); $('lB').style.transform = `scaleX(${m.p})`; } else if (m.type === 'stage') { $('lN').textContent = vn(TOTAL); $('lS').textContent = 'Đang xếp từng căn vào đúng chỗ…'; $('load').classList.add('work'); }
    else if (m.type === 'error') fail('Không tải được dữ liệu thành phố.', m.message); else { w.terminate(); const o = m.out; setTimeout(() => { try { upload(o); City.rank = Uint16Array.from([...City.H, ...City.landmarks.map(l => Math.round(l.h * 10))]).sort(); resize(); wait(); } catch (e) { fail('Trình duyệt này không vẽ được bản đồ.', e); } }, 30); }
  }; w.postMessage({ url: 'city.json', total: 5066444, names: 'names.json' });
}
function home() { const p = cw() < ch(); set({ x: p ? 4960 : 4880, y: p ? 2320 : 2380, z: 0, yaw: p ? 4 : 3, pitch: p ? 17 : 15, dist: p ? 1500 : 1330 }); }
function wait() { // the first picture needs the scan shaders only
  if (!need(SCAN, false)) { setTimeout(wait, 40); return; } $('load').classList.add('gone'); setTimeout(() => { $('load').hidden = true; }, 700); look = calm && need(DAY, false) ? DAY : SCAN; want = T.want ?? DAY; const o = view(cam); intro = { t0: SEC(), c: ground(o, W / 2, H * .96), r: 0, first: true }; document.body.classList.add('on'); mark(); lastIn = performance.now(); if (!calm && !T.nospin) { spin = 1.1; setTimeout(() => { if (!touched) spin = 0; }, 26000); }
  $('hint').textContent = coarse ? 'Một ngón để đi, hai ngón để xoay, nghiêng và phóng. Chạm vào nhà để xem chiều cao.' : 'Kéo để đi, chuột phải để xoay, lăn để phóng. Bấm vào nhà để xem chiều cao.'; $('hint').classList.remove('off'); hintT = setTimeout(hideHint, 11000);
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { dirty = true; if (OW > 1) areas(); });
if (T.on) window.cityDebug = { cam, set, view, passes, drawFrame, stats, PR, need, setLook, startReplay, startFilm, stopFilm, toggleSplit, toggleStrips, select, pickAt, goPlace, goBuilding, PLACES, get City() { return City; }, get look() { return look; }, set look(v) { look = want = v; intro = null; wipe = null; mark(); }, get replay() { return replay; }, get film() { return film; }, get strips() { return strips; }, get split() { return split; }, get W() { return W; }, get H() { return H; }, resize, overlay, live, move, ground, proj, facts, clock: v => { clock = v; }, now: v => { now0 = v; }, curve: v => { curved = curveNow = v; }, frame, lod, gl, OPT, set lift(v) { lift = v; }, step, set intro(v) { intro = v; } };
$('sh').setAttribute('aria-valuemin', 0); $('sh').setAttribute('aria-valuemax', 100); ui(); requestAnimationFrame(frame); boot();
}
