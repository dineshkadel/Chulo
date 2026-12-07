import { useEffect, useState } from 'react'
import { CheckCircle2, XCircle, RefreshCw, ArrowRight } from 'lucide-react'
import type { Route } from '../App'
import { verifyEsewaPayment, type PaymentStatusResult } from '../api/payments'
import { formatCurrency } from '../utils/format'

export function PaymentSuccessPage({ navigate }: { navigate: (to: Route) => void }) {
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying')
  const [payment, setPayment] = useState<PaymentStatusResult | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const data = params.get('data')

    if (!data) {
      setStatus('error')
      setErrorMsg('Missing eSewa payment verification data.')
      return
    }

    verifyEsewaPayment(data)
      .then((res) => {
        setPayment(res)
        if (res.status === 'COMPLETED') {
          setStatus('success')
        } else {
          setStatus('error')
          setErrorMsg('Payment was not marked complete by eSewa.')
        }
      })
      .catch((err: unknown) => {
        setStatus('error')
        setErrorMsg(err instanceof Error ? err.message : 'Failed to verify payment')
      })
  }, [])

  return (
    <main className="min-h-[75vh] bg-[#fffaf4] pt-28 pb-16 px-4 flex items-center justify-center">
      <div className="max-w-md w-full bg-white rounded-3xl border border-[var(--line)] shadow-lg p-8 text-center space-y-5">
        {status === 'verifying' && (
          <>
            <RefreshCw size={48} className="animate-spin text-emerald-600 mx-auto" />
            <h1 className="text-2xl font-black text-[var(--ink)]" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
              Verifying eSewa Payment...
            </h1>
            <p className="text-sm text-[var(--muted)]">
              Please wait while we confirm your transaction with eSewa.
            </p>
          </>
        )}

        {status === 'success' && payment && (
          <>
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 size={36} />
            </div>
            <h1 className="text-2xl font-black text-[var(--ink)]" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
              Payment Successful!
            </h1>
            <p className="text-sm text-[var(--muted)]">
              Your eSewa payment for Order <strong className="text-[var(--ink)]">#CH-{payment.order_id}</strong> has been confirmed.
            </p>

            <div className="bg-stone-50 rounded-2xl border border-stone-200 p-4 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-stone-500">Amount Paid</span>
                <span className="font-bold text-stone-900">{formatCurrency(payment.amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Method</span>
                <span className="font-bold text-emerald-700">eSewa Wallet</span>
              </div>
              {payment.transaction_code && (
                <div className="flex justify-between">
                  <span className="text-stone-500">eSewa Ref Code</span>
                  <span className="font-mono font-bold text-stone-800">{payment.transaction_code}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="w-full py-3.5 rounded-xl bg-[var(--red)] text-white font-bold text-sm hover:bg-[#b83b20] transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              Track Your Order <ArrowRight size={16} />
            </button>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <XCircle size={36} />
            </div>
            <h1 className="text-2xl font-black text-[var(--ink)]" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
              Verification Issue
            </h1>
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
              {errorMsg || 'We could not verify this eSewa payment.'}
            </p>
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="w-full py-3 rounded-xl bg-stone-800 text-white font-bold text-sm hover:bg-stone-900 transition-colors cursor-pointer"
            >
              Back to My Orders
            </button>
          </>
        )}
      </div>
    </main>
  )
}

