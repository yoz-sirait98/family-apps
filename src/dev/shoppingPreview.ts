import { createApp, h } from 'vue'
import { RouterView, createRouter, createWebHashHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import '@/style.css'
import ToastHost from '@/components/common/ToastHost.vue'
import AppBottomNav from '@/components/layout/AppBottomNav.vue'
import AppTopbar from '@/components/layout/AppTopbar.vue'
import HomeView from '@/views/HomeView.vue'
import PantryPage from '@/modules/pantry/pages/PantryPage.vue'
import RecipeDetailPage from '@/modules/recipes/pages/RecipeDetailPage.vue'
import ShoppingListsPage from '@/modules/shopping/pages/ShoppingListsPage.vue'
import ShoppingListDetailPage from '@/modules/shopping/pages/ShoppingListDetailPage.vue'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { pantryRepository } from '@/modules/pantry/repositories/pantryRepository'
import { usePantryStore } from '@/modules/pantry/stores/pantry'
import type { PantryItem, SavePantryItemInput } from '@/modules/pantry/types/pantry'
import { recipeRepository } from '@/modules/recipes/repositories/recipeRepository'
import { recipeCategoryRepository } from '@/modules/recipes/repositories/recipeCategoryRepository'
import { useRecipesStore } from '@/modules/recipes/stores/recipes'
import { shoppingRepository } from '@/modules/shopping/repositories/shoppingRepository'
import { useShoppingStore } from '@/modules/shopping/stores/shopping'
import type {
  RestockShoppingItemInput,
  SaveShoppingItemInput,
  SaveShoppingListInput,
  ShoppingItem,
  ShoppingList,
  ShoppingListStatus
} from '@/modules/shopping/types/shopping'
import { addDays, getTodayIso } from '@/utils/date'

const FAMILY_ID = '11111111-1111-1111-1111-111111111111'
const MEMBER_DAD = '22222222-2222-2222-2222-222222222222'
const MEMBER_MOM = '33333333-3333-3333-3333-333333333333'
const RECIPE_ID = '44444444-4444-4444-4444-444444444444'
const today = getTodayIso()

let seq = 200
let listsMem: ShoppingList[] = [
  {
    id: 'list-pasar',
    familyId: FAMILY_ID,
    title: 'Pasar Mingguan',
    storeName: 'Pasar Modern',
    plannedFor: today,
    status: 'active',
    completedAt: null,
    notes: 'Bawa tas belanja kain besar.',
    createdAt: '2026-12-01T07:00:00Z',
    updatedAt: '2026-12-01T07:00:00Z'
  },
  {
    id: 'list-apotek',
    familyId: FAMILY_ID,
    title: 'Kebutuhan Apotek',
    storeName: 'Apotek Sehat',
    plannedFor: addDays(today, 2),
    status: 'completed',
    completedAt: '2026-12-01T15:00:00Z',
    notes: null,
    createdAt: '2026-11-30T07:00:00Z',
    updatedAt: '2026-12-01T15:00:00Z'
  }
]

let itemsMem: ShoppingItem[] = [
  {
    id: 'item-1',
    familyId: FAMILY_ID,
    listId: 'list-pasar',
    name: 'Dada ayam fillet',
    category: 'protein',
    quantity: 1,
    unit: 'kg',
    estimatedPrice: 48000,
    assignedMemberId: MEMBER_MOM,
    sourceRecipeId: RECIPE_ID,
    isChecked: false,
    checkedAt: null,
    restockedAt: null,
    notes: 'Minta potong dadu',
    sortOrder: 0,
    createdAt: '2026-12-01T07:05:00Z',
    updatedAt: '2026-12-01T07:05:00Z'
  },
  {
    id: 'item-2',
    familyId: FAMILY_ID,
    listId: 'list-pasar',
    name: 'Bayam hijau',
    category: 'sayur',
    quantity: 2,
    unit: 'ikat',
    estimatedPrice: 8000,
    assignedMemberId: MEMBER_DAD,
    sourceRecipeId: null,
    isChecked: true,
    checkedAt: '2026-12-02T07:10:00Z',
    restockedAt: null,
    notes: null,
    sortOrder: 1,
    createdAt: '2026-12-01T07:06:00Z',
    updatedAt: '2026-12-02T07:10:00Z'
  },
  {
    id: 'item-3',
    familyId: FAMILY_ID,
    listId: 'list-apotek',
    name: 'Vitamin C keluarga',
    category: 'kesehatan',
    quantity: 1,
    unit: 'botol',
    estimatedPrice: 45000,
    assignedMemberId: null,
    sourceRecipeId: null,
    isChecked: true,
    checkedAt: '2026-12-01T14:50:00Z',
    restockedAt: null,
    notes: null,
    sortOrder: 0,
    createdAt: '2026-11-30T07:05:00Z',
    updatedAt: '2026-12-01T14:50:00Z'
  }
]

let pantryMem: PantryItem[] = [
  {
    id: 'pan-1',
    familyId: FAMILY_ID,
    name: 'Bawang merah',
    category: 'bumbu',
    storageLocation: 'pantry',
    quantity: 250,
    unit: 'gram',
    purchasedAt: today,
    expiresAt: addDays(today, 14),
    expirySource: 'manual',
    condition: 'fresh',
    status: 'available',
    storageTip: null,
    notes: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z'
  }
]

shoppingRepository.listListsByFamily = async () => [...listsMem]
shoppingRepository.getListById = async (_fam, id) => listsMem.find((l) => l.id === id) ?? null
shoppingRepository.listItemsByFamily = async () => [...itemsMem]
shoppingRepository.listItemsByList = async (_fam, listId) =>
  itemsMem.filter((i) => i.listId === listId)
shoppingRepository.createList = async (_fam, input: SaveShoppingListInput) => {
  const created: ShoppingList = {
    id: `list-${++seq}`,
    familyId: FAMILY_ID,
    title: input.title.trim(),
    storeName: input.storeName?.trim() || null,
    plannedFor: input.plannedFor || null,
    status: 'active',
    completedAt: null,
    notes: input.notes?.trim() || null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
  listsMem = [created, ...listsMem]
  return created
}
shoppingRepository.createListWithItems = async (_fam, input, items) => {
  const created = await shoppingRepository.createList(FAMILY_ID, input)
  await shoppingRepository.addItems(FAMILY_ID, created.id, items, 0)
  return created.id
}
shoppingRepository.updateList = async (
  _fam,
  listId,
  patch: Partial<SaveShoppingListInput> & { status?: ShoppingListStatus; completedAt?: string | null }
) => {
  const found = listsMem.find((l) => l.id === listId)
  if (!found) throw new Error('Daftar tidak ditemukan.')
  const updated: ShoppingList = {
    ...found,
    title: patch.title !== undefined ? patch.title.trim() : found.title,
    storeName: patch.storeName !== undefined ? (patch.storeName?.trim() || null) : found.storeName,
    plannedFor: patch.plannedFor !== undefined ? (patch.plannedFor || null) : found.plannedFor,
    notes: patch.notes !== undefined ? (patch.notes?.trim() || null) : found.notes,
    status: patch.status ?? found.status,
    completedAt: patch.completedAt !== undefined ? patch.completedAt : found.completedAt
  }
  listsMem = listsMem.map((l) => (l.id === listId ? updated : l))
  return updated
}
shoppingRepository.deleteList = async (_fam, listId) => {
  listsMem = listsMem.filter((l) => l.id !== listId)
  itemsMem = itemsMem.filter((i) => i.listId !== listId)
}
shoppingRepository.addItems = async (_fam, listId, inputs: SaveShoppingItemInput[], startSort = 0) => {
  const created: ShoppingItem[] = inputs.map((inp, idx) => ({
    id: `item-${++seq}`,
    familyId: FAMILY_ID,
    listId,
    name: inp.name.trim(),
    category: inp.category,
    quantity: inp.quantity ?? null,
    unit: inp.unit?.trim() || null,
    estimatedPrice: inp.estimatedPrice ?? null,
    assignedMemberId: inp.assignedMemberId || null,
    sourceRecipeId: inp.sourceRecipeId || null,
    isChecked: false,
    checkedAt: null,
    restockedAt: null,
    notes: inp.notes?.trim() || null,
    sortOrder: startSort + idx,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }))
  itemsMem = [...itemsMem, ...created]
  return created
}
shoppingRepository.updateItem = async (_fam, itemId, patch) => {
  const found = itemsMem.find((i) => i.id === itemId)
  if (!found) throw new Error('Barang tidak ditemukan.')
  const updated: ShoppingItem = {
    ...found,
    name: patch.name !== undefined ? patch.name.trim() : found.name,
    category: patch.category ?? found.category,
    quantity: patch.quantity !== undefined ? (patch.quantity ?? null) : found.quantity,
    unit: patch.unit !== undefined ? (patch.unit?.trim() || null) : found.unit,
    estimatedPrice:
      patch.estimatedPrice !== undefined ? (patch.estimatedPrice ?? null) : found.estimatedPrice,
    assignedMemberId:
      patch.assignedMemberId !== undefined
        ? (patch.assignedMemberId || null)
        : found.assignedMemberId,
    notes: patch.notes !== undefined ? (patch.notes?.trim() || null) : found.notes,
    isChecked: patch.isChecked ?? found.isChecked,
    checkedAt: patch.checkedAt !== undefined ? patch.checkedAt : found.checkedAt
  }
  itemsMem = itemsMem.map((i) => (i.id === itemId ? updated : i))
  return updated
}
shoppingRepository.deleteItem = async (_fam, itemId) => {
  itemsMem = itemsMem.filter((i) => i.id !== itemId)
}
shoppingRepository.deleteCheckedItems = async (_fam, listId) => {
  itemsMem = itemsMem.filter((i) => !(i.listId === listId && i.isChecked))
}
shoppingRepository.restockToPantry = async (listId, entries: RestockShoppingItemInput[]) => {
  let count = 0
  for (const entry of entries) {
    const target = itemsMem.find((i) => i.listId === listId && i.id === entry.shoppingItemId)
    if (!target || target.restockedAt) continue
    pantryMem = [
      {
        id: `pan-${++seq}`,
        familyId: FAMILY_ID,
        name: target.name,
        category: entry.category ?? 'lainnya',
        storageLocation: entry.storageLocation,
        quantity: target.quantity,
        unit: target.unit,
        purchasedAt: today,
        expiresAt: entry.expiresAt ?? null,
        expirySource: 'manual',
        condition: 'fresh',
        status: 'available',
        storageTip: null,
        notes: target.notes,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      ...pantryMem
    ]
    target.isChecked = true
    target.checkedAt = target.checkedAt ?? new Date().toISOString()
    target.restockedAt = new Date().toISOString()
    count += 1
  }
  return count
}

pantryRepository.listByFamily = async () => [...pantryMem]
pantryRepository.createMany = async (_fam, inputs: SavePantryItemInput[]) => {
  const created: PantryItem[] = inputs.map((inp) => ({
    id: `pan-${++seq}`,
    familyId: FAMILY_ID,
    name: inp.name,
    category: inp.category,
    storageLocation: inp.storageLocation,
    quantity: inp.quantity ?? null,
    unit: inp.unit ?? null,
    purchasedAt: inp.purchasedAt ?? today,
    expiresAt: inp.expiresAt ?? null,
    expirySource: inp.expirySource ?? 'manual',
    condition: inp.condition ?? 'fresh',
    status: 'available',
    storageTip: inp.storageTip ?? null,
    notes: inp.notes ?? null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }))
  pantryMem = [...created, ...pantryMem]
  return created
}

recipeCategoryRepository.listCategories = async () => []
recipeRepository.listRecipes = async () => []
recipeRepository.getRecipeById = async () => ({
  id: RECIPE_ID,
  familyId: FAMILY_ID,
  categoryId: null,
  title: 'Tumis Ayam Bawang',
  description: 'Lauk harian cepat untuk makan malam keluarga.',
  servings: 4,
  preparationMinutes: 10,
  cookingMinutes: 15,
  difficulty: 'easy',
  coverImagePath: null,
  sourceName: 'Dapur Rumah',
  notes: null,
  isFavorite: false,
  isArchived: false,
  ingredients: [
    {
      id: 'ri-1',
      familyId: FAMILY_ID,
      recipeId: RECIPE_ID,
      ingredientName: 'Bawang merah',
      quantity: 6,
      unit: 'siung',
      notes: null,
      sortOrder: 0,
      createdAt: '2026-12-01T00:00:00Z'
    },
    {
      id: 'ri-2',
      familyId: FAMILY_ID,
      recipeId: RECIPE_ID,
      ingredientName: 'Paprika hijau',
      quantity: 2,
      unit: 'buah',
      notes: 'iris memanjang',
      sortOrder: 1,
      createdAt: '2026-12-01T00:00:00Z'
    }
  ],
  steps: [
    {
      id: 'rs-1',
      familyId: FAMILY_ID,
      recipeId: RECIPE_ID,
      instruction: 'Tumis bumbu hingga harum lalu masukkan ayam dan paprika.',
      imagePath: null,
      sortOrder: 0,
      createdAt: '2026-12-01T00:00:00Z'
    }
  ],
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z'
})

const pinia = createPinia()
setActivePinia(pinia)

const household = useHouseholdStore()
household.family = {
  id: FAMILY_ID,
  ownerUserId: 'user-1',
  name: 'Keluarga Harmoni',
  timezone: 'Asia/Jakarta',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z'
}
household.members = [
  {
    id: MEMBER_DAD,
    familyId: FAMILY_ID,
    displayName: 'Ayah',
    relationship: 'ayah',
    birthDate: '1992-03-14',
    avatarPath: null,
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  },
  {
    id: MEMBER_MOM,
    familyId: FAMILY_ID,
    displayName: 'Ibu',
    relationship: 'ibu',
    birthDate: '1994-07-22',
    avatarPath: null,
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }
]
household.loaded = true

void usePantryStore().loadAvailable()
void useShoppingStore().loadOverview()
void useRecipesStore().loadOverview()

const router = createRouter({
  history: createWebHashHistory('/'),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/shopping', name: 'shopping', component: ShoppingListsPage },
    { path: '/shopping/:id', name: 'shopping-detail', component: ShoppingListDetailPage },
    { path: '/recipes', name: 'recipes', redirect: `/recipes/${RECIPE_ID}` },
    { path: '/recipes/pantry', name: 'recipes-pantry', component: PantryPage },
    { path: '/recipes/ai', name: 'recipes-ai', component: PantryPage },
    { path: '/recipes/:id', name: 'recipe-detail', component: RecipeDetailPage },
    { path: '/recipes/:id/edit', name: 'recipe-edit', component: RecipeDetailPage },
    { path: '/workout', name: 'workout', component: HomeView },
    { path: '/cycle', name: 'cycle', component: HomeView },
    { path: '/health', name: 'health', component: HomeView },
    { path: '/settings', name: 'settings', component: HomeView }
  ]
})

const App = {
  setup() {
    return () =>
      h('div', { class: 'app-shell' }, [
        h(AppTopbar),
        h('main', { id: 'main-content', class: 'app-container', tabindex: -1 }, [h(RouterView)]),
        h(AppBottomNav),
        h(ToastHost)
      ])
  }
}

const app = createApp(App)
app.use(pinia).use(router).mount('#app')
