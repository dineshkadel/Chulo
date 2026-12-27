import { useCallback, useEffect, useState } from 'react'
import { Bike, Clock, Eye, Search, ShoppingBag, X } from 'lucide-react'
import type { Order, OrderStatus } from '../../../types/order'
import { OrderStatusBadge } from '../../order/OrderStatusBadge'
import { getAdminOrders, updateAdminOrderStatus } from '../../../api/adminApi'

const ALL_STATUSES: (OrderStatus | 'ALL')[] = ['ALL', 'PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'CANCELLED', 'REJECTED']
const money = new Intl.NumberFormat('en-NP', { maximumFractionDigits: 0 })

export function AdminOrdersTab() {
  const [orders, setOrders] = useState<Order[]>([])
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus | 'ALL'>('ALL')
  const [search, setSearch] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [actingId, setActingId] = useState<number | null>(null)
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const result = await getAdminOrders(selectedStatus === 'ALL' ? undefined : selectedStatus)
      setOrders(result.orders)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load orders')
    } finally {
      setLoading(false)
    }
  }, [selectedStatus])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = orders.filter((o) =>
    [String(o.id), o.customer?.display_name, o.restaurant?.name, o.delivery_person?.full_name]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(search.toLowerCase()))
  )

  const override = async (id: number, status: OrderStatus) => {
    try {
      setActingId(id)
      const order = await updateAdminOrderStatus(id, status)
      setOrders((current) => current.map((o) => (o.id === id ? order : o)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update order')
    } finally {
      setActingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="m-0 text-lg font-bold">Master Order Management</h2>
          <p className="m-0 text-xs text-stone-500">Live order records from all restaurants</p>
        </div>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            placeholder="Order, customer, restaurant…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 w-64 rounded-xl border border-stone-200 bg-white pl-9 pr-3 text-xs"
          />
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
        {ALL_STATUSES.map((status) => (
          <button
            key={status}
            onClick={() => setSelectedStatus(status)}
            className={`shrink-0 rounded-xl px-3 py-2 font-bold cursor-pointer ${
              selectedStatus === status
                ? 'bg-[var(--red)] text-white'
                : 'border border-stone-200 bg-white text-stone-600'
            }`}
          >
            {status}{' '}
            <span className="ml-1 opacity-70">
              {status === 'ALL' ? orders.length : orders.filter((o) => o.status === status).length}
            </span>
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#eadfd2] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#fffaf4] text-[11px] uppercase text-stone-500">
              <tr>
                <th className="p-4">Order</th>
                <th>Customer</th>
                <th>Restaurant</th>
                <th>Rider</th>
                <th>Total</th>
                <th>Status</th>
                <th>Created</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((o) => (
                <tr key={o.id}>
                  <td className="p-4 font-mono font-bold">#{o.id}</td>
                  <td>
                    <b>{o.customer?.display_name || '—'}</b>
                    <br />
                    <span className="text-stone-400">{o.customer?.phone}</span>
                  </td>
                  <td>{o.restaurant?.name || '—'}</td>
                  <td>{o.delivery_person?.full_name || <span className="italic text-stone-400">Unassigned</span>}</td>
                  <td>
                    <b>Rs.{money.format(o.total)}</b>
                    <br />
                    <span className="text-stone-400">Fee Rs.{money.format(o.delivery_fee)}</span>
                  </td>
                  <td>
                    <OrderStatusBadge status={o.status} />
                  </td>
                  <td className="text-stone-500">{new Date(o.created_at).toLocaleString()}</td>
                  <td className="p-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewingOrder(o)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                      >
                        <Eye size={13} /> View
                      </button>
                      {!['DELIVERED', 'CANCELLED', 'REJECTED'].includes(o.status) && (
                        <button
                          disabled={actingId === o.id}
                          onClick={() => void override(o.id, 'CANCELLED')}
                          className="rounded-lg bg-red-100 px-2 py-1 font-bold text-red-700 disabled:opacity-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-stone-400">
                    <ShoppingBag className="mx-auto mb-2" />
                    No orders found.
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-stone-400">
                    Loading orders…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Report Modal */}
      {viewingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2.5">
                <h3 className="m-0 text-lg font-black text-[var(--ink)]">Order #{viewingOrder.id} Report</h3>
                <OrderStatusBadge status={viewingOrder.status} />
              </div>
              <button
                type="button"
                onClick={() => setViewingOrder(null)}
                className="rounded-full p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Rider Details */}
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-stone-700">
                <Bike size={14} className="text-[var(--red)]" /> Rider Details
              </div>
              {viewingOrder.delivery_person ? (
                <div className="grid grid-cols-2 gap-2 pt-1 text-stone-600">
                  <div>
                    <span className="text-stone-400 block">Name</span>
                    <strong className="text-stone-900">{viewingOrder.delivery_person.full_name}</strong>
                  </div>
                  <div>
                    <span className="text-stone-400 block">Phone</span>
                    <strong className="text-stone-900">{viewingOrder.delivery_person.phone || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-stone-400 block">Vehicle</span>
                    <strong className="text-stone-900">{viewingOrder.delivery_person.vehicle_type}</strong>
                  </div>
                  <div>
                    <span className="text-stone-400 block">Plate</span>
                    <strong className="text-stone-900">{viewingOrder.delivery_person.license_plate || '—'}</strong>
                  </div>
                </div>
              ) : (
                <p className="m-0 text-stone-400 italic">No rider assigned yet.</p>
              )}
            </div>

            {/* Timeline */}
            <div className="rounded-2xl border border-stone-200 p-4 space-y-3 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-stone-700">
                <Clock size={14} className="text-[var(--red)]" /> Order Timeline (Accepted to Delivery)
              </div>
              {viewingOrder.status_history && viewingOrder.status_history.length > 0 ? (
                <div className="space-y-2.5 border-l-2 border-stone-200 pl-3.5">
                  {viewingOrder.status_history.map((h) => (
                    <div key={h.id} className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-stone-900">{h.status}</strong>
                        <span className="text-[11px] text-stone-400">
                          {new Date(h.created_at).toLocaleString()}
                        </span>
                      </div>
                      {h.notes && <p className="m-0 text-[11px] text-stone-500">{h.notes}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="m-0 text-stone-400">
                  Placed on {new Date(viewingOrder.created_at).toLocaleString()}
                </p>
              )}
            </div>

            {/* Total Amounts */}
            <div className="rounded-2xl border border-stone-200 bg-[#fffaf4] p-4 space-y-1.5 text-xs">
              <div className="flex justify-between text-stone-600">
                <span>Items Subtotal</span>
                <span>Rs.{money.format(viewingOrder.subtotal)}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Delivery Fee</span>
                <span>Rs.{money.format(viewingOrder.delivery_fee)}</span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-2 text-sm font-black text-stone-900">
                <span>Total Amount</span>
                <span className="text-[var(--red)]">Rs.{money.format(viewingOrder.total)}</span>
              </div>
              {viewingOrder.payment && (
                <div className="pt-1 text-[11px] text-stone-500">
                  Payment: <strong>{viewingOrder.payment.method}</strong> · {viewingOrder.payment.status}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
