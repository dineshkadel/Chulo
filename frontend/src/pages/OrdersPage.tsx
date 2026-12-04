import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Clock,
  RefreshCw,
  ShoppingBag,
  Eye,
  Wallet,
  Banknote,
  CheckCircle2,
  MapPin,
  Radio,
  XCircle,
  RotateCcw,
  Search,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import type { Route } from '../App'
import { useAuth } from '../hooks/useAuth'
import { useCart } from '../hooks/useCart'
import { getMyOrders, cancelOrder } from '../api/orders'
import { initiateEsewaPayment, selectCashOnDelivery, submitEsewaForm } from '../api/payments'
import type { Order, OrderStatus } from '../types/order'
import { OrderStatusBadge, OrderTrackerModal } from '../components/order'
import { formatCurrency } from '../utils/format'

/* ───────────────────────── Constants & helpers ───────────────────────── */

const ACTIVE_STEPS: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'ASSIGNED',
  'PICKED_UP',
  'DELIVERED',
]
const PROGRESS_LABELS = ['Placed', 'Accepted', 'Cooking', 'Ready', 'On The Way', 'Delivered']
const POLL_INTERVAL_MS = 8000
const ACCEPT_WINDOW_MS = 10 * 60 * 1000

type HistoryFilter = 'ALL' | 'DELIVERED' | 'CLOSED'
type PayMethod = 'ESEWA' | 'COD'

const HISTORY_TABS: { key: HistoryFilter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'DELIVERED', label: 'Delivered' },
  { key: 'CLOSED', label: 'Rejected / Cancelled' },
]

function isActiveStatus(status: OrderStatus) {
  return !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(status)
}

function progressPercent(status: OrderStatus) {
  const idx = ACTIVE_STEPS.indexOf(status)
  return idx >= 0 ? Math.round(((idx + 1) / ACTIVE_STEPS.length) * 100) : 10
}

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback
}

/* ───────────────────────────── Hooks ───────────────────────────── */

function useOrders() {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchOrders = useCallback(
    async (silent = false) => {
      if (!isAuthenticated) return
      try {
        if (!silent) setLoading(true)
        const data = await getMyOrders(undefined, 50, 0)
        setOrders(data.orders || [])
        setError(null)
      } catch (err: unknown) {
        if (!silent) setError(errorMessage(err, 'Failed to load orders'))
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [isAuthenticated],
  )

  useEffect(() => {
    if (authLoading) return
    if (isAuthenticated) fetchOrders(false)
    else setLoading(false)
  }, [authLoading, isAuthenticated, fetchOrders])

  const activeOrders = useMemo(() => orders.filter((o) => isActiveStatus(o.status)), [orders])
  const pastOrders = useMemo(() => orders.filter((o) => !isActiveStatus(o.status)), [orders])
  const hasActive = activeOrders.length > 0

  // Live poll while there are active orders
  useEffect(() => {
    if (!isAuthenticated || !hasActive) return
    const id = setInterval(() => fetchOrders(true), POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [isAuthenticated, hasActive, fetchOrders])

  return {
    isAuthenticated,
    authLoading,
    orders,
    activeOrders,
    pastOrders,
    loading,
    error,
    setError,
    refetch: fetchOrders,
  }
}

function useOrderActions(opts: {
  refetch: (silent?: boolean) => Promise<void>
  setError: (msg: string | null) => void
  setNotice: (msg: string | null) => void
}) {
  const { refetch, setError, setNotice } = opts
  const { addItem } = useCart()
  const [cancellingId, setCancellingId] = useState<number | null>(null)
  const [payingOrder, setPayingOrder] = useState<{ id: number; method: PayMethod } | null>(null)

  const payEsewa = async (orderId: number) => {
    try {
      setPayingOrder({ id: orderId, method: 'ESEWA' })
      const res = await initiateEsewaPayment(orderId)
      submitEsewaForm(res.form)
    } catch (err) {
      setError(errorMessage(err, 'Failed to initiate eSewa payment'))
      setPayingOrder(null)
    }
  }

  const selectCOD = async (orderId: number) => {
    try {
      setPayingOrder({ id: orderId, method: 'COD' })
      await selectCashOnDelivery(orderId)
      await refetch(true)
    } catch (err) {
      setError(errorMessage(err, 'Failed to select Cash on Delivery'))
    } finally {
      setPayingOrder(null)
    }
  }

  const cancel = async (orderId: number) => {
    try {
      setCancellingId(orderId)
      setError(null)
      await cancelOrder(orderId, 'Cancelled by customer')
      await refetch(true)
      setNotice(`Order #CH-${orderId} has been cancelled.`)
    } catch (err) {
      setError(errorMessage(err, 'Failed to cancel order'))
    } finally {
      setCancellingId(null)
    }
  }

  const reorder = (o: Order) => {
    if (!o.items || o.items.length === 0) return
    const restName = o.restaurant?.name || `Restaurant #${o.restaurant_id}`
    for (const item of o.items) {
      addItem({
        menu_item_id: item.menu_item_id,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        restaurantId: o.restaurant_id,
        restaurantName: restName,
        restaurantLat: o.restaurant?.latitude,
        restaurantLng: o.restaurant?.longitude,
      })
    }
    setNotice(`Added ${o.items.length} item(s) from ${restName} to your cart.`)
  }

  return { cancellingId, payingOrder, payEsewa, selectCOD, cancel, reorder }
}

function useOrderHistory(pastOrders: Order[]) {
  const [filter, setFilter] = useState<HistoryFilter>('ALL')
  const [search, setSearch] = useState('')
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return pastOrders.filter((o) => {
      if (filter === 'DELIVERED' && o.status !== 'DELIVERED') return false
      if (filter === 'CLOSED' && o.status !== 'REJECTED' && o.status !== 'CANCELLED') return false
      if (!q) return true
      const matchesId = `#ch-${o.id}`.includes(q) || String(o.id).includes(q)
      const matchesRest = (o.restaurant?.name || '').toLowerCase().includes(q)
      const matchesItem = (o.items || []).some((i) => i.name.toLowerCase().includes(q))
      return matchesId || matchesRest || matchesItem
    })
  }, [pastOrders, filter, search])

  const toggleExpanded = (id: number) => setExpandedId((cur) => (cur === id ? null : id))

  return { filter, setFilter, search, setSearch, filtered, expandedId, toggleExpanded }
}

/* ─────────────────────────── Small components ─────────────────────────── */

function AcceptanceCountdown({ createdAt }: { createdAt: string }) {
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const deadlineMs = new Date(createdAt).getTime() + ACCEPT_WINDOW_MS
  const remainingSec = Math.max(0, Math.floor((deadlineMs - nowMs) / 1000))
  const mins = Math.floor(remainingSec / 60)
  const secs = remainingSec % 60

  return (
    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
      <Clock size={11} />
      {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')} to accept
    </span>
  )
}

function SignInPrompt({ navigate }: { navigate: (to: Route) => void }) {
  return (
    <main className="min-h-[75vh] bg-[#fffaf4] pt-28 pb-16 px-4 flex items-center justify-center">
      <div className="max-w-md w-full bg-white rounded-3xl border border-[var(--line)] shadow-sm p-8 text-center space-y-4">
        <ShoppingBag size={44} className="mx-auto text-stone-300" />
        <h1 className="text-2xl font-black text-[var(--ink)]" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
          Sign in to view your orders
        </h1>
        <p className="text-sm text-[var(--muted)]">
          Track live deliveries, choose eSewa or Cash on Delivery, and browse your order history.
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

function EmptyOrders({ navigate }: { navigate: (to: Route) => void }) {
  return (
    <div className="bg-white rounded-3xl border border-[var(--line)] p-16 text-center space-y-3">
      <ShoppingBag size={48} className="mx-auto text-stone-300" />
      <h2 className="text-xl font-bold text-stone-800 m-0">No orders yet</h2>
      <p className="text-sm text-stone-500 m-0">Explore restaurants in Kathmandu and place your first order!</p>
      <button
        type="button"
        onClick={() => navigate('/restaurant')}
        className="mt-2 px-5 py-2.5 rounded-xl bg-[var(--red)] text-white text-xs font-bold hover:bg-[#b83b20] cursor-pointer"
      >
        Browse Restaurants
      </button>
    </div>
  )
}

function OrdersHeader({
  activeCount,
  loading,
  onRefresh,
  navigate,
}: {
  activeCount: number
  loading: boolean
  onRefresh: () => void
  navigate: (to: Route) => void
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-2.5">
          <h1
            className="text-3xl sm:text-4xl font-black text-[var(--ink)] m-0"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            My Orders & Live Tracking
          </h1>
          {activeCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-100 text-[var(--red)] text-xs font-bold">
              <Radio size={12} className="animate-pulse" />
              {activeCount} Active
            </span>
          )}
        </div>
        <p className="text-sm text-[var(--muted)] mt-1 m-0">
          Follow real-time kitchen prep, pay after acceptance, and view past orders.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-[var(--ink)] hover:bg-stone-50 cursor-pointer"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
        <button
          type="button"
          onClick={() => navigate('/restaurant')}
          className="px-4 py-2 rounded-xl bg-[var(--red)] text-white text-xs font-bold hover:bg-[#b83b20] transition-colors cursor-pointer"
        >
          Order Food
        </button>
      </div>
    </div>
  )
}

function OrderProgress({ percent }: { percent: number }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-[11px] font-semibold text-stone-500">
        {PROGRESS_LABELS.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
      <div className="h-2 w-full rounded-full bg-stone-100 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[var(--red)] to-emerald-500 rounded-full transition-all duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}

function PaymentPrompt({
  busy,
  method,
  onEsewa,
  onCod,
}: {
  busy: boolean
  method: PayMethod | undefined
  onEsewa: () => void
  onCod: () => void
}) {
  return (
    <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="text-xs">
        <p className="font-bold text-emerald-950 m-0">Restaurant accepted your order! Choose payment method:</p>
        <p className="text-emerald-800 m-0 mt-0.5">Pay online with eSewa or pay cash when your order arrives.</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onEsewa}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
        >
          <Wallet size={13} />
          {busy && method === 'ESEWA' ? 'Redirecting...' : 'Pay eSewa'}
        </button>
        <button
          type="button"
          onClick={onCod}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
        >
          <Banknote size={13} />
          {busy && method === 'COD' ? 'Saving...' : 'Cash on Delivery'}
        </button>
      </div>
    </div>
  )
}

/* ─────────────────────────── Active order card ─────────────────────────── */

function ActiveOrderCard({
  order: o,
  isCancelling,
  payingMethod,
  onCancel,
  onTrack,
  onPayEsewa,
  onSelectCOD,
}: {
  order: Order
  isCancelling: boolean
  payingMethod: PayMethod | undefined // set only if THIS order is being paid
  onCancel: (id: number) => void
  onTrack: (id: number) => void
  onPayEsewa: (id: number) => void
  onSelectCOD: (id: number) => void
}) {
  const needsPayment = o.status !== 'PLACED' && !o.payment

  return (
    <div className="bg-white rounded-3xl border-2 border-[var(--red)]/25 shadow-sm p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-black text-base text-[var(--red)]">#CH-{o.id}</span>
            <OrderStatusBadge status={o.status} />
            {o.status === 'PLACED' && <AcceptanceCountdown createdAt={o.created_at} />}
            {o.payment?.status === 'COMPLETED' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                <CheckCircle2 size={11} /> Paid via {o.payment.method === 'COD' ? 'COD' : 'eSewa'}
              </span>
            )}
            {o.payment?.method === 'COD' && o.payment?.status === 'PENDING' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                <Banknote size={11} /> Cash on Delivery
              </span>
            )}
          </div>
          <h3 className="text-lg font-black text-[var(--ink)] m-0">
            {o.restaurant?.name || `Restaurant #${o.restaurant_id}`}
          </h3>
          <p className="text-xs text-stone-500 m-0 flex items-center gap-1">
            <MapPin size={12} className="text-[var(--red)] shrink-0" />
            {o.delivery_address}
          </p>
        </div>

        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2">
          <div className="text-right">
            <span className="text-[11px] text-stone-400 block">Order Total</span>
            <span className="text-lg font-black text-stone-900">{formatCurrency(o.total)}</span>
          </div>
          <div className="flex items-center gap-2">
            {o.status === 'PLACED' && (
              <button
                type="button"
                onClick={() => onCancel(o.id)}
                disabled={isCancelling}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100 transition-colors cursor-pointer disabled:opacity-60"
              >
                <XCircle size={14} />
                {isCancelling ? 'Cancelling...' : 'Cancel'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onTrack(o.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--red)] text-white text-xs font-bold hover:bg-[#b83b20] transition-colors shadow-xs cursor-pointer"
            >
              <Eye size={14} />
              Live Map & Details
            </button>
          </div>
        </div>
      </div>

      <OrderProgress percent={progressPercent(o.status)} />

      <p className="text-xs text-stone-600 m-0 bg-stone-50 rounded-xl px-3.5 py-2 border border-stone-100">
        {o.items?.map((i) => `${i.quantity}× ${i.name}`).join(' · ')}
      </p>

      {needsPayment && (
        <PaymentPrompt
          busy={!!payingMethod}
          method={payingMethod}
          onEsewa={() => onPayEsewa(o.id)}
          onCod={() => onSelectCOD(o.id)}
        />
      )}
    </div>
  )
}

/* ─────────────────────────── Order history ─────────────────────────── */

function Receipt({ order: o }: { order: Order }) {
  return (
    <div className="pt-3 border-t border-stone-100 text-xs text-stone-600 space-y-2">
      <div className="flex items-center gap-1.5 text-stone-500">
        <MapPin size={12} className="text-[var(--red)] shrink-0" />
        <span>Delivered to: {o.delivery_address}</span>
      </div>
      <div className="bg-stone-50 rounded-xl p-3 space-y-1.5 border border-stone-100">
        {o.items?.map((item) => (
          <div key={item.id} className="flex justify-between">
            <span>{item.quantity}× {item.name}</span>
            <span className="font-semibold">{formatCurrency(item.subtotal ?? item.price * item.quantity)}</span>
          </div>
        ))}
        <div className="pt-1.5 border-t border-stone-200 flex justify-between text-stone-500">
          <span>Delivery Fee</span>
          <span>{formatCurrency(o.delivery_fee)}</span>
        </div>
        <div className="flex justify-between font-bold text-stone-900">
          <span>Total</span>
          <span>{formatCurrency(o.total)}</span>
        </div>
      </div>
    </div>
  )
}

function HistoryOrderCard({
  order: o,
  expanded,
  onToggleReceipt,
  onReorder,
  onTrack,
}: {
  order: Order
  expanded: boolean
  onToggleReceipt: (id: number) => void
  onReorder: (o: Order) => void
  onTrack: (id: number) => void
}) {
  return (
    <div className="bg-white rounded-2xl border border-[var(--line)] p-5 space-y-3 hover:shadow-xs transition-shadow">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-black text-sm text-[var(--red)]">#CH-{o.id}</span>
            <OrderStatusBadge status={o.status} />
            {o.payment && (
              <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[10px] font-bold">
                {o.payment.method === 'COD' ? 'Cash on Delivery' : 'eSewa'} · {o.payment.status}
              </span>
            )}
            <span className="text-xs text-stone-400">{new Date(o.created_at).toLocaleString()}</span>
          </div>
          <h4 className="font-bold text-base text-stone-900 m-0">
            {o.restaurant?.name || `Restaurant #${o.restaurant_id}`}
          </h4>
          <p className="text-xs text-stone-600 m-0">
            {o.items?.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
          </p>
        </div>

        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
          <span className="font-black text-base text-stone-900">{formatCurrency(o.total)}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onReorder(o)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--red)]/10 text-[var(--red)] text-xs font-bold hover:bg-[var(--red)]/20 transition-colors cursor-pointer"
            >
              <RotateCcw size={13} />
              Reorder
            </button>
            <button
              type="button"
              onClick={() => onToggleReceipt(o.id)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              Receipt
            </button>
            <button
              type="button"
              onClick={() => onTrack(o.id)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              <Eye size={13} />
              Details
            </button>
          </div>
        </div>
      </div>

      {expanded && <Receipt order={o} />}
    </div>
  )
}

function HistorySection({
  pastOrders,
  onReorder,
  onTrack,
}: {
  pastOrders: Order[]
  onReorder: (o: Order) => void
  onTrack: (id: number) => void
}) {
  const { filter, setFilter, search, setSearch, filtered, expandedId, toggleExpanded } =
    useOrderHistory(pastOrders)

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-stone-500 m-0">
          Order History ({pastOrders.length})
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search #ID, restaurant, dish..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--line)] bg-white text-xs text-stone-700 outline-none focus:border-[var(--red)] w-52"
            />
          </div>
          <div className="flex items-center gap-1.5">
            {HISTORY_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${filter === tab.key
                    ? 'bg-[var(--ink)] text-white'
                    : 'bg-white border border-[var(--line)] text-stone-600 hover:bg-stone-50'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[var(--line)] p-8 text-center text-xs text-stone-500">
          No past orders match your filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((o) => (
            <HistoryOrderCard
              key={o.id}
              order={o}
              expanded={expandedId === o.id}
              onToggleReceipt={toggleExpanded}
              onReorder={onReorder}
              onTrack={onTrack}
            />
          ))}
        </div>
      )}
    </section>
  )
}

/* ───────────────────────────── Page ───────────────────────────── */

export function OrdersPage({ navigate }: { navigate: (to: Route) => void }) {
  const { isAuthenticated, authLoading, orders, activeOrders, pastOrders, loading, error, setError, refetch } =
    useOrders()
  const [notice, setNotice] = useState<string | null>(null)
  const [trackingOrderId, setTrackingOrderId] = useState<number | null>(null)
  const { cancellingId, payingOrder, payEsewa, selectCOD, cancel, reorder } = useOrderActions({
    refetch,
    setError,
    setNotice,
  })

  if (!authLoading && !isAuthenticated) return <SignInPrompt navigate={navigate} />

  return (
    <main className="min-h-screen bg-[#fffaf4] pt-24 pb-16 px-4 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <OrdersHeader
          activeCount={activeOrders.length}
          loading={loading}
          onRefresh={() => refetch(false)}
          navigate={navigate}
        />

        {notice && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl text-xs font-semibold flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-emerald-700 hover:text-emerald-950 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
        )}

        {loading && orders.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[var(--line)] p-16 text-center">
            <RefreshCw size={32} className="animate-spin text-[var(--red)] mx-auto mb-3" />
            <p className="text-sm font-bold text-stone-700">Loading your orders...</p>
          </div>
        ) : orders.length === 0 ? (
          <EmptyOrders navigate={navigate} />
        ) : (
          <>
            {activeOrders.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--red)] flex items-center gap-2 m-0">
                  <Radio size={14} className="animate-pulse" />
                  Live Active Orders ({activeOrders.length})
                </h2>
                <div className="space-y-4">
                  {activeOrders.map((o) => (
                    <ActiveOrderCard
                      key={o.id}
                      order={o}
                      isCancelling={cancellingId === o.id}
                      payingMethod={payingOrder?.id === o.id ? payingOrder.method : undefined}
                      onCancel={cancel}
                      onTrack={setTrackingOrderId}
                      onPayEsewa={payEsewa}
                      onSelectCOD={selectCOD}
                    />
                  ))}
                </div>
              </section>
            )}

            <HistorySection pastOrders={pastOrders} onReorder={reorder} onTrack={setTrackingOrderId} />
          </>
        )}
      </div>

      {trackingOrderId && (
        <OrderTrackerModal
          orderId={trackingOrderId}
          onClose={() => setTrackingOrderId(null)}
          onOrderUpdated={() => refetch(true)}
        />
      )}
    </main>
  )
}