# Data jadwal KRL (`krl-timetable.json`)

- **Sumber:** [Open-KRL GTFS v0.1.0](https://github.com/open-krl/pipeline/releases/tag/v0.1.0) (`krl_gtfs_v1.zip`, SHA-256 `cd1a2f75763d807cacc1388fcaa9410c13ea1da3ef6400a63cdd8fe3573f813c`, rilis 18 Sep 2026).
- **Lisensi data:** CC BY 4.0. Atribusi wajib: "KRL Commuter Line GTFS data compiled and verified by Open-KRL (https://github.com/open-krl/)". Atribusi ini juga ditampilkan di footer halaman Kereta KRL.
- **Isi:** 6 jalur Commuter Line Jabodetabek (Bogor, Cikarang, Merak, Rangkasbitung, Tangerang, Tanjung Priok), 94 stasiun, 1.139 rangkaian hari kerja, 18.416 waktu perhentian.
- **Masa berlaku data:** 17 September 2026 s.d. 31 Desember 2026. Data hanya mencakup **hari kerja Senin–Jumat**; jadwal Sabtu/Minggu dan hari libur nasional tidak tersedia di sumber ini.
- **Tidak tercakup:** jalur Commuter Line Yogyakarta–Solo, KA jarak jauh KAI, Whoosh, MRT, LRT.
- **Format:** waktu perhentian disimpan sebagai detik sejak 00:00 hari layanan dan boleh melewati 86400 (konvensi GTFS 24:xx, mis. 24:05 berarti 00:05 keesokan harinya). Layanan `SVC_WD_FAK` dikecualikan pada 25 Desember 2026.

Berkas ini adalah data publik yang di-bundle ke aplikasi (bukan data keluarga, sehingga aman di-cache service worker), dan diperbarui manual saat GAPEKA atau rilis Open-KRL berubah.

Membuat ulang:

1. Ekstrak `krl_gtfs_v1.zip` ke satu folder (berisi `routes.txt`, `stops.txt`, `trips.txt`, `stop_times.txt`, `calendar.txt`, `calendar_dates.txt`).
2. Dari akar repositori jalankan `node scripts/build-krl-timetable.mjs <folder-gtfs>`.
3. Sesuaikan angka yang diharapkan di `src/modules/krl/__tests__/krlService.test.ts` bila jumlah jalur/stasiun/rangkaian berubah.
