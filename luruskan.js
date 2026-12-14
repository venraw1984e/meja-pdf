/* Meja PDF — deteksi arah (0/90/180/270) dan kemiringan halaman hasil pindaian.
   Murni (tanpa DOM) agar bisa diuji di Node. Semua dihitung di browser; tidak ada yang diunggah.

   Masukan : gambar abu-abu (Uint8Array, 0=hitam..255=putih) berukuran W x H, sisi terpanjang ±900 px.
   Keluaran: { rot, skew, status }
     rot    : putaran searah jarum jam (0/90/180/270) agar halaman tegak
     skew   : derajat putaran BERLAWANAN jarum jam agar baris teks mendatar (kemiringan kecil, -6..6)
     status : 'ok' | 'ragu-atas' (mendatar/tegak yakin, atas/bawah tidak) | 'ragu-sumbu' | 'kosong'

   Cara kerja (diuji pada pindaian KK, KTP, sertifikat, SPPT, surat; tidak ada yang salah putar —
   halaman yang meragukan dilaporkan 'ragu-atas' dan TIDAK dibalik):
   1. Garis tabel dibuang, lalu profil baris dibandingkan dengan profil kolom -> teks mendatar atau tegak.
   2. Kemiringan: sudut yang membuat profil baris paling "tajam".
   3. Atas/bawah: huruf kecil lebih banyak punya bagian atas (b d h k l t) daripada bawah (g j p q y),
      dan sebaran tinta (kop/judul di atas, ruang kosong di bawah). Keduanya harus sepakat. */
(function (root) {
  'use strict';

  function otsu(g) {
    const h = new Float64Array(256);
    for (let i = 0; i < g.length; i++) h[g[i]]++;
    const n = g.length;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * h[i];
    let w = 0, m = 0, best = 0, bi = 0;
    for (let t = 0; t < 256; t++) {
      w += h[t] / n; m += t * h[t] / n;
      const mt = sum / n, d = w * (1 - w);
      if (d <= 0) continue;
      const sb = (mt * w - m) ** 2 / d;
      if (sb > best) { best = sb; bi = t; }
    }
    return bi;
  }

  /* 1 = tinta. Tepi 3% dibuang (bayangan pinggir kertas hasil scan). */
  function binar(g, W, H) {
    const t = Math.min(otsu(g), 200) * 0.92, b = new Uint8Array(W * H);
    const mh = Math.floor(H * .03), mw = Math.floor(W * .03);
    for (let y = mh; y < H - mh; y++) for (let x = mw; x < W - mw; x++) { const i = y * W + x; if (g[i] < t) b[i] = 1; }
    return b;
  }

  function rowSums(b, W, H) {
    const r = new Float64Array(H);
    for (let y = 0; y < H; y++) { let s = 0; const o = y * W; for (let x = 0; x < W; x++) s += b[o + x]; r[y] = s; }
    return r;
  }
  function profScore(b, W, H, smooth) {
    let r = rowSums(b, W, H); let tot = 0, d2 = 0;
    if (smooth > 1) { /* haluskan: pola rapat antarhuruf hilang, pola antarbaris (lebih lebar) tetap */
      const s = new Float64Array(H), k = smooth; let acc = 0;
      for (let y = 0; y < H; y++) { acc += r[y]; if (y >= k) acc -= r[y - k]; s[y] = acc / Math.min(k, y + 1); }
      r = s;
    }
    for (let y = 0; y < H; y++) tot += r[y];
    for (let y = 1; y < H; y++) { const d = r[y] - r[y - 1]; d2 += d * d; }
    return d2 / (tot + 1);
  }
  function transpose(b, W, H) {
    const t = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) t[x * H + y] = b[y * W + x];
    return t;
  }
  /* Putar 90° searah jarum jam: hasil berukuran H x W. */
  function rot90cw(b, W, H) {
    const t = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) t[x * H + (H - 1 - y)] = b[y * W + x];
    return t;
  }
  /* Tandai deretan tinta mendatar sepanjang >= L (garis tabel). */
  function runsMask(b, W, H, L) {
    const m = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      const o = y * W; let x = 0;
      while (x < W) {
        if (b[o + x]) { const s = x; while (x < W && b[o + x]) x++; if (x - s >= L) m.fill(1, o + s, o + x); }
        else x++;
      }
    }
    return m;
  }
  function noLines(b, W, H) {
    const mh = runsMask(b, W, H, Math.max(20, Math.floor(W * .06)));
    const bt = transpose(b, W, H), mvt = runsMask(bt, H, W, Math.max(20, Math.floor(H * .06)));
    const c = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; c[i] = b[i] && !mh[i] && !mvt[x * H + y] ? 1 : 0; }
    return c;
  }

  /* Putar gambar biner sebesar deg derajat BERLAWANAN jarum jam terhadap pusat, ukuran tetap (tetangga terdekat). */
  function rotSmall(b, W, H, deg) {
    const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cx = W / 2, cy = H / 2, o = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      const dy = y + .5 - cy;
      for (let x = 0; x < W; x++) {
        const dx = x + .5 - cx, xs = Math.floor(cx + dx * ca - dy * sa), ys = Math.floor(cy + dx * sa + dy * ca);
        if (xs >= 0 && xs < W && ys >= 0 && ys < H && b[ys * W + xs]) o[y * W + x] = 1;
      }
    }
    return o;
  }

  /* Kemiringan: proyeksikan titik tinta ke sumbu tegak yang diputar, cari profil paling tajam. */
  function skewAngle(b, W, H) {
    const xs = [], ys = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (b[y * W + x]) { xs.push(x + .5 - W / 2); ys.push(y + .5 - H / 2); }
    const n = xs.length; if (n < 200) return 0;
    const r = new Float64Array(H + 2);
    const score = deg => {
      const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a); r.fill(0); let tot = 0;
      for (let i = 0; i < n; i++) { const yy = Math.floor(-xs[i] * sa + ys[i] * ca + H / 2); if (yy >= 0 && yy < H) { r[yy]++; tot++; } }
      let d2 = 0; for (let y = 1; y < H; y++) { const d = r[y] - r[y - 1]; d2 += d * d; }
      return d2 / (tot + 1);
    };
    let ba = 0, bs = -1;
    for (let k = -24; k <= 24; k++) { const a = k * .25, s = score(a); if (s > bs) { bs = s; ba = a; } }
    const a0 = ba;
    for (let k = -5; k <= 5; k++) { const a = a0 + k * .05, s = score(a); if (s > bs) { bs = s; ba = a; } }
    return Math.round(ba * 100) / 100;
  }

  /* Pita baris teks (tinggi 6-80 px). */
  function lines(b, W, H) {
    const r = rowSums(b, W, H), thr = Math.max(2, W * 0.004), out = [];
    let i = 0;
    while (i < H) {
      if (r[i] > thr) { let j = i; while (j < H && r[j] > thr) j++; if (j - i >= 6 && j - i <= 80) out.push([i, j]); i = j; }
      else i++;
    }
    return out;
  }
  /* >0: lebih banyak tinta di atas inti huruf (ascender) daripada di bawah (descender) -> tegak. */
  function ascender(b, W, H) {
    let acc = 0, nl = 0;
    for (const [a, c] of lines(b, W, H)) {
      const rp = []; let mx = 0, tot = 0;
      for (let y = a; y < c; y++) { let s = 0; const o = y * W; for (let x = 0; x < W; x++) s += b[o + x]; rp.push(s); if (s > mx) mx = s; tot += s; }
      if (!mx) continue;
      let t0 = -1, t1 = -1;
      for (let k = 0; k < rp.length; k++) if (rp[k] >= mx * .5) { if (t0 < 0) t0 = k; t1 = k; }
      let up = 0, dn = 0;
      for (let k = 0; k < t0; k++) up += rp[k];
      for (let k = t1 + 1; k < rp.length; k++) dn += rp[k];
      acc += (up - dn) / tot; nl++;
    }
    return nl < 3 ? 0 : acc / nl;
  }
  /* >0: tinta lebih banyak di bagian atas halaman. */
  function mass(b, W, H) {
    const r = rowSums(b, W, H); let s = 0, t = 0;
    for (let y = 0; y < H; y++) { s += (0.5 - y / H) * r[y]; t += r[y]; }
    return s / (t + 1);
  }

  function detect(gray, W, H) {
    const b = binar(gray, W, H);
    let ink = 0; for (let i = 0; i < b.length; i++) ink += b[i];
    if (ink > b.length * .35 || ink < 500) return { rot: 0, skew: 0, status: 'kosong' };
    const k = (root.LURUS_SMOOTH !== undefined) ? root.LURUS_SMOOTH : Math.max(3, Math.round(Math.max(W, H) / 225));
    const c = noLines(b, W, H), a0 = profScore(c, W, H, k), a90 = profScore(transpose(c, W, H), H, W, k), ratio = a90 / (a0 + 1e-9);
    let base, bb, w, h;
    /* Ambang 1,5: semua pindaian uji (KK, KTP, sertifikat, SPPT, surat) punya rasio >= 2,2;
       halaman nyaris tanpa baris teks (sampul, lambang) atau baris berisi teks berulang < 1,4. */
    if (ratio > 1.5) { base = 90; bb = rot90cw(b, W, H); w = H; h = W; }
    else if (ratio < 1 / 1.5) { base = 0; bb = b; w = W; h = H; }
    else return { rot: 0, skew: 0, status: 'ragu-sumbu', ratio };
    const sk = skewAngle(bb, w, h);
    const bs = Math.abs(sk) > .1 ? rotSmall(bb, w, h, sk) : bb;
    /* Dua petunjuk harus sepakat; bila bertentangan atau sama-sama lemah -> ragu (halaman tidak dibalik). */
    const A = ascender(bs, w, h) * 8, M = mass(bs, w, h);
    const sa = Math.abs(A) >= 0.05 ? Math.sign(A) : 0, sm = Math.abs(M) >= 0.03 ? Math.sign(M) : 0;
    const s = sa && sm && sa !== sm ? 0 : (sa || sm);
    if (!s) return { rot: base, skew: sk, status: 'ragu-atas', axis: base, ratio };
    return { rot: s > 0 ? base : (base + 180) % 360, skew: sk, status: 'ok', axis: base, ratio };
  }

  root.Luruskan = { detect };
})(typeof window !== 'undefined' ? window : globalThis);
