import { useEffect, useState, useCallback, useRef } from 'react'
import L from 'leaflet'
import {
  CheckCircle2,
  Clock,
  ChefHat,
  Bike,
  PackageCheck,
  AlertCircle,
  XCircle,
  RefreshCw,
  Phone,
  MapPin,
  Utensils,
  Wallet,
  Banknote,
} from 'lucide-react'
import { getOrder, cancelOrder } from '../../api/orders'
import { initiateEsewaPayment, selectCashOnDelivery, submitEsewaForm } from '../../api/payments'
import type { Order, OrderStatus } from '../../types/order'
import { OrderStatusBadge } from './OrderStatusBadge'
import { formatCurrency, formatDateTime } from '../../utils/format'

interface OrderTrackerModalProps {
  orderId: number
  onClose: () => void
  onOrderUpdated?: (order: Order) => void
}

const LIFECYCLE_STEPS: { status: OrderStatus; label: string; desc: string; icon: typeof Clock }[] = [
  { status: 'PLACED', label: 'Placed', desc: 'Waiting for restaurant confirmation', icon: Clock },
  { status: 'ACCEPTED', label: 'Accepted', desc: 'Restaurant confirmed your order', icon: CheckCircle2 },
  { status: 'PREPARING', label: 'Cooking', desc: 'Freshly preparing your dishes', icon: ChefHat },
  { status: 'READY', label: 'Ready', desc: 'Food is packed and ready', icon: PackageCheck },
  { status: 'ASSIGNED', label: 'Rider Assigned', desc: 'Delivery partner on the way to pickup', icon: Bike },
  { status: 'PICKED_UP', label: 'On The Way', desc: 'Rider is heading to your doorstep', icon: Bike },
  { status: 'DELIVERED', label: 'Delivered', desc: 'Enjoy your meal!', icon: CheckCircle2 },
]

export function OrderTrackerModal({ orderId, onClose, onOrderUpdated }: OrderTrackerModalProps) {
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [polling, setPolling] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [showCancelPrompt, setShowCancelPrompt] = useState(false)
  const [payingMethod, setPayingMethod] = useState<'ESEWA' | 'COD' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (order?.status !== 'PLACED') return
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [order?.status])

  const handlePayWithEsewa = async () => {
    try {
      setPayingMethod('ESEWA')
      setError(null)
      const res = await initiateEsewaPayment(orderId)
      submitEsewaForm(res.form)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to start eSewa payment')
      setPayingMethod(null)
    }
  }

  const handleSelectCOD = async () => {
    try {
      setPayingMethod('COD')
      setError(null)
      await selectCashOnDelivery(orderId)
      await fetchCurrentOrder(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to select Cash on Delivery')
    } finally {
      setPayingMethod(null)
    }
  }

  const fetchCurrentOrder = useCallback(async (isPolling = false) => {
    try {
      if (isPolling) setPolling(true)
      const data = await getOrder(orderId)
      setOrder(data)
      setError(null)
      if (onOrderUpdated) onOrderUpdated(data)
    } catch (err: unknown) {
      if (!isPolling) {
        setError(err instanceof Error ? err.message : 'Unable to load order status')
      }
    } finally {
      setLoading(false)
      setPolling(false)
    }
  }, [orderId, onOrderUpdated])

  // Polling every 5 seconds while active
  useEffect(() => {
    fetchCurrentOrder(false)
    const interval = setInterval(() => {
      // If order is delivered, cancelled or rejected, stop active polling
      fetchCurrentOrder(true)
    }, 5000)
    return () => clearInterval(interval)
  }, [fetchCurrentOrder])

  const handleCancel = async () => {
    try {
      setCancelling(true)
      setError(null)
      const updated = await cancelOrder(orderId, cancelReason || 'Customer requested cancellation')
      setOrder(updated)
      setShowCancelPrompt(false)
      if (onOrderUpdated) onOrderUpdated(updated)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to cancel order')
    } finally {
      setCancelling(false)
    }
  }

  // Calculate current active step index in lifecycle
  const currentStatus = order?.status || 'PLACED'
  const isTerminalNegative = currentStatus === 'CANCELLED' || currentStatus === 'REJECTED'
  const activeStepIndex = LIFECYCLE_STEPS.findIndex((s) => s.status === currentStatus)

  // Customer can cancel ONLY before ACCEPTED (i.e. strictly when PLACED)
  const canCancel = currentStatus === 'PLACED'
  const isPayableStage =
    currentStatus === 'ACCEPTED' ||
    currentStatus === 'PREPARING' ||
    currentStatus === 'READY' ||
    currentStatus === 'ASSIGNED' ||
    currentStatus === 'PICKED_UP'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-stone-200 flex items-center justify-between bg-[#fffbf6]">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="font-black text-xl text-[var(--ink)]" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
                Order Tracking #CH-{orderId}
              </h3>
              {order && <OrderStatusBadge status={order.status} />}
              {polling && (
                <span className="inline-flex items-center text-[10px] text-stone-400 gap-1 font-semibold">
                  <RefreshCw size={11} className="animate-spin text-[var(--red)]" />
                  Live
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500 mt-1">
              {order ? `From ${order.restaurant?.name || 'Restaurant'}` : 'Connecting to live status...'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-stone-200 hover:bg-stone-100 flex items-center justify-center text-stone-500 font-bold"
          >
            ✕
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-4 bg-red-50 border border-red-200 text-red-800 rounded-2xl text-xs flex items-center gap-2">
              <AlertCircle size={16} className="text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="text-center py-16">
              <RefreshCw size={32} className="animate-spin text-[var(--red)] mx-auto mb-3" />
              <p className="text-sm font-bold text-stone-700">Fetching live order status...</p>
            </div>
          ) : !order ? (
            <div className="text-center py-12 text-sm text-stone-500">
              Order not found.
            </div>
          ) : (
            <>
              {/* Stepper or Negative Alert */}
              {isTerminalNegative ? (
                <div className={`p-5 rounded-2xl border ${currentStatus === 'CANCELLED' ? 'bg-stone-50 border-stone-300' : 'bg-red-50 border-red-200'}`}>
                  <div className="flex items-center gap-3">
                    <XCircle size={28} className={currentStatus === 'CANCELLED' ? 'text-stone-500' : 'text-red-600'} />
                    <div>
                      <h4 className="font-bold text-base text-stone-900">
                        {currentStatus === 'CANCELLED' ? 'Order Cancelled' : 'Order Declined by Restaurant'}
                      </h4>
                      <p className="text-xs text-stone-600 mt-0.5">
                        {currentStatus === 'CANCELLED'
                          ? 'This order was cancelled before kitchen preparation.'
                          : order.status_history?.find((h) => h.status === 'REJECTED')?.notes ||
                            'The restaurant did not accept this order within the 10-minute window.'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                /* ─── VISUAL ORDER LIFECYCLE STEPPER ─── */
                <div className="bg-[#fffdfa] rounded-2xl border border-stone-200 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--red)]">
                      Order Journey
                    </span>
                    <span className="text-xs text-stone-500">
                      Estimated delivery: ~{order.estimated_delivery_min || 30} mins
                    </span>
                  </div>

                  {/* Horizontal / Vertical Stepper */}
                  <div className="space-y-4">
                    {LIFECYCLE_STEPS.map((step, idx) => {
                      const Icon = step.icon
                      const isCompleted = activeStepIndex > idx
                      const isCurrent = activeStepIndex === idx

                      return (
                        <div key={step.status} className="flex items-start gap-3.5 relative">
                          {/* Vertical line connecting steps */}
                          {idx < LIFECYCLE_STEPS.length - 1 && (
                            <div
                              className={`absolute left-4 top-8 bottom-0 w-0.5 -mb-4 transition-colors ${isCompleted ? 'bg-emerald-500' : 'bg-stone-200'
                                }`}
                            />
                          )}

                          {/* Node Icon */}
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 z-10 transition-all ${isCompleted
                                ? 'bg-emerald-500 text-white shadow-xs'
                                : isCurrent
                                  ? 'bg-[var(--red)] text-white ring-4 ring-red-100 shadow-sm animate-pulse'
                                  : 'bg-stone-100 text-stone-400 border border-stone-200'
                              }`}
                          >
                            <Icon size={16} />
                          </div>

                          {/* Label and description */}
                          <div className="min-w-0 flex-1 pt-0.5">
                            <div className="flex items-center justify-between">
                              <h5
                                className={`text-sm font-bold ${isCurrent ? 'text-[var(--red)]' : isCompleted ? 'text-emerald-900' : 'text-stone-400'
                                  }`}
                              >
                                {step.label}
                              </h5>
                              {isCurrent && (
                                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-red-100 text-[var(--red)]">
                                  Current Status
                                </span>
                              )}
                              {isCompleted && (
                                <span className="text-[10px] font-bold text-emerald-600">
                                  Completed ✓
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-stone-500 mt-0.5">{step.desc}</p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* ─── PAYMENT SECTION (eSewa & Cash on Delivery once accepted) ─── */}
              {currentStatus === 'PLACED' && (() => {
                const deadlineMs = new Date(order.created_at).getTime() + 10 * 60 * 1000
                const remainingSec = Math.max(0, Math.floor((deadlineMs - nowMs) / 1000))
                const mins = Math.floor(remainingSec / 60)
                const secs = remainingSec % 60
                const countdown = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
                return (
                  <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/70 text-xs text-amber-900 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Clock size={16} className="text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold m-0">Waiting for restaurant acceptance</p>
                        <p className="m-0 mt-0.5 text-amber-800">
                          Orders not accepted within 10 minutes are automatically rejected. Once accepted, you can pay with <strong>eSewa</strong> or <strong>Cash on Delivery</strong>.
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-xs px-2.5 py-1 rounded-lg bg-amber-200/70 text-amber-950">
                      {remainingSec > 0 ? countdown : '00:00'}
                    </span>
                  </div>
                )
              })()}

              {!isTerminalNegative && currentStatus !== 'PLACED' && (
                <div className="p-5 rounded-2xl border border-stone-200 bg-[#fffdfa] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                      <Wallet size={14} className="text-[var(--red)]" /> Payment Method
                    </span>
                    {order.payment?.status === 'COMPLETED' ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                        Paid ({order.payment.method === 'COD' ? 'Cash on Delivery' : 'eSewa'})
                      </span>
                    ) : order.payment?.method === 'COD' ? (
                      <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                        Cash on Delivery Selected
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-red-100 text-[var(--red)] text-[11px] font-bold animate-pulse">
                        Payment Required
                      </span>
                    )}
                  </div>

                  {order.payment?.status === 'COMPLETED' ? (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                        <span>
                          <strong>{formatCurrency(order.payment.amount)}</strong> paid via{' '}
                          {order.payment.method === 'COD' ? 'Cash on Delivery' : 'eSewa'}
                          {order.payment.transaction_code ? ` (Ref: ${order.payment.transaction_code})` : ''}
                        </span>
                      </div>
                    </div>
                  ) : order.payment?.method === 'COD' ? (
                    <div className="space-y-2.5">
                      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                        <Banknote size={16} className="text-amber-600 shrink-0" />
                        <span>
                          Please keep <strong>{formatCurrency(order.total)}</strong> ready to pay the delivery rider in cash.
                        </span>
                      </div>
                      {isPayableStage && (
                        <button
                          type="button"
                          onClick={handlePayWithEsewa}
                          disabled={payingMethod !== null}
                          className="text-xs font-bold text-emerald-700 hover:text-emerald-800 underline cursor-pointer disabled:opacity-50"
                        >
                          {payingMethod === 'ESEWA' ? 'Redirecting to eSewa...' : 'Switch to eSewa Online Payment'}
                        </button>
                      )}
                    </div>
                  ) : isPayableStage ? (
                    <div className="space-y-3">
                      <p className="text-xs text-stone-600 m-0">
                        The restaurant has accepted your order! Choose how you would like to pay <strong>{formatCurrency(order.total)}</strong>:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={handlePayWithEsewa}
                          disabled={payingMethod !== null}
                          className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {payingMethod === 'ESEWA' ? (
                            <RefreshCw size={14} className="animate-spin" />
                          ) : (
                            <Wallet size={14} />
                          )}
                          {payingMethod === 'ESEWA' ? 'Redirecting...' : 'Pay with eSewa'}
                        </button>
                        <button
                          type="button"
                          onClick={handleSelectCOD}
                          disabled={payingMethod !== null}
                          className="py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {payingMethod === 'COD' ? (
                            <RefreshCw size={14} className="animate-spin" />
                          ) : (
                            <Banknote size={14} />
                          )}
                          {payingMethod === 'COD' ? 'Confirming...' : 'Cash on Delivery'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}

              {/* ─── LIVE ROUTE MAP (Restaurant + Customer Pins) ─── */}
              <OrderRouteMap order={order} />

              {/* Delivery Partner Details (Shown when ASSIGNED / PICKED_UP / DELIVERED) */}
              {order.delivery_person && (
                <div className="p-4 bg-purple-50 rounded-2xl border border-purple-200 space-y-2">
                  <span className="text-xs font-bold text-purple-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Bike size={14} /> Your Delivery Partner
                  </span>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-sm text-purple-950">{order.delivery_person.full_name}</p>
                      <p className="text-xs text-purple-800">
                        {order.delivery_person.vehicle_type}
                        {order.delivery_person.license_plate ? ` • ${order.delivery_person.license_plate}` : ''} • Rating: ⭐ {order.delivery_person.avg_rating.toFixed(1)}
                      </p>
                    </div>
                    <a
                      href={`tel:${order.delivery_person.phone}`}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 text-white font-bold text-xs hover:bg-purple-700 shadow-xs"
                    >
                      <Phone size={13} />
                      Call ({order.delivery_person.phone})
                    </a>
                  </div>
                </div>
              )}

              {/* Delivery Address */}
              <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200/80 flex items-start gap-3">
                <MapPin size={18} className="text-[var(--red)] shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <span className="font-bold text-stone-900 block">Delivery Address</span>
                  <p className="text-stone-600">{order.delivery_address}</p>
                  {order.special_notes && (
                    <p className="text-amber-800 italic mt-1">Delivery note: {order.special_notes}</p>
                  )}
                </div>
              </div>

              {/* Order Items Receipt Snapshot */}
              <div>
                <h4 className="font-bold text-sm text-stone-900 mb-3 flex items-center gap-1.5">
                  <Utensils size={15} /> Ordered Dishes
                </h4>
                <div className="border border-stone-200 rounded-2xl overflow-hidden divide-y divide-stone-100">
                  {order.items?.map((item) => (
                    <div key={item.id || item.menu_item_id} className="p-3.5 flex items-center justify-between text-sm bg-white">
                      <div>
                        <span className="font-bold text-stone-900">{item.name}</span>
                        <span className="text-xs text-stone-500 ml-2">× {item.quantity}</span>
                        {item.special_instructions && (
                          <p className="text-xs text-amber-700 italic mt-0.5">
                            Note: {item.special_instructions}
                          </p>
                        )}
                      </div>
                      <span className="font-bold text-stone-800">
                        {formatCurrency(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bill breakdown */}
              <div className="bg-[#fffbf6] p-4 rounded-2xl border border-[#eadfd2] space-y-2 text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal:</span>
                  <span>{formatCurrency(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>Delivery Fee:</span>
                  <span>{formatCurrency(order.delivery_fee)}</span>
                </div>
                {order.tax > 0 && (
                  <div className="flex justify-between text-stone-600">
                    <span>Tax:</span>
                    <span>{formatCurrency(order.tax)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-black text-stone-900 pt-2 border-t border-stone-200">
                  <span>Paid Total:</span>
                  <span className="text-[var(--red)]">{formatCurrency(order.total)}</span>
                </div>
              </div>

              {/* Audit history */}
              {order.status_history && order.status_history.length > 0 && (
                <div className="pt-2">
                  <span className="text-xs font-bold text-stone-400 uppercase tracking-wider block mb-2">
                    Status Updates Log
                  </span>
                  <div className="space-y-1.5 text-xs text-stone-500">
                    {order.status_history.map((h) => (
                      <div key={h.id} className="flex justify-between items-center bg-stone-50 px-3 py-1.5 rounded-lg border border-stone-100">
                        <span className="font-bold text-stone-700">{h.status}</span>
                        <span>{formatDateTime(h.created_at)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer actions */}
        <div className="p-4 border-t border-stone-200 bg-stone-50 flex items-center justify-between gap-3">
          <div>
            {canCancel && !showCancelPrompt && (
              <button
                type="button"
                onClick={() => setShowCancelPrompt(true)}
                className="text-xs font-bold text-red-600 hover:text-red-700 underline"
              >
                Cancel Order
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-900 text-white font-bold text-xs shadow-xs"
            >
              Close
            </button>
          </div>
        </div>

        {/* Inline Cancel Prompt */}
        {showCancelPrompt && (
          <div className="p-4 bg-red-50 border-t border-red-200 space-y-3 animate-in slide-in-from-bottom-2">
            <p className="text-xs font-bold text-red-900">
              Are you sure you want to cancel this order? (Allowed only before kitchen acceptance)
            </p>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Reason for cancellation (optional)..."
              className="w-full bg-white border border-red-300 rounded-xl px-3 py-2 text-xs text-stone-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCancelPrompt(false)}
                className="px-3 py-1.5 text-xs font-bold text-stone-600 hover:text-stone-800"
              >
                Never mind
              </button>
              <button
                type="button"
                onClick={handleCancel}
                disabled={cancelling}
                className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-xs"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function OrderRouteMap({ order }: { order: Order }) {
  const mapRef = useRef<HTMLDivElement>(null)
  const restLat = order.restaurant?.latitude
  const restLng = order.restaurant?.longitude
  const custLat = order.delivery_lat
  const custLng = order.delivery_lng

  const hasRestCoords = Boolean(restLat && restLng && restLat !== 0 && restLng !== 0)
  const hasCustCoords = Boolean(custLat && custLng && custLat !== 0 && custLng !== 0)

  useEffect(() => {
    if (!mapRef.current || (!hasRestCoords && !hasCustCoords)) return

    const centerLat = hasCustCoords ? custLat : restLat!
    const centerLng = hasCustCoords ? custLng : restLng!

    const map = L.map(mapRef.current, {
      center: [centerLat, centerLng],
      zoom: 14,
      zoomControl: true,
      attributionControl: false,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map)

    const points: L.LatLngExpression[] = []

    if (hasRestCoords && restLat && restLng) {
      const restIcon = L.divIcon({
        className: 'tracker-rest-pin',
        html: `<div style="width:30px;height:30px;background:#d97706;border:2px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 8px rgba(0,0,0,0.3);font-size:14px;">🍴</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      })
      L.marker([restLat, restLng], { icon: restIcon })
        .addTo(map)
        .bindPopup(`<b>${order.restaurant?.name || 'Restaurant'}</b><br/>Kitchen Location`)
      points.push([restLat, restLng])
    }

    if (hasCustCoords) {
      const custIcon = L.divIcon({
        className: 'tracker-cust-pin',
        html: `<div style="width:30px;height:30px;background:#d84315;border:2px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 8px rgba(0,0,0,0.3);font-size:14px;">📍</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      })
      L.marker([custLat, custLng], { icon: custIcon })
        .addTo(map)
        .bindPopup(`<b>Delivery Location</b><br/>${order.delivery_address}`)
      points.push([custLat, custLng])
    }

    if (points.length === 2) {
      L.polyline(points, {
        color: '#d84315',
        weight: 2.5,
        opacity: 0.75,
        dashArray: '6, 6',
      }).addTo(map)
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 })
    }

    let riderTimer: ReturnType<typeof setInterval> | null = null
    if (points.length === 2 && restLat && restLng && (order.status === 'ASSIGNED' || order.status === 'PICKED_UP')) {
      const riderIcon = L.divIcon({
        className: 'tracker-rider-pin',
        html: `<div style="width:32px;height:32px;background:#7c3aed;border:2px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(124,58,237,0.45);font-size:15px;">🛵</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      })
      const riderMarker = L.marker([restLat, restLng], { icon: riderIcon, zIndexOffset: 500 })
        .addTo(map)
        .bindPopup(`<b>${order.delivery_person?.full_name || 'Delivery Rider'}</b><br/>On the way`)

      let t = order.status === 'PICKED_UP' ? 0.25 : 0.05
      riderTimer = setInterval(() => {
        t = t >= 1 ? 0.05 : t + 0.008
        const lat = restLat + (custLat - restLat) * t
        const lng = restLng + (custLng - restLng) * t
        riderMarker.setLatLng([lat, lng])
      }, 150)
    }

    const timer = setTimeout(() => map.invalidateSize(), 200)
    return () => {
      clearTimeout(timer)
      if (riderTimer) clearInterval(riderTimer)
      map.remove()
    }
  }, [hasRestCoords, hasCustCoords, restLat, restLng, custLat, custLng, order.restaurant?.name, order.delivery_address, order.status, order.delivery_person?.full_name])

  if (!hasRestCoords && !hasCustCoords) return null

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-stone-700 flex items-center gap-1.5">
          <MapPin size={14} className="text-[var(--red)]" /> Delivery Route Map
        </span>
        <div className="flex items-center gap-3 text-[11px] text-stone-500">
          {hasRestCoords && <span className="flex items-center gap-1">🍴 Kitchen</span>}
          {(order.status === 'ASSIGNED' || order.status === 'PICKED_UP') && (
            <span className="flex items-center gap-1 font-bold text-purple-700">🛵 Rider (Live)</span>
          )}
          {hasCustCoords && <span className="flex items-center gap-1">📍 Your Pin</span>}
        </div>
      </div>
      <div className="rounded-2xl overflow-hidden border border-stone-200 bg-stone-100">
        <div ref={mapRef} className="h-44 w-full z-0" />
      </div>
    </div>
  )
}
