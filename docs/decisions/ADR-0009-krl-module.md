# ADR-0009: Modul Kereta KRL (jadwal statis di bundle + rute tersimpan di Supabase)

Status: Accepted (keputusan pemilik produk) · Implementasi: migration 011

## Konteks
Keluarga membutuhkan jadwal dan rute Commuter Line untuk merencanakan keberangkatan dari dalam aplikasi. KAI/KAI Commuter tidak menyediakan API publik yang bisa dipanggil langsung dari browser: API mitra bersifat token/whitelist, endpoint aplikasi bersifat privat, dan posisi kereta real-time tidak tersedia untuk publik. Jadwal KRL bersifat publik dan relatif stabil antar perubahan GAPEKA, tetapi tetap butuh pembaruan berkala.

## Keputusan
1. **Data jadwal di-bundle, bukan diambil saat runtime.** `src/modules/krl/data/krl-timetable.json` dihasilkan dari GTFS Open-KRL v0.1.0 (lisensi CC BY 4.0) oleh `scripts/build-krl-timetable.mjs`. Tidak ada API key di klien dan tidak ada ketergantungan jaringan untuk pencarian jadwal. Atribusi tampil di footer dan di `data/NOTICE.md`.
2. **Cakupan hari kerja Jabodetabek saja.** Data memuat 6 jalur Commuter Line, 94 stasiun, dan 1.139 rangkaian untuk Senin–Jumat, berlaku menurut data 17 Sep–31 Des 2026. Akhir pekan tidak dihitung sebagai hari tanpa kereta; UI menampilkan pemberitahuan dan menawarkan tanggal hari kerja berikutnya. Tanggal di luar masa berlaku diberi peringatan.
3. **Perhitungan perjalanan sebagai fungsi murni** di `services/krlService.ts`: satu pilihan terbaik per menit keberangkatan, maksimal 1 transit dengan jeda minimal 5 menit, dan opsi transit disembunyikan bila ada perjalanan langsung yang lebih cepat atau sama cepat. Tidak ada estimasi posisi real-time pada tahap ini.
4. **Rute tersimpan per keluarga di database.** Tabel `krl_favorite_routes` (migration 011) menyimpan `family_id`, label opsional, dan pasangan `origin_station_id`/`destination_station_id` unik per keluarga (kode stasiun sudah tervalidasi karena berasal dari data jadwal). RLS memakai `public.is_family_owner(family_id)`, aturan tabel mengikuti ADR-0001 (composite/unique key, trigger `updated_at`, `family_id` immutable).
5. **Pencarian terakhir disimpan di store Pinia** (`useKrlStore.selection`) agar kembali dari halaman jalur/rangkaian tidak mereset hasil. Muat ulang halaman mereset pencarian karena tidak ada di URL.
6. **Modul tidak masuk bilah bawah** (batas 5 item di 320px); dibuka dari kartu Beranda dengan nada `sky`.

## Konsekuensi
- (+) Pencarian jadwal tetap berjalan offline; tidak ada token/API key yang perlu dijaga; data keluarga tetap di Supabase dengan RLS.
- (+) Perhitungan bisa diuji tanpa browser (42 pengujian modul, termasuk validasi integritas data yang di-bundle).
- (−) Jadwal bisa basi setelah perubahan GAPEKA atau masa berlaku berakhir; memperbarui butuh langkah manual (unduh rilis, jalankan skrip, jalankan ulang tes).
- (−) Akhir pekan dan hari libur belum terjawab; tanggal merah pada hari kerja hanya terwakili oleh pengecualian layanan `SVC_WD_FAK` dari sumber.
- (−) Relasi rute tersimpan ke kode stasiun tidak dijaga foreign key (data jadwal bukan tabel database), sehingga validasi kode bergantung pada data yang di-bundle.
