# Panduan Deploy & Penggunaan Meja PDF (InfinityFree `htdocs/`)

Dokumentasi ini untuk memasang **Meja PDF** (termasuk **Edit Scan** dan **Login Password**) ke hosting InfinityFree Anda.

---

## 1. Isi Paket `meja_pdf_htdocs.zip`

File di dalam zip diletakkan di level root arsip (tanpa folder pembungkus), sehingga saat diekstrak langsung ke `htdocs/` file lama akan langsung tertimpa dengan struktur:

```text
htdocs/
├── .htaccess                  (menjadikan index.php halaman utama & blokir listing folder)
├── index.php                  (gerbang login password + aplikasi utama Meja PDF)
├── password.php               (password login — TIDAK ikut ke GitHub)
├── style.css                  (tampilan aplikasi & editor scan, mendukung dark mode)
├── app.js                     (logika utama kelola & edit PDF)
├── scan.js                    (fitur Edit Scan: hapus warna kertas, ambil gaya, tulis menyatu, pindah/salin, tukar)
├── luruskan.js                (deteksi halaman menyamping/terbalik/miring untuk "Luruskan otomatis")
└── vendor/
    ├── jszip.min.js           (JSZip v3.10.1)
    ├── pdf-lib.min.js         (pdf-lib v1.17.1)
    ├── pdf.min.js             (PDF.js v3.11.174)
    └── pdf.worker.min.js      (PDF.js worker v3.11.174)
```

> Catatan: Dokumentasi ini sengaja disimpan terpisah dari arsip zip agar tidak ikut terbaca sebagai file publik di `htdocs/`.

---

## 2. Langkah Deploy ke `htdocs/` InfinityFree

1. **Siapkan password pribadi Anda**
   - Anda bisa mengganti password sebelum upload (atau setelah ekstrak via File Manager InfinityFree).
   - Buka `password.php` (bukan lagi `index.php`):
     ```php
     $APP_PASSWORD = 'GANTI-DENGAN-PASSWORD-ANDA';
     ```
   - Ubah `'GANTI-DENGAN-PASSWORD-ANDA'` menjadi password Anda sendiri, minimal 12 karakter (disarankan kombinasi huruf, angka, simbol; atau hash PHP `password_hash()`).

2. **Ekstrak / timpa ke `htdocs/`**
   - **Cara A (File Manager InfinityFree):** masuk ke folder `htdocs/`, upload `meja_pdf_htdocs.zip`, lalu klik kanan → **Extract** (jika ekstrak via web File Manager gagal karena batas ukuran/timeout, gunakan Cara B).
   - **Cara B (FTP / FileZilla - disarankan jika koneksi lambat):** ekstrak `meja_pdf_htdocs.zip` di komputer Anda, lalu upload seluruh isinya ke `/htdocs/` dan pilih **Overwrite** saat diminta menimpa file lama.

3. **Wajib: Hapus `index.html` lama di `htdocs/`**
   - Jika di `htdocs/` masih ada file `index.html` dari versi sebelumnya, **hapus `index.html`** tersebut agar pengunjung tidak bisa membuka aplikasi langsung lewat `https://domainanda/index.html` tanpa login password.

4. **Aktifkan SSL (HTTPS)**
   - Aktifkan **Free SSL** di dashboard InfinityFree dan akses aplikasi melalui `https://` agar cookie session aman (`cookie_secure`), Web Worker, dan fitur download berjalan optimal.

---

## 3. Daftar Fitur Aplikasi

### A. Kelola & Edit PDF Biasa
- **Gabung, Hapus halaman, Atur urutan, Ekstrak, Pisah (ZIP)**
- **Putar & luruskan**: `✨ Luruskan otomatis` mendeteksi halaman scan yang menyamping, terbalik, atau miring (hingga ±6°) lalu meluruskannya. Halaman yang ragu mengikuti arah halaman lain di file yang sama; bila tetap ragu ditandai `⚠ cek arah`. Juga `↺` / `↻` 90°, `⇅ Balik 180°`, dan `Batal luruskan miring`. Putaran 90°/180° tidak mengurangi kualitas; halaman yang diluruskan kemiringannya disimpan sebagai gambar 200 dpi.
- **Ubah ukuran** (`A4`, `A5`, `A3`, `Letter`, `Legal`)
- **Edit halaman**: tambah teks, sorot kuning, tutup putih, **Sensor hitam permanen** (meratakan halaman menjadi gambar agar teks rahasia benar-benar hilang), dan sisipkan gambar/tanda tangan (`PNG`/`JPG`)
- **❓ Bantuan** (tombol di bawah daftar menu, atau tekan `F1`): panduan setiap menu, alur cepat berkas BPHTB, dan tanya jawab. Bantuan langsung membuka bagian menu yang sedang dipakai.
- **Nomor halaman** dan **Watermark**
- **Cap salinan**: cap `SALINAN SESUAI ASLI` (teks bisa diubah) beserta tanggal, paraf (digambar dengan mouse/jari atau unggah PNG/JPG; latar putih otomatis dibuat transparan), dan keterangan nama/NIP, di semua halaman atau halaman terpilih. Posisi, warna, dan ukuran bisa dipilih; ada `Pratinjau`. Paraf hanya ada di memori browser dan hilang saat halaman ditutup.
- **Perkecil ukuran file** sampai **di bawah batas unggah** (2 MB, 1 MB, 500 KB, 5 MB, atau isi sendiri; atau Otomatis). Bila beberapa PDF dibuka, `Tiap file terpisah` memperkecil masing-masing (mis. KK dan sertifikat) lalu mengunduhnya dalam satu ZIP. Cap dan pelurusan ikut terbawa.

### B. Menu Baru: **Edit Scan**
Semua pemrosesan dijalankan 100% di browser tanpa mengunggah PDF ke server:
- **Hapus area (warna kertas):** seret kotak di atas tulisan; otomatis ditutup dengan warna median kertas di sekitarnya.
- **Ambil gaya dari tulisan:** seret kotak di sekitar angka/huruf kapital contoh (hindari garis tabel); otomatis menyalin ukuran (`pt`), ketebalan, kelembutan tepi, dan warna tinta.
- **Tulis teks (menyatu):** klik tepat pada garis dasar tulisan (`Rata Kiri` di ujung kiri, `Rata Kanan` di ujung kanan), ketik teks, geser dengan mouse/panah (`Shift + Panah` = 10 px), `F2` / double-click untuk ubah teks, `Enter` untuk menerapkan, `Esc` untuk batal.
- **Pindah / Salin potongan:** seret kotak mengelilingi tulisan scan (dengan opsi *Potong pas tulisan* dan *Hapus asal*), lalu geser ke posisi baru dengan mode *darker blend* sehingga latar kertas menyatu.
- **Tukar dua potongan:** seret kotak pada tulisan pertama (garis oranye), lalu seret kotak pada tulisan kedua; keduanya bertukar posisi dan disejajarkan sesuai pilihan **Rata**.

---

## 4. Keamanan & Privasi
- Seluruh file PDF diproses **sepenuhnya di browser pengguna** (client-side), tidak pernah dikirim ke server InfinityFree.
- Halaman login memakai **PHP Session** (`httponly`, `use_strict_mode`, `session_regenerate_id`, dan jeda anti brute-force saat password salah).
- Gunakan tombol **Keluar** di sidebar kiri bawah (atau atas pada layar HP) setelah selesai memakai aplikasi di perangkat bersama.
