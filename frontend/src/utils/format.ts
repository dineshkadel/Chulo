export function formatCurrency(amount: number): string {
  return `Rs.${amount.toLocaleString('en-IN')}`
}

export function formatCuisines(cuisineTypes?: string): string {
  const value = cuisineTypes?.trim()
  if (!value) return ''

  if (value.startsWith('[')) {
    try {
      const cuisines = JSON.parse(value)
      if (Array.isArray(cuisines)) return cuisines.map(String).join(', ')
    } catch {
      // Fall through to the database-array formatter below.
    }
  }

  return value
    .replace(/^\{/, '')
    .replace(/\}$/, '')
    .split(',')
    .map((cuisine) => cuisine.trim().replace(/^"|"$/g, ''))
    .filter(Boolean)
    .join(', ')
}

export function formatDistance(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)}m away`
  }
  return `${distanceKm.toFixed(1)} km away`
}

export function formatDate(dateString: string): string {
  try {
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  } catch {
    return dateString
  }
}

export function formatDateTime(dateString: string): string {
  try {
    const date = new Date(dateString)
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return dateString
  }
}

