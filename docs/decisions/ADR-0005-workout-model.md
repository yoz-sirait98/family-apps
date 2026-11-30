# ADR-0005: Rencana model workout

Status: Proposed (menunggu persetujuan pemilik produk) · Implementasi: migration 004 (belum ditulis)

## Konteks
Model 001: satu `workout_session_items` per exercise dengan `sets_completed/reps_completed` agregat; exercise tanpa tipe; plan tidak terkait anggota; tidak ada jadwal mingguan. PROJECT_MASTER §7 melarang semua exercise memakai parameter sama. Audit D4-D6.

## Keputusan (arah; detail kolom difinalkan di draf 004)
1. **Tipe exercise**: `exercises.exercise_type` dengan check enum kecil, mis. `reps_weight`, `reps_only`, `duration`. Menentukan kolom target/hasil yang relevan. Tambah enum baru hanya jika dibutuhkan.
2. **Target plan item**: tambah `target_weight_kg`; kolom lain (sets, reps, durasi, rest) tetap, relevansi mengikuti tipe exercise.
3. **Pencatatan per set**: tabel baru `workout_session_sets` (`family_id`, `session_item_id`, `set_number`, `reps`, `weight_kg`, `duration_seconds`, `notes`) dengan `unique (session_item_id, set_number)` dan composite FK ke `workout_session_items`. Kolom agregat `sets_completed/reps_completed` dipertahankan sementara (tidak dihapus), lalu dinilai ulang.
4. **Anggota di plan**: `workout_plans.member_id` nullable, composite FK ke `family_members` (`set null (member_id)`). Null = untuk seluruh keluarga.
5. **Jadwal mingguan sebagai template**: tabel `workout_schedules` (`family_id`, `plan_id`, `member_id`, `weekday` 1-7, `start_time`, `is_active`). Tidak ada cron dan tidak ada pembuatan baris di muka. Tampilan jadwal meng-*expand* template ke tanggal (client atau RPC read-only) memakai `families.timezone`.
6. **Sesi nyata** (`workout_sessions`) baru dibuat saat pengguna memulai atau menandai selesai sebuah kemunculan jadwal, atau saat menjadwalkan tanggal tunggal. Sesi menyimpan `scheduled_at` dari kemunculan itu agar tidak ganda (unique parsial pada `(schedule_id, scheduled_at)` bila dipakai).
7. Semua tabel baru mengikuti ADR-0001 (family_id + composite FK + RLS `is_family_owner(family_id)`) dan penyimpanan plan mengikuti ADR-0004.

## Konsekuensi
- (+) Progress akurat (per set), exercise beragam jenis, jadwal tidak menumpuk baris sampah dan mudah diubah (ubah template, riwayat tetap).
- (−) Logika expand jadwal dan penanganan zona waktu/DST harus diuji.
- (−) Dua representasi hasil (agregat dan per set) selama masa transisi; sumber kebenaran ke depan adalah per set.
- (−) Perubahan template tidak memengaruhi sesi yang sudah dibuat (disengaja).
