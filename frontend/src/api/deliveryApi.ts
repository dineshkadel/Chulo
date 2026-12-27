import type { ApiEnvelope } from '../types/api'
import { request } from './client'

export interface DeliveryPersonProfile {
  id: number
  user_id: number
  status: string
  vehicle_type: 'BIKE' | 'SCOOTER' | 'BICYCLE'
  license_plate?: string
  license_number?: string
  citizenship_number?: string
  profile_photo_url?: string
  license_image_url?: string
  is_verified: boolean
  verification_status: 'PENDING' | 'APPROVED' | 'REJECTED'
  rejection_reason?: string
  avg_rating: number
  total_deliveries: number
  is_active: boolean
  created_at: string
}

export interface AdminDeliveryPersonItem {
  id: number
  user_id: number
  display_name: string
  email: string
  phone: string
  status: string
  vehicle_type: string
  license_plate: string
  license_number: string
  citizenship_number: string
  profile_photo_url: string
  license_image_url: string
  is_verified: boolean
  is_active: boolean
  verification_status: 'PENDING' | 'APPROVED' | 'REJECTED'
  rejection_reason: string
  total_deliveries: number
  created_at: string
}

function getDeliveryToken(): string | null {
  return localStorage.getItem('delivery_access_token')
}

export async function refreshDeliveryToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem('delivery_refresh_token')
  if (!refreshToken) return null
  try {
    const res = await fetch('/api/v1/delivery-persons/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
    if (!res.ok) return null
    const json: ApiEnvelope<{ access_token?: string; refresh_token?: string }> = await res.json().catch(() => ({}))
    const newAccess = json.data?.access_token
    const newRefresh = json.data?.refresh_token
    if (!newAccess) return null
    localStorage.setItem('delivery_access_token', newAccess)
    if (newRefresh) localStorage.setItem('delivery_refresh_token', newRefresh)
    return newAccess
  } catch {
    return null
  }
}

export async function checkIsRider(): Promise<boolean> {
  try {
    const res = await request<{ is_rider: boolean }>('/delivery-persons/check')
    return Boolean(res.is_rider)
  } catch {
    return false
  }
}

export async function switchToDeliverySession(): Promise<boolean> {
  try {
    const res = await request<{ access_token: string; refresh_token?: string }>('/delivery-persons/auth/switch', {
      method: 'POST',
    })
    if (!res.access_token) return false
    localStorage.setItem('delivery_access_token', res.access_token)
    if (res.refresh_token) localStorage.setItem('delivery_refresh_token', res.refresh_token)
    return true
  } catch {
    return false
  }
}

export async function deliveryLogin(email: string, password: string): Promise<{ access_token: string; refresh_token?: string; delivery_person?: DeliveryPersonProfile }> {
  const res = await fetch('/api/v1/delivery-persons/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const json: ApiEnvelope<{ access_token: string; refresh_token?: string; delivery_person?: DeliveryPersonProfile }> = await res.json().catch(() => ({}))
  if (!res.ok || !json.data) {
    throw new Error(json.error?.detail || json.error?.message || 'Login failed')
  }
  localStorage.setItem('delivery_access_token', json.data.access_token)
  if (json.data.refresh_token) localStorage.setItem('delivery_refresh_token', json.data.refresh_token)
  return json.data
}

export async function deliveryRegister(payload: {
  display_name: string
  email: string
  password: string
  phone: string
  vehicle_type: 'BIKE' | 'SCOOTER' | 'BICYCLE'
  license_plate: string
}): Promise<{ access_token: string; delivery_person?: DeliveryPersonProfile }> {
  const res = await fetch('/api/v1/delivery-persons/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      full_name: payload.display_name,
    }),
  })
  const json: ApiEnvelope<{ access_token: string; refresh_token?: string; delivery_person?: DeliveryPersonProfile }> = await res.json().catch(() => ({}))
  if (!res.ok || !json.data) {
    throw new Error(json.error?.detail || json.error?.message || 'Registration failed')
  }
  localStorage.setItem('delivery_access_token', json.data.access_token)
  if (json.data.refresh_token) localStorage.setItem('delivery_refresh_token', json.data.refresh_token)
  return json.data
}

export async function getDeliveryMe(): Promise<DeliveryPersonProfile> {
  const token = getDeliveryToken()
  let res = await fetch('/api/v1/delivery-persons/me', {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (res.status === 401) {
    const newToken = await refreshDeliveryToken()
    if (newToken) {
      res = await fetch('/api/v1/delivery-persons/me', {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${newToken}`,
        },
      })
    }
  }
  const json: ApiEnvelope<DeliveryPersonProfile> = await res.json().catch(() => ({}))
  if (!res.ok || !json.data) {
    throw new Error(json.error?.detail || json.error?.message || 'Failed to load profile')
  }
  return json.data
}

export async function toggleDeliveryOnlineStatus(status: 'AVAILABLE' | 'OFFLINE'): Promise<DeliveryPersonProfile> {
  const token = getDeliveryToken()
  const res = await fetch('/api/v1/delivery-persons/me/status', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ status }),
  })
  const json: ApiEnvelope<DeliveryPersonProfile> = await res.json().catch(() => ({}))
  if (!res.ok || !json.data) {
    throw new Error(json.error?.detail || json.error?.message || 'Failed to update status')
  }
  return json.data
}

export async function updateDeliveryDetails(payload: {
  vehicle_type: 'BIKE' | 'SCOOTER' | 'BICYCLE'
  license_plate: string
  license_number: string
  citizenship_number: string
  profile_photo_url: string
  license_image_url: string
}): Promise<DeliveryPersonProfile> {
  const token = getDeliveryToken()
  const res = await fetch('/api/v1/delivery-persons/me/details', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })
  const json: ApiEnvelope<DeliveryPersonProfile> = await res.json().catch(() => ({}))
  if (!res.ok || !json.data) {
    throw new Error(json.error?.detail || json.error?.message || 'Failed to submit details')
  }
  return json.data
}

export async function adminListDeliveryPersons(status?: string): Promise<AdminDeliveryPersonItem[]> {
  const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : ''
  const data = await request<{ delivery_persons: AdminDeliveryPersonItem[] }>(`/admin/delivery-persons${qs}`)
  return data.delivery_persons ?? []
}

export async function adminVerifyDeliveryPerson(
  id: number,
  status: 'APPROVED' | 'REJECTED',
  rejection_reason?: string
): Promise<DeliveryPersonProfile> {
  return request<DeliveryPersonProfile>(`/admin/delivery-persons/${id}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ status, rejection_reason }),
  })
}

export async function adminCreateDeliveryPerson(payload: {
  display_name: string
  email: string
  password?: string
  phone: string
  vehicle_type: 'BIKE' | 'SCOOTER' | 'BICYCLE'
  license_plate: string
  license_number: string
  citizenship_number: string
}): Promise<DeliveryPersonProfile> {
  return request<DeliveryPersonProfile>('/admin/delivery-persons', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function adminUpdateDeliveryPerson(
  id: number,
  payload: {
    display_name: string
    phone: string
    vehicle_type: 'BIKE' | 'SCOOTER' | 'BICYCLE'
    license_plate: string
    license_number: string
    citizenship_number: string
  }
): Promise<DeliveryPersonProfile> {
  return request<DeliveryPersonProfile>(`/admin/delivery-persons/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function adminToggleSuspendDeliveryPerson(id: number): Promise<DeliveryPersonProfile> {
  return request<DeliveryPersonProfile>(`/admin/delivery-persons/${id}/suspend`, {
    method: 'PATCH',
  })
}

export async function adminDeleteDeliveryPerson(id: number): Promise<void> {
  await request<{ deleted: boolean }>(`/admin/delivery-persons/${id}`, {
    method: 'DELETE',
  })
}

