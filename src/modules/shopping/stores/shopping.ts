import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { usePantryStore } from '@/modules/pantry/stores/pantry'
import { shoppingRepository } from '@/modules/shopping/repositories/shoppingRepository'
import {
  sortShoppingItems,
  sortShoppingLists,
  summarizeShoppingList
} from '@/modules/shopping/services/shoppingService'
import type {
  RestockShoppingItemInput,
  SaveShoppingItemInput,
  SaveShoppingListInput,
  ShoppingItem,
  ShoppingList,
  ShoppingListStatus,
  ShoppingListSummary
} from '@/modules/shopping/types/shopping'

export const useShoppingStore = defineStore('shopping', () => {
  const lists = ref<ShoppingList[]>([])
  const itemsByListId = ref<Record<string, ShoppingItem[]>>({})
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)

  const sortedLists = computed(() => sortShoppingLists(lists.value))

  const activeLists = computed(() =>
    sortedLists.value.filter((list) => list.status === 'active')
  )

  const completedLists = computed(() =>
    sortedLists.value.filter((list) => list.status === 'completed')
  )

  const listSummaries = computed<ShoppingListSummary[]>(() =>
    sortedLists.value.map((list) =>
      summarizeShoppingList(list, itemsByListId.value[list.id] ?? [])
    )
  )

  const activeListSummaries = computed(() =>
    listSummaries.value.filter((entry) => entry.list.status === 'active')
  )

  const completedListSummaries = computed(() =>
    listSummaries.value.filter((entry) => entry.list.status === 'completed')
  )

  const totalUncheckedActiveCount = computed(() =>
    activeListSummaries.value.reduce((acc, entry) => acc + entry.uncheckedItems, 0)
  )

  const totalActiveEstimatedRp = computed(() =>
    activeListSummaries.value.reduce((acc, entry) => acc + entry.estimatedTotalRp, 0)
  )

  const hasAnyActivePricedItem = computed(() =>
    activeListSummaries.value.some((entry) => entry.pricedItemsCount > 0)
  )

  function requireFamilyId(): string {
    const household = useHouseholdStore()
    const id = household.family?.id
    if (!id) {
      throw new Error('Data keluarga belum siap. Muat ulang halaman terlebih dahulu.')
    }
    return id
  }

  function itemsForList(listId: string): ShoppingItem[] {
    return sortShoppingItems(itemsByListId.value[listId] ?? [])
  }

  async function loadOverview(): Promise<void> {
    const familyId = requireFamilyId()
    loading.value = true
    error.value = null
    try {
      const [fetchedLists, fetchedItems] = await Promise.all([
        shoppingRepository.listListsByFamily(familyId),
        shoppingRepository.listItemsByFamily(familyId)
      ])
      lists.value = fetchedLists

      const grouped: Record<string, ShoppingItem[]> = {}
      for (const list of fetchedLists) {
        grouped[list.id] = []
      }
      for (const item of fetchedItems) {
        const bucket = grouped[item.listId]
        if (bucket) {
          bucket.push(item)
        } else {
          grouped[item.listId] = [item]
        }
      }
      itemsByListId.value = grouped
      loaded.value = true
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Gagal memuat daftar belanja.'
    } finally {
      loading.value = false
    }
  }

  async function ensureLoaded(): Promise<void> {
    const household = useHouseholdStore()
    if (!household.family?.id || loaded.value || loading.value) return
    await loadOverview()
  }

  async function loadListDetail(listId: string): Promise<ShoppingList | null> {
    const familyId = requireFamilyId()
    const [list, listItems] = await Promise.all([
      shoppingRepository.getListById(familyId, listId),
      shoppingRepository.listItemsByList(familyId, listId)
    ])

    if (!list) {
      lists.value = lists.value.filter((entry) => entry.id !== listId)
      const next = { ...itemsByListId.value }
      delete next[listId]
      itemsByListId.value = next
      return null
    }

    const exists = lists.value.some((entry) => entry.id === list.id)
    lists.value = exists
      ? lists.value.map((entry) => (entry.id === list.id ? list : entry))
      : [list, ...lists.value]
    itemsByListId.value = {
      ...itemsByListId.value,
      [list.id]: listItems
    }

    return list
  }

  async function createList(input: SaveShoppingListInput): Promise<ShoppingList> {
    const familyId = requireFamilyId()
    const created = await shoppingRepository.createList(familyId, input)
    lists.value = [created, ...lists.value]
    itemsByListId.value = {
      ...itemsByListId.value,
      [created.id]: []
    }
    return created
  }

  async function createListWithItems(
    input: SaveShoppingListInput,
    items: SaveShoppingItemInput[]
  ): Promise<ShoppingList> {
    const familyId = requireFamilyId()
    const createdId = await shoppingRepository.createListWithItems(familyId, input, items)
    const detail = await loadListDetail(createdId)
    if (!detail) {
      throw new Error('Daftar belanja berhasil dibuat, tetapi gagal dimuat kembali.')
    }
    return detail
  }

  async function updateList(
    listId: string,
    patch: Partial<SaveShoppingListInput>
  ): Promise<ShoppingList> {
    const familyId = requireFamilyId()
    const updated = await shoppingRepository.updateList(familyId, listId, patch)
    lists.value = lists.value.map((entry) => (entry.id === listId ? updated : entry))
    return updated
  }

  async function setListStatus(
    listId: string,
    status: Exclude<ShoppingListStatus, 'archived'>
  ): Promise<ShoppingList> {
    const familyId = requireFamilyId()
    const completedAt = status === 'completed' ? new Date().toISOString() : null
    const updated = await shoppingRepository.updateList(familyId, listId, {
      status,
      completedAt
    })
    lists.value = lists.value.map((entry) => (entry.id === listId ? updated : entry))
    return updated
  }

  async function deleteList(listId: string): Promise<void> {
    const familyId = requireFamilyId()
    await shoppingRepository.deleteList(familyId, listId)
    lists.value = lists.value.filter((entry) => entry.id !== listId)
    const next = { ...itemsByListId.value }
    delete next[listId]
    itemsByListId.value = next
  }

  async function addItemsToList(
    listId: string,
    inputs: SaveShoppingItemInput[]
  ): Promise<ShoppingItem[]> {
    const familyId = requireFamilyId()
    const existing = itemsByListId.value[listId] ?? []
    const nextSortOrder =
      existing.reduce((maxOrder, item) => Math.max(maxOrder, item.sortOrder), -1) + 1
    const created = await shoppingRepository.addItems(familyId, listId, inputs, nextSortOrder)
    itemsByListId.value = {
      ...itemsByListId.value,
      [listId]: [...existing, ...created]
    }
    return created
  }

  async function quickAddOrCreateList(
    itemInput: SaveShoppingItemInput,
    fallbackListTitle = 'Belanja Kebutuhan Rumah'
  ): Promise<{ list: ShoppingList; createdNewList: boolean }> {
    if (!loaded.value && !loading.value) {
      await loadOverview()
    }
    const targetActive = activeLists.value[0]
    if (targetActive) {
      await addItemsToList(targetActive.id, [itemInput])
      return { list: targetActive, createdNewList: false }
    }

    const createdList = await createListWithItems({ title: fallbackListTitle }, [itemInput])
    return { list: createdList, createdNewList: true }
  }

  async function toggleItemChecked(
    listId: string,
    itemId: string,
    nextChecked: boolean
  ): Promise<ShoppingItem> {
    const familyId = requireFamilyId()
    const checkedAt = nextChecked ? new Date().toISOString() : null
    const updated = await shoppingRepository.updateItem(familyId, itemId, {
      isChecked: nextChecked,
      checkedAt
    })
    const current = itemsByListId.value[listId] ?? []
    itemsByListId.value = {
      ...itemsByListId.value,
      [listId]: current.map((item) => (item.id === itemId ? updated : item))
    }
    return updated
  }

  async function updateItem(
    listId: string,
    itemId: string,
    patch: Partial<SaveShoppingItemInput>
  ): Promise<ShoppingItem> {
    const familyId = requireFamilyId()
    const updated = await shoppingRepository.updateItem(familyId, itemId, patch)
    const current = itemsByListId.value[listId] ?? []
    itemsByListId.value = {
      ...itemsByListId.value,
      [listId]: current.map((item) => (item.id === itemId ? updated : item))
    }
    return updated
  }

  async function deleteItem(listId: string, itemId: string): Promise<void> {
    const familyId = requireFamilyId()
    await shoppingRepository.deleteItem(familyId, itemId)
    const current = itemsByListId.value[listId] ?? []
    itemsByListId.value = {
      ...itemsByListId.value,
      [listId]: current.filter((item) => item.id !== itemId)
    }
  }

  async function clearCheckedItems(listId: string): Promise<void> {
    const familyId = requireFamilyId()
    await shoppingRepository.deleteCheckedItems(familyId, listId)
    const current = itemsByListId.value[listId] ?? []
    itemsByListId.value = {
      ...itemsByListId.value,
      [listId]: current.filter((item) => !item.isChecked)
    }
  }

  async function restockItemsToPantry(
    listId: string,
    entries: RestockShoppingItemInput[]
  ): Promise<number> {
    const count = await shoppingRepository.restockToPantry(listId, entries)
    await loadListDetail(listId)

    const pantryStore = usePantryStore()
    if (pantryStore.loaded) {
      await pantryStore.loadAvailable()
    }
    return count
  }

  function reset(): void {
    lists.value = []
    itemsByListId.value = {}
    loading.value = false
    loaded.value = false
    error.value = null
  }

  return {
    lists,
    itemsByListId,
    sortedLists,
    activeLists,
    completedLists,
    listSummaries,
    activeListSummaries,
    completedListSummaries,
    totalUncheckedActiveCount,
    totalActiveEstimatedRp,
    hasAnyActivePricedItem,
    loading,
    loaded,
    error,
    itemsForList,
    loadOverview,
    ensureLoaded,
    loadListDetail,
    createList,
    createListWithItems,
    updateList,
    setListStatus,
    deleteList,
    addItemsToList,
    quickAddOrCreateList,
    toggleItemChecked,
    updateItem,
    deleteItem,
    clearCheckedItems,
    restockItemsToPantry,
    reset
  }
})
