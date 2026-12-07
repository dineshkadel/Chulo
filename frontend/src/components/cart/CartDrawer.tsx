import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ShoppingCart,
  Store,
  Trash2,
} from 'lucide-react'
import { useCart } from '../../hooks/useCart'
import { useAuth } from '../../hooks/useAuth'
import { formatCurrency } from '../../utils/format'
import { quoteDeliveryFee, createOrder } from '../../api/orders'
import { ApiError } from '../../types/api'
import type { QuoteDeliveryFeeResult } from '../../types/order'
import type { Route } from '../../App'
import { DeliveryLocationMapPicker } from './DeliveryLocationMapPicker'

/* ------------------------------------------------------------------ */
/* Types & constants                                                   */
/* ------------------------------------------------------------------ */

type RestaurantGroup = ReturnType<typeof useCart>['restaurantGroups'][number]
type Delivery = { address: string; lat: number; lng: number; notes: string }

const KATHMANDU = { lat: 27.7172, lng: 85.324 }

const qtyBtn =
  'w-6 h-6 rounded-md bg-[var(--sand)] hover:bg-stone-200 flex items-center justify-center font-bold text-xs text-stone-700 cursor-pointer'

/* ------------------------------------------------------------------ */
/* Hook: delivery fee quote                                            */
/* Debounced, ignores stale responses, never invents a fallback fee.   */
/* ------------------------------------------------------------------ */

function useDeliveryQuote(
  restaurantId: number | null,
  lat: number,
  lng: number,
  enabled: boolean,
) {
  const [quote, setQuote] = useState<QuoteDeliveryFeeResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled || restaurantId == null) {
      setQuote(null)
      setError(null)
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setQuote(null)
    setError(null)

    const timer = setTimeout(() => {
      quoteDeliveryFee({ restaurant_id: restaurantId, delivery_lat: lat, delivery_lng: lng })
        .then((res) => !cancelled && setQuote(res))
        .catch(
          (err) =>
            !cancelled &&
            setError(err instanceof Error ? err.message : 'Unable to quote delivery fee'),
        )
        .finally(() => !cancelled && setLoading(false))
    }, 400)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [enabled, restaurantId, lat, lng, attempt])

  return { quote, loading, error, retry: () => setAttempt((n) => n + 1) }
}

/* ------------------------------------------------------------------ */
/* One restaurant accordion in the cart                                */
/* ------------------------------------------------------------------ */

function RestaurantCartGroup({
  group,
  onCheckout,
  onClear,
  onQuantity,
  onRemove,
}: {
  group: RestaurantGroup
  onCheckout: (restaurantId: number) => void
  onClear: (restaurantId: number) => void
  onQuantity: (menuItemId: number, quantity: number) => void
  onRemove: (menuItemId: number) => void
}) {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className="rounded-2xl border border-[var(--line)] bg-white shadow-xs overflow-hidden">
      <div className="flex items-center justify-between p-3.5 bg-stone-50/80 border-b border-stone-100">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
        >
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--red)]/10 text-[var(--red)]">
            <Store size={15} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold text-xs text-[var(--ink)] truncate m-0">
              {group.restaurantName}
            </h3>
            <span className="text-[11px] text-[var(--muted)]">
              {group.totalItems} {group.totalItems === 1 ? 'item' : 'items'}
            </span>
          </div>
          <div className="text-stone-400 p-1">
            {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onClear(group.restaurantId)}
          aria-label={`Remove all items from ${group.restaurantName}`}
          className="ml-2 p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
        >
          <Trash2 size={13} />
        </button>
      </div>

      {!collapsed && (
        <div className="p-3.5 space-y-2.5 divide-y divide-stone-100">
          {group.items.map((item) => (
            <div
              key={item.menu_item_id}
              className="pt-2.5 first:pt-0 flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1 pr-1">
                <h4 className="font-semibold text-xs text-[var(--ink)] truncate m-0">
                  {item.name}
                </h4>
                <p className="text-[11px] text-[var(--muted)] m-0 mt-0.5">
                  {formatCurrency(item.price)} each
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  aria-label={`Decrease ${item.name}`}
                  onClick={() => onQuantity(item.menu_item_id, item.quantity - 1)}
                  className={qtyBtn}
                >
                  -
                </button>
                <span className="text-xs font-bold w-4 text-center">{item.quantity}</span>
                <button
                  aria-label={`Increase ${item.name}`}
                  onClick={() => onQuantity(item.menu_item_id, item.quantity + 1)}
                  className={qtyBtn}
                >
                  +
                </button>
                <button
                  aria-label={`Remove ${item.name}`}
                  onClick={() => onRemove(item.menu_item_id)}
                  className="text-[11px] text-red-500 hover:text-red-700 ml-1 font-semibold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}

          <div className="pt-3">
            <button
              onClick={() => onCheckout(group.restaurantId)}
              className="w-full py-2.5 rounded-xl bg-[var(--red)] hover:bg-[#b83b20] active:scale-98 transition-all text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs cursor-pointer"
            >
              Checkout · {formatCurrency(group.subtotal)}
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Step 1: cart                                                        */
/* ------------------------------------------------------------------ */

function CartStep({
  groups,
  totalItems,
  totalAmount,
  onCheckout,
  onClearRestaurant,
  onClearAll,
  onQuantity,
  onRemove,
}: {
  groups: RestaurantGroup[]
  totalItems: number
  totalAmount: number
  onCheckout: (restaurantId: number) => void
  onClearRestaurant: (restaurantId: number) => void
  onClearAll: () => void
  onQuantity: (menuItemId: number, quantity: number) => void
  onRemove: (menuItemId: number) => void
}) {
  if (groups.length === 0) {
    return (
      <div className="flex-1 text-center py-16 text-[var(--muted)]">
        <ShoppingCart size={44} className="mx-auto mb-3 opacity-40" aria-hidden="true" />
        <p className="font-bold text-sm text-stone-700">Your cart is empty.</p>
        <p className="text-xs text-stone-400 mt-1">
          Add items from any restaurant menu to start your order.
        </p>
      </div>
    )
  }

  const single = groups.length === 1

  return (
    <>
      <div className="flex-1 overflow-y-auto py-4 space-y-4">
        {!single && (
          <div className="p-3 bg-amber-50/90 border border-amber-200 rounded-2xl text-[11px] leading-relaxed text-amber-900 flex items-start gap-2">
            <Store size={15} className="text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold">Multi-Restaurant Cart</strong>
              {groups.length} restaurants. Each is ordered and delivered separately, with its own
              delivery fee.
            </div>
          </div>
        )}

        {groups.map((group) => (
          <RestaurantCartGroup
            key={group.restaurantId}
            group={group}
            onCheckout={onCheckout}
            onClear={onClearRestaurant}
            onQuantity={onQuantity}
            onRemove={onRemove}
          />
        ))}
      </div>

      <div className="pt-4 border-t border-[var(--line)] space-y-3">
        {/* With several restaurants a combined total is misleading (separate fees). */}
        {single && (
          <div className="flex justify-between items-center text-sm font-bold text-stone-600">
            <span>Subtotal ({totalItems} items)</span>
            <span className="text-base font-black text-[var(--ink)]">
              {formatCurrency(totalAmount)}
            </span>
          </div>
        )}
        <div className="flex gap-2">
          <button
            onClick={() => {
              if (window.confirm('Remove everything from your cart?')) onClearAll()
            }}
            className="px-3.5 py-2.5 rounded-xl border border-[var(--line)] text-xs font-bold text-[var(--muted)] hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
          >
            Clear All
          </button>
          {single && (
            <button
              onClick={() => onCheckout(groups[0].restaurantId)}
              className="flex-1 py-2.5 rounded-xl bg-[var(--red)] text-white font-bold text-xs hover:bg-[#b83b20] active:scale-95 transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              Proceed to Checkout <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Step 2: checkout                                                    */
/* ------------------------------------------------------------------ */

function CheckoutStep({
  group,
  delivery,
  onDeliveryChange,
  isAuthenticated,
  onSignIn,
  quote,
  quoteLoading,
  quoteError,
  onRetryQuote,
  submitting,
  onSubmit,
}: {
  group: RestaurantGroup
  delivery: Delivery
  onDeliveryChange: (patch: Partial<Delivery>) => void
  isAuthenticated: boolean
  onSignIn: () => void
  quote: QuoteDeliveryFeeResult | null
  quoteLoading: boolean
  quoteError: string | null
  onRetryQuote: () => void
  submitting: boolean
  onSubmit: () => void
}) {
  const fee = quote?.delivery_fee ?? null
  const total = fee !== null ? group.subtotal + fee : null
  const money = (v: number | null) => (quoteLoading || v === null ? '—' : formatCurrency(v))

  return (
    <>
      <div className="flex-1 overflow-y-auto py-4 space-y-4 text-xs">
        {/* Restaurant name appears once, here (not in the header). */}
        <div className="p-3 bg-white rounded-2xl border border-stone-200 flex items-center gap-2.5">
          <div className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--red)]/10 text-[var(--red)]">
            <Store size={16} />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
              Ordering from
            </span>
            <strong className="text-xs text-[var(--ink)] truncate block">
              {group.restaurantName}
            </strong>
          </div>
        </div>

        {!isAuthenticated && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 flex items-center justify-between">
            <span>You need to be logged in to place an order.</span>
            <button onClick={onSignIn} className="font-bold text-[var(--red)] underline">
              Sign in
            </button>
          </div>
        )}

        {/* Map shows pin, address, distance and ETA only. Fee lives in the summary below. */}
        <DeliveryLocationMapPicker
          lat={delivery.lat}
          lng={delivery.lng}
          restaurantLat={group.restaurantLat}
          restaurantLng={group.restaurantLng}
          restaurantName={group.restaurantName}
          address={delivery.address}
          onChangeLocation={(lat, lng, suggestedAddr) =>
            onDeliveryChange({ lat, lng, ...(suggestedAddr ? { address: suggestedAddr } : {}) })
          }
          onChangeAddress={(address) => onDeliveryChange({ address })}
          isCalculating={quoteLoading}
          distanceKm={quote?.distance_km}
          estimatedMin={quote?.estimated_min}
        />

        {quoteError && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-center gap-2">
            <AlertCircle size={15} className="text-red-600 shrink-0" />
            <span className="flex-1">{quoteError}</span>
            <button onClick={onRetryQuote} className="font-bold underline">
              Retry
            </button>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="checkout-notes" className="font-bold text-stone-700">
            Special Notes / Cooking Instructions
          </label>
          <textarea
            id="checkout-notes"
            rows={2}
            value={delivery.notes}
            onChange={(e) => onDeliveryChange({ notes: e.target.value })}
            placeholder="e.g. Ring doorbell, make momo spicy, extra achar..."
            className="w-full bg-white border border-stone-300 rounded-xl px-3 py-2 text-xs text-stone-800 outline-none focus:border-[var(--red)]"
          />
        </div>
      </div>

      {/* Single summary: items + fee + total */}
      <div className="pt-4 border-t border-[var(--line)] space-y-3">
        <div className="space-y-1 text-xs text-stone-600">
          {group.items.map((i) => (
            <div key={i.menu_item_id} className="flex justify-between">
              <span>
                {i.quantity}× {i.name}
              </span>
              <span>{formatCurrency(i.price * i.quantity)}</span>
            </div>
          ))}
          <div className="flex justify-between pt-1.5 border-t border-stone-200">
            <span>Delivery fee</span>
            <span>{money(fee)}</span>
          </div>
          <div className="flex justify-between text-sm font-black text-stone-900">
            <span>Total</span>
            <span className="text-[var(--red)]">{money(total)}</span>
          </div>
        </div>

        <button
          onClick={onSubmit}
          disabled={submitting || quoteLoading || !isAuthenticated || !quote}
          className="w-full py-3.5 rounded-xl bg-[var(--red)] disabled:opacity-60 text-white font-bold text-sm hover:bg-[#b83b20] active:scale-95 transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:cursor-not-allowed"
        >
          {submitting ? (
            <>
              <RefreshCw size={16} className="animate-spin" />
              Placing Order...
            </>
          ) : (
            <>
              <CheckCircle2 size={16} />
              Place Order{total !== null ? ` (${formatCurrency(total)})` : ''}
            </>
          )}
        </button>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Drawer shell                                                        */
/* ------------------------------------------------------------------ */

export function CartDrawer({
  isOpen,
  onClose,
  navigate,
}: {
  isOpen: boolean
  onClose: () => void
  navigate: (to: Route) => void
}) {
  const cart = useCart()
  const { user, isAuthenticated } = useAuth()

  const [selectedRestaurantId, setSelectedRestaurantId] = useState<number | null>(null)
  const [delivery, setDelivery] = useState<Delivery>({ address: '', notes: '', ...KATHMANDU })
  const [submitting, setSubmitting] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)

  // Step is derived: if the selected group disappears we fall back to the cart.
  // No fallback to groups[0], so we never order from a restaurant the user didn't pick.
  const activeGroup =
    cart.restaurantGroups.find((g) => g.restaurantId === selectedRestaurantId) ?? null

  const quote = useDeliveryQuote(
    activeGroup?.restaurantId ?? null,
    delivery.lat,
    delivery.lng,
    isOpen && activeGroup !== null,
  )

  const patchDelivery = (patch: Partial<Delivery>) => setDelivery((d) => ({ ...d, ...patch }))

  // Seed the pin from the profile. Primitive deps, so a profile refresh doesn't reset the pin.
  const profileLat = user?.current_lat
  const profileLng = user?.current_lng
  useEffect(() => {
    if (profileLat != null && profileLng != null) patchDelivery({ lat: profileLat, lng: profileLng })
  }, [profileLat, profileLng])

  // Reset on close
  useEffect(() => {
    if (!isOpen) {
      setSelectedRestaurantId(null)
      setOrderError(null)
    }
  }, [isOpen])

  // Escape to close
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const startCheckout = (restaurantId: number) => {
    setSelectedRestaurantId(restaurantId)
    setOrderError(null)
  }

  const placeOrder = async () => {
    if (!isAuthenticated) return setOrderError('Please log in before placing an order.')
    if (!delivery.address.trim()) return setOrderError('Please enter your delivery street address.')
    if (!activeGroup || activeGroup.items.length === 0)
      return setOrderError('Selected restaurant cart is empty.')
    if (!quote.quote) return setOrderError('Waiting for a delivery fee quote.')

    try {
      setSubmitting(true)
      setOrderError(null)
      await createOrder({
        restaurant_id: activeGroup.restaurantId,
        items: activeGroup.items.map((i) => ({
          menu_item_id: i.menu_item_id,
          quantity: i.quantity,
          special_instructions: i.special_instructions,
        })),
        delivery_address: delivery.address.trim(),
        delivery_lat: delivery.lat,
        delivery_lng: delivery.lng,
        special_notes: delivery.notes.trim() || undefined,
      })
      cart.clearRestaurant(activeGroup.restaurantId)
      onClose()
      navigate('/orders')
    } catch (err) {
      if (err instanceof ApiError) {
        console.error('Failed to place order:', err)
        setOrderError(
          import.meta.env.DEV && err.detail
            ? `${err.message}: ${err.detail}`
            : err.message,
        )
      } else {
        setOrderError(err instanceof Error ? err.message : 'Failed to place order')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={activeGroup ? 'Checkout' : 'Your cart'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[var(--cream)] h-full flex flex-col shadow-2xl p-6 overflow-hidden"
      >
        <header className="flex items-center justify-between pb-4 border-b border-[var(--line)]">
          <div className="flex items-center gap-2">
            {activeGroup && (
              <button
                type="button"
                onClick={() => setSelectedRestaurantId(null)}
                aria-label="Back to cart"
                className="w-8 h-8 rounded-lg hover:bg-stone-200/60 flex items-center justify-center text-stone-600 cursor-pointer"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <h2
              className="text-xl font-black text-[var(--ink)] m-0 leading-tight"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {activeGroup ? 'Checkout & Delivery' : 'Your Cart'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--line)] text-stone-500 font-bold cursor-pointer"
          >
            ✕
          </button>
        </header>

        {orderError && (
          <div
            role="alert"
            className="my-3 p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs flex items-center gap-2"
          >
            <AlertCircle size={15} className="text-red-600 shrink-0" />
            <span>{orderError}</span>
          </div>
        )}

        {activeGroup ? (
          <CheckoutStep
            group={activeGroup}
            delivery={delivery}
            onDeliveryChange={patchDelivery}
            isAuthenticated={isAuthenticated}
            onSignIn={() => {
              onClose()
              navigate('/login')
            }}
            quote={quote.quote}
            quoteLoading={quote.loading}
            quoteError={quote.error}
            onRetryQuote={quote.retry}
            submitting={submitting}
            onSubmit={placeOrder}
          />
        ) : (
          <CartStep
            groups={cart.restaurantGroups}
            totalItems={cart.totalItems}
            totalAmount={cart.totalAmount}
            onCheckout={startCheckout}
            onClearRestaurant={cart.clearRestaurant}
            onClearAll={cart.clearCart}
            onQuantity={cart.updateQuantity}
            onRemove={cart.removeItem}
          />
        )}
      </div>
    </div>
  )
}