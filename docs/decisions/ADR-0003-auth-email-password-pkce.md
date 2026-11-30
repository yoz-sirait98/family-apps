# ADR-0003: Autentikasi email+password, PKCE, sign-up publik dimatikan, hash router

Status: Accepted (keputusan pemilik produk) · Implementasi: Fase 1

## Konteks
Aplikasi privat dengan satu akun owner. `createWebHashHistory` dipakai (GitHub Pages), sementara flow `implicit` Supabase menaruh token di hash URL dan bentrok dengan router. Policy `families` mengizinkan insert oleh user terautentikasi mana pun; jika sign-up publik aktif, siapa pun dengan publishable key dapat membuat akun. Audit D2, T1, T9.

## Keputusan
- Login email + password (Supabase Auth). Tanpa magic link/OAuth pada tahap ini.
- Client dikonfigurasi `flowType: 'pkce'`.
- Akun owner dibuat lewat Dashboard, lalu **Allow new users to sign up dimatikan** (langkah manual pemilik produk; dicatat di checklist rilis).
- Hash router dipertahankan. Reset password (bila dibutuhkan) memakai alur PKCE dengan halaman callback khusus, bukan token di hash.
- Session disimpan oleh supabase-js; route guard berbasis store `auth` (Pinia). Pembuatan family pertama memakai policy `insert` yang dibatasi `owner_user_id = auth.uid()` (migration 002).
- Hanya publishable key di klien; `service_role` tidak pernah di repo atau frontend.

## Konsekuensi
- (+) Permukaan serangan kecil; tidak ada konflik token vs hash router.
- (+) Pertahanan berlapis: sign-up mati di Auth, policy insert dibatasi di DB.
- (−) Lupa password ditangani manual lewat Dashboard sampai flow reset dibangun.
- (−) Mematikan sign-up adalah pengaturan di luar kode; perlu diverifikasi manual.
- Menambah anggota login baru kelak (multi-akun) membutuhkan ADR baru karena model `families.owner_user_id` unik per user.
