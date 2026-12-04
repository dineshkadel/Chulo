

import type { MenuItem } from '../types/restaurant'

type ApiEnvelope<T> = {
  data?: T
  error?: { message?: string; detail?: string }
}


function getToken(): string {
  return localStorage.getItem('restaurant_access_token') ?? ''
}

export async function refreshRestaurantToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem('restaurant_refresh_token')
  if (!refreshToken) return null
  try {
    const res = await fetch('/api/v1/restaurants/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
    if (!res.ok) return null
    const body = (await res.json()) as {
      access_token?: string
      refresh_token?: string
      data?: { access_token?: string; refresh_token?: string }
    }
    const newAccess = body.data?.access_token ?? body.access_token
    const newRefresh = body.data?.refresh_token ?? body.refresh_token
    if (!newAccess) return null
    localStorage.setItem('restaurant_access_token', newAccess)
    if (newRefresh) localStorage.setItem('restaurant_refresh_token', newRefresh)
    return newAccess
  } catch {
    return null
  }
}

export function getMyRestaurantId(): number | null {
  try {
    const raw = localStorage.getItem('restaurant_portal')
    if (!raw) return null
    const parsed = JSON.parse(raw) as { id?: number }
    return parsed.id ?? null
  } catch {
    return null
  }
}

function authHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${getToken()}`,
  }
}

function multipartAuthHeaders(): HeadersInit {
  return { Authorization: `Bearer ${getToken()}` }
}

function menuItemFormData(payload: Partial<MenuItemPayload>, image?: File | null): FormData {
  const form = new FormData()
  if (payload.food_category_id !== undefined) form.append('food_category_id', String(payload.food_category_id))
  if (payload.name !== undefined) form.append('name', payload.name)
  if (payload.description !== undefined) form.append('description', payload.description)
  if (payload.price !== undefined) form.append('price', String(payload.price))
  if (payload.dietary_tags !== undefined) form.append('dietary_tags', payload.dietary_tags)
  if (payload.is_available !== undefined) form.append('is_available', String(payload.is_available))
  if (image) form.append('image', image)
  return form
}

async function handleResponse<T>(res: Response): Promise<T> {
  const payload: ApiEnvelope<T> = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(payload.error?.detail || payload.error?.message || `Request failed: ${res.status}`)
  }
  if (payload.data === undefined) {
    throw new Error('The server returned an unexpected response.')
  }
  return payload.data
}


export interface RestaurantProfile {
  id: number
  email: string
  name: string
  description?: string
  cuisine_types?: string
  price_tier: number
  lat: number
  lng: number
  address?: string
  phone?: string
  operating_hours?: string
  hero_image_url?: string
  dietary_tags?: string
  avg_rating: number
  review_count: number
  is_active: boolean
  created_at: string
}

export interface RestaurantProfileUpdatePayload {
  name: string
  description?: string
  cuisine_types?: string
  price_tier: number
  lat: number
  lng: number
  address?: string
  phone?: string
  operating_hours?: string
  hero_image_url?: string
  dietary_tags?: string
}

export async function getRestaurantMe(): Promise<RestaurantProfile> {
  let res = await fetch('/api/v1/restaurants/me', {
    headers: authHeaders(),
  })
  if (res.status === 401) {
    const newToken = await refreshRestaurantToken()
    if (newToken) {
      res = await fetch('/api/v1/restaurants/me', {
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${newToken}` },
      })
    }
  }
  return handleResponse<RestaurantProfile>(res)
}

export async function updateRestaurantMe(
  payload: RestaurantProfileUpdatePayload,
): Promise<RestaurantProfile> {
  const res = await fetch('/api/v1/restaurants/me', {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  })
  return handleResponse<RestaurantProfile>(res)
}

export async function uploadRestaurantProfileImage(image: File): Promise<RestaurantProfile> {
  const form = new FormData()
  form.append('image', image)
  const res = await fetch('/api/v1/restaurants/me/image', {
    method: 'POST',
    headers: multipartAuthHeaders(),
    body: form,
  })
  return handleResponse<RestaurantProfile>(res)
}


export interface MenuItemPayload {
  food_category_id: number
  name: string
  description?: string
  price: number
  dietary_tags?: string
  is_available?: boolean
}

/** Public endpoint – no auth needed, but we pass it anyway (harmless). */
export async function getMyMenuItems(): Promise<MenuItem[]> {
  let id = getMyRestaurantId()
  if (!id && getToken()) {
    const me = await getRestaurantMe()
    id = me.id
    try {
      localStorage.setItem('restaurant_portal', JSON.stringify(me))
    } catch {
      /* ignore storage errors */
    }
  }
  if (!id) throw new Error('Restaurant ID not found in session')
  const res = await fetch(`/api/v1/restaurants/${id}/menu-items`)
  return handleResponse<MenuItem[]>(res)
}

export async function createMenuItem(payload: MenuItemPayload, image?: File | null): Promise<MenuItem> {
  const res = await fetch('/api/v1/restaurants/menu-items', {
    method: 'POST',
    headers: multipartAuthHeaders(),
    body: menuItemFormData(payload, image),
  })
  return handleResponse<MenuItem>(res)
}

export async function updateMenuItem(
  id: number,
  payload: Partial<MenuItemPayload>,
  image?: File | null,
): Promise<MenuItem> {
  const res = await fetch(`/api/v1/restaurants/menu-items/${id}`, {
    method: 'PUT',
    headers: multipartAuthHeaders(),
    body: menuItemFormData(payload, image),
  })
  return handleResponse<MenuItem>(res)
}

export async function deleteMenuItem(id: number): Promise<void> {
  const res = await fetch(`/api/v1/restaurants/menu-items/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  if (!res.ok && res.status !== 204) {
    throw new Error(`Delete failed: ${res.status}`)
  }
}

export async function toggleMenuItemAvailability(
  id: number,
  isAvailable: boolean,
): Promise<MenuItem> {
  return updateMenuItem(id, { is_available: isAvailable })
}


export interface FoodCategory {
  id: number
  name: string
  image?: string
}

export async function getMyFoodCategories(): Promise<FoodCategory[]> {
  // Categories are global (GET /api/v1/food-categories) – no auth required
  const res = await fetch('/api/v1/food-categories')
  if (res.status === 404) return []
  return handleResponse<FoodCategory[]>(res)
}

export async function createFoodCategory(name: string, image?: string): Promise<FoodCategory> {
  const res = await fetch('/api/v1/restaurants/food-categories', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ name, image: image || undefined }),
  })
  return handleResponse<FoodCategory>(res)
}
