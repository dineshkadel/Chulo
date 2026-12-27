import { useEffect, useState, type MouseEvent } from 'react'
import { Heart } from 'lucide-react'
import type { Restaurant } from '../../types/restaurant'
import { formatCuisines } from '../../utils/format'
import { getFavoriteIds, toggleFavorite } from '../../api/favorites'
import { trackInteraction } from '../../api/interactions'

function StarRating({ rating }: { rating: number }) {
  return (
    <span className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <svg
          key={i}
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill={i <= Math.round(rating) ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="2"
          className={i <= Math.round(rating) ? 'text-[var(--gold)]' : 'text-[var(--line)]'}
        >
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      ))}
    </span>
  )
}

function PriceTier({ tier }: { tier: number }) {
  const clamped = Math.min(Math.max(tier, 0), 4)
  return (
    <span className="flex items-center gap-0.5">
      {[1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={`text-xs font-bold ${i <= clamped ? 'text-[var(--gold)]' : 'text-[var(--line)]'}`}
        >
          
        </span>
      ))}
    </span>
  )
}

export function RestaurantCard({
  restaurant,
  initialFavorite = false,
}: {
  restaurant: Restaurant
  initialFavorite?: boolean
}) {
  const [isFav, setIsFav] = useState(initialFavorite)
  const [toggling, setToggling] = useState(false)

  useEffect(() => {
    if (initialFavorite) {
      setIsFav(true)
      return
    }
    let active = true
    void getFavoriteIds().then((ids) => {
      if (active) setIsFav(ids.has(restaurant.id))
    })
    return () => {
      active = false
    }
  }, [initialFavorite, restaurant.id])

  const handleToggleFavorite = async (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (toggling) return
    try {
      setToggling(true)
      const res = await toggleFavorite(restaurant.id)
      setIsFav(res.is_favorite)
    } catch {
      // Ignore if unauthenticated
    } finally {
      setToggling(false)
    }
  }

  return (
    <a
      href={`/restaurant/${restaurant.id}`}
      onClick={() => void trackInteraction(restaurant.id, 'click')}
      className="group bg-white rounded-2xl border border-[var(--line)] overflow-hidden shadow-sm hover:shadow-xl hover:border-[var(--gold)]/50 transition-all duration-300 hover:scale-[1.02] flex flex-col cursor-pointer no-underline"
    >
      {/* Image / Hero area */}
      <div className="relative h-[180px] w-full overflow-hidden bg-[var(--sand)]">
        <button
          type="button"
          onClick={handleToggleFavorite}
          aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
          className="absolute top-3 right-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/90 backdrop-blur-xs shadow-sm hover:scale-110 transition-transform cursor-pointer"
        >
          <Heart
            size={16}
            className={isFav ? 'fill-red-500 text-red-500' : 'text-stone-600'}
          />
        </button>
        {restaurant.hero_image_url ? (
          <img
            src={restaurant.hero_image_url}
            alt={restaurant.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
          />
        ) : (
          <div
            className="flex h-full w-full flex-col items-center justify-center gap-1 bg-white px-4 text-center"
          >
            <span className="text-sm font-semibold text-[var(--muted)]">Image not available</span>
            <span className="line-clamp-1 text-xs text-stone-400">{restaurant.name}</span>
          </div>
        )}

        {/* Open / Closed badge */}
        <span
          className={[
            'absolute top-3 right-3 text-[11px] font-bold px-2.5 py-1 rounded-full shadow-sm backdrop-blur-sm',
            restaurant.is_open
              ? 'bg-emerald-500/90 text-white'
              : 'bg-stone-800/80 text-stone-300',
          ].join(' ')}
        >
          {restaurant.is_open ? '● Open' : 'Closed'}
        </span>
      </div>

      {/* Card Body */}
      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div>
          {/* Header row: Name + Rating */}
          <div className="flex items-start justify-between gap-2 mb-1">
            <h3
              className="font-bold text-base text-[var(--ink)] leading-snug group-hover:text-[var(--red)] transition-colors line-clamp-1"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {restaurant.name}
            </h3>
            <div className="flex items-center gap-1 shrink-0 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
              <StarRating rating={restaurant.avg_rating} />
              <span className="text-xs font-bold text-[var(--ink)]">
                {restaurant.avg_rating > 0 ? restaurant.avg_rating.toFixed(1) : 'New'}
              </span>
            </div>
          </div>

          {/* Cuisine tags */}
          <p className="text-xs font-medium text-[var(--muted)] m-0 line-clamp-1">
            {formatCuisines(restaurant.cuisine_types) || 'Multi-cuisine, Local'}
          </p>
        </div>

        {/* Footer row: Price tier + distance */}
        <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-2 border-t border-[var(--line)]/60">
          <div className="flex items-center gap-1.5">
            <span className="text-stone-400">Price:</span>
            <PriceTier tier={restaurant.price_tier} />
          </div>
          <div className="flex items-center gap-1 text-[11px] max-w-[145px] truncate text-stone-400">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" />
            </svg>
            <span className="truncate">{restaurant.distance_km !== undefined ? `${restaurant.distance_km.toFixed(1)} km away` : restaurant.address || 'Kathmandu'}</span>
          </div>
        </div>
      </div>
    </a>
  )
}

