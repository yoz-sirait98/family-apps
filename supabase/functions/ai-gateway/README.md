# Supabase Edge Function: `ai-gateway`

Gateway tunggal untuk seluruh fitur AI di **Family Apps**. Disusun sebagai **1 file mandiri (`index.ts`)** agar bisa langsung di-copy-paste ke **Supabase Dashboard → Edge Functions → Via Editor** maupun di-deploy lewat CLI.

## Secrets yang Diperlukan (Supabase Dashboard → Edge Functions → Secrets)

| Nama Secret | Wajib | Default | Keterangan |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Ya | — | API Key dari [Google AI Studio](https://aistudio.google.com/) |
| `GEMINI_MODEL` | Tidak | `gemini-3.8-flash` | Model default untuk permintaan teks & vision |
| `AI_DAILY_LIMIT` | Tidak | `50` | Batas permintaan AI sukses per keluarga per hari (UTC) |
| `ALLOWED_ORIGINS` | Disarankan | `*` (refleksi origin) | Daftar origin yang diizinkan, dipisah koma (mis. `https://username.github.io,http://localhost:5173`) |

> `SUPABASE_URL` dan `SUPABASE_ANON_KEY` otomatis disediakan oleh runtime Supabase Edge Functions.

## Cara Deploy (Supabase Dashboard — Tanpa CLI)

1. Jalankan migration `supabase/migrations/005_ai_foundation.sql` di **Supabase SQL Editor**.
2. Tambahkan secret `GEMINI_API_KEY` di **Edge Functions → Secrets**.
3. Buka **Edge Functions → Deploy a new function → Via Editor**, beri nama `ai-gateway`.
4. Tempel seluruh isi `supabase/functions/ai-gateway/index.ts` lalu klik **Deploy**.
5. Buka tab **Details / Settings** function `ai-gateway`, lalu matikan **Verify JWT / Enforce JWT Verification** *(validasi JWT + `is_family_owner` tetap dijalankan di dalam kode `index.ts`)*.

## Cara Deploy (Alternatif via CLI)

```powershell
npx supabase functions deploy ai-gateway --no-verify-jwt
```
