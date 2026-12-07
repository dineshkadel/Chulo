import { request } from './client'

export type InteractionType = 'click' | 'order' | 'rating' | 'dismiss'

export async function trackInteraction(
  restaurantId: number,
  type: InteractionType,
  value = 1
): Promise<void> {
  try {
    await request('/interactions', {
      method: 'POST',
      body: JSON.stringify({
        restaurant_id: restaurantId,
        type,
        value,
      }),
    })
  } catch {
    // Non-blocking telemetry
  }
}

