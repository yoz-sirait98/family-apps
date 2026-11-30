# ADR-0002: Bucket Storage terpisah per modul

Status: Accepted (keputusan pemilik produk) · Implementasi: migration modul masing-masing (bukan 002)

## Konteks
Kolom path gambar sudah ada (`cover_image_path`, `image_path`, `media_path`, `avatar_path`) tetapi belum ada bucket atau policy `storage.objects`. Audit merekomendasikan satu bucket bersama `family-media`; pemilik produk memilih bucket per modul.

## Keputusan
- Satu bucket privat per modul, dibuat di migration modul tersebut: `recipe-images` (migration 003) dan `exercise-media` (migration 004). Avatar anggota keluarga ditentukan nanti (bucket `member-avatars` atau ikut modul household).
- Semua bucket `public = false`. Akses lewat signed URL berumur pendek; tidak di-cache service worker.
- Path objek: `{family_id}/{...}`, mis. `{family_id}/{recipe_id}/{uuid}.webp`. Segmen pertama wajib `family_id`.
- Policy `storage.objects` per bucket (`bucket_id = '...'`) untuk role `authenticated`: select/insert/update/delete hanya jika `public.is_family_owner(((storage.foldername(name))[1])::uuid)`. Perlu guard agar segmen pertama yang bukan UUID menolak akses, bukan melempar error cast.
- Batas ukuran file dan allowlist MIME (`image/webp`, `image/jpeg`, `image/png`) diset di bucket. Gambar dikompres di klien.
- Tidak ada policy untuk `anon`.

## Konsekuensi
- (+) Batas modul jelas; limit MIME/ukuran dan policy bisa berbeda per modul; menghapus modul tidak menyentuh bucket lain.
- (−) Setiap modul baru yang butuh media menambah bucket dan satu set policy (boilerplate kecil, ditulis sebagai template migration).
- (−) Menghapus baris DB tidak menghapus objek otomatis; penghapusan objek dilakukan oleh service/repository (atau tugas pembersihan di migration berikutnya).
