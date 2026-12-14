<?php
// Password disimpan di password.php (tidak ikut ke GitHub). Contoh: password.contoh.php
$APP_PASSWORD = '';
if (is_file(__DIR__ . '/password.php')) {
    require __DIR__ . '/password.php';
}

ini_set('session.cookie_httponly', '1');
ini_set('session.use_strict_mode', '1');
if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
    ini_set('session.cookie_secure', '1');
}
session_start();

if (isset($_POST['action']) && $_POST['action'] === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
    header('Location: ' . strtok($_SERVER['REQUEST_URI'], '?'));
    exit;
}

$loginError = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['password'])) {
    $input = (string)$_POST['password'];
    $pakaiHash = strpos($APP_PASSWORD, '$2y$') === 0 || strpos($APP_PASSWORD, '$argon2') === 0;
    $ok = $APP_PASSWORD !== ''   // password.php belum ada / kosong -> tidak bisa masuk
        && ($pakaiHash ? password_verify($input, $APP_PASSWORD) : hash_equals($APP_PASSWORD, $input));
    if ($ok) {
        session_regenerate_id(true);
        $_SESSION['meja_pdf_auth'] = true;
        header('Location: ' . strtok($_SERVER['REQUEST_URI'], '?'));
        exit;
    }
    usleep(400000);
    $loginError = 'Password salah. Silakan coba lagi.';
}

if (empty($_SESSION['meja_pdf_auth'])):
?>
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Masuk — Meja PDF</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>📄</text></svg>">
<style>
:root{--bg:#e8ecf0;--pn:#fff;--ink:#17202b;--mut:#5c6877;--ln:#cdd5de;--acc:#2542ff;--ai:#fff;--dg:#c62828}
@media (prefers-color-scheme:dark){:root{--bg:#0f1318;--pn:#1a2029;--ink:#e7ecf2;--mut:#93a0b0;--ln:#2b3440;--acc:#7d90ff;--ai:#0f1318;--dg:#ff7b72}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.card{width:min(380px,100%);background:var(--pn);border:1px solid var(--ln);border-radius:14px;padding:28px 24px;box-shadow:0 10px 30px rgba(0,0,0,.12)}
h1{margin:0 0 6px;font-size:22px;letter-spacing:-.02em}
p{margin:0 0 20px;color:var(--mut);font-size:14px}
.pw{position:relative;display:flex;align-items:center}
input[type=password],input[type=text]{width:100%;font:inherit;color:var(--ink);background:var(--pn);border:1px solid var(--ln);border-radius:10px;padding:11px 44px 11px 12px}
input:focus{outline:2px solid var(--acc);outline-offset:1px}
.eye{position:absolute;right:6px;background:transparent;border:0;color:var(--mut);cursor:pointer;padding:6px 8px;font-size:16px;border-radius:6px}
.btn{width:100%;margin-top:14px;padding:11px 16px;border:0;border-radius:10px;background:var(--acc);color:var(--ai);font:inherit;font-weight:600;cursor:pointer}
.err{margin:12px 0 0;color:var(--dg);font-size:13px;font-weight:500}
</style>
</head>
<body>
<form class="card" method="post" autocomplete="off">
  <h1>Meja PDF</h1>
  <p>Masukkan password untuk membuka aplikasi.</p>
  <div class="pw">
    <input type="password" id="pw" name="password" placeholder="Password" required autofocus>
    <button type="button" class="eye" id="tgPw" aria-label="Tampilkan password" title="Tampilkan / sembunyikan password">👁</button>
  </div>
  <button type="submit" class="btn">Masuk</button>
  <?php if ($loginError): ?>
    <div class="err"><?= htmlspecialchars($loginError, ENT_QUOTES, 'UTF-8') ?></div>
  <?php endif; ?>
</form>
<script>
document.getElementById('tgPw').onclick=function(){
  var i=document.getElementById('pw');
  i.type=i.type==='password'?'text':'password';
  i.focus();
};
</script>
</body>
</html>
<?php exit; endif; ?>
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Meja PDF</title>
<meta name="description" content="Gabung, hapus, resize, edit teks, dan perkecil ukuran PDF langsung di browser.">
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>📄</text></svg>">
<link rel="stylesheet" href="style.css">
</head>
<body>
<aside id="side">
  <h1>Meja PDF</h1>
  <nav id="nav" aria-label="Alat PDF"></nav>
  <button id="help" type="button" class="helpbtn" title="Bantuan (F1)" aria-label="Bantuan">❓<span class="hlt"> Bantuan</span></button>
  <form class="logout-form" method="post">
    <input type="hidden" name="action" value="logout">
    <button type="submit" class="dng">Keluar</button>
  </form>
</aside>
<div id="work">
<header>
  <div class="bar">
    <div class="g" data-t="*"><button id="add">+ Tambah PDF</button><button id="un" title="Batalkan langkah terakhir (Ctrl+Z)" disabled>↶ Batalkan</button><button id="reset" class="dng" title="Kosongkan semua halaman dan file" disabled>Mulai baru</button></div>
    <div class="g" data-t="*"><span id="chips"></span></div>
    <div class="g" data-t="hapus ekstrak putar ukuran"><button id="all" disabled>Pilih semua</button></div>
    <div class="g" data-t="hapus"><button id="del" class="dng" disabled>Hapus halaman terpilih</button><span class="mut">Centang kotak di pojok kartu halaman yang akan dihapus.</span></div>
    <div class="g" data-t="ekstrak"><button id="ex" class="pri" disabled>Unduh halaman terpilih</button><span class="mut">Centang kotak di pojok kartu halaman yang ingin diambil.</span></div>
    <div class="g" data-t="pisah"><select id="sm" aria-label="Cara memisah"><option value="p">Satu file per halaman</option><option value="n">Setiap N halaman</option><option value="r">Rentang manual</option></select><input type="number" id="sn" value="2" min="1" aria-label="Jumlah halaman per file" hidden><input type="text" id="sr" placeholder="Contoh: 1-3, 4-6, 8" aria-label="Rentang halaman" hidden><button id="sp" class="pri" disabled>Pisah &amp; unduh ZIP</button></div>
    <div class="g" data-t="putar"><button id="lr" class="pri" disabled title="Deteksi halaman yang menyamping, terbalik, atau miring, lalu luruskan">✨ Luruskan otomatis</button><button id="rl" disabled>↺ Putar kiri</button><button id="rr" disabled>↻ Putar kanan</button><button id="r180" disabled>⇅ Balik 180°</button><button id="sk0" disabled title="Kembalikan kemiringan seperti semula">Batal luruskan miring</button><span class="mut" style="flex-basis:100%">Berlaku untuk halaman terpilih, atau semua halaman bila tidak ada yang dipilih. Halaman yang diluruskan kemiringannya disimpan sebagai gambar 200 dpi. Halaman bertanda ⚠ perlu dicek.</span></div>
    <div class="g" data-t="ukuran"><select id="sz" aria-label="Ukuran halaman" disabled><option value="">Ukuran asli</option><option value="595.28,841.89|A4">A4</option><option value="419.53,595.28|A5">A5</option><option value="841.89,1190.55|A3">A3</option><option value="612,792|Letter">Letter</option><option value="612,1008|Legal">Legal</option></select><button id="rs" disabled>Terapkan ukuran</button></div>
    <div class="g" data-t="teks"><span class="mut">Klik "Edit halaman" pada kartu untuk menambah teks, sorotan, gambar/tanda tangan (PNG/JPG), menutup tulisan lama, atau <b>menyensor permanen</b> data rahasia.</span></div>
    <div class="g" data-t="scan"><button id="openScan" class="pri" disabled>Buka Editor Scan</button><span class="mut">Edit langsung pada gambar scan: hapus area sesuai warna kertas, samakan gaya tulisan, pindah/salin, atau tukar potongan.</span></div>
    <div class="g" data-t="atur"><span class="mut">Seret kartu atau pakai ◀ ▶ untuk mengubah urutan. ⧉ menggandakan halaman, ＋ menyisipkan halaman kosong.</span></div>
    <div class="g" data-t="nomor"><select id="pn" aria-label="Posisi nomor"><option value="">Tanpa nomor</option><option value="c">Bawah tengah</option><option value="r">Bawah kanan</option><option value="l">Bawah kiri</option></select><select id="pf" aria-label="Format nomor"><option value="1">1, 2, 3</option><option value="2">Halaman 1 dari N</option></select></div>
    <div class="g" data-t="watermark"><input type="text" id="wm" placeholder="Teks watermark" maxlength="40" aria-label="Teks watermark"></div>
    <div class="g cap" data-t="cap">
      <label><input type="checkbox" id="cOn"> Pasang cap</label>
      <input type="text" id="cTx" value="SALINAN SESUAI ASLI" maxlength="40" aria-label="Teks cap">
      <label><input type="checkbox" id="cTgOn" checked> Tanggal</label><input type="date" id="cTg" aria-label="Tanggal cap">
      <input type="text" id="cKt" placeholder="Nama/NIP petugas (opsional)" maxlength="60" aria-label="Keterangan di bawah paraf">
      <span class="paraf"><b>Paraf:</b><button id="cPdraw" type="button">✍ Gambar</button><button id="cPup" type="button">Unggah PNG/JPG</button><img id="cPimg" alt="Paraf" hidden><button id="cPdel" type="button" class="dng" hidden title="Hapus paraf">✕</button><input type="file" id="cPfi" accept="image/png,image/jpeg" hidden></span>
      <span class="brk"></span>
      <label>Posisi <select id="cPs" aria-label="Posisi cap"><option value="br">Kanan bawah</option><option value="bl">Kiri bawah</option><option value="tr">Kanan atas</option><option value="tl">Kiri atas</option></select></label>
      <label>Warna <select id="cWr" aria-label="Warna cap"><option value="b">Biru</option><option value="m">Merah</option><option value="u">Ungu</option><option value="h">Hitam</option></select></label>
      <label>Ukuran <select id="cUk" aria-label="Ukuran cap"><option value="s">Kecil</option><option value="m" selected>Sedang</option><option value="l">Besar</option></select></label>
      <label>Halaman <select id="cHl" aria-label="Halaman yang dicap"><option value="all">Semua halaman</option><option value="sel">Hanya yang dicentang</option></select></label>
      <button id="cPv" disabled>Pratinjau</button>
      <span class="mut" style="flex-basis:100%">Cap ikut terpasang saat Unduh PDF dan Perkecil. Paraf hanya disimpan sementara di browser ini dan hilang saat halaman ditutup.</span>
    </div>
    <div class="g" data-t="kecil"><label>Batas ukuran <select id="tp" aria-label="Batas ukuran file"><option value="2048" selected>Di bawah 2 MB (batas unggah)</option><option value="1024">Di bawah 1 MB</option><option value="500">Di bawah 500 KB</option><option value="5120">Di bawah 5 MB</option><option value="c">Ukuran lain…</option><option value="auto">Otomatis (terkecil yang masih jelas)</option></select></label><label id="tgw" hidden><input type="number" id="tg" value="500" min="20" step="50" aria-label="Batas ukuran file dalam KB"> KB</label><label title="Bila beberapa PDF dibuka (mis. KK dan sertifikat), masing-masing diperkecil sendiri dan diunduh dalam satu ZIP"><input type="checkbox" id="pf2" checked> Tiap file terpisah</label><select id="qm" aria-label="Tingkat kejelasan tulisan"><option value="j">Tulisan jelas (disarankan)</option><option value="s">Seimbang</option><option value="k">Sekecil mungkin</option></select><label><input type="checkbox" id="gr"> Abu-abu</label><button id="cp" class="pri" disabled>Perkecil ukuran file</button><span class="mut" style="flex-basis:100%">Catatan: PDF hasil scan yang sudah terkompres (mis. dari iLovePDF) sering tidak bisa diperkecil lagi — bila begitu, file disimpan apa adanya. Fitur ini paling efektif untuk PDF yang belum pernah dikompres.</span></div>
    <span class="sp"></span>
    <span id="st">Belum ada PDF</span>
    <div class="g" data-t="gabung hapus atur putar ukuran teks scan nomor watermark cap"><button class="pri" id="dl" disabled>Unduh PDF</button></div>
  </div>
  <input type="file" id="fi" accept="application/pdf,.pdf" multiple hidden>
</header>
<main>
  <div id="empty"><h2 id="ht"></h2><p id="hd"></p><button id="add2">Pilih PDF</button><p style="margin:14px 0 0"><button id="help2" type="button" class="lnk">Baru pertama kali? Lihat cara pakai</button></p><p style="margin:18px 0 0;font-size:13px">atau seret file PDF ke sini. File Anda aman: diproses di browser dan tidak diunggah.</p></div>
  <div id="grid"></div>
</main>
</div>

<div id="ed" hidden>
  <div class="etb">
    <button id="mT" class="on">Teks</button>
    <button id="mH">Sorot</button>
    <button id="mR" title="Menutupi tampilan saja — tulisan di baliknya masih ada">Tutup (putih)</button>
    <button id="mX" title="Menghapus permanen tulisan di baliknya; halaman menjadi gambar">Sensor (hitam)</button>
    <button id="mI">Gambar / TTD</button><input type="file" id="fim" accept="image/png,image/jpeg" hidden>
    <select id="ff" aria-label="Jenis huruf"><option value="Helvetica">Sans</option><option value="HelveticaBold">Sans tebal</option><option value="TimesRoman">Serif</option><option value="TimesRomanBold">Serif tebal</option><option value="Courier">Mono</option><option value="CourierBold">Mono tebal</option></select>
    <label>Ukuran <input type="number" id="fs" value="16" min="6" max="120"></label>
    <input type="color" id="co" value="#000000" aria-label="Warna teks">
    <span class="zc"><button id="zo" title="Perkecil tampilan" aria-label="Perkecil tampilan">−</button><span id="zl" class="mut">100%</span><button id="zi" title="Perbesar tampilan" aria-label="Perbesar tampilan">＋</button></span>
    <button id="rm" class="dng" disabled>Hapus item (Del)</button>
    <span class="mut">Untuk menyembunyikan data rahasia (NIK, rekening), pakai <b>Sensor (hitam)</b> — "Tutup (putih)" tidak menghapus tulisan.</span>
    <span class="sp"></span>
    <button class="pri" id="ok">Selesai</button>
  </div>
  <div class="esc"><div class="stage" id="stage"><canvas id="cv"></canvas><div class="ov t" id="ov"></div></div></div>
</div>

<div id="scEd" hidden>
  <div class="etb">
    <button id="scUndo" title="Urungkan (Ctrl+Z)" disabled>↶ Urungkan</button>
    <span class="zc"><button id="scZo" title="Perkecil tampilan" aria-label="Perkecil tampilan">−</button><span id="scZl" class="mut">100%</span><button id="scZi" title="Perbesar tampilan" aria-label="Perbesar tampilan">＋</button></span>
    <button id="scFit">Pas lebar</button>
    <button id="scZ100">100%</button>
    <span class="zc"><button id="scPrev" title="Halaman sebelumnya">◀</button><span id="scPg" class="mut">Hal – / –</span><button id="scNext" title="Halaman berikutnya">▶</button></span>
    <span id="scSt" class="mut">Siap</span>
    <span class="sp"></span>
    <button id="scCancel">Batal</button>
    <button id="scOk" class="pri">Selesai</button>
  </div>
  <div class="scbody">
    <div class="scview" id="scView">
      <div class="scstage" id="scStage">
        <canvas id="scCv"></canvas>
        <div class="scov" id="scOv">
          <div id="scBand" hidden></div>
          <div id="scSwap" hidden></div>
          <div id="scFloat" hidden></div>
        </div>
      </div>
    </div>
    <aside class="scpanel">
      <div class="scsec">
        <b>Alat Edit Scan</b>
        <div class="sctools" id="scTools">
          <button data-st="geser">Pilih / Geser</button>
          <button data-st="hapus" class="on">Hapus area (warna kertas)</button>
          <button data-st="gaya">Ambil gaya dari tulisan</button>
          <button data-st="teks">Tulis teks (menyatu)</button>
          <button data-st="pindah">Pindah / Salin potongan</button>
          <button data-st="tukar">Tukar dua potongan</button>
        </div>
      </div>
      <div class="scsec" id="scFloatBar" hidden>
        <b>Objek aktif</b>
        <div class="scrow">
          <button id="scApply" class="pri">Terapkan (Enter)</button>
          <button id="scEditTxt" hidden>Ubah teks (F2)</button>
          <button id="scDiscard" class="dng">Batal (Esc)</button>
        </div>
      </div>
      <div class="scsec">
        <b>Pengaturan teks</b>
        <label class="sclb">Font
          <select id="scFont">
            <option value="Arial,Helvetica,sans-serif|0">Arial</option>
            <option value="Arial,Helvetica,sans-serif|1">Arial Bold</option>
            <option value="'Times New Roman',Times,serif|0">Times New Roman</option>
            <option value="'Times New Roman',Times,serif|1">Times New Roman Bold</option>
            <option value="'Courier New',Courier,monospace|0">Courier New</option>
            <option value="Verdana,Geneva,sans-serif|0">Verdana</option>
            <option value="Tahoma,Geneva,sans-serif|0">Tahoma</option>
            <option value="Georgia,serif|0">Georgia</option>
            <option value="Helvetica,Arial,sans-serif|0">Helvetica</option>
          </select>
        </label>
        <div class="scgrid2">
          <label class="sclb">Rata
            <select id="scAlign">
              <option value="kiri">Kiri</option>
              <option value="kanan">Kanan</option>
              <option value="tengah">Tengah</option>
            </select>
          </label>
          <label class="sclb">Ukuran (pt)
            <input type="number" id="scSize" value="11" min="4" max="120" step="0.5">
          </label>
          <label class="sclb">Ketebalan
            <input type="number" id="scStroke" value="0" min="0" max="4" step="1">
          </label>
          <label class="sclb">Kelembutan
            <input type="number" id="scBlur" value="0.4" min="0" max="3" step="0.2">
          </label>
        </div>
        <label class="sclb" style="flex-direction:row;align-items:center;justify-content:space-between">Warna tinta
          <input type="color" id="scColor" value="#1e1e1e">
        </label>
      </div>
      <div class="scsec">
        <b>Opsi potongan</b>
        <label class="scchk"><input type="checkbox" id="scTrim" checked> Potong pas tulisan</label>
        <label class="scchk"><input type="checkbox" id="scMove" checked> Hapus asal (pindah)</label>
      </div>
      <div class="scsec">
        <b>Petunjuk</b>
        <p id="scHelp" class="mut" style="margin:0"></p>
      </div>
    </aside>
  </div>
  <div id="scAsk" class="scask" hidden>
    <div class="scask-box">
      <b id="scAskTitle">Tulis teks</b>
      <input type="text" id="scAskIn" placeholder="Ketik teks atau angka…">
      <div class="scrow">
        <button id="scAskOk" class="pri">OK</button>
        <button id="scAskNo">Batal</button>
      </div>
    </div>
  </div>
</div>

<script src="vendor/pdf-lib.min.js"></script>
<script src="vendor/pdf.min.js"></script>
<script src="vendor/jszip.min.js"></script>
<div id="pdDlg" class="dlg" hidden>
  <div class="dlg-box">
    <b>Gambar paraf</b>
    <p class="mut" style="margin:4px 0 8px">Goreskan paraf dengan mouse, jari, atau pena.</p>
    <canvas id="pdCv" width="600" height="240"></canvas>
    <div class="scrow"><button id="pdClr" type="button">Hapus goresan</button><span class="sp"></span><button id="pdNo" type="button">Batal</button><button id="pdOk" type="button" class="pri">Pakai paraf</button></div>
  </div>
</div>
<div id="pvDlg" class="dlg" hidden>
  <div class="dlg-box pv">
    <div class="scrow"><b>Pratinjau cap</b><span class="sp"></span><button id="pvNo" type="button" class="pri">Tutup</button></div>
    <div class="pvwrap"><canvas id="pvCv"></canvas></div>
  </div>
</div>

<div id="hlDlg" class="dlg" hidden role="dialog" aria-modal="true" aria-labelledby="hlTtl">
  <div class="dlg-box help">
    <div class="scrow"><b id="hlTtl">Bantuan Meja PDF</b><span class="sp"></span><button id="hlNo" type="button" class="pri">Tutup (Esc)</button></div>
    <div class="hlwrap">
      <nav class="hltoc" id="hlToc" aria-label="Daftar isi bantuan"></nav>
      <div class="hlbody" id="hlBody">
        <section id="h-mulai" data-j="Mulai">
          <h3>Mulai</h3>
          <ol><li>Klik <b>+ Tambah PDF</b> atau seret file PDF ke halaman. Boleh beberapa file sekaligus.</li>
          <li>Pilih menu di kiri (di HP: baris menu di atas, geser ke samping).</li>
          <li>Setiap halaman tampil sebagai kartu. Centang kotak di pojok kartu untuk memilih halaman.</li>
          <li>Klik <b>Unduh PDF</b> untuk menyimpan hasil.</li></ol>
          <p class="tip">File diproses di browser Anda dan <b>tidak diunggah</b> ke server. Klik <b>Keluar</b> setelah selesai bila memakai komputer bersama.</p>
        </section>
        <section id="h-bphtb" data-j="Alur berkas BPHTB">
          <h3>Alur cepat berkas BPHTB</h3>
          <ol><li>Tambah PDF hasil pindai (KK, KTP, sertifikat, SPPT, dll.).</li>
          <li><b>Putar &amp; luruskan</b> → <b>✨ Luruskan otomatis</b>. Cek kartu bertanda ⚠.</li>
          <li><b>Cap salinan</b> → centang <b>Pasang cap</b>, isi tanggal, buat paraf, klik <b>Pratinjau</b>.</li>
          <li><b>Perkecil</b> → pilih <b>Di bawah 2 MB</b>, biarkan <b>Tiap file terpisah</b> tercentang → <b>Perkecil ukuran file</b>. Hasilnya satu ZIP berisi tiap berkas.</li></ol>
        </section>
        <section id="h-gabung" data-j="Gabung"><h3>Gabung</h3><p>Tambahkan beberapa PDF, atur urutannya (seret kartu atau ◀ ▶), lalu <b>Unduh PDF</b>. Semua halaman menjadi satu file.</p></section>
        <section id="h-hapus" data-j="Hapus halaman"><h3>Hapus halaman</h3><p>Centang halaman yang tidak diperlukan, lalu <b>Hapus halaman terpilih</b>. Atau klik ✕ di kartu. Salah hapus? <b>↶ Batalkan</b> (Ctrl+Z).</p></section>
        <section id="h-atur" data-j="Atur urutan"><h3>Atur urutan</h3><p>Seret kartu ke posisi baru, atau pakai ◀ ▶. ⧉ menggandakan halaman, ＋ menyisipkan halaman kosong setelahnya.</p></section>
        <section id="h-pisah" data-j="Pisah"><h3>Pisah</h3><p>Pilih cara: satu file per halaman, setiap N halaman, atau rentang manual (contoh <code>1-3, 4-6, 8</code>). Hasil diunduh sebagai satu ZIP.</p></section>
        <section id="h-ekstrak" data-j="Ekstrak"><h3>Ekstrak</h3><p>Centang halaman yang ingin diambil, lalu <b>Unduh halaman terpilih</b>. File aslinya tidak berubah.</p></section>
        <section id="h-putar" data-j="Putar &amp; luruskan"><h3>Putar &amp; luruskan</h3>
          <p><b>✨ Luruskan otomatis</b> memeriksa setiap halaman: yang menyamping atau terbalik diputar, yang miring sedikit (hingga ±6°) diluruskan.</p>
          <ul><li>Bila ragu, halaman mengikuti arah halaman lain dari file yang sama. Bila tetap ragu, kartu ditandai <b>⚠ cek arah</b> dan halaman <b>tidak</b> dibalik.</li>
          <li><b>↺ / ↻</b> memutar 90°, <b>⇅ Balik 180°</b> untuk halaman terbalik.</li>
          <li><b>Batal luruskan miring</b> mengembalikan kemiringan semula.</li>
          <li>Berlaku untuk halaman yang dicentang, atau semua halaman bila tidak ada yang dicentang.</li></ul>
          <p class="tip">Putar 90°/180° tidak mengurangi kualitas. Halaman yang diluruskan kemiringannya disimpan sebagai gambar 200 dpi (teksnya tidak bisa dicari/disalin).</p></section>
        <section id="h-ukuran" data-j="Ukuran halaman"><h3>Ukuran halaman</h3><p>Pilih A4, A5, A3, Letter, atau Legal, lalu <b>Terapkan ukuran</b>. Isi halaman diperkecil/diperbesar agar pas tanpa terpotong.</p></section>
        <section id="h-teks" data-j="Edit halaman"><h3>Edit halaman</h3><p>Klik <b>Edit halaman</b> pada kartu. Alat: <b>Teks</b>, <b>Sorot</b>, <b>Tutup (putih)</b>, <b>Sensor (hitam)</b>, <b>Gambar / TTD</b>. Pilih item lalu tekan <kbd>Del</kbd> untuk menghapusnya. Klik <b>Selesai</b> untuk kembali.</p>
          <p class="tip">Untuk menyembunyikan NIK atau nomor rekening, pakai <b>Sensor (hitam)</b>. "Tutup (putih)" hanya menutupi tampilan; tulisan di baliknya masih ada.</p></section>
        <section id="h-scan" data-j="Edit Scan"><h3>Edit Scan</h3><p>Untuk halaman hasil pindai: hapus area sesuai warna kertas, ambil gaya tulisan, tulis teks yang menyatu, pindah/salin, atau tukar dua potongan.</p>
          <ul><li><kbd>Enter</kbd> menerapkan, <kbd>Esc</kbd> membatalkan, <kbd>F2</kbd> mengubah teks.</li><li>Geser objek dengan panah; <kbd>Shift</kbd>+panah = 10 px.</li></ul></section>
        <section id="h-nomor" data-j="Nomor halaman"><h3>Nomor halaman</h3><p>Pilih posisi (bawah tengah/kanan/kiri) dan format (1, 2, 3 atau "Halaman 1 dari N"), lalu <b>Unduh PDF</b>.</p></section>
        <section id="h-watermark" data-j="Watermark"><h3>Watermark</h3><p>Ketik teks (mis. <i>KHUSUS BPHTB</i>). Teks dipasang miring dan samar di tengah setiap halaman saat diunduh.</p></section>
        <section id="h-cap" data-j="Cap salinan"><h3>Cap salinan</h3>
          <ol><li>Centang <b>Pasang cap</b>. Teks bawaan <i>SALINAN SESUAI ASLI</i> bisa diganti.</li>
          <li>Atur tanggal, dan isi nama/NIP petugas bila perlu.</li>
          <li>Paraf: <b>✍ Gambar</b> (mouse, jari, atau pena) atau <b>Unggah PNG/JPG</b>. Latar putih otomatis dibuat transparan.</li>
          <li>Pilih posisi, warna, ukuran, dan halaman (semua atau yang dicentang). Kartu yang akan dicap bertanda <b>CAP</b>.</li>
          <li>Klik <b>Pratinjau</b> untuk melihat hasil, lalu <b>Unduh PDF</b> atau <b>Perkecil</b>.</li></ol>
          <p class="tip">Paraf tidak disimpan: hilang saat halaman ditutup. Bila cap menutupi tulisan penting, pindahkan posisinya.</p></section>
        <section id="h-kecil" data-j="Perkecil"><h3>Perkecil</h3>
          <ul><li><b>Batas ukuran</b>: pilih batas unggah (2 MB, 1 MB, 500 KB, 5 MB) atau isi sendiri. <b>Otomatis</b> = sekecil mungkin selama tulisan masih jelas.</li>
          <li><b>Tiap file terpisah</b>: bila beberapa PDF dibuka, masing-masing diperkecil sendiri dan diunduh dalam satu ZIP.</li>
          <li>Bila masih terlalu besar: centang <b>Abu-abu</b> atau pilih mode <b>Sekecil mungkin</b>.</li></ul>
          <p class="tip">Hasil perkecil berupa gambar (teks tidak bisa dicari). File yang sudah di bawah batas disimpan apa adanya.</p></section>
        <section id="h-tanya" data-j="Tanya jawab"><h3>Tanya jawab</h3>
          <dl><dt>Salah langkah?</dt><dd>Klik <b>↶ Batalkan</b> atau tekan <kbd>Ctrl</kbd>+<kbd>Z</kbd> (bisa berkali-kali).</dd>
          <dt>Kartu bertanda ⚠ cek arah?</dt><dd>Aplikasi tidak yakin atas/bawahnya. Lihat kartunya; bila terbalik klik <b>⇅ Balik 180°</b> dengan halaman itu dicentang.</dd>
          <dt>PDF tidak bisa diperkecil lagi?</dt><dd>Biasanya hasil scan yang sudah dikompres. Coba batas yang lebih besar, Abu-abu, atau pisah filenya.</dd>
          <dt>File tidak bisa dibuka?</dt><dd>PDF mungkin rusak atau dikunci kata sandi. Buka dulu di aplikasi lain lalu simpan ulang.</dd>
          <dt>Ingin mulai dari awal?</dt><dd>Klik <b>Mulai baru</b> untuk mengosongkan semua halaman.</dd></dl></section>
      </div>
    </div>
  </div>
</div>

<script src="luruskan.js"></script>
<script src="app.js"></script>
<script src="scan.js"></script>
</body>
</html>
