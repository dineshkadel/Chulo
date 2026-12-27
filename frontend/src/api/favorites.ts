import { request } from './client'
import type { Restaurant } from '../types/restaurant'

let favIdsPromise: Promise<Set<number>> | null = null

export function getFavoriteIds(): Promise<Set<number>> {
  const token = localStorage.getItem('access_token') || localStorage.getItem('token')
  if (!token) return Promise.resolve(new Set())
  if (!favIdsPromise) {
    favIdsPromise = getFavorites()
      .then((res) => new Set(res.favorite_ids ?? []))
      .catch(() => new Set<number>())
  }
  return favIdsPromise
}

export async function getFavorites(): Promise<{ favorite_ids: number[]; restaurants: Restaurant[] }> {
  return request<{ favorite_ids: number[]; restaurants: Restaurant[] }>('/favorites')
}

export async function toggleFavorite(restaurantId: number): Promise<{ is_favorite: boolean }> {
  const res = await request<{ is_favorite: boolean }>(`/favorites/${restaurantId}`, {
    method: 'POST',
  })
  favIdsPromise = null
  return res
}

