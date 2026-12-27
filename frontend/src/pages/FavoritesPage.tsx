import { useEffect, useState } from 'react'
import { Heart } from 'lucide-react'
import type { Route } from '../App'
import { useAuth } from '../hooks/useAuth'
import { getFavorites } from '../api/favorites'
import type { Restaurant } from '../types/restaurant'
import { RestaurantCard } from '../components/restaurant/RestaurantCard'

export function FavoritesPage({ navigate }: { navigate: (to: Route) => void }) {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (authLoading) return
    if (!isAuthenticated) {
      setLoading(false)
      return
    }
    setLoading(true)
    getFavorites()
      .then((res) => {
        setRestaurants(res.restaurants ?? [])
        setError(null)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load favorite restaurants')
      })
      .finally(() => setLoading(false))
  }, [authLoading, isAuthenticated])

  if (!authLoading && !isAuthenticated) {
    return (
      <main className="min-h-[75vh] bg-[#fffaf4] pt-28 pb-16 px-4 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-3xl border border-[var(--line)] shadow-sm p-8 text-center space-y-4">
          <Heart size={44} className="mx-auto text-stone-300" />
          <h1 className="text-2xl font-black text-[var(--ink)]" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
            Sign in to view favorites
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Save your favorite restaurants and access them quickly anytime.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="px-6 py-3 rounded-xl bg-[var(--red)] text-white font-bold text-sm hover:bg-[#b83b20] transition-colors cursor-pointer"
          >
            Log in
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#fffaf4] pt-24 pb-16 px-4 sm:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black text-[var(--ink)] m-0" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
            Favorite Restaurants
          </h1>
          <p className="text-sm text-[var(--muted)] mt-1 m-0">
            Restaurants you have saved to your wishlist.
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl border border-[var(--line)] p-12 text-center text-sm text-stone-400">
            Loading favorite restaurants...
          </div>
        ) : restaurants.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[var(--line)] p-12 text-center space-y-3">
            <Heart size={36} className="mx-auto text-stone-300" />
            <p className="text-sm font-bold text-stone-700 m-0">No favorite restaurants yet</p>
            <p className="text-xs text-stone-400 m-0">
              Tap the heart icon on any restaurant card to save it here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {restaurants.map((r) => (
              <RestaurantCard key={r.id} restaurant={r} initialFavorite />
            ))}
          </div>
        )}
      </div>
    </main>
  )
}

