import { API_BASE_URL, STORAGE_KEYS } from '../utils/constants'
import { ApiError, type ApiEnvelope } from '../types/api'

export function getAccessToken(): string | null {
  return localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN) || localStorage.getItem(STORAGE_KEYS.TOKEN)
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)
}

export function setTokens(accessToken: string, refreshToken?: string): void {
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken)
  localStorage.setItem(STORAGE_KEYS.TOKEN, accessToken)
  if (refreshToken) {
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken)
  }
}

export function clearTokens(): void {
  localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN)
  localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN)
  localStorage.removeItem(STORAGE_KEYS.TOKEN)
  localStorage.removeItem(STORAGE_KEYS.USER)
}

export async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return null

  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })

    if (!res.ok) {
      clearTokens()
      return null
    }

    const payload: ApiEnvelope<{ access_token: string; refresh_token?: string }> = await res.json()
    if (payload.data?.access_token) {
      setTokens(payload.data.access_token, payload.data.refresh_token)
      return payload.data.access_token
    }
    return null
  } catch {
    clearTokens()
    return null
  }
}

export async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const token = getAccessToken()
  const url = endpoint.startsWith('http') || endpoint.startsWith('/api')
    ? endpoint
    : `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`

  const headers: Record<string, string> = {
    ...(options?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options?.headers as Record<string, string> | undefined),
  }

  let response: Response
  try {
    response = await fetch(url, {
      ...options,
      headers,
    })
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the API. Check that the backend server is running and try again.'
    )
  }

  if (response.status === 401 && getRefreshToken()) {
    const newToken = await refreshAccessToken()
    if (newToken) {
      const retryHeaders = {
        ...headers,
        Authorization: `Bearer ${newToken}`,
      }
      const retryRes = await fetch(url, {
        ...options,
        headers: retryHeaders,
      })
      const retryPayload = await readApiPayload<T>(retryRes)
      if (!retryRes.ok || retryPayload.data === undefined) {
        throw new ApiError(
          retryRes.status,
          getErrorMessage(retryPayload, retryRes.status),
          retryPayload.error?.code,
          retryPayload.error?.detail
        )
      }
      return retryPayload.data
    }
  }

  const payload = await readApiPayload<T>(response)

  if (!response.ok || payload.data === undefined) {
    throw new ApiError(
      response.status,
      getErrorMessage(payload, response.status),
      payload.error?.code,
      payload.error?.detail
    )
  }

  return payload.data
}

async function readApiPayload<T>(response: Response): Promise<ApiEnvelope<T>> {
  const body = await response.text()
  if (!body) return {}

  try {
    return JSON.parse(body) as ApiEnvelope<T>
  } catch {
    return {
      error: {
        message: response.ok
          ? 'The server returned an unexpected response.'
          : `The API endpoint is unavailable (HTTP ${response.status}).`,
      },
    }
  }
}

function getErrorMessage<T>(payload: ApiEnvelope<T>, status: number): string {
  if (payload.error?.message) return payload.error.message
  if (status === 401) return 'Your session has expired. Please sign in again.'
  if (status === 403) return 'You do not have permission to perform this action.'
  if (status === 404) return 'The requested API endpoint was not found.'
  return `Request failed (HTTP ${status}).`
}

