import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Ban,
  Bike,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react'
import {
  adminCreateDeliveryPerson,
  adminDeleteDeliveryPerson,
  adminListDeliveryPersons,
  adminToggleSuspendDeliveryPerson,
  adminUpdateDeliveryPerson,
  adminVerifyDeliveryPerson,
  type AdminDeliveryPersonItem,
} from '../../../api/deliveryApi'

type RiderFormState = {
  display_name: string
  email: string
  password: string
  phone: string
  vehicle_type: 'BIKE' | 'SCOOTER' | 'BICYCLE'
  license_plate: string
  license_number: string
  citizenship_number: string
}

const emptyForm: RiderFormState = {
  display_name: '',
  email: '',
  password: '',
  phone: '',
  vehicle_type: 'BIKE',
  license_plate: '',
  license_number: '',
  citizenship_number: '',
}

export function AdminDeliveryPersonsTab() {
  const [riders, setRiders] = useState<AdminDeliveryPersonItem[]>([])
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actingId, setActingId] = useState<number | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<RiderFormState>(emptyForm)
  const [saving, setSaving] = useState(false)

  const loadRiders = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const list = await adminListDeliveryPersons(filter)
      setRiders(list)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load delivery riders')
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => {
    void loadRiders()
  }, [loadRiders])

  const handleVerify = async (id: number, status: 'APPROVED' | 'REJECTED') => {
    let reason: string | undefined
    if (status === 'REJECTED') {
      reason = window.prompt('Enter rejection reason (optional):') ?? undefined
    }
    try {
      setActingId(id)
      await adminVerifyDeliveryPerson(id, status, reason)
      await loadRiders()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update verification')
    } finally {
      setActingId(null)
    }
  }

  const handleToggleSuspend = async (id: number) => {
    try {
      setActingId(id)
      await adminToggleSuspendDeliveryPerson(id)
      await loadRiders()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to toggle suspend')
    } finally {
      setActingId(null)
    }
  }

  const handleDelete = async (id: number, name: string) => {
    if (!window.confirm(`Delete delivery rider "${name}"?`)) return
    try {
      setActingId(id)
      await adminDeleteDeliveryPerson(id)
      await loadRiders()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete rider')
    } finally {
      setActingId(null)
    }
  }

  const openAdd = () => {
    setForm(emptyForm)
    setEditingId(null)
    setModalMode('add')
  }

  const openEdit = (r: AdminDeliveryPersonItem) => {
    const vt = (r.vehicle_type === 'SCOOTER' || r.vehicle_type === 'BICYCLE' ? r.vehicle_type : 'BIKE')
    setForm({
      display_name: r.display_name || '',
      email: r.email || '',
      password: '',
      phone: r.phone || '',
      vehicle_type: vt,
      license_plate: r.license_plate || '',
      license_number: r.license_number || '',
      citizenship_number: r.citizenship_number || '',
    })
    setEditingId(r.id)
    setModalMode('edit')
  }

  const handleSaveForm = async (e: FormEvent) => {
    e.preventDefault()
    try {
      setSaving(true)
      setError(null)
      if (modalMode === 'add') {
        await adminCreateDeliveryPerson(form)
      } else if (modalMode === 'edit' && editingId !== null) {
        await adminUpdateDeliveryPerson(editingId, {
          display_name: form.display_name,
          phone: form.phone,
          vehicle_type: form.vehicle_type,
          license_plate: form.license_plate,
          license_number: form.license_number,
          citizenship_number: form.citizenship_number,
        })
      }
      setModalMode(null)
      await loadRiders()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save rider')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-[var(--ink)] m-0" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
            Delivery Riders & Verification
          </h2>
          <p className="text-xs text-stone-500 m-0 mt-1">
            Approve, add, edit, suspend, or remove delivery riders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                filter === tab
                  ? 'bg-[var(--ink)] text-white'
                  : 'bg-white border border-[var(--line)] text-stone-600 hover:bg-stone-50'
              }`}
            >
              {tab}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void loadRiders()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            <RefreshCw size={13} /> Refresh
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--red)] text-white text-xs font-bold hover:bg-[#b83b20] cursor-pointer"
          >
            <Plus size={14} /> Add Rider
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-[var(--line)] p-10 text-center text-xs text-stone-400">
          Loading delivery riders...
        </div>
      ) : riders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[var(--line)] p-10 text-center text-xs text-stone-400">
          No delivery riders found in this category.
        </div>
      ) : (
        <div className="space-y-4">
          {riders.map((r) => {
            const isExpanded = expandedId === r.id
            return (
              <div
                key={r.id}
                className="bg-white rounded-2xl border border-[var(--line)] p-5 space-y-4 shadow-xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {r.profile_photo_url ? (
                      <img
                        src={r.profile_photo_url}
                        alt={r.display_name}
                        className="h-12 w-12 rounded-xl object-cover border border-stone-200"
                      />
                    ) : (
                      <div className="grid h-12 w-12 place-items-center rounded-xl bg-stone-100 text-stone-500">
                        <Bike size={20} />
                      </div>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-base text-stone-900 m-0">
                          {r.display_name || `Rider #${r.id}`}
                        </h3>
                        {r.verification_status === 'APPROVED' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            <ShieldCheck size={11} /> APPROVED
                          </span>
                        )}
                        {r.verification_status === 'PENDING' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            <Clock size={11} /> PENDING
                          </span>
                        )}
                        {r.verification_status === 'REJECTED' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-bold">
                            <XCircle size={11} /> REJECTED
                          </span>
                        )}
                        {!r.is_active && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-200 text-stone-700 text-[10px] font-bold">
                            <Ban size={11} /> SUSPENDED
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-500 m-0 mt-0.5">
                        {r.email} · {r.phone || 'No phone'} · {r.vehicle_type}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : r.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--line)] bg-white text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      Details
                    </button>
                    {r.verification_status !== 'APPROVED' && (
                      <button
                        type="button"
                        disabled={actingId === r.id}
                        onClick={() => void handleVerify(r.id, 'APPROVED')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 size={13} /> Approve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold cursor-pointer"
                    >
                      <Pencil size={13} /> Edit
                    </button>
                    <button
                      type="button"
                      disabled={actingId === r.id}
                      onClick={() => void handleToggleSuspend(r.id)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60 ${
                        r.is_active
                          ? 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      <Ban size={13} /> {r.is_active ? 'Suspend' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      disabled={actingId === r.id}
                      onClick={() => void handleDelete(r.id, r.display_name || `Rider #${r.id}`)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-3 border-t border-stone-100 space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-100">
                        <span className="text-stone-400 block">Vehicle</span>
                        <strong className="text-stone-800">{r.vehicle_type}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-100">
                        <span className="text-stone-400 block">Plate Number</span>
                        <strong className="text-stone-800">{r.license_plate || '—'}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-100">
                        <span className="text-stone-400 block">License Number</span>
                        <strong className="text-stone-800">{r.license_number || '—'}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-100">
                        <span className="text-stone-400 block">Citizenship / ID</span>
                        <strong className="text-stone-800">{r.citizenship_number || '—'}</strong>
                      </div>
                    </div>

                    {r.license_image_url && (
                      <div>
                        <span className="text-[11px] font-bold text-stone-500 block mb-1.5">
                          Submitted License Document
                        </span>
                        <img
                          src={r.license_image_url}
                          alt="License"
                          className="max-h-40 rounded-xl border border-stone-200 object-contain"
                        />
                      </div>
                    )}

                    {r.rejection_reason && (
                      <p className="text-xs text-red-700 bg-red-50 rounded-xl px-3 py-2 m-0">
                        <strong>Rejection Reason:</strong> {r.rejection_reason}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-[var(--ink)] m-0">
                {modalMode === 'add' ? 'Add Delivery Rider' : 'Edit Delivery Rider'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="text-stone-400 hover:text-stone-700 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-stone-700">Full Name</label>
                <input
                  required
                  value={form.display_name}
                  onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 outline-none focus:border-[var(--red)]"
                />
              </div>

              {modalMode === 'add' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-stone-700">Email</label>
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 outline-none focus:border-[var(--red)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-stone-700">Password</label>
                    <input
                      type="password"
                      placeholder="Rider@1234"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 outline-none focus:border-[var(--red)]"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Phone</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 outline-none focus:border-[var(--red)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Vehicle Type</label>
                  <select
                    value={form.vehicle_type}
                    onChange={(e) => setForm({ ...form, vehicle_type: e.target.value as 'BIKE' | 'SCOOTER' | 'BICYCLE' })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 bg-white outline-none focus:border-[var(--red)]"
                  >
                    <option value="BIKE">Motorbike</option>
                    <option value="SCOOTER">Scooter</option>
                    <option value="BICYCLE">Bicycle</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Plate Number</label>
                  <input
                    value={form.license_plate}
                    onChange={(e) => setForm({ ...form, license_plate: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 outline-none focus:border-[var(--red)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">License Number</label>
                  <input
                    value={form.license_number}
                    onChange={(e) => setForm({ ...form, license_number: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 outline-none focus:border-[var(--red)]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-stone-700">Citizenship / National ID</label>
                <input
                  value={form.citizenship_number}
                  onChange={(e) => setForm({ ...form, citizenship_number: e.target.value })}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 outline-none focus:border-[var(--red)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 rounded-xl border border-stone-200 font-bold text-stone-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[var(--red)] text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : modalMode === 'add' ? 'Create Rider' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
