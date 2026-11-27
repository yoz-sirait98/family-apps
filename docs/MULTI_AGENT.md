# Multi-Agent Development — Family Apps

Semua agent wajib mengikuti [PROJECT_MASTER.md](../PROJECT_MASTER.md). Dokumen ini hanya mengatur pembagian peran dan kepemilikan file.

## Agent (didefinisikan di Antigravity)

| Agent | Nama | Akses tulis | Peran |
|---|---|---|---|
| Project Lead | `fa-project-lead` | tidak (hanya delegasi) | Workflow, pembagian task, integrasi, konsistensi |
| Solution Architect | `fa-solution-architect` | `docs/`, draf `supabase/migrations/` | Arsitektur, DB, relasi, RLS, ADR |
| Full-Stack Developer | `fa-fullstack-dev` | `src/` (kecuali area UI/UX), config yang ditugaskan | Pemilik implementasi |
| QA / Code Reviewer | `fa-qa-reviewer` | `docs/reviews/`, file test | Temuan & rekomendasi, bukan perbaikan |
| UI/UX Specialist | `fa-uiux-specialist` | `src/style.css`, `src/components/{common,layout}`, `src/layouts` | Visual, responsive, a11y, usability |
| Senior Reviewer | `fa-senior-reviewer` | tidak (read-only) | Review mendalam perubahan berisiko tinggi |

> Definisi agent dibuat lewat `define_subagent` dan hanya hidup selama percakapan. Ringkasan prompt tiap agent ada di tabel di atas; jika perlu dibuat ulang, minta Antigravity mendefinisikan ulang dari dokumen ini.

## Matriks kepemilikan file

| Area | Pemilik | Lainnya |
|---|---|---|
| `supabase/migrations/*` | Architect (draf) | Developer/QA/Reviewer: read-only. 001 tidak boleh diubah |
| `docs/decisions/*` (ADR) | Architect | Lead menyetujui format |
| `src/modules/**` (pages, services, repositories, stores, types) | Developer | UI/UX memberi spesifikasi |
| `src/router`, `src/lib`, `src/stores`, `src/types` | Developer | — |
| `src/style.css`, `src/components/common|layout`, `src/layouts` | UI/UX | Developer memakai, tidak mengubah |
| `vite.config.ts`, `package.json`, `.github/` | Developer (atas tugas Lead) | Perubahan dependency butuh approval pemilik produk |
| `docs/reviews/*`, file test | QA | — |

## Aturan kerja

1. Satu file = satu pemilik pada satu waktu. Lead menetapkan pemilik di awal tiap task.
2. Paralel hanya jika himpunan file tidak beririsan (mis. UI/UX mengerjakan token CSS sementara Developer mengerjakan repository).
3. Developer adalah pemilik implementasi; QA/Reviewer memberi temuan, Developer memperbaiki.
4. Architect tidak mengubah database. Migration berstatus DRAFT → review QA + Senior Reviewer → approval pemilik produk → dijalankan manual lewat Supabase SQL Editor.
5. Setiap keputusan arsitektur dicatat di `docs/decisions/ADR-NNNN-judul.md` (konteks, keputusan, konsekuensi).
6. Satu tahap per siklus, bukan seluruh fitur sekaligus. Siklus mengikuti 7 langkah di PROJECT_MASTER §11.
7. Perubahan kompleks/berisiko (RLS, storage policy, auth, migration) wajib melewati Senior Reviewer.
