import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

// =====================================================================
// 1. CORS & HTTP Response Helpers
// =====================================================================

const DEFAULT_ALLOWED_HEADERS = 'authorization, x-client-info, apikey, content-type'

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? ''
  const rawAllowed = Deno.env.get('ALLOWED_ORIGINS') ?? ''
  const allowedList = rawAllowed
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

  const allowOrigin =
    allowedList.length === 0
      ? origin || '*'
      : allowedList.includes(origin)
        ? origin
        : allowedList[0]

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': DEFAULT_ALLOWED_HEADERS,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin'
  }
}

function jsonResponse(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8'
    }
  })
}

// =====================================================================
// 2. Google Gemini Provider Adapter (Text + Vision + Structured JSON)
// =====================================================================

export interface GeminiInlineImage {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
  base64Data: string
}

export interface GeminiJsonRequest {
  systemInstruction: string
  userPrompt: string
  images?: GeminiInlineImage[]
  responseSchema?: Record<string, unknown>
  model?: string
  temperature?: number
  timeoutMs?: number
}

export interface GeminiJsonResult<T = unknown> {
  data: T
  model: string
  inputTokens: number
  outputTokens: number
}

class GeminiProviderError extends Error {
  readonly code: string
  readonly status: number

  constructor(message: string, code: string, status = 502) {
    super(message)
    this.name = 'GeminiProviderError'
    this.code = code
    this.status = status
  }
}

const DEFAULT_MODEL = 'gemini-3.8-flash'
const DEFAULT_TIMEOUT_MS = 30_000
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_BASE64_IMAGE_CHARS = 7_000_000 // ~5 MB binary

function getDefaultGeminiModel(): string {
  const raw = Deno.env.get('GEMINI_MODEL')?.trim() || DEFAULT_MODEL
  return raw.replace(/^models\//i, '')
}

function isGeminiConfigured(): boolean {
  return Boolean(Deno.env.get('GEMINI_API_KEY')?.trim())
}

function sanitizeImageInput(raw: unknown): GeminiInlineImage | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as { mimeType?: unknown; base64Data?: unknown }
  if (typeof obj.mimeType !== 'string' || !ALLOWED_IMAGE_MIMES.has(obj.mimeType)) {
    throw new GeminiProviderError(
      'Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP.',
      'INVALID_PAYLOAD',
      400
    )
  }
  if (typeof obj.base64Data !== 'string' || obj.base64Data.trim().length < 20) {
    throw new GeminiProviderError('Data gambar tidak valid.', 'INVALID_PAYLOAD', 400)
  }
  const cleaned = obj.base64Data.replace(/^data:image\/[a-z]+;base64,/i, '').trim()
  if (cleaned.length > MAX_BASE64_IMAGE_CHARS) {
    throw new GeminiProviderError(
      'Ukuran gambar terlalu besar untuk diproses AI.',
      'INVALID_PAYLOAD',
      400
    )
  }
  return {
    mimeType: obj.mimeType as GeminiInlineImage['mimeType'],
    base64Data: cleaned
  }
}

/**
 * Memanggil Google Gemini REST API (generateContent) dengan output JSON terstruktur.
 * API key dibaca hanya dari Supabase Edge Function Secret (GEMINI_API_KEY).
 */
async function generateGeminiJson<T = unknown>(
  input: GeminiJsonRequest
): Promise<GeminiJsonResult<T>> {
  const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim()
  if (!apiKey) {
    throw new GeminiProviderError(
      'Layanan AI belum dikonfigurasi di server.',
      'AI_NOT_CONFIGURED',
      503
    )
  }

  const model = input.model?.trim() || getDefaultGeminiModel()
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`

  const parts: Array<Record<string, unknown>> = [{ text: input.userPrompt }]
  if (input.images?.length) {
    for (const img of input.images) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.base64Data
        }
      })
    }
  }

  const generationConfig: Record<string, unknown> = {
    temperature: input.temperature ?? 0.3,
    responseMimeType: 'application/json'
  }
  if (input.responseSchema) {
    generationConfig.responseSchema = input.responseSchema
  }

  const body = {
    systemInstruction: {
      parts: [{ text: input.systemInstruction }]
    },
    contents: [{ role: 'user', parts }],
    generationConfig
  }

  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(input.timeoutMs ?? DEFAULT_TIMEOUT_MS)
    })
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError'
    throw new GeminiProviderError(
      isTimeout ? 'Permintaan AI melebihi batas waktu.' : 'Gagal menghubungi layanan AI.',
      isTimeout ? 'AI_TIMEOUT' : 'AI_NETWORK_ERROR',
      isTimeout ? 504 : 502
    )
  }

  if (!response.ok) {
    let providerStatus = ''
    let providerMsg = ''
    try {
      const errJson = (await response.json()) as {
        error?: { status?: string; message?: string }
      }
      providerStatus = errJson.error?.status ?? ''
      providerMsg = errJson.error?.message ?? ''
    } catch {
      // Abaikan jika respons error bukan JSON.
    }

    console.error(
      `[ai-gateway] Gemini HTTP ${response.status} (${providerStatus || 'UNKNOWN'}) model=${model}: ${providerMsg}`
    )

    if (response.status === 429) {
      throw new GeminiProviderError(
        'Kuota layanan AI sementara penuh. Coba beberapa saat lagi.',
        'AI_PROVIDER_RATE_LIMITED',
        429
      )
    }
    if (response.status === 401 || response.status === 403) {
      throw new GeminiProviderError(
        `API Key Gemini ditolak (${response.status}${providerStatus ? ` ${providerStatus}` : ''}). Periksa secret GEMINI_API_KEY dan pastikan tidak ada pembatasan HTTP referrer.`,
        'AI_PROVIDER_AUTH_ERROR',
        502
      )
    }
    if (response.status === 404) {
      throw new GeminiProviderError(
        `Model Gemini "${model}" tidak ditemukan (404). Cek secret GEMINI_MODEL di Edge Functions Secrets.`,
        'AI_PROVIDER_MODEL_NOT_FOUND',
        502
      )
    }
    if (response.status === 400) {
      throw new GeminiProviderError(
        `Permintaan ke Gemini ditolak (400): ${providerMsg || 'periksa konfigurasi API key atau format input.'}`,
        'AI_PROVIDER_BAD_REQUEST',
        502
      )
    }
    throw new GeminiProviderError(
      `Layanan AI sedang mengalami gangguan (HTTP ${response.status}).`,
      'AI_PROVIDER_ERROR',
      502
    )
  }

  const raw = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> }
    }>
    usageMetadata?: {
      promptTokenCount?: number
      candidatesTokenCount?: number
    }
  }

  const text = raw.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) {
    throw new GeminiProviderError('Respons AI kosong atau tidak lengkap.', 'AI_EMPTY_RESPONSE', 502)
  }

  let parsed: T
  try {
    parsed = JSON.parse(text) as T
  } catch {
    throw new GeminiProviderError('Format respons AI tidak valid.', 'AI_INVALID_JSON', 502)
  }

  return {
    data: parsed,
    model,
    inputTokens: raw.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: raw.usageMetadata?.candidatesTokenCount ?? 0
  }
}

// =====================================================================
// 3. Domain Helpers & Schemas (Pantry + Recipes)
// =====================================================================

const VALID_PANTRY_CATEGORIES = new Set([
  'sayur',
  'buah',
  'protein',
  'dairy',
  'bumbu',
  'kering',
  'minuman',
  'lainnya'
])
const VALID_PANTRY_LOCATIONS = new Set(['fridge', 'freezer', 'pantry'])
const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard'])
const DATE_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/

function addDaysIso(baseDateIso: string, days: number): string {
  const safeBase = DATE_ISO_REGEX.test(baseDateIso)
    ? baseDateIso
    : new Date().toISOString().slice(0, 10)
  const dt = new Date(`${safeBase}T00:00:00Z`)
  const clampedDays = Math.max(1, Math.min(730, Math.round(days)))
  dt.setUTCDate(dt.getUTCDate() + clampedDays)
  return dt.toISOString().slice(0, 10)
}

function asNullableNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) return val
  return null
}

function asNullableString(val: unknown): string | null {
  if (typeof val !== 'string') return null
  const trimmed = val.trim()
  return trimmed.length > 0 ? trimmed : null
}

const PANTRY_PARSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          category: {
            type: 'STRING',
            enum: ['sayur', 'buah', 'protein', 'dairy', 'bumbu', 'kering', 'minuman', 'lainnya']
          },
          storageLocation: { type: 'STRING', enum: ['fridge', 'freezer', 'pantry'] },
          quantity: { type: 'NUMBER', nullable: true },
          unit: { type: 'STRING', nullable: true },
          estimatedShelfLifeDays: { type: 'INTEGER' },
          storageTip: { type: 'STRING' }
        },
        required: ['name', 'category', 'storageLocation', 'estimatedShelfLifeDays', 'storageTip']
      }
    }
  },
  required: ['items']
}

const RECIPE_DRAFT_OBJECT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    description: { type: 'STRING' },
    servings: { type: 'NUMBER', nullable: true },
    preparationMinutes: { type: 'INTEGER', nullable: true },
    cookingMinutes: { type: 'INTEGER', nullable: true },
    difficulty: { type: 'STRING', enum: ['easy', 'medium', 'hard'] },
    usedPantryNames: { type: 'ARRAY', items: { type: 'STRING' } },
    missingIngredients: { type: 'ARRAY', items: { type: 'STRING' } },
    notes: { type: 'STRING', nullable: true },
    ingredients: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          ingredientName: { type: 'STRING' },
          quantity: { type: 'NUMBER', nullable: true },
          unit: { type: 'STRING', nullable: true },
          notes: { type: 'STRING', nullable: true }
        },
        required: ['ingredientName']
      }
    },
    steps: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          instruction: { type: 'STRING' }
        },
        required: ['instruction']
      }
    }
  },
  required: ['title', 'description', 'difficulty', 'ingredients', 'steps']
}

const RECIPES_FROM_PANTRY_SCHEMA = {
  type: 'OBJECT',
  properties: {
    recipes: {
      type: 'ARRAY',
      items: RECIPE_DRAFT_OBJECT_SCHEMA
    },
    foodSafetyNote: { type: 'STRING', nullable: true }
  },
  required: ['recipes']
}

const IMPORT_RECIPE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    description: { type: 'STRING', nullable: true },
    servings: { type: 'NUMBER', nullable: true },
    preparationMinutes: { type: 'INTEGER', nullable: true },
    cookingMinutes: { type: 'INTEGER', nullable: true },
    difficulty: { type: 'STRING', enum: ['easy', 'medium', 'hard'] },
    sourceName: { type: 'STRING', nullable: true },
    notes: { type: 'STRING', nullable: true },
    ingredients: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          ingredientName: { type: 'STRING' },
          quantity: { type: 'NUMBER', nullable: true },
          unit: { type: 'STRING', nullable: true },
          notes: { type: 'STRING', nullable: true }
        },
        required: ['ingredientName']
      }
    },
    steps: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          instruction: { type: 'STRING' }
        },
        required: ['instruction']
      }
    }
  },
  required: ['title', 'difficulty', 'ingredients', 'steps']
}

interface RawRecipeDraft {
  title?: unknown
  description?: unknown
  servings?: unknown
  preparationMinutes?: unknown
  cookingMinutes?: unknown
  difficulty?: unknown
  sourceName?: unknown
  notes?: unknown
  usedPantryNames?: unknown
  missingIngredients?: unknown
  ingredients?: unknown
  steps?: unknown
}

function normalizeRecipeDraft(raw: RawRecipeDraft) {
  const difficulty =
    typeof raw.difficulty === 'string' && VALID_DIFFICULTIES.has(raw.difficulty)
      ? raw.difficulty
      : 'easy'

  const ingredients = Array.isArray(raw.ingredients)
    ? raw.ingredients
        .map((item) => {
          const obj = (item ?? {}) as Record<string, unknown>
          const ingredientName = asNullableString(obj.ingredientName)
          if (!ingredientName) return null
          return {
            ingredientName,
            quantity: asNullableNumber(obj.quantity),
            unit: asNullableString(obj.unit),
            notes: asNullableString(obj.notes)
          }
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
    : []

  const steps = Array.isArray(raw.steps)
    ? raw.steps
        .map((item) => {
          const obj = (item ?? {}) as Record<string, unknown>
          const instruction = asNullableString(obj.instruction)
          return instruction ? { instruction } : null
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
    : []

  return {
    title: asNullableString(raw.title) ?? 'Resep Rekomendasi AI',
    description: asNullableString(raw.description),
    servings: asNullableNumber(raw.servings),
    preparationMinutes: asNullableNumber(raw.preparationMinutes),
    cookingMinutes: asNullableNumber(raw.cookingMinutes),
    difficulty,
    sourceName: asNullableString(raw.sourceName),
    notes: asNullableString(raw.notes),
    usedPantryNames: Array.isArray(raw.usedPantryNames)
      ? raw.usedPantryNames.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [],
    missingIngredients: Array.isArray(raw.missingIngredients)
      ? raw.missingIngredients.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [],
    ingredients,
    steps
  }
}

// =====================================================================
// 4. Action Registry & Usage Logging
// =====================================================================

interface GatewayRequestBody {
  familyId?: string
  action?: string
  payload?: Record<string, unknown>
}

interface HandlerContext {
  familyId: string
  payload: Record<string, unknown>
  supabase: SupabaseClient
  dailyLimit: number
  usedToday: number
}

interface HandlerOutcome {
  data: unknown
  model?: string
  inputTokens?: number
  outputTokens?: number
  skipUsageLog?: boolean
}

type ActionHandler = (ctx: HandlerContext) => Promise<HandlerOutcome>

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const DEFAULT_DAILY_LIMIT = 50

function getDailyLimit(): number {
  const raw = Number(Deno.env.get('AI_DAILY_LIMIT'))
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_DAILY_LIMIT
}

function getModuleFromAction(action: string): string {
  const [prefix] = action.split('.')
  return prefix || 'system'
}

function getUtcDayStartIso(): string {
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  return start.toISOString()
}

const actionHandlers: Record<string, ActionHandler> = {
  'system.health': async ({ dailyLimit, usedToday }) => ({
    data: {
      ok: true,
      provider: 'gemini',
      configured: isGeminiConfigured(),
      model: getDefaultGeminiModel(),
      dailyLimit,
      usedToday,
      remainingToday: Math.max(0, dailyLimit - usedToday)
    },
    skipUsageLog: true
  }),

  'pantry.parse_items': async ({ payload }) => {
    const text = typeof payload.text === 'string' ? payload.text.trim().slice(0, 3000) : ''
    const image = sanitizeImageInput(payload.image)
    const todayIso =
      typeof payload.today === 'string' && DATE_ISO_REGEX.test(payload.today)
        ? payload.today
        : new Date().toISOString().slice(0, 10)

    if (!text && !image) {
      throw new GeminiProviderError(
        'Masukkan daftar belanjaan atau unggah foto struk/kulkas terlebih dahulu.',
        'INVALID_PAYLOAD',
        400
      )
    }

    const promptParts = [
      `Tanggal hari ini: ${todayIso}.`,
      text
        ? `Daftar bahan/catatan belanja pengguna:\n${text}`
        : 'Ekstrak bahan makanan yang terlihat pada gambar struk belanja atau isi kulkas ini.'
    ]

    const result = await generateGeminiJson<{
      items?: Array<{
        name?: unknown
        category?: unknown
        storageLocation?: unknown
        quantity?: unknown
        unit?: unknown
        estimatedShelfLifeDays?: unknown
        storageTip?: unknown
      }>
    }>({
      systemInstruction:
        'Anda adalah asisten dapur keluarga di Indonesia. Ekstrak hanya bahan makanan/minuman yang relevan untuk stok dapur/kulkas (abaikan barang non-makanan seperti sabun/tisu bila ada di struk). Gunakan bahasa Indonesia yang singkat dan natural. Berikan estimasi umur simpan (estimatedShelfLifeDays) yang realistis sesuai iklim Indonesia dan lokasi penyimpanan (fridge/freezer/pantry), serta 1 kalimat tips penyimpanan singkat.',
      userPrompt: promptParts.join('\n\n'),
      images: image ? [image] : undefined,
      responseSchema: PANTRY_PARSE_SCHEMA,
      temperature: 0.2
    })

    const rawItems = Array.isArray(result.data.items) ? result.data.items : []
    const items = rawItems
      .map((item) => {
        const name = asNullableString(item.name)
        if (!name) return null
        const category =
          typeof item.category === 'string' && VALID_PANTRY_CATEGORIES.has(item.category)
            ? item.category
            : 'lainnya'
        const storageLocation =
          typeof item.storageLocation === 'string' && VALID_PANTRY_LOCATIONS.has(item.storageLocation)
            ? item.storageLocation
            : 'fridge'
        const shelfDays =
          typeof item.estimatedShelfLifeDays === 'number' && Number.isFinite(item.estimatedShelfLifeDays)
            ? item.estimatedShelfLifeDays
            : 5
        return {
          name,
          category,
          storageLocation,
          quantity: asNullableNumber(item.quantity),
          unit: asNullableString(item.unit),
          purchasedAt: todayIso,
          expiresAt: addDaysIso(todayIso, shelfDays),
          expirySource: 'ai_estimated' as const,
          condition: 'fresh' as const,
          storageTip: asNullableString(item.storageTip)
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)

    return {
      data: { items },
      model: result.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens
    }
  },

  'recipes.generate_from_pantry': async ({ familyId, payload, supabase }) => {
    const todayIso =
      typeof payload.today === 'string' && DATE_ISO_REGEX.test(payload.today)
        ? payload.today
        : new Date().toISOString().slice(0, 10)

    type PantryContextItem = {
      name: string
      quantity: number | null
      unit: string | null
      expiresAt: string | null
      condition: string
      storageLocation: string
    }

    let items: PantryContextItem[]

    if (Array.isArray(payload.pantryItems) && payload.pantryItems.length > 0) {
      items = payload.pantryItems
        .slice(0, 60)
        .map((raw) => {
          const obj = (raw ?? {}) as Record<string, unknown>
          const name = asNullableString(obj.name)
          if (!name) return null
          return {
            name,
            quantity: asNullableNumber(obj.quantity),
            unit: asNullableString(obj.unit),
            expiresAt: asNullableString(obj.expiresAt),
            condition: asNullableString(obj.condition) ?? 'fresh',
            storageLocation: asNullableString(obj.storageLocation) ?? 'fridge'
          }
        })
        .filter((x): x is PantryContextItem => x !== null)
    } else {
      const { data: rows } = await supabase
        .from('pantry_items')
        .select('name, quantity, unit, expires_at, condition, storage_location')
        .eq('family_id', familyId)
        .eq('status', 'available')
        .neq('condition', 'spoiled')
        .order('expires_at', { ascending: true, nullsFirst: false })
        .limit(50)

      items = (rows ?? []).map((row) => ({
        name: row.name,
        quantity: row.quantity === null ? null : Number(row.quantity),
        unit: row.unit,
        expiresAt: row.expires_at,
        condition: row.condition,
        storageLocation: row.storage_location
      }))
    }

    if (items.length === 0) {
      throw new GeminiProviderError(
        'Belum ada bahan tersedia di kulkas. Tambahkan bahan terlebih dahulu.',
        'INVALID_PAYLOAD',
        400
      )
    }

    const prefs =
      payload.preferences && typeof payload.preferences === 'object'
        ? (payload.preferences as Record<string, unknown>)
        : {}
    const maxMinutes = asNullableNumber(prefs.maxMinutes)
    const servings = asNullableNumber(prefs.servings)
    const difficulty =
      typeof prefs.difficulty === 'string' && VALID_DIFFICULTIES.has(prefs.difficulty)
        ? prefs.difficulty
        : null
    const mealType = asNullableString(prefs.mealType)
    const extraNotes = asNullableString(prefs.extraNotes)?.slice(0, 400) ?? null

    const itemLines = items.map((item) => {
      const qtyPart =
        item.quantity !== null
          ? ` (${item.quantity}${item.unit ? ` ${item.unit}` : ''})`
          : item.unit
            ? ` (${item.unit})`
            : ''
      const expPart = item.expiresAt ? `, kadaluarsa: ${item.expiresAt}` : ''
      return `- ${item.name}${qtyPart} [kondisi: ${item.condition}, lokasi: ${item.storageLocation}${expPart}]`
    })

    const prefLines = [
      maxMinutes ? `Maksimal total waktu memasak: ${maxMinutes} menit` : null,
      servings ? `Target porsi: ${servings} porsi` : null,
      difficulty ? `Tingkat kesulitan: ${difficulty}` : null,
      mealType ? `Jenis hidangan: ${mealType}` : null,
      extraNotes ? `Catatan tambahan keluarga: ${extraNotes}` : null
    ].filter(Boolean)

    const userPrompt = [
      `Tanggal hari ini: ${todayIso}.`,
      `Bahan yang tersedia di kulkas/dapur:\n${itemLines.join('\n')}`,
      prefLines.length > 0 ? `Preferensi:\n${prefLines.join('\n')}` : '',
      'Buatkan 2 ide resep masakan rumahan Indonesia/keluarga yang praktis. Prioritaskan bahan yang kondisinya use_soon/expiring atau tanggal kadaluarsanya paling dekat. Bumbu dapur dasar (garam, gula, minyak, bawang, merica, kecap) boleh diasumsikan tersedia bila wajar, tetapi bahan utama kurang harap dicantumkan di missingIngredients.'
    ]
      .filter(Boolean)
      .join('\n\n')

    const result = await generateGeminiJson<{
      recipes?: RawRecipeDraft[]
      foodSafetyNote?: unknown
    }>({
      systemInstruction:
        'Anda adalah koki rumahan keluarga di Indonesia. Hasilkan resep yang jelas, realistis, bahan terukur, dan langkah urut dalam bahasa Indonesia. Jika ada bahan yang kondisinya expiring atau melewati tanggal kadaluarsa, selalu berikan foodSafetyNote singkat untuk memeriksa bau/tekstur sebelum dimasak.',
      userPrompt,
      responseSchema: RECIPES_FROM_PANTRY_SCHEMA,
      temperature: 0.45
    })

    const recipes = Array.isArray(result.data.recipes)
      ? result.data.recipes.map(normalizeRecipeDraft).filter((r) => r.ingredients.length > 0 && r.steps.length > 0)
      : []

    return {
      data: {
        recipes,
        foodSafetyNote: asNullableString(result.data.foodSafetyNote)
      },
      model: result.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens
    }
  },

  'recipes.import_recipe': async ({ payload }) => {
    const rawText = typeof payload.rawText === 'string' ? payload.rawText.trim().slice(0, 6000) : ''
    const image = sanitizeImageInput(payload.image)

    if (!rawText && !image) {
      throw new GeminiProviderError(
        'Tempel teks resep atau unggah foto resep terlebih dahulu.',
        'INVALID_PAYLOAD',
        400
      )
    }

    const userPrompt = rawText
      ? `Ubah teks resep berikut menjadi format resep terstruktur:\n\n${rawText}`
      : 'Baca dan ubah resep pada foto ini menjadi format resep terstruktur.'

    const result = await generateGeminiJson<RawRecipeDraft>({
      systemInstruction:
        'Anda adalah asisten pencatat resep keluarga di Indonesia. Ekstrak judul, deskripsi singkat, porsi, waktu persiapan/masak, tingkat kesulitan, daftar bahan (pisahkan ingredientName, quantity angka, unit, notes), dan langkah memasak secara berurutan dalam bahasa Indonesia yang rapi.',
      userPrompt,
      images: image ? [image] : undefined,
      responseSchema: IMPORT_RECIPE_SCHEMA,
      temperature: 0.2
    })

    const recipe = normalizeRecipeDraft(result.data)
    if (recipe.ingredients.length === 0 || recipe.steps.length === 0) {
      throw new GeminiProviderError(
        'AI tidak menemukan daftar bahan atau langkah memasak yang cukup jelas dari sumber tersebut.',
        'AI_EMPTY_RESPONSE',
        422
      )
    }

    return {
      data: { recipe },
      model: result.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens
    }
  }
}

async function logUsage(
  supabase: SupabaseClient,
  entry: {
    familyId: string
    module: string
    action: string
    model: string
    inputTokens: number
    outputTokens: number
    latencyMs: number
    status: 'success' | 'error' | 'rate_limited'
    errorCode?: string | null
  }
): Promise<void> {
  const { error } = await supabase.from('ai_usage_logs').insert({
    family_id: entry.familyId,
    module: entry.module,
    action: entry.action,
    provider: 'gemini',
    model: entry.model,
    input_tokens: entry.inputTokens,
    output_tokens: entry.outputTokens,
    latency_ms: entry.latencyMs,
    status: entry.status,
    error_code: entry.errorCode ?? null
  })
  if (error) {
    console.error('[ai-gateway] gagal mencatat ai_usage_logs:', error.code)
  }
}

// =====================================================================
// 5. Edge Function Entry Point
// =====================================================================

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req) })
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      req,
      { error: { code: 'METHOD_NOT_ALLOWED', message: 'Metode tidak didukung.' } },
      405
    )
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      req,
      { error: { code: 'SERVER_MISCONFIGURED', message: 'Konfigurasi server belum lengkap.' } },
      500
    )
  }

  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse(
      req,
      { error: { code: 'UNAUTHORIZED', message: 'Sesi login diperlukan untuk menggunakan fitur AI.' } },
      401
    )
  }

  let body: GatewayRequestBody
  try {
    body = (await req.json()) as GatewayRequestBody
  } catch {
    return jsonResponse(
      req,
      { error: { code: 'INVALID_BODY', message: 'Format permintaan tidak valid.' } },
      400
    )
  }

  const familyId = typeof body.familyId === 'string' ? body.familyId.trim() : ''
  const action = typeof body.action === 'string' ? body.action.trim() : ''
  const payload =
    body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
      ? body.payload
      : {}

  if (!UUID_REGEX.test(familyId)) {
    return jsonResponse(
      req,
      { error: { code: 'INVALID_FAMILY_ID', message: 'Identitas keluarga tidak valid.' } },
      400
    )
  }

  const handler = actionHandlers[action]
  if (!handler) {
    return jsonResponse(
      req,
      { error: { code: 'UNKNOWN_ACTION', message: 'Aksi AI tidak dikenali.' } },
      400
    )
  }

  // Gunakan JWT milik pengguna agar seluruh query tetap tunduk pada RLS (tanpa service_role).
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false }
  })

  const { data: userData, error: authError } = await supabase.auth.getUser()
  if (authError || !userData.user) {
    return jsonResponse(
      req,
      { error: { code: 'UNAUTHORIZED', message: 'Sesi login tidak valid atau sudah berakhir.' } },
      401
    )
  }

  const { data: isOwner, error: ownerError } = await supabase.rpc('is_family_owner', {
    p_family_id: familyId
  })
  if (ownerError || isOwner !== true) {
    return jsonResponse(
      req,
      { error: { code: 'FORBIDDEN', message: 'Anda tidak memiliki akses ke keluarga ini.' } },
      403
    )
  }

  const dailyLimit = getDailyLimit()
  const { count: todayCount, error: countError } = await supabase
    .from('ai_usage_logs')
    .select('id', { count: 'exact', head: true })
    .eq('family_id', familyId)
    .eq('status', 'success')
    .gte('created_at', getUtcDayStartIso())

  const usedToday = countError ? 0 : (todayCount ?? 0)
  const moduleName = getModuleFromAction(action)
  const startedAt = Date.now()

  if (action !== 'system.health' && usedToday >= dailyLimit) {
    await logUsage(supabase, {
      familyId,
      module: moduleName,
      action,
      model: getDefaultGeminiModel(),
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: Date.now() - startedAt,
      status: 'rate_limited',
      errorCode: 'DAILY_LIMIT_EXCEEDED'
    })
    return jsonResponse(
      req,
      {
        error: {
          code: 'DAILY_LIMIT_EXCEEDED',
          message: `Batas pemakaian AI harian (${dailyLimit} permintaan) sudah tercapai. Coba lagi besok.`
        }
      },
      429
    )
  }

  try {
    const result = await handler({
      familyId,
      payload,
      supabase,
      dailyLimit,
      usedToday
    })

    const latencyMs = Date.now() - startedAt
    if (!result.skipUsageLog) {
      await logUsage(supabase, {
        familyId,
        module: moduleName,
        action,
        model: result.model ?? getDefaultGeminiModel(),
        inputTokens: result.inputTokens ?? 0,
        outputTokens: result.outputTokens ?? 0,
        latencyMs,
        status: 'success'
      })
    }

    return jsonResponse(req, {
      data: result.data,
      meta: {
        action,
        model: result.model ?? getDefaultGeminiModel(),
        remainingToday: Math.max(0, dailyLimit - usedToday - (result.skipUsageLog ? 0 : 1))
      }
    })
  } catch (err) {
    const latencyMs = Date.now() - startedAt
    const code = err instanceof GeminiProviderError ? err.code : 'AI_INTERNAL_ERROR'
    const status = err instanceof GeminiProviderError ? err.status : 500
    const message =
      err instanceof GeminiProviderError
        ? err.message
        : 'Terjadi kesalahan saat memproses permintaan AI.'

    await logUsage(supabase, {
      familyId,
      module: moduleName,
      action,
      model: getDefaultGeminiModel(),
      inputTokens: 0,
      outputTokens: 0,
      latencyMs,
      status: 'error',
      errorCode: code
    })

    return jsonResponse(req, { error: { code, message } }, status)
  }
})
