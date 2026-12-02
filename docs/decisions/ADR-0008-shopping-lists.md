# ADR-0008: Model daftar belanja keluarga dan integrasi dapur

Status: Accepted (keputusan pemilik produk) · Implementasi: migration 010

## Konteks
Keluarga umumnya memisahkan daftar belanja menurut tempat atau waktu, seperti belanja pasar mingguan, supermarket bulanan, atau apotek. Modul ini juga menjadi penghubung dua arah dengan modul Resep (mengambil bahan yang belum tersedia di stok) dan modul Kulkas (menyimpan bahan pangan yang sudah dibeli agar tidak perlu diketik ulang). Selain itu, harga barang perlu bersifat opsional: daftar tetap cepat dipakai sebagai checklist biasa, namun dapat menjumlahkan perkiraan belanja dalam Rupiah bila diisi.

## Keputusan
1. **Struktur induk dan anak**: `shopping_lists` menyimpan daftar belanja (`title`, `store_name`, `planned_for`, `status` bernilai `active | completed | archived`, `completed_at`, `notes`) dengan `unique (family_id, id)` sesuai ADR-0001. `shopping_items` menyimpan baris barang yang merujuk ke induk melalui composite FK `(family_id, list_id) -> shopping_lists(family_id, id) on delete cascade`.
2. **Kategori selaras stok pangan plus non-pangan**: `shopping_items.category` mencakup delapan kategori `pantry_items` (`sayur`, `buah`, `protein`, `dairy`, `bumbu`, `kering`, `minuman`, `lainnya`) ditambah dua kategori non-pangan (`rumah_tangga`, `kesehatan`) agar kebutuhan rumah dan apotek tertampung tanpa mencemari tabel stok pangan.
3. **Harga perkiraan dalam bilangan bulat Rupiah**: `estimated_price bigint` bersifat opsional (`null` bila tidak diisi) dan mewakili perkiraan harga total untuk baris barang tersebut. Constraint mewajibkan nilai bulat positif (`> 0` dan `<= 1000000000`) untuk mencegah nilai negatif maupun salah ketik ekstrem, serta menghindari galat pecahan desimal.
4. **Rujukan lintas modul yang aman**: `assigned_member_id` merujuk `family_members(family_id, id)` dan `source_recipe_id` merujuk `recipes(family_id, id)`, keduanya memakai composite FK `on delete set null (kolom)` agar penghapusan anggota atau resep tidak menghapus riwayat belanja maupun mengosongkan `family_id`.
5. **Sinkronisasi ke stok kulkas secara atomik dan idempoten**: kolom `restocked_at` menandai kapan barang belanja sudah dipindahkan ke `pantry_items`. Fungsi RPC `restock_shopping_items_to_pantry` (`SECURITY INVOKER`, `search_path = ''`) mengunci baris `shopping_items` dengan `FOR UPDATE`, melewati baris yang sudah memiliki `restocked_at`, menyisipkan baris baru ke `pantry_items`, dan mengisi `restocked_at` dalam satu transaksi. Pembuatan daftar baru sekaligus daftar barang (misalnya dari halaman detail resep) memakai RPC `create_shopping_list_with_items` (`SECURITY INVOKER`).
6. **Keamanan dan navigasi**: kedua tabel menerapkan RLS `is_family_owner(family_id)`, trigger `set_child_family_id`, `set_updated_at`, serta `prevent_family_id_change`. Karena bilah navigasi bawah ponsel dibatasi lima item pada lebar 320px, modul dibuka dari kartu Beranda dan pintasan tab di area Dapur.

## Konsekuensi
- (+) Daftar belanja dapat dipisah per tujuan, dikelompokkan per kategori lorong saat berbelanja, dan menyimpan riwayat daftar yang sudah selesai.
- (+) Pemindahan bahan ke stok kulkas aman dari ketukan ganda atau pengulangan jaringan karena dijaga `FOR UPDATE` dan penanda `restocked_at`.
- (+) Kolom `estimated_price` siap menjadi dasar integrasi ke modul keuangan keluarga di tahap berikutnya tanpa memaksa pengguna mengisi harga saat mencatat cepat.
- (-) Membutuhkan PostgreSQL 15+ untuk klausa `on delete set null (kolom)`, selaras dengan prasyarat migration 002.
