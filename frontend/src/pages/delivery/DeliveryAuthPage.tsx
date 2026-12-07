import { useEffect, useState, type FormEvent } from 'react'
import { Bike, AlertCircle, Upload, CheckCircle2 } from 'lucide-react'
import type { Route } from '../../App'
import { useAuth } from '../../hooks/useAuth'
import { deliveryLogin, deliveryRegister, updateDeliveryDetails } from '../../api/deliveryApi'

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Failed to read image'))
    reader.readAsDataURL(file)
  })
}

export function DeliveryAuthPage({
  mode,
  navigate,
}: {
  mode: 'login' | 'register'
  navigate: (to: Route) => void
}) {
  const { user } = useAuth()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phone, setPhone] = useState('')
  const [vehicleType, setVehicleType] = useState<'BIKE' | 'SCOOTER' | 'BICYCLE'>('BIKE')

  useEffect(() => {
    if (mode === 'register' && user) {
      if (user.display_name && !displayName) setDisplayName(user.display_name)
      if (user.email && !email) setEmail(user.email)
      if (user.phone && !phone) setPhone(user.phone)
    }
  }, [mode, user, displayName, email, phone])
  const [licensePlate, setLicensePlate] = useState('')
  const [licenseNumber, setLicenseNumber] = useState('')
  const [citizenshipNumber, setCitizenshipNumber] = useState('')
  const [profilePhotoUrl, setProfilePhotoUrl] = useState('')
  const [licenseImageUrl, setLicenseImageUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (mode === 'login') {
        await deliveryLogin(email.trim(), password)
        navigate('/delivery/dashboard')
      } else {
        await deliveryRegister({
          display_name: displayName.trim(),
          email: email.trim(),
          password: user ? 'customer-session' : password,
          phone: phone.trim(),
          vehicle_type: vehicleType,
          license_plate: licensePlate.trim(),
        })
        await updateDeliveryDetails({
          vehicle_type: vehicleType,
          license_plate: licensePlate.trim(),
          license_number: licenseNumber.trim(),
          citizenship_number: citizenshipNumber.trim(),
          profile_photo_url: profilePhotoUrl.trim(),
          license_image_url: licenseImageUrl.trim(),
        })
        navigate('/delivery/dashboard')
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#fffaf4] pt-24 pb-16 px-4 flex items-center justify-center">
      <div className="w-full max-w-lg bg-white rounded-3xl border border-[var(--line)] shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--red)]/10 text-[var(--red)]">
            <Bike size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-black text-[var(--ink)] m-0" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
              {mode === 'login' ? 'Delivery Rider Sign In' : 'Become a Delivery Rider'}
            </h1>
            <p className="text-xs text-[var(--muted)] m-0 mt-0.5">
              {mode === 'login'
                ? 'Sign in to view available pickups and active deliveries.'
                : 'Submit your bike, license, and photo for admin verification.'}
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {mode === 'register' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Full Name</label>
                  <input
                    required
                    readOnly={Boolean(user)}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ram Bahadur"
                    className={`w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)] ${user ? 'bg-stone-100 text-stone-500 cursor-not-allowed' : ''}`}
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Phone Number</label>
                  <input
                    required
                    readOnly={Boolean(user)}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className={`w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)] ${user ? 'bg-stone-100 text-stone-500 cursor-not-allowed' : ''}`}
                  />
                </div>
              </div>
            </>
          )}

          <div className={`grid grid-cols-1 ${mode === 'register' && user ? '' : 'sm:grid-cols-2'} gap-3`}>
            <div className="space-y-1">
              <label className="font-bold text-stone-700">Email</label>
              <input
                type="email"
                required
                readOnly={mode === 'register' && Boolean(user)}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rider@chulo.com"
                className={`w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)] ${mode === 'register' && user ? 'bg-stone-100 text-stone-500 cursor-not-allowed' : ''}`}
              />
            </div>
            {!(mode === 'register' && user) && (
              <div className="space-y-1">
                <label className="font-bold text-stone-700">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)]"
                />
              </div>
            )}
          </div>

          {mode === 'register' && (
            <div className="pt-2 border-t border-stone-100 space-y-3">
              <p className="font-black text-stone-800 uppercase tracking-wider text-[11px] m-0">
                Vehicle & Verification Details
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Vehicle Type</label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value as 'BIKE' | 'SCOOTER' | 'BICYCLE')}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 bg-white outline-none focus:border-[var(--red)]"
                  >
                    <option value="BIKE">Motorbike</option>
                    <option value="SCOOTER">Scooter</option>
                    <option value="BICYCLE">Bicycle</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Vehicle / Plate Number</label>
                  <input
                    required
                    value={licensePlate}
                    onChange={(e) => setLicensePlate(e.target.value)}
                    placeholder="Ba 12 Pa 3456"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Driving License Number</label>
                  <input
                    required
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                    placeholder="01-06-12345678"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Citizenship / National ID</label>
                  <input
                    required
                    value={citizenshipNumber}
                    onChange={(e) => setCitizenshipNumber(e.target.value)}
                    placeholder="12-01-75-01234"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-[var(--red)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-stone-700">Profile Photo</label>
                  <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 px-3 py-3 cursor-pointer hover:bg-stone-50">
                    {profilePhotoUrl ? <CheckCircle2 size={14} className="text-emerald-600" /> : <Upload size={14} className="text-stone-400" />}
                    <span className="text-stone-600 font-semibold">
                      {profilePhotoUrl ? 'Photo attached' : 'Upload photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0]
                        if (f) setProfilePhotoUrl(await fileToDataUrl(f))
                      }}
                    />
                  </label>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-stone-700">License Photo</label>
                  <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 px-3 py-3 cursor-pointer hover:bg-stone-50">
                    {licenseImageUrl ? <CheckCircle2 size={14} className="text-emerald-600" /> : <Upload size={14} className="text-stone-400" />}
                    <span className="text-stone-600 font-semibold">
                      {licenseImageUrl ? 'License attached' : 'Upload license'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0]
                        if (f) setLicenseImageUrl(await fileToDataUrl(f))
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[var(--red)] text-white font-bold text-sm hover:bg-[#b83b20] transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In to Delivery Portal'
                : 'Submit Application for Verification'}
          </button>
        </form>

        <div className="text-center text-xs text-stone-500">
          {mode === 'login' ? (
            <>
              Want to deliver with Chulo?{' '}
              <button
                type="button"
                onClick={() => navigate('/delivery/register')}
                className="font-bold text-[var(--red)] hover:underline cursor-pointer"
              >
                Apply as a Rider
              </button>
            </>
          ) : (
            <>
              Already registered?{' '}
              <button
                type="button"
                onClick={() => navigate('/delivery/login')}
                className="font-bold text-[var(--red)] hover:underline cursor-pointer"
              >
                Sign In
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  )
}

