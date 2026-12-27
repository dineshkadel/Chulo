import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Banknote,
  Bike,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  Clock,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Navigation,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  User,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { Route } from '../../App'
import { getDeliveryMe, switchToDeliverySession, toggleDeliveryOnlineStatus, type DeliveryPersonProfile } from '../../api/deliveryApi'
import { getDeliveryOrders, updateDeliveryOrderStatus } from '../../api/orders'
import type { Order, OrderStatus } from '../../types/order'
import { OrderStatusBadge } from '../../components/order/OrderStatusBadge'
import { formatCurrency, formatDateTime } from '../../utils/format'

type RiderTab = 'dashboard' | 'orders' | 'history' | 'profile'

function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const NAV_ITEMS: { id: RiderTab; label: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'orders', label: 'Deliveries', icon: ClipboardList },
  { id: 'history', label: 'History', icon: History },
  { id: 'profile', label: 'Rider Profile', icon: User },
]

export function DeliveryDashboardPage({ navigate }: { navigate: (to: Route) => void }) {
  const [tab, setTab] = useState<RiderTab>('dashboard')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [profile, setProfile] = useState<DeliveryPersonProfile | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<number | null>(null)
  const [isOnline, setIsOnline] = useState(true)
  const [simProgress, setSimProgress] = useState<Record<number, number>>({})

  const loadAll = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      let me: DeliveryPersonProfile
      try {
        me = await getDeliveryMe()
      } catch {
        const switched = await switchToDeliverySession()
        if (!switched) throw new Error('Please log in again')
        me = await getDeliveryMe()
      }
      setProfile(me)
      setIsOnline(me.status !== 'OFFLINE')
      const isApproved = me.verification_status === 'APPROVED' || me.is_verified
      if (isApproved) {
        const res = await getDeliveryOrders(undefined, 50, 0)
        setOrders(res.orders || [])
      }
      setError(null)
    } catch (err: unknown) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Failed to load delivery dashboard')
      }
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const hasDelivery = Boolean(localStorage.getItem('delivery_access_token'))
    const hasCustomer = Boolean(localStorage.getItem('access_token') || localStorage.getItem('token'))
    if (!hasDelivery && !hasCustomer) {
      navigate('/delivery/login')
      return
    }
    void loadAll(false)
  }, [loadAll, navigate])

  useEffect(() => {
    if (profile?.verification_status !== 'APPROVED') return
    const id = setInterval(() => void loadAll(true), 8000)
    return () => clearInterval(id)
  }, [profile?.verification_status, loadAll])

  // Auto-simulate rider movement toward customer for PICKED_UP orders
  useEffect(() => {
    const pickedUp = orders.filter((o) => o.status === 'PICKED_UP')
    if (pickedUp.length === 0) return
    const id = setInterval(() => {
      setSimProgress((prev) => {
        const next = { ...prev }
        for (const o of pickedUp) {
          const cur = next[o.id] ?? 0.2
          if (cur < 1) {
            next[o.id] = Math.min(1, cur + 0.08)
          }
        }
        return next
      })
    }, 1000)
    return () => clearInterval(id)
  }, [orders])

  const handleStatusChange = async (orderId: number, nextStatus: OrderStatus) => {
    try {
      setUpdatingId(orderId)
      await updateDeliveryOrderStatus(orderId, nextStatus)
      await loadAll(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update order')
    } finally {
      setUpdatingId(null)
    }
  }

  const handleToggleOnline = async () => {
    const nextOnline = !isOnline
    setIsOnline(nextOnline)
    try {
      const updated = await toggleDeliveryOnlineStatus(nextOnline ? 'AVAILABLE' : 'OFFLINE')
      setProfile(updated)
    } catch {
      setIsOnline(!nextOnline)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('delivery_access_token')
    navigate('/delivery/login')
  }

  const readyOrders = orders.filter((o) => o.status === 'READY')
  const activeOrders = orders.filter((o) => o.status === 'ASSIGNED' || o.status === 'PICKED_UP')
  const completedOrders = orders.filter((o) => o.status === 'DELIVERED')
  const earnings = completedOrders.reduce((sum, o) => sum + o.delivery_fee, 0)

  const sidebarContent = (
    <div className="flex h-full flex-col overflow-y-auto overflow-x-hidden px-4 py-6">
      <button
        type="button"
        onClick={() => {
          setTab('dashboard')
          setDrawerOpen(false)
        }}
        className="flex min-h-11 items-center gap-3 rounded-xl border-0 bg-transparent px-2 text-left text-white transition-colors hover:bg-white/10 cursor-pointer"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--red)] text-white">
          <Bike size={20} aria-hidden="true" />
        </span>
        <span>
          <strong className="block font-[family-name:var(--display)] text-lg leading-tight">
            Chulo
          </strong>
          <span className="text-xs text-stone-300">Rider portal</span>
        </span>
      </button>

      <nav className="mt-8 flex-1" aria-label="Rider portal">
        <div className="grid gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id)
                  setDrawerOpen(false)
                }}
                className={`flex min-h-11 items-center justify-between rounded-xl border-0 px-3.5 text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--red)] text-white'
                    : 'bg-transparent text-stone-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon size={17} />
                  {item.label}
                </span>
                {item.id === 'orders' && readyOrders.length + activeOrders.length > 0 && (
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold">
                    {readyOrders.length + activeOrders.length}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </nav>

      <div className="mt-6 space-y-2 border-t border-white/10 pt-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex min-h-10 w-full items-center gap-3 rounded-xl border-0 bg-white/5 px-3.5 text-xs font-semibold text-stone-200 hover:bg-white/10 cursor-pointer"
        >
          <User size={15} />
          Switch to Customer App
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-10 w-full items-center gap-3 rounded-xl border-0 bg-transparent px-3.5 text-xs font-semibold text-red-300 hover:bg-red-500/15 cursor-pointer"
        >
          <LogOut size={15} />
          Sign out
        </button>
      </div>
    </div>
  )

  return (
    <main className="min-h-screen bg-[var(--cream)] text-[var(--ink)]">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 bg-[var(--ink)] lg:block">
          <div className="sticky top-0 h-screen">{sidebarContent}</div>
        </aside>

        {/* Mobile Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
            <aside className="relative z-10 w-64 bg-[var(--ink)] h-full">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="absolute right-3 top-4 text-stone-300 hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#eadfd2] bg-white/90 px-4 backdrop-blur-md sm:px-7">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="rounded-lg border border-stone-200 p-2 text-stone-700 lg:hidden cursor-pointer"
              >
                <Menu size={18} />
              </button>
              <div>
                <h2 className="m-0 text-base font-black text-[var(--ink)] capitalize">
                  {NAV_ITEMS.find((i) => i.id === tab)?.label}
                </h2>
                <p className="m-0 text-[11px] text-stone-500">
                  {profile ? `${profile.vehicle_type} · ${profile.license_plate || 'No plate'}` : 'Loading rider...'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {profile?.verification_status === 'APPROVED' && (
                <button
                  type="button"
                  onClick={() => void handleToggleOnline()}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                    isOnline
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${isOnline ? 'bg-white animate-pulse' : 'bg-stone-500'}`} />
                  {isOnline ? 'Online' : 'Offline'}
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadAll(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                <RefreshCw size={13} /> Refresh
              </button>
            </div>
          </header>

          {/* Page Body */}
          <div className="flex-1 p-4 sm:p-7">
            <div className="mx-auto max-w-7xl space-y-6">
              {error && (
                <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700 border border-red-200">
                  {error}
                </div>
              )}

              {loading ? (
                <div className="rounded-2xl border border-[#eadfd2] bg-white p-12 text-center text-sm text-stone-400">
                  Loading rider portal...
                </div>
              ) : profile && profile.verification_status !== 'APPROVED' && !profile.is_verified ? (
                <div className="rounded-2xl border border-[#eadfd2] bg-white p-8 space-y-4">
                  <div className="flex items-center gap-3">
                    {profile.verification_status === 'PENDING' ? (
                      <Clock size={28} className="text-amber-600 shrink-0" />
                    ) : (
                      <ShieldAlert size={28} className="text-red-600 shrink-0" />
                    )}
                    <div>
                      <h2 className="text-lg font-black text-[var(--ink)] m-0">
                        {profile.verification_status === 'PENDING'
                          ? 'Application Under Admin Verification'
                          : 'Application Rejected'}
                      </h2>
                      <p className="text-xs text-stone-500 m-0 mt-0.5">
                        {profile.verification_status === 'PENDING'
                          ? 'An admin is reviewing your bike, license, and photo details. You will be able to accept deliveries once approved.'
                          : profile.rejection_reason || 'Please contact support or update your details.'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* DASHBOARD OVERVIEW TAB */}
                  {tab === 'dashboard' && (
                    <div className="space-y-7">
                      <div>
                        <p className="m-0 text-xs font-bold uppercase tracking-[.16em] text-[var(--red)]">
                          Rider overview
                        </p>
                        <h1 className="mt-2 font-[family-name:var(--display)] text-4xl">Dashboard</h1>
                        <p className="mb-0 mt-2 text-sm text-stone-500">
                          Track available pickups, active deliveries, and your earnings.
                        </p>
                      </div>

                      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <StatCard label="Available pickups" value={String(readyOrders.length)} icon={ClipboardList} tone="bg-orange-100 text-orange-700" />
                        <StatCard label="Active deliveries" value={String(activeOrders.length)} icon={Activity} tone="bg-sky-100 text-sky-700" />
                        <StatCard label="Completed" value={String(completedOrders.length)} icon={CheckCircle2} tone="bg-violet-100 text-violet-700" />
                        <StatCard label="Total earnings" value={formatCurrency(earnings)} icon={CircleDollarSign} tone="bg-emerald-100 text-emerald-700" />
                      </section>

                      <section className="overflow-hidden rounded-2xl border border-[#eadfd2] bg-white">
                        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
                          <div>
                            <h2 className="m-0 text-lg">Ready &amp; Active Orders</h2>
                            <p className="mb-0 mt-1 text-sm text-stone-500">Orders ready for pickup or currently assigned to you.</p>
                          </div>
                          <button type="button" onClick={() => setTab('orders')} className="text-sm font-bold text-[var(--red)] cursor-pointer">
                            Manage deliveries
                          </button>
                        </div>
                        {readyOrders.length + activeOrders.length === 0 ? (
                          <div className="p-8 text-center text-sm text-stone-400">No active or ready orders right now.</div>
                        ) : (
                          <div className="divide-y divide-stone-100">
                            {[...activeOrders, ...readyOrders].slice(0, 5).map((o) => (
                              <div key={o.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                                <div className="min-w-28">
                                  <p className="m-0 font-bold">#CH-{o.id}</p>
                                  <p className="mb-0 mt-1 text-xs text-stone-500">{formatDateTime(o.created_at)}</p>
                                </div>
                                <p className="m-0 min-w-0 flex-1 truncate text-sm text-stone-600">
                                  {o.restaurant?.name || `Restaurant #${o.restaurant_id}`} → {o.delivery_address}
                                </p>
                                <strong className="text-sm">{formatCurrency(o.delivery_fee)}</strong>
                                <OrderStatusBadge status={o.status} />
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    </div>
                  )}

                  {/* DELIVERIES TAB */}
                  {tab === 'orders' && (
                    <div className="space-y-8">
                      <section className="space-y-3">
                        <h2 className="text-sm font-bold uppercase tracking-wider text-stone-500 m-0">
                          Active Deliveries ({activeOrders.length})
                        </h2>
                        {activeOrders.length === 0 ? (
                          <div className="bg-white rounded-2xl border border-[#eadfd2] p-6 text-center text-xs text-stone-400">
                            No active deliveries right now.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {activeOrders.map((o) => {
                              const restLat = o.restaurant?.latitude || o.delivery_lat - 0.01
                              const restLng = o.restaurant?.longitude || o.delivery_lng - 0.01
                              const t = simProgress[o.id] ?? (o.status === 'PICKED_UP' ? 0.2 : 0)
                              const curLat = restLat + (o.delivery_lat - restLat) * t
                              const curLng = restLng + (o.delivery_lng - restLng) * t
                              const distM = Math.round(distanceMeters(curLat, curLng, o.delivery_lat, o.delivery_lng))
                              const within100m = distM <= 100

                              return (
                              <div key={o.id} className="bg-white rounded-2xl border-2 border-[var(--red)]/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-black text-sm text-[var(--red)]">#CH-{o.id}</span>
                                    <OrderStatusBadge status={o.status} />
                                    {o.payment?.method === 'COD' ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                                        <Banknote size={11} /> Collect COD: {formatCurrency(o.total)}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                                        <Wallet size={11} /> Paid Online
                                      </span>
                                    )}
                                    {o.status === 'PICKED_UP' && (
                                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                        within100m ? 'bg-emerald-100 text-emerald-800' : 'bg-purple-100 text-purple-800'
                                      }`}>
                                        {within100m ? `${distM}m away · Ready to deliver` : `${distM}m from customer`}
                                      </span>
                                    )}
                                  </div>
                                  <p className="font-bold text-sm text-stone-900 m-0">
                                    {o.restaurant?.name || `Restaurant #${o.restaurant_id}`} → {o.customer?.display_name || 'Customer'}
                                  </p>
                                  <p className="text-xs text-stone-600 m-0 flex items-center gap-1">
                                    <MapPin size={12} className="text-[var(--red)] shrink-0" />
                                    {o.delivery_address}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <a
                                    href={`https://www.google.com/maps/dir/?api=1&destination=${o.delivery_lat},${o.delivery_lng}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50"
                                  >
                                    <Navigation size={13} /> Map
                                  </a>
                                  {o.status === 'ASSIGNED' && (
                                    <button
                                      type="button"
                                      disabled={updatingId === o.id}
                                      onClick={() => void handleStatusChange(o.id, 'PICKED_UP')}
                                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                    >
                                      <PackageCheck size={14} /> Mark Picked Up
                                    </button>
                                  )}
                                  {o.status === 'PICKED_UP' && (
                                    <button
                                      type="button"
                                      disabled={updatingId === o.id || !within100m}
                                      title={within100m ? 'Complete delivery' : 'Move within 100m of customer to complete'}
                                      onClick={() => void handleStatusChange(o.id, 'DELIVERED')}
                                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      <CheckCircle2 size={14} /> {within100m ? 'Mark Delivered' : 'Approaching (<100m)'}
                                    </button>
                                  )}
                                </div>
                              </div>
                              )
                            })}
                          </div>
                        )}
                      </section>

                      <section className="space-y-3">
                        <h2 className="text-sm font-bold uppercase tracking-wider text-stone-500 m-0">
                          Available Pickups ({readyOrders.length})
                        </h2>
                        {readyOrders.length === 0 ? (
                          <div className="bg-white rounded-2xl border border-[#eadfd2] p-6 text-center text-xs text-stone-400">
                            No orders ready for pickup yet.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {readyOrders.map((o) => (
                              <div key={o.id} className="bg-white rounded-2xl border border-[#eadfd2] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-black text-sm text-[var(--red)]">#CH-{o.id}</span>
                                    <OrderStatusBadge status={o.status} />
                                    <span className="text-xs font-bold text-stone-700">Fee: {formatCurrency(o.delivery_fee)}</span>
                                  </div>
                                  <p className="font-bold text-sm text-stone-900 m-0">
                                    {o.restaurant?.name || `Restaurant #${o.restaurant_id}`}
                                  </p>
                                  <p className="text-xs text-stone-600 m-0 flex items-center gap-1">
                                    <MapPin size={12} className="text-[var(--red)] shrink-0" />
                                    {o.delivery_address}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={updatingId === o.id}
                                  onClick={() => void handleStatusChange(o.id, 'ASSIGNED')}
                                  className="px-4 py-2 rounded-xl bg-[var(--red)] hover:bg-[#b83b20] text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
                                >
                                  Claim Delivery
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    </div>
                  )}

                  {/* HISTORY TAB */}
                  {tab === 'history' && (
                    <section className="space-y-3">
                      <h2 className="text-sm font-bold uppercase tracking-wider text-stone-500 m-0">
                        Completed Deliveries ({completedOrders.length})
                      </h2>
                      {completedOrders.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-[#eadfd2] p-8 text-center text-xs text-stone-400">
                          No completed deliveries yet.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {completedOrders.map((o) => (
                            <div key={o.id} className="bg-white rounded-2xl border border-[#eadfd2] px-5 py-4 flex items-center justify-between text-xs">
                              <div>
                                <span className="font-black text-[var(--red)] mr-2">#CH-{o.id}</span>
                                <span className="font-semibold text-stone-800">{o.restaurant?.name || `Restaurant #${o.restaurant_id}`}</span>
                                <span className="text-stone-400 ml-2">{formatDateTime(o.created_at)}</span>
                              </div>
                              <span className="font-bold text-emerald-700">{formatCurrency(o.delivery_fee)} earned</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {/* PROFILE TAB */}
                  {tab === 'profile' && profile && (
                    <section className="rounded-2xl border border-[#eadfd2] bg-white p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="m-0 text-lg font-black">Rider Profile &amp; Availability</h2>
                          <p className="m-0 text-xs text-stone-500">
                            Toggle your availability to receive pickup requests.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleToggleOnline()}
                          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
                            isOnline
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
                          }`}
                        >
                          <span className={`h-2 w-2 rounded-full ${isOnline ? 'bg-white animate-pulse' : 'bg-stone-500'}`} />
                          {isOnline ? 'Online (Available)' : 'Offline'}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                          <span className="text-stone-400 block">Vehicle</span>
                          <strong className="text-stone-800">{profile.vehicle_type} · {profile.license_plate || '—'}</strong>
                        </div>
                        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                          <span className="text-stone-400 block">License Number</span>
                          <strong className="text-stone-800">{profile.license_number || '—'}</strong>
                        </div>
                        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                          <span className="text-stone-400 block">Citizenship / ID</span>
                          <strong className="text-stone-800">{profile.citizenship_number || '—'}</strong>
                        </div>
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}

function StatCard({ label, value, icon: Icon, tone }: { label: string; value: string; icon: LucideIcon; tone: string }) {
  return (
    <article className="rounded-2xl border border-[#eadfd2] bg-white p-5">
      <div className={`grid h-10 w-10 place-items-center rounded-xl ${tone}`}>
        <Icon size={20} />
      </div>
      <p className="mb-1 mt-4 text-sm text-stone-500">{label}</p>
      <strong className="text-2xl">{value}</strong>
    </article>
  )
}
