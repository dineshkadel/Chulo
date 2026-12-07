import { useCallback, useEffect, useState } from 'react'
import { Activity, ArrowUpRight, Bike, DollarSign, ShoppingBag, Soup, Store, UserRound, Users } from 'lucide-react'
import type { AdminTab } from '../AdminSidebar'
import { getAdminDashboard, type AdminDashboardSummary } from '../../../api/adminApi'

interface AdminOverviewTabProps {
  onNavigateTab: (tab: AdminTab) => void
}

const money = new Intl.NumberFormat('en-NP', { maximumFractionDigits: 0 })

export function AdminOverviewTab({ onNavigateTab }: AdminOverviewTabProps) {
  const [data, setData] = useState<AdminDashboardSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setError(null)
      setData(await getAdminDashboard())
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load dashboard')
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const metrics = data ? [
    ['Gross Platform Sales', `Rs.${money.format(data.total_revenue)}`, `${data.total_orders} total orders`, DollarSign, 'bg-emerald-50 text-emerald-700 border-emerald-200', undefined],
    ['Active Orders', String(data.active_orders), 'Preparing or out for delivery', ShoppingBag, 'bg-orange-50 text-orange-700 border-orange-200', 'order'],
    ['Partner Restaurants', String(data.restaurants), `${data.active_restaurants} active`, Store, 'bg-amber-50 text-amber-700 border-amber-200', 'restaurant'],
    ['Delivery Fleet', String(data.riders), `${data.active_riders} active riders`, Bike, 'bg-blue-50 text-blue-700 border-blue-200', 'delivery person'],
    ['Registered Customers', String(data.customers), 'Customer accounts', Users, 'bg-purple-50 text-purple-700 border-purple-200', 'customer'],
  ] as const : []

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-[#1e1209] via-[#2c180d] to-[#140c06] p-6 text-white shadow-xl sm:p-8">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-200"><Activity size={16} className="text-emerald-400" /> Chulo Operations Hub</div>
        <h2 className="mt-2 font-[family-name:var(--display)] text-2xl font-bold sm:text-3xl">Live platform overview</h2>
        <p className="mt-1 text-xs text-orange-100/70 sm:text-sm">Metrics and orders below are loaded directly from the operational database.</p>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {!data && !error && <div className="py-16 text-center text-sm text-stone-500">Loading dashboard data...</div>}

      {data && <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {metrics.map(([label, value, detail, Icon, color, tab]) => (
            <button key={label} type="button" onClick={() => tab && onNavigateTab(tab as AdminTab)} className="rounded-2xl border bg-white p-5 text-left shadow-xs transition-all hover:shadow-md">
              <div className="flex items-center justify-between"><span className="text-xs font-bold text-stone-500">{label}</span><span className={`grid h-8 w-8 place-items-center rounded-xl border ${color}`}><Icon size={16} /></span></div>
              <p className="mt-3 text-2xl font-black text-[var(--ink)]">{value}</p>
              <span className="text-[11px] text-stone-500">{detail}</span>
            </button>
          ))}
        </div>

        <section className="rounded-2xl border border-[#eadfd2] bg-white p-6 shadow-xs">
          <div>
            <h3 className="m-0 text-base font-bold">Quick Links</h3>
            <p className="m-0 text-xs text-stone-500">Jump straight to a management workspace.</p>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <button type="button" onClick={() => onNavigateTab('order')} className="flex items-center gap-3 rounded-xl border border-stone-100 bg-[#fffaf4] p-4 text-left transition-all hover:border-[var(--red)]/40 hover:shadow-sm">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-100 text-orange-700"><ShoppingBag size={18} /></span>
              <span><strong className="block text-sm text-[var(--ink)]">Orders</strong><span className="text-xs text-stone-500">Manage live orders</span></span>
            </button>
            <button type="button" onClick={() => onNavigateTab('delivery person')} className="flex items-center gap-3 rounded-xl border border-stone-100 bg-[#fffaf4] p-4 text-left transition-all hover:border-[var(--red)]/40 hover:shadow-sm">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-100 text-blue-700"><Bike size={18} /></span>
              <span><strong className="block text-sm text-[var(--ink)]">Delivery Persons</strong><span className="text-xs text-stone-500">Monitor the fleet</span></span>
            </button>
            <button type="button" onClick={() => onNavigateTab('menu')} className="flex items-center gap-3 rounded-xl border border-stone-100 bg-[#fffaf4] p-4 text-left transition-all hover:border-[var(--red)]/40 hover:shadow-sm">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 text-amber-700"><Soup size={18} /></span>
              <span><strong className="block text-sm text-[var(--ink)]">Menu</strong><span className="text-xs text-stone-500">Review food catalog</span></span>
            </button>
            <button type="button" onClick={() => onNavigateTab('customer')} className="flex items-center gap-3 rounded-xl border border-stone-100 bg-[#fffaf4] p-4 text-left transition-all hover:border-[var(--red)]/40 hover:shadow-sm">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-purple-100 text-purple-700"><UserRound size={18} /></span>
              <span><strong className="block text-sm text-[var(--ink)]">Customers</strong><span className="text-xs text-stone-500">Manage accounts</span></span>
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-[#eadfd2] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-stone-100 pb-4">
            <div><h3 className="m-0 text-base font-bold">Active Order Flow</h3><p className="m-0 text-xs text-stone-500">Orders currently being prepared or delivered</p></div>
            <button onClick={() => onNavigateTab('order')} className="flex items-center gap-1 text-xs font-bold text-[var(--red)]">Manage orders <ArrowUpRight size={14} /></button>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {data.active_order_flow.map(order => (
              <button key={order.id} type="button" onClick={() => onNavigateTab('order')} className="rounded-xl border border-stone-100 bg-[#fffaf4] p-4 text-left transition-shadow hover:shadow-sm">
                <div className="flex items-center justify-between gap-2"><span className="font-mono text-xs font-black text-[var(--ink)]">#{order.id}</span><span className="rounded-full bg-orange-100 px-2 py-1 text-[10px] font-bold text-orange-800">{order.status.replace('_', ' ')}</span></div>
                <p className="mt-3 truncate text-sm font-bold text-[var(--ink)]">{order.restaurant?.name || 'Restaurant'}</p>
                <p className="mt-1 truncate text-xs text-stone-500">{order.customer?.display_name || 'Customer'}</p>
                <div className="mt-3 flex items-center justify-between text-[11px] text-stone-500"><span>Updated {new Date(order.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><span className="font-bold text-[var(--ink)]">Rs.{money.format(order.total)}</span></div>
              </button>
            ))}
            {data.active_order_flow.length === 0 && <p className="col-span-full py-8 text-center text-sm text-stone-400">No active orders right now.</p>}
          </div>
        </section>

        <section className="rounded-2xl border border-[#eadfd2] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-stone-100 pb-4"><div><h3 className="m-0 text-base font-bold">Recent Platform Orders</h3><p className="m-0 text-xs text-stone-500">Latest orders across all restaurants</p></div><button onClick={() => onNavigateTab('order')} className="flex items-center gap-1 text-xs font-bold text-[var(--red)]">View all <ArrowUpRight size={14} /></button></div>
          <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-xs"><thead className="text-stone-400"><tr><th>Order</th><th>Customer</th><th>Restaurant</th><th>Total</th><th>Status</th><th>Created</th></tr></thead><tbody className="divide-y divide-stone-100">{data.recent_orders.map(order => <tr key={order.id}><td className="py-3 font-mono font-bold">#{order.id}</td><td>{order.customer?.display_name || '-'}</td><td>{order.restaurant?.name || '-'}</td><td className="font-bold">Rs.{money.format(order.total)}</td><td><span className="rounded-full bg-stone-100 px-2 py-1 text-[10px] font-bold">{order.status}</span></td><td className="text-stone-400">{new Date(order.created_at).toLocaleString()}</td></tr>)}{data.recent_orders.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-stone-400">No orders yet.</td></tr>}</tbody></table></div>
        </section>
      </>}
    </div>
  )
}
