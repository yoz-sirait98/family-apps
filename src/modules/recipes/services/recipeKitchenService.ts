import type { RecipeIngredient } from '@/modules/recipes/types/recipe'

export const CUSTOM_UNIT_SELECT_VALUE = '__custom__'

export interface RecipeUnitOption {
  value: string
  label: string
}

export interface RecipeUnitGroup {
  label: string
  options: readonly RecipeUnitOption[]
}

// Katalog satuan disusun menurut kebiasaan menakar bumbu dan bahan di dapur rumah tangga Indonesia.
export const RECIPE_UNIT_GROUPS: readonly RecipeUnitGroup[] = [
  {
    label: 'Sendok & gelas takar',
    options: [
      { value: 'sdm', label: 'sdm (sendok makan)' },
      { value: 'sdt', label: 'sdt (sendok teh)' },
      { value: 'sendok sayur', label: 'sendok sayur' },
      { value: 'gelas', label: 'gelas' },
      { value: 'cangkir', label: 'cangkir' }
    ]
  },
  {
    label: 'Berat & volume',
    options: [
      { value: 'gram', label: 'gram (g)' },
      { value: 'kg', label: 'kg (kilogram)' },
      { value: 'ml', label: 'ml (mililiter)' },
      { value: 'liter', label: 'liter (L)' }
    ]
  },
  {
    label: 'Hitungan bahan dapur',
    options: [
      { value: 'siung', label: 'siung' },
      { value: 'butir', label: 'butir' },
      { value: 'buah', label: 'buah' },
      { value: 'lembar', label: 'lembar' },
      { value: 'batang', label: 'batang' },
      { value: 'ruas', label: 'ruas' },
      { value: 'ikat', label: 'ikat' },
      { value: 'potong', label: 'potong' },
      { value: 'ekor', label: 'ekor' },
      { value: 'papan', label: 'papan' },
      { value: 'bungkus', label: 'bungkus / saset' },
      { value: 'kaleng', label: 'kaleng' }
    ]
  },
  {
    label: 'Takaran kira-kira',
    options: [
      { value: 'secukupnya', label: 'secukupnya' },
      { value: 'sejumput', label: 'sejumput' },
      { value: 'sesuai selera', label: 'sesuai selera' }
    ]
  }
] as const

const APPROXIMATE_UNIT_SET = new Set<string>(['secukupnya', 'sejumput', 'sesuai selera'])

const PRESET_UNIT_MAP = new Map<string, string>(
  RECIPE_UNIT_GROUPS.flatMap((group) =>
    group.options.map((option) => [option.value.toLowerCase(), option.value] as const)
  )
)

const UNIT_ALIASES: Record<string, string> = {
  g: 'gram',
  gr: 'gram',
  grm: 'gram',
  kilogram: 'kg',
  kilo: 'kg',
  mililiter: 'ml',
  cc: 'ml',
  l: 'liter',
  ltr: 'liter',
  tbsp: 'sdm',
  sendokmakan: 'sdm',
  'sendok makan': 'sdm',
  tsp: 'sdt',
  sendokteh: 'sdt',
  'sendok teh': 'sdt',
  centong: 'sendok sayur',
  bh: 'buah',
  btr: 'butir',
  lbr: 'lembar',
  helai: 'lembar',
  btg: 'batang',
  ptg: 'potong',
  bks: 'bungkus',
  saset: 'bungkus',
  sachet: 'bungkus',
  pak: 'bungkus'
}

export function normalizeKnownUnit(raw: string | null | undefined): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''

  const lowered = trimmed.toLowerCase().replace(/\.$/, '')
  const direct = PRESET_UNIT_MAP.get(lowered)
  if (direct) return direct

  const aliased = UNIT_ALIASES[lowered]
  if (aliased) return aliased

  return trimmed
}

export function isPresetRecipeUnit(unit: string | null | undefined): boolean {
  if (!unit) return false
  return PRESET_UNIT_SET_HAS(unit.trim())
}

function PRESET_UNIT_SET_HAS(value: string): boolean {
  return PRESET_UNIT_MAP.get(value.toLowerCase()) === value
}

export function isApproximateUnit(unit: string | null | undefined): boolean {
  if (!unit) return false
  return APPROXIMATE_UNIT_SET.has(unit.trim().toLowerCase())
}

export function roundKitchenQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function formatKitchenNumber(value: number): string {
  if (!Number.isFinite(value)) return ''
  const rounded = roundKitchenQuantity(value)
  return String(rounded).replace('.', ',')
}

export function scaleIngredientQuantity(quantity: number | null, factor: number): number | null {
  if (quantity === null || !Number.isFinite(quantity)) return null
  if (!Number.isFinite(factor) || factor <= 0) return quantity
  return roundKitchenQuantity(quantity * factor)
}

export function formatScaledIngredientQuantity(
  item: Pick<RecipeIngredient, 'quantity' | 'unit'>,
  scaleFactor = 1
): string {
  const scaled = scaleIngredientQuantity(item.quantity, scaleFactor)
  const parts: string[] = []
  if (scaled !== null) {
    parts.push(formatKitchenNumber(scaled))
  }
  if (item.unit) {
    parts.push(item.unit)
  }
  return parts.join(' ')
}

export function buildIngredientsClipboardText(params: {
  title: string
  servings: number | null
  scaleFactor: number
  ingredients: readonly RecipeIngredient[]
}): string {
  const headerParts = [`Bahan ${params.title.trim()}`]
  if (params.servings !== null) {
    const targetServings = roundKitchenQuantity(params.servings * params.scaleFactor)
    headerParts.push(`(${formatKitchenNumber(targetServings)} porsi)`)
  } else if (params.scaleFactor !== 1) {
    headerParts.push(`(takaran ${formatKitchenNumber(params.scaleFactor)}x)`)
  }

  const lines = params.ingredients.map((item) => {
    const qtyLabel = formatScaledIngredientQuantity(item, params.scaleFactor)
    const noteSuffix = item.notes ? ` (${item.notes})` : ''

    if (item.quantity === null && isApproximateUnit(item.unit)) {
      return `- ${item.ingredientName}, ${item.unit}${noteSuffix}`
    }

    if (qtyLabel) {
      return `- ${qtyLabel} ${item.ingredientName}${noteSuffix}`
    }

    return `- ${item.ingredientName}${noteSuffix}`
  })

  return [headerParts.join(' '), ...lines].join('\n')
}

export interface ParsedBulkIngredient {
  ingredientName: string
  quantityText: string
  unit: string
  notes: string
}

const UNICODE_FRACTIONS: Record<string, string> = {
  '½': '1/2',
  '¼': '1/4',
  '¾': '3/4',
  '⅓': '1/3',
  '⅔': '2/3'
}

function replaceUnicodeFractions(text: string): string {
  return text.replace(/[½¼¾⅓⅔]/g, (char) => {
    const mapped = UNICODE_FRACTIONS[char]
    return mapped ? ` ${mapped} ` : char
  })
}

function parseLeadingQuantityToken(token: string): number | null {
  const clean = token.trim()
  if (!clean) return null

  const mixedMatch = /^(\d+)\s+(\d+)\/(\d+)$/.exec(clean)
  if (mixedMatch) {
    const whole = Number(mixedMatch[1])
    const numerator = Number(mixedMatch[2])
    const denominator = Number(mixedMatch[3])
    if (denominator > 0) {
      return roundKitchenQuantity(whole + numerator / denominator)
    }
  }

  const fractionMatch = /^(\d+)\/(\d+)$/.exec(clean)
  if (fractionMatch) {
    const numerator = Number(fractionMatch[1])
    const denominator = Number(fractionMatch[2])
    if (denominator > 0) {
      return roundKitchenQuantity(numerator / denominator)
    }
  }

  const normalizedDecimal = clean.replace(',', '.')
  if (/^\d+(?:\.\d+)?$/.test(normalizedDecimal)) {
    const value = Number(normalizedDecimal)
    return Number.isFinite(value) ? roundKitchenQuantity(value) : null
  }

  return null
}

function extractNotes(text: string): { main: string; notes: string } {
  let working = text.trim()
  const collectedNotes: string[] = []

  const parenMatch = /\(([^()]+)\)\s*$/.exec(working)
  if (parenMatch && parenMatch[1]) {
    collectedNotes.unshift(parenMatch[1].trim())
    working = working.slice(0, parenMatch.index).trim()
  }

  const commaIndex = working.indexOf(',')
  if (commaIndex > 0) {
    const before = working.slice(0, commaIndex).trim()
    const after = working.slice(commaIndex + 1).trim()
    if (before && after) {
      working = before
      collectedNotes.unshift(after)
    }
  }

  return {
    main: working,
    notes: collectedNotes.filter(Boolean).join(', ')
  }
}

function matchUnitPrefix(rest: string): { unit: string; remaining: string } {
  const trimmed = rest.trim()
  if (!trimmed) return { unit: '', remaining: '' }

  const twoWordsMatch = /^(\S+\s+\S+)\s+(.+)$/.exec(trimmed)
  if (twoWordsMatch && twoWordsMatch[1] && twoWordsMatch[2]) {
    const candidate = normalizeKnownUnit(twoWordsMatch[1])
    if (isPresetRecipeUnit(candidate)) {
      return { unit: candidate, remaining: twoWordsMatch[2].trim() }
    }
  }

  const oneWordMatch = /^(\S+)\s+(.+)$/.exec(trimmed)
  if (oneWordMatch && oneWordMatch[1] && oneWordMatch[2]) {
    const candidate = normalizeKnownUnit(oneWordMatch[1])
    if (isPresetRecipeUnit(candidate)) {
      return { unit: candidate, remaining: oneWordMatch[2].trim() }
    }
  }

  return { unit: '', remaining: trimmed }
}

// Mendukung format takaran di depan ("500 gr ayam") maupun di belakang ("Bawang merah 6 siung").
export function parseBulkIngredientsText(raw: string): ParsedBulkIngredient[] {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((line) => line.length > 0)

  const results: ParsedBulkIngredient[] = []

  for (const rawLine of lines) {
    const normalizedLine = replaceUnicodeFractions(rawLine).replace(/\s+/g, ' ').trim()
    const { main, notes } = extractNotes(normalizedLine)
    if (!main) continue

    const leadingQtyMatch = /^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)\s*(.+)$/.exec(main)
    if (leadingQtyMatch && leadingQtyMatch[1] && leadingQtyMatch[2]) {
      const qty = parseLeadingQuantityToken(leadingQtyMatch[1])
      const afterQty = leadingQtyMatch[2].trim()
      const { unit, remaining } = matchUnitPrefix(afterQty)
      if (qty !== null && remaining) {
        results.push({
          ingredientName: remaining,
          quantityText: String(qty),
          unit,
          notes
        })
        continue
      }
    }

    const approxSuffixMatch = /^(.+?)\s+(secukupnya|sejumput|sesuai selera)$/i.exec(main)
    if (approxSuffixMatch && approxSuffixMatch[1] && approxSuffixMatch[2]) {
      results.push({
        ingredientName: approxSuffixMatch[1].trim(),
        quantityText: '',
        unit: normalizeKnownUnit(approxSuffixMatch[2]),
        notes
      })
      continue
    }

    const trailingQtyUnitMatch =
      /^(.+?)\s+(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)\s*(\S+(?:\s+\S+)?)?$/.exec(main)
    if (trailingQtyUnitMatch && trailingQtyUnitMatch[1] && trailingQtyUnitMatch[2]) {
      const qty = parseLeadingQuantityToken(trailingQtyUnitMatch[2])
      const rawTrailingUnit = trailingQtyUnitMatch[3]?.trim() ?? ''
      const normalizedTrailingUnit = rawTrailingUnit ? normalizeKnownUnit(rawTrailingUnit) : ''
      if (qty !== null && (!rawTrailingUnit || isPresetRecipeUnit(normalizedTrailingUnit))) {
        results.push({
          ingredientName: trailingQtyUnitMatch[1].trim(),
          quantityText: String(qty),
          unit: normalizedTrailingUnit,
          notes
        })
        continue
      }
    }

    results.push({
      ingredientName: main,
      quantityText: '',
      unit: '',
      notes
    })
  }

  return results
}

export function parseBulkStepsText(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*(?:langkah\s*\d+\s*[:.)-]|\d+[.)]|[-*•])\s*/i, '')
        .trim()
    )
    .filter((line) => line.length > 0)
}
