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

const VALID_EXERCISE_TYPES = new Set(['reps_weight', 'reps_only', 'duration'])

const WORKOUT_EXERCISES_SCHEMA = {
  type: 'OBJECT',
  properties: {
    exercises: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          exerciseType: { type: 'STRING', enum: ['reps_weight', 'reps_only', 'duration'] },
          muscleGroup: { type: 'STRING', nullable: true },
          equipment: { type: 'STRING', nullable: true },
          description: { type: 'STRING', nullable: true },
          instructions: { type: 'STRING', nullable: true },
          defaultDurationSeconds: { type: 'INTEGER', nullable: true }
        },
        required: ['name', 'exerciseType', 'instructions']
      }
    }
  },
  required: ['exercises']
}

const WORKOUT_PLAN_SCHEMA = {
  type: 'OBJECT',
  properties: {
    plan: {
      type: 'OBJECT',
      properties: {
        name: { type: 'STRING' },
        goal: { type: 'STRING' },
        estimatedDurationMinutes: { type: 'INTEGER' },
        description: { type: 'STRING' },
        safetyNote: { type: 'STRING', nullable: true },
        items: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              existingExerciseId: { type: 'STRING', nullable: true },
              exerciseName: { type: 'STRING' },
              exerciseType: { type: 'STRING', enum: ['reps_weight', 'reps_only', 'duration'] },
              muscleGroup: { type: 'STRING', nullable: true },
              equipment: { type: 'STRING', nullable: true },
              instructions: { type: 'STRING', nullable: true },
              setsCount: { type: 'INTEGER' },
              repsCount: { type: 'INTEGER', nullable: true },
              durationSeconds: { type: 'INTEGER', nullable: true },
              restSeconds: { type: 'INTEGER', nullable: true },
              targetWeightKg: { type: 'NUMBER', nullable: true },
              notes: { type: 'STRING', nullable: true }
            },
            required: ['exerciseName', 'exerciseType', 'setsCount']
          }
        }
      },
      required: ['name', 'goal', 'estimatedDurationMinutes', 'description', 'items']
    }
  },
  required: ['plan']
}

function asPositiveInt(val: unknown, fallback: number | null): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 1) {
    return Math.round(val)
  }
  return fallback
}

function asNonNegativeInt(val: unknown, fallback: number | null): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
    return Math.round(val)
  }
  return fallback
}

interface RawWorkoutPlanDraft {
  name?: unknown
  goal?: unknown
  estimatedDurationMinutes?: unknown
  description?: unknown
  safetyNote?: unknown
  items?: unknown
}

function normalizeWorkoutPlanDraft(
  raw: RawWorkoutPlanDraft,
  knownExerciseMap: Map<string, { id: string; name: string; exerciseType: string }>
) {
  const items = Array.isArray(raw.items)
    ? raw.items
        .slice(0, 25)
        .map((entry) => {
          const obj = (entry ?? {}) as Record<string, unknown>
          const rawName = asNullableString(obj.exerciseName)
          if (!rawName) return null

          const rawId = asNullableString(obj.existingExerciseId)
          const matchedKnown =
            (rawId && knownExerciseMap.get(rawId)) ||
            Array.from(knownExerciseMap.values()).find(
              (ex) => ex.name.toLowerCase() === rawName.toLowerCase()
            ) ||
            null

          const exerciseType = matchedKnown
            ? matchedKnown.exerciseType
            : typeof obj.exerciseType === 'string' && VALID_EXERCISE_TYPES.has(obj.exerciseType)
              ? obj.exerciseType
              : 'reps_only'

          const setsCount = asPositiveInt(obj.setsCount, 3) ?? 3
          const repsCount =
            exerciseType === 'duration' ? null : (asPositiveInt(obj.repsCount, 10) ?? 10)
          const durationSeconds =
            exerciseType === 'duration'
              ? (asPositiveInt(obj.durationSeconds, 45) ?? 45)
              : null
          const restSeconds = asNonNegativeInt(obj.restSeconds, 45)
          const targetWeightKg =
            exerciseType === 'reps_weight' ? asNullableNumber(obj.targetWeightKg) : null

          return {
            existingExerciseId: matchedKnown?.id ?? null,
            exerciseName: matchedKnown?.name ?? rawName.slice(0, 100),
            exerciseType,
            muscleGroup: asNullableString(obj.muscleGroup)?.slice(0, 80) ?? null,
            equipment: asNullableString(obj.equipment)?.slice(0, 80) ?? null,
            instructions: asNullableString(obj.instructions)?.slice(0, 600) ?? null,
            setsCount,
            repsCount,
            durationSeconds,
            restSeconds,
            targetWeightKg,
            notes: asNullableString(obj.notes)?.slice(0, 160) ?? null
          }
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
    : []

  return {
    name: (asNullableString(raw.name) ?? 'Program Latihan AI').slice(0, 100),
    goal: asNullableString(raw.goal)?.slice(0, 120) ?? null,
    estimatedDurationMinutes: asNonNegativeInt(raw.estimatedDurationMinutes, 30),
    description: asNullableString(raw.description)?.slice(0, 500) ?? null,
    safetyNote: asNullableString(raw.safetyNote)?.slice(0, 300) ?? null,
    items
  }
}

async function loadKnownExerciseMap(
  supabase: SupabaseClient,
  familyId: string
): Promise<{
  map: Map<string, { id: string; name: string; exerciseType: string }>
  promptSummary: string
}> {
  const { data } = await supabase
    .from('exercises')
    .select('id, name, exercise_type, muscle_group, equipment')
    .eq('family_id', familyId)
    .eq('is_archived', false)
    .order('name', { ascending: true })
    .limit(80)

  const map = new Map<string, { id: string; name: string; exerciseType: string }>()
  const lines: string[] = []
  for (const row of data ?? []) {
    map.set(row.id, {
      id: row.id,
      name: row.name,
      exerciseType: row.exercise_type
    })
    const meta = [row.exercise_type, row.muscle_group, row.equipment].filter(Boolean).join(', ')
    lines.push(`- id="${row.id}" | ${row.name} (${meta})`)
  }

  return {
    map,
    promptSummary:
      lines.length > 0
        ? `Pustaka gerakan keluarga yang sudah tersedia (utamakan memakai existingExerciseId dari daftar ini bila cocok):\n${lines.join('\n')}`
        : 'Pustaka gerakan keluarga masih kosong (silakan sarankan gerakan baru dengan existingExerciseId = null).'
  }
}

const VALID_MAKEUP_CATEGORIES = new Set([
  'face',
  'lip',
  'eye',
  'cheek',
  'skincare',
  'sunscreen',
  'fragrance',
  'tool',
  'other'
])

const MAKEUP_SCAN_SCHEMA = {
  type: 'OBJECT',
  properties: {
    brand: { type: 'STRING', nullable: true },
    productName: { type: 'STRING', nullable: true },
    shade: { type: 'STRING', nullable: true },
    category: {
      type: 'STRING',
      enum: ['face', 'lip', 'eye', 'cheek', 'skincare', 'sunscreen', 'fragrance', 'tool', 'other']
    },
    paoMonths: { type: 'INTEGER', nullable: true },
    expiresAt: { type: 'STRING', nullable: true },
    batchCode: { type: 'STRING', nullable: true },
    ocrNotes: { type: 'STRING', nullable: true }
  },
  required: ['category']
}

function normalizeIsoDateString(val: unknown): string | null {
  if (typeof val !== 'string') return null
  const trimmed = val.trim()
  if (!DATE_ISO_REGEX.test(trimmed)) return null
  const parsed = Date.parse(`${trimmed}T00:00:00Z`)
  if (Number.isNaN(parsed)) return null
  return trimmed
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
  },

  'workout.generate_exercises': async ({ familyId, payload, supabase }) => {
    const promptText =
      typeof payload.promptText === 'string' ? payload.promptText.trim().slice(0, 2000) : ''
    const requestedCount = asPositiveInt(payload.count, 6) ?? 6
    const safeCount = Math.min(12, Math.max(1, requestedCount))

    if (!promptText) {
      throw new GeminiProviderError(
        'Tuliskan kebutuhan gerakan atau tempel daftar latihan terlebih dahulu.',
        'INVALID_PAYLOAD',
        400
      )
    }

    const { data: existingRows } = await supabase
      .from('exercises')
      .select('name')
      .eq('family_id', familyId)
      .eq('is_archived', false)
      .limit(100)

    const existingLower = new Set(
      (existingRows ?? []).map((r) => String(r.name ?? '').trim().toLowerCase())
    )

    const existingHint =
      existingLower.size > 0
        ? `Hindari menduplikasi gerakan yang sudah ada di pustaka: ${Array.from(existingLower).slice(0, 40).join(', ')}.`
        : ''

    const result = await generateGeminiJson<{
      exercises?: Array<Record<string, unknown>>
    }>({
      systemInstruction:
        'Anda adalah pelatih kebugaran keluarga bersertifikat di Indonesia. Buat daftar gerakan olahraga yang aman, jelas, dan mudah diikuti di rumah atau gym. Pilih exerciseType secara akurat: "reps_weight" (memakai beban/dumbbell/barbell), "reps_only" (bodyweight repetisi), atau "duration" (berbasis waktu seperti plank/stretching/kardio). Tulis instruksi singkat dan aman dalam bahasa Indonesia.',
      userPrompt: [
        `Permintaan pengguna (maksimal ${safeCount} gerakan):\n${promptText}`,
        existingHint
      ]
        .filter(Boolean)
        .join('\n\n'),
      responseSchema: WORKOUT_EXERCISES_SCHEMA,
      temperature: 0.35
    })

    const rawList = Array.isArray(result.data.exercises) ? result.data.exercises : []
    const exercises = rawList
      .map((item) => {
        const name = asNullableString(item.name)?.slice(0, 100)
        if (!name || existingLower.has(name.toLowerCase())) return null
        const exerciseType =
          typeof item.exerciseType === 'string' && VALID_EXERCISE_TYPES.has(item.exerciseType)
            ? item.exerciseType
            : 'reps_only'
        return {
          name,
          exerciseType,
          muscleGroup: asNullableString(item.muscleGroup)?.slice(0, 80) ?? null,
          equipment: asNullableString(item.equipment)?.slice(0, 80) ?? 'Tanpa alat',
          description: asNullableString(item.description)?.slice(0, 240) ?? null,
          instructions: asNullableString(item.instructions)?.slice(0, 600) ?? null,
          defaultDurationSeconds:
            exerciseType === 'duration'
              ? (asPositiveInt(item.defaultDurationSeconds, 45) ?? 45)
              : null
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)

    return {
      data: { exercises },
      model: result.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens
    }
  },

  'workout.generate_plan': async ({ familyId, payload, supabase }) => {
    const goal = asNullableString(payload.goal)?.slice(0, 160) ?? 'Kebugaran harian seluruh tubuh'
    const durationMinutes = Math.min(120, Math.max(10, asPositiveInt(payload.durationMinutes, 30) ?? 30))
    const level = asNullableString(payload.level)?.slice(0, 60) ?? 'Pemula - Menengah'
    const equipment = asNullableString(payload.equipment)?.slice(0, 160) ?? 'Tanpa alat (Bodyweight)'
    const memberName = asNullableString(payload.memberName)?.slice(0, 80)
    const constraints = asNullableString(payload.constraints)?.slice(0, 400)

    const known = await loadKnownExerciseMap(supabase, familyId)

    const userPrompt = [
      memberName ? `Target peserta: ${memberName}` : 'Target peserta: Keluarga',
      `Tujuan latihan: ${goal}`,
      `Target durasi total: sekitar ${durationMinutes} menit`,
      `Tingkat kemampuan: ${level}`,
      `Peralatan yang tersedia: ${equipment}`,
      constraints ? `Catatan / batasan fisik khusus: ${constraints}` : null,
      known.promptSummary,
      'Susun 1 program latihan utuh (4–8 gerakan inti sesuai durasi). Utamakan gerakan yang sudah ada di pustaka keluarga (isi existingExerciseId persis dengan UUID-nya) jika sesuai tujuan & peralatan; jika belum ada gerakan yang pas, isi existingExerciseId = null dan lengkapi detail gerakan barunya. Sertakan panduan singkat pemanasan & pendinginan di kolom description serta peringatan keamanan bila relevan di safetyNote.'
    ]
      .filter(Boolean)
      .join('\n')

    const result = await generateGeminiJson<{ plan?: RawWorkoutPlanDraft }>({
      systemInstruction:
        'Anda adalah pelatih kebugaran keluarga profesional di Indonesia. Rancang program latihan yang realistis, proporsional terhadap durasi, dan aman (bukan pengganti saran medis). Pastikan parameter tiap gerakan konsisten dengan exerciseType-nya.',
      userPrompt,
      responseSchema: WORKOUT_PLAN_SCHEMA,
      temperature: 0.4
    })

    const plan = normalizeWorkoutPlanDraft(result.data.plan ?? {}, known.map)
    if (plan.items.length === 0) {
      throw new GeminiProviderError(
        'AI gagal menyusun daftar gerakan untuk program ini. Coba lagi.',
        'AI_EMPTY_RESPONSE',
        502
      )
    }

    return {
      data: { plan },
      model: result.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens
    }
  },

  'workout.adapt_plan': async ({ familyId, payload, supabase }) => {
    const mode = asNullableString(payload.mode) ?? 'quick_15'
    const customRequest = asNullableString(payload.customRequest)?.slice(0, 300)
    const currentPlan =
      payload.currentPlan && typeof payload.currentPlan === 'object'
        ? (payload.currentPlan as Record<string, unknown>)
        : null

    if (!currentPlan) {
      throw new GeminiProviderError(
        'Data program asal diperlukan untuk membuat variasi.',
        'INVALID_PAYLOAD',
        400
      )
    }

    const modeInstruction: Record<string, string> = {
      quick_15:
        'Buat versi ekspres ±15 menit untuk hari sibuk (pangkas jumlah gerakan/set/istirahat secara cerdas namun tetap efektif).',
      low_impact:
        'Buat versi low-impact / ramah sendi & lebih ringan untuk hari pemulihan atau saat tubuh kurang bugar (hindari gerakan melompat/beban berat berlebihan).',
      progression:
        'Buat versi peningkatan tantangan bertahap (progressive overload wajar: tambah sedikit repetisi, set, durasi, atau variasi gerakan setingkat lebih menantang).',
      custom: customRequest || 'Sesuaikan program ini agar lebih bervariasi dan seimbang.'
    }

    const known = await loadKnownExerciseMap(supabase, familyId)

    const userPrompt = [
      `Program asal:\n${JSON.stringify(currentPlan).slice(0, 3500)}`,
      `Instruksi penyesuaian:\n${modeInstruction[mode] ?? modeInstruction.custom}`,
      customRequest && mode !== 'custom' ? `Catatan tambahan: ${customRequest}` : null,
      known.promptSummary,
      'Hasilkan draf program baru dengan nama yang mencerminkan variasinya (mis. tambahan "(15 Menit)" atau "(Low Impact)"). Tetap gunakan existingExerciseId dari pustaka keluarga bila gerakan tersedia.'
    ]
      .filter(Boolean)
      .join('\n\n')

    const result = await generateGeminiJson<{ plan?: RawWorkoutPlanDraft }>({
      systemInstruction:
        'Anda adalah pelatih kebugaran keluarga profesional di Indonesia. Modifikasi program latihan secara terukur, aman, dan konsisten dalam bahasa Indonesia.',
      userPrompt,
      responseSchema: WORKOUT_PLAN_SCHEMA,
      temperature: 0.35
    })

    const plan = normalizeWorkoutPlanDraft(result.data.plan ?? {}, known.map)
    if (plan.items.length === 0) {
      throw new GeminiProviderError(
        'AI gagal membuat variasi program latihan. Coba lagi.',
        'AI_EMPTY_RESPONSE',
        502
      )
    }

    return {
      data: { plan },
      model: result.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens
    }
  },

  'makeup.scan_product': async ({ payload }) => {
    const rawImages = Array.isArray(payload.images)
      ? payload.images.slice(0, 2)
      : payload.image
        ? [payload.image]
        : []

    const images: GeminiInlineImage[] = []
    for (const candidate of rawImages) {
      const sanitized = sanitizeImageInput(candidate)
      if (sanitized) images.push(sanitized)
    }

    if (images.length === 0) {
      throw new GeminiProviderError(
        'Unggah minimal 1 foto kemasan produk makeup terlebih dahulu.',
        'INVALID_PAYLOAD',
        400
      )
    }

    const hintText =
      typeof payload.hintText === 'string' ? payload.hintText.trim().slice(0, 300) : ''

    const userPrompt = [
      `Analisis ${images.length} foto kemasan produk kosmetik/makeup/skincare ini dan ekstrak informasinya untuk formulir pencatatan.`,
      hintText ? `Catatan tambahan dari pengguna: ${hintText}` : null,
      'Aturan ekstraksi:',
      '- brand: nama merek resmi sesuai kemasan (mis. Maybelline, Wardah, Somethinc, Dior). Kosongkan (null) jika tidak terbaca.',
      '- productName: nama lengkap produk tanpa mengulang nama merek jika memungkinkan (mis. Fit Me Matte + Poreless Foundation, Velvet Matte Lip Mousse).',
      '- shade: nama/nomor shade, warna, atau varian jika terlihat (mis. 128 Warm Nude, 03 Peach).',
      '- category: pilih paling tepat dari face, lip, eye, cheek, skincare, sunscreen, fragrance, tool, other.',
      '- paoMonths: angka bulan dari simbol toples terbuka PAO (Period After Opening) seperti 6M -> 6, 12M -> 12, 24M -> 24. Isi null jika simbol PAO tidak terlihat di foto.',
      '- expiresAt: tanggal kedaluwarsa (EXP / ED / Best Before / Use By) dalam format YYYY-MM-DD. Jika hanya tertera bulan dan tahun (mis. EXP 05/2028 atau 2028.05), gunakan hari terakhir bulan tersebut (mis. 2028-05-31). JANGAN masukkan tanggal produksi (MFG / PD / PRD) ke expiresAt; bila hanya ada MFG, biarkan expiresAt = null dan catat di ocrNotes.',
      '- batchCode: kode batch/lot jika terlihat jelas, selain itu null.',
      '- ocrNotes: ringkasan singkat (1-2 kalimat bahasa Indonesia) mengenai apa yang berhasil dibaca dan bagian mana yang belum terlihat di sisi kemasan pada foto agar pengguna bisa memeriksa atau melengkapinya.'
    ]
      .filter(Boolean)
      .join('\n')

    const result = await generateGeminiJson<{
      brand?: unknown
      productName?: unknown
      shade?: unknown
      category?: unknown
      paoMonths?: unknown
      expiresAt?: unknown
      batchCode?: unknown
      ocrNotes?: unknown
    }>({
      systemInstruction:
        'Anda adalah asisten OCR kemasan kosmetik, makeup, dan skincare yang teliti. Jangan menebak merek, nama produk, angka PAO, atau tanggal kedaluwarsa jika tidak benar-benar terbaca pada foto; lebih baik isi null dan jelaskan singkat di ocrNotes agar pengguna melengkapi.',
      userPrompt,
      images,
      responseSchema: MAKEUP_SCAN_SCHEMA,
      temperature: 0.15
    })

    const rawPao = result.data.paoMonths
    const paoMonths =
      typeof rawPao === 'number' && Number.isFinite(rawPao) && rawPao >= 1 && rawPao <= 120
        ? Math.round(rawPao)
        : null

    const category =
      typeof result.data.category === 'string' && VALID_MAKEUP_CATEGORIES.has(result.data.category)
        ? result.data.category
        : 'other'

    return {
      data: {
        draft: {
          brand: asNullableString(result.data.brand)?.slice(0, 120) ?? null,
          productName: asNullableString(result.data.productName)?.slice(0, 180) ?? null,
          shade: asNullableString(result.data.shade)?.slice(0, 120) ?? null,
          category,
          paoMonths,
          expiresAt: normalizeIsoDateString(result.data.expiresAt),
          batchCode: asNullableString(result.data.batchCode)?.slice(0, 60) ?? null,
          ocrNotes: asNullableString(result.data.ocrNotes)?.slice(0, 400) ?? null
        }
      },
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
