import { request } from './client'
import type { Restaurant } from '../types/restaurant'

export async function getFavorites(): Promise<{ favorite_ids: number[]; restaurants: Restaurant[] }> {
  return request<{ favorite_ids: number[]; restaurants: Restaurant[] }>('/favorites')
}

export async function toggleFavorite(restaurantId: number): Promise<{ is_favorite: boolean }> {
  return request<{ is_favorite: boolean }>(`/favorites/${restaurantId}`, {
    method: 'POST',
  })
}

