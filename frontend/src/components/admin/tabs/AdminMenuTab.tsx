import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Edit3, Plus, Search, Trash2, UtensilsCrossed, X } from 'lucide-react'
import {
  createAdminFoodCategory,
  createAdminMenuItem,
  deleteAdminFoodCategory,
  deleteAdminMenuItem,
  getAdminFoodCategories,
  getAdminMenuCatalog,
  getAdminRestaurants,
  updateAdminFoodCategory,
  updateAdminMenuItem,
  type AdminMenuCatalogItem,
  type AdminMenuItemPayload,
  type FoodCategoryItem,
} from '../../../api/adminApi'

const emptyItem: AdminMenuItemPayload = {
  restaurant_id: 0,
  food_category_id: 0,
  name: '',
  description: '',
  price: 0,
  image_url: '',
  is_available: true,
}

export function AdminMenuTab() {
  const [categories, setCategories] = useState<FoodCategoryItem[]>([])
  const [items, setItems] = useState<AdminMenuCatalogItem[]>([])
  const [restaurants, setRestaurants] = useState<{ id: number; name: string }[]>([])
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<number | 0>(0)
  const [error, setError] = useState<string | null>(null)

  // Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<FoodCategoryItem | null>(null)
  const [categoryName, setCategoryName] = useState('')
  const [categoryImage, setCategoryImage] = useState('')
  const [savingCat, setSavingCat] = useState(false)

  // Menu Item Modal
  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<AdminMenuCatalogItem | null>(null)
  const [itemForm, setItemForm] = useState<AdminMenuItemPayload>(emptyItem)
  const [savingItem, setSavingItem] = useState(false)

  const load = useCallback(async () => {
    try {
      setError(null)
      const [categoryData, itemData, restaurantData] = await Promise.all([
        getAdminFoodCategories(),
        getAdminMenuCatalog(),
        getAdminRestaurants({ limit: 100 }),
      ])
      setCategories(categoryData)
      setItems(itemData)
      setRestaurants(restaurantData.restaurants.map((r) => ({ id: r.id, name: r.name })))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load menu management data')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openAddCategory = () => {
    setEditingCategory(null)
    setCategoryName('')
    setCategoryImage('')
    setCatModalOpen(true)
  }

  const openEditCategory = (category: FoodCategoryItem) => {
    setEditingCategory(category)
    setCategoryName(category.name)
    setCategoryImage(category.image || '')
    setCatModalOpen(true)
  }

  const saveCategory = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSavingCat(true)
      if (editingCategory) {
        await updateAdminFoodCategory(editingCategory.id, categoryName, categoryImage)
      } else {
        await createAdminFoodCategory(categoryName, categoryImage)
      }
      setCatModalOpen(false)
      setEditingCategory(null)
      setCategoryName('')
      setCategoryImage('')
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save category')
    } finally {
      setSavingCat(false)
    }
  }

  const removeCategory = async (id: number) => {
    if (!window.confirm('Delete this category? Categories with menu items cannot be deleted.')) return
    try {
      await deleteAdminFoodCategory(id)
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete category')
    }
  }

  const openAddItem = () => {
    setEditingItem(null)
    setItemForm(emptyItem)
    setItemModalOpen(true)
  }

  const openEditItem = (item: AdminMenuCatalogItem) => {
    setEditingItem(item)
    setItemForm({
      restaurant_id: item.restaurant_id,
      food_category_id: item.food_category_id,
      name: item.name,
      description: item.description || '',
      price: item.price,
      image_url: item.image_url || '',
      is_available: item.is_available,
    })
    setItemModalOpen(true)
  }

  const saveItem = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSavingItem(true)
      if (editingItem) {
        await updateAdminMenuItem(editingItem.id, itemForm)
      } else {
        await createAdminMenuItem(itemForm)
      }
      setItemModalOpen(false)
      setEditingItem(null)
      setItemForm(emptyItem)
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save menu item')
    } finally {
      setSavingItem(false)
    }
  }

  const removeItem = async (id: number) => {
    if (!window.confirm('Delete this menu item?')) return
    try {
      await deleteAdminMenuItem(id)
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete menu item')
    }
  }

  const filteredItems = items.filter((i) => {
    const matchCat = categoryFilter === 0 || i.food_category_id === categoryFilter
    const matchSearch = `${i.name} ${i.restaurant_name} ${i.category_name}`
      .toLowerCase()
      .includes(search.toLowerCase())
    return matchCat && matchSearch
  })

  return (
    <div className="space-y-8">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      )}

      {/* Categories Section */}
      <section className="rounded-2xl border border-[#eadfd2] bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <h2 className="m-0 text-lg font-bold text-[var(--ink)]">Global Food Categories</h2>
            <p className="m-0 text-xs text-stone-500">
              Manage categories shared across all partner restaurants.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddCategory}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--red)] px-4 py-2 text-xs font-bold text-white hover:bg-[#b83b20] cursor-pointer self-start sm:self-auto"
          >
            <Plus size={15} /> Add Category
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {categories.map((category) => (
            <article
              key={category.id}
              className="overflow-hidden rounded-xl border border-stone-200 bg-[#fffaf4] hover:border-[var(--red)]/40 transition-colors"
            >
              <div className="h-24 bg-stone-100">
                {category.image ? (
                  <img src={category.image} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full place-items-center text-[var(--red)]">
                    <UtensilsCrossed size={24} />
                  </div>
                )}
              </div>
              <div className="p-4 flex items-start justify-between gap-2">
                <div>
                  <p className="m-0 font-bold text-sm text-[var(--ink)]">{category.name}</p>
                  <p className="m-0 text-xs text-stone-500">{category.item_count} menu items</p>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => openEditCategory(category)}
                    title="Edit category"
                    className="rounded-lg p-1.5 text-stone-500 hover:bg-white cursor-pointer"
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeCategory(category.id)}
                    title="Delete category"
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Menu Items Section */}
      <section className="rounded-2xl border border-[#eadfd2] bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <h2 className="m-0 text-lg font-bold text-[var(--ink)]">Menu Items</h2>
            <p className="m-0 text-xs text-stone-500">
              Create and manage dishes for each restaurant.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddItem}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--red)] px-4 py-2 text-xs font-bold text-white hover:bg-[#b83b20] cursor-pointer self-start sm:self-auto"
          >
            <Plus size={15} /> Add Menu Item
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items, restaurant, category..."
              className="h-10 w-full rounded-xl border border-stone-200 pl-9 pr-3 text-xs outline-none focus:border-[var(--red)]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(Number(e.target.value))}
            className="h-10 rounded-xl border border-stone-200 bg-white px-3 text-xs outline-none focus:border-[var(--red)]"
          >
            <option value={0}>All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-100 text-stone-400 uppercase text-[11px]">
              <tr>
                <th className="pb-3">Item</th>
                <th className="pb-3">Restaurant</th>
                <th className="pb-3">Category</th>
                <th className="pb-3">Price</th>
                <th className="pb-3">Availability</th>
                <th className="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 font-bold text-stone-900">{item.name}</td>
                  <td className="py-3 text-stone-600">{item.restaurant_name}</td>
                  <td className="py-3 text-stone-600">{item.category_name}</td>
                  <td className="py-3 font-semibold">Rs.{item.price}</td>
                  <td className="py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        item.is_available
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {item.is_available ? 'Available' : 'Sold out'}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEditItem(item)}
                        className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 cursor-pointer"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeItem(item.id)}
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Category Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-lg font-black text-[var(--ink)]">
                {editingCategory ? 'Edit Category' : 'Add Category'}
              </h3>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="rounded-full p-1 text-stone-400 hover:bg-stone-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveCategory} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-stone-700">Category Name</label>
                <input
                  required
                  minLength={2}
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="e.g. Momo, Thakali, Pizza"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)]"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-stone-700">Image URL (optional)</label>
                <input
                  value={categoryImage}
                  onChange={(e) => setCategoryImage(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="rounded-xl border border-stone-200 px-4 py-2 font-bold text-stone-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="rounded-xl bg-[var(--red)] px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-60"
                >
                  {savingCat ? 'Saving...' : editingCategory ? 'Save Category' : 'Add Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Menu Item Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-lg font-black text-[var(--ink)]">
                {editingItem ? 'Edit Menu Item' : 'Add Menu Item'}
              </h3>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="rounded-full p-1 text-stone-400 hover:bg-stone-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveItem} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Item Name</label>
                  <input
                    required
                    value={itemForm.name}
                    onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                    placeholder="Buff Jhol Momo"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Price (Rs.)</label>
                  <input
                    required
                    min={1}
                    type="number"
                    value={itemForm.price || ''}
                    onChange={(e) => setItemForm({ ...itemForm, price: Number(e.target.value) })}
                    placeholder="250"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Restaurant</label>
                  <select
                    required
                    value={itemForm.restaurant_id}
                    onChange={(e) => setItemForm({ ...itemForm, restaurant_id: Number(e.target.value) })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 bg-white outline-none focus:border-[var(--red)]"
                  >
                    <option value={0}>Select restaurant</option>
                    {restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Category</label>
                  <select
                    required
                    value={itemForm.food_category_id}
                    onChange={(e) => setItemForm({ ...itemForm, food_category_id: Number(e.target.value) })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 bg-white outline-none focus:border-[var(--red)]"
                  >
                    <option value={0}>Select category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-stone-700">Image URL (optional)</label>
                <input
                  value={itemForm.image_url || ''}
                  onChange={(e) => setItemForm({ ...itemForm, image_url: e.target.value })}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-stone-700">Description</label>
                <textarea
                  rows={2}
                  value={itemForm.description || ''}
                  onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                  placeholder="Short description..."
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 outline-none focus:border-[var(--red)]"
                />
              </div>

              <label className="flex items-center gap-2 font-semibold text-stone-700">
                <input
                  type="checkbox"
                  checked={itemForm.is_available}
                  onChange={(e) => setItemForm({ ...itemForm, is_available: e.target.checked })}
                />
                Available for ordering
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="rounded-xl border border-stone-200 px-4 py-2 font-bold text-stone-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="rounded-xl bg-[var(--red)] px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-60"
                >
                  {savingItem ? 'Saving...' : editingItem ? 'Save Item' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
