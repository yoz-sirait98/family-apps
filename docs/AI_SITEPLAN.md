# AI Implementation Siteplan — Family Apps

Dokumen ini adalah rencana induk (*siteplan*) untuk mengintegrasikan AI ke seluruh modul **Family Apps** secara bertahap, aman, hemat biaya, dan tetap selaras dengan arsitektur existing (`Vue 3 + TypeScript + Supabase + GitHub Pages PWA`, `PROJECT_MASTER.md`, serta `ADR-0001` s/d `ADR-0005`).

> **Prinsip Utama AI di Family Apps**
> 1. **AI sebagai Co-Pilot, bukan Auto-Pilot**: AI selalu menghasilkan *draft / rekomendasi* yang ditinjau pengguna sebelum disimpan ke database melalui RPC atomik (`ADR-0004`).
> 2. **Zero API Key di Frontend**: Karena frontend di-deploy sebagai static SPA di GitHub Pages, seluruh panggilan LLM **wajib** melalui **Supabase Edge Functions** dengan verifikasi JWT dan kepemilikan keluarga (`is_family_owner`).
> 3. **Manual-First & Offline-Safe**: Seluruh fitur manual harus tetap berjalan 100% normal meski offline, kuota AI habis, atau layanan AI sedang gangguan.

---

## 1. Kondisi Fondasi Saat Ini (Baseline)

- **Modul Aktif**: `household` (Auth, Profil Keluarga, Pengaturan) dan `recipes` (Dashboard, CRUD Resep, Kategori, Bahan & Langkah terstruktur via RPC `save_recipe`, Storage privat `recipe-images`).
- **Modul Terdaftar (`src/config/modules.ts`)**: `workout` (placeholder; skema siap di `001` + `ADR-0005`), `calendar` (*Segera hadir*), `shopping` (*Segera hadir*).
- **Modul Visi Jangka Panjang (`PROJECT_MASTER.md` §1)**: Meal Planning, Household Tasks, Family Finance, Personal Notes, Habit Tracking, Reminder & Notifications, Family Documentation.
- **Modul Pendukung Baru**: **Pantry / Stok Kulkas** sebagai jembatan data antara *Daftar Belanja* → *Monitoring Bahan & Kadaluarsa* → *AI Resep* → *Meal Planning*.

---

## 2. Arsitektur Teknis AI (Shared AI Gateway)

Seluruh modul memakai satu lapisan **AI Gateway** di sisi backend (`supabase/functions/ai-gateway/`) dan satu **AI Service** tipis di frontend (`src/services/aiService.ts`):

```mermaid
flowchart LR
    subgraph PWA["Frontend (Vue 3 PWA - GitHub Pages)"]
        UI["Module UI\n(Recipes / Pantry / Workout / dll.)"]
        AISvc["src/services/aiService.ts\n(Typed Request + Timeout + Offline Check)"]
        Draft["Draft Preview & Confirm UI\n(Human-in-the-Loop)"]
        Repo["Module Repository / RPC\n(save_recipe, dll.)"]
    end

    subgraph Supa["Supabase Backend"]
        Edge["Supabase Edge Function\nai-gateway (Deno)"]
        Auth["JWT Auth + is_family_owner()"]
        DB[("PostgreSQL + RLS\n(family_id scoped)")]
        Logs[("ai_usage_logs\n(Rate limit & Cost tracking)")]
        Storage[("Private Storage\n(recipe-images, pantry-scans)")]
    end

    subgraph LLM["Google Gemini API (Server-Side Secret)"]
        Fast["Gemini Flash\n(Parsing, Vision, Expiry, Tagging)"]
        Smart["Gemini Pro / Reasoning\n(Weekly Meal Plan, Workout Plan)"]
    end

    UI --> AISvc
    AISvc -- "Bearer JWT + Payload" --> Edge
    Edge --> Auth
    Auth --> DB
    Edge --> Logs
    Edge -- "Structured JSON Schema" --> Fast
    Edge -- "Complex Planning" --> Smart
    Edge -- "Validated JSON Draft" --> Draft
    Draft -- "User klik Simpan" --> Repo
    Repo --> DB
    UI -. "Upload Foto (opsional)" .-> Storage
```

---

## 3. Ekosistem Lintas Modul (Data Flywheel)

```mermaid
flowchart TD
    Shop["Daftar Belanja\n(Shopping List)"] -->|"Selesai belanja /\nScan struk (AI Vision)"| Pantry["Stok Kulkas & Pantry\n(Pantry Monitor)"]
    Pantry -->|"Bahan hampir kadaluarsa\n& kondisi menurun"| AIRecipe["AI Recipe Generator\n(Masak Apa Hari Ini?)"]
    AIRecipe -->|"Simpan draf via\nsave_recipe RPC"| Recipes["Koleksi Resep\n(Recipes)"]
    Recipes -->|"Rencana mingguan"| Meal["Meal Planning"]
    Meal -->|"Bahan kurang vs stok kulkas"| Shop
    Pantry -->|"Alert H-3 / H-1"| Home["Beranda\n(AI Family Daily Brief)"]
    Workout["Workout\n(AI Coach & Quick Log)"] -->|"Jadwal hari ini"| Home
    Cal["Kalender Keluarga\n(AI Natural Entry)"] -->|"Hari sibuk → saran\nresep cepat & workout singkat"| Home
    Shop -.->|"Nominal struk (fase lanjut)"| Fin["Family Finance\n(AI Categorizer)"]
```

---

## 4. Studi Kasus Utama: AI Recipe + Monitoring Kulkas (`pantry`)

### A. Skema `pantry_items` (Fase AI-1, Migration `006`)
Mengikuti `ADR-0001` (`family_id`, RLS `is_family_owner(family_id)`):
- `name`, `category` (*Sayur*, *Buah*, *Protein*, *Dairy*, *Bumbu*, *Kering*)
- `storage_location` (`fridge`, `freezer`, `pantry`)
- `quantity`, `unit`
- `purchased_at`, `expires_at`, `expiry_source` (`manual`, `ai_estimated`, `package_label`)
- `condition` (`fresh`, `use_soon`, `expiring`, `spoiled`)
- `status` (`available`, `consumed`, `discarded`), `notes`

### B. Alur Fitur AI pada Pantry & Recipes
1. **Input Cepat Teks & Foto (AI Vision)**: Ketik belanjaan atau foto struk/kulkas → AI memecah ke daftar item + estimasi `expires_at` sesuai jenis bahan & lokasi simpan.
2. **Monitoring Kadaluarsa & Kondisi**: Hitungan H-3 / H-1 dilakukan deterministik di UI/DB (tanpa boros token); AI memberi tips penyimpanan & penyelamatan bahan.
3. **AI Recipe Generator ("Masak Apa Hari Ini?")**: Memprioritaskan bahan `use_soon`/`expiring`, menghasilkan 2–3 ide resep lalu draf lengkap yang masuk ke `RecipeEditorPage` dan disimpan lewat RPC `save_recipe`.
4. **AI Recipe Importer**: Tempel catatan/caption resep atau foto buku resep → konversi otomatis ke struktur `recipes`, `recipe_ingredients`, `recipe_steps`.

---

## 5. Peta Fitur AI per Modul

1. **Household & Beranda**: *Family Daily Brief* (cached per hari), profil preferensi/alergi keluarga.
2. **Recipes & Pantry**: AI Recipe from Pantry, AI Pantry & Expiry Estimator (teks/vision), AI Recipe Importer, AI Ingredient Swap & Scaling.
3. **Workout** *(setelah CRUD Workout selesai)*: AI Workout Plan Builder, AI Quick Session Logger, AI Progress & Overload Coach.
4. **Shopping** *(setelah CRUD Shopping selesai)*: Smart List dari Resep/Meal Plan (dikurangi stok kulkas), Auto-Grouping Lorong Belanja, Receipt-to-Pantry Sync.
5. **Calendar** *(setelah CRUD Calendar selesai)*: Natural Language Scheduling, Smart Conflict & Day Load.
6. **Modul Masa Depan**: Meal Planning (Weekly Meal Planner), Family Finance (OCR & kategorisasi — kalkulasi tetap 100% deterministik), Household Tasks (rotasi tugas), Notes/Docs (summarizer & semantic search), Habit Tracking.

---

## 6. Keputusan Final (Disetujui Pemilik Produk)

1. **Provider LLM Utama — Google Gemini API**:
   - Menggunakan **Google Gemini API** (default `gemini-2.5-flash`, dapat dikonfigurasi lewat env secret Edge Function) melalui adapter tipis.
   - Akun Google AI Studio (Free Tier atau Pay-as-you-go terpisah dari langganan consumer Google AI Plus).
2. **Penempatan UI Stok Kulkas (`pantry`) — PWA Mobile-First**:
   - `AppBottomNav.vue` tetap ringkas (≤5 item untuk layar 320px).
   - Navigasi tab di area Resep: **Resep** | **Kulkas & Stok** | **AI Masak**, ditambah widget ringkas bahan hampir kadaluarsa di **Beranda** (`HomeView.vue`).
3. **Pola & Urutan Eksekusi — Standard Module → AI Module**:
   - **Fase AI-0**: Fondasi AI Gateway (`005_ai_foundation.sql`, `supabase/functions/ai-gateway/`, `src/services/aiService.ts`, komponen UI AI).
   - **Fase AI-1**: Modul **Stok Kulkas (`pantry_items`)** + **AI Recipe Generator & AI Recipe Importer**.
   - Dilanjutkan **Workout Standar → AI Workout**, **Shopping Standar → AI Shopping**, dan seterusnya.
