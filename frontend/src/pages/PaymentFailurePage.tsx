import { XCircle, ArrowLeft } from 'lucide-react'
import type { Route } from '../App'

export function PaymentFailurePage({ navigate }: { navigate: (to: Route) => void }) {
  return (
    <main className="min-h-[75vh] bg-[#fffaf4] pt-28 pb-16 px-4 flex items-center justify-center">
      <div className="max-w-md w-full bg-white rounded-3xl border border-[var(--line)] shadow-lg p-8 text-center space-y-5">
        <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
          <XCircle size={36} />
        </div>
        <h1 className="text-2xl font-black text-[var(--ink)]" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
          Payment Cancelled or Failed
        </h1>
        <p className="text-sm text-[var(--muted)]">
          Your eSewa payment was not completed. You can retry eSewa payment or choose Cash on Delivery from your order tracker.
        </p>
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="w-full py-3.5 rounded-xl bg-[var(--red)] text-white font-bold text-sm hover:bg-[#b83b20] transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <ArrowLeft size={16} /> Return to My Orders
        </button>
      </div>
    </main>
  )
}

