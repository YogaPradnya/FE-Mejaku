/**
 * env.ts - Satu-satunya pintu akses ke environment variable frontend.
 *
 * Semua nilai penting (URL backend, kunci publik Midtrans, tarif)
 * WAJIB dibaca dari sini, bukan hardcode di tiap file.
 *
 * Frontend hanya boleh memakai variabel berprefix `VITE_` (publik, ikut ke bundle).
 * JANGAN taruh server secret (Midtrans SERVER key, GROQ key, APP_KEY, password)
 * di file .env frontend — itu milik backend dan tidak boleh ke-expose ke browser.
 */

function readString(key: string, fallback = ''): string {
  const value = (import.meta.env as Record<string, unknown>)[key]
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  return fallback
}

function readNumber(key: string, fallback: number): number {
  const raw = readString(key, '')
  if (!raw) return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

function readBool(key: string, fallback = false): boolean {
  const raw = readString(key, '').toLowerCase()
  if (!raw) return fallback
  return ['1', 'true', 'yes', 'y'].includes(raw)
}

export const ENV = {
  /** Base URL REST API, mis. http://localhost:8000/api (DEV) atau https://api.mejaku.id/api (PROD). */
  apiBaseUrl: readString('VITE_API_BASE_URL', 'http://localhost:8000/api'),

  /** Izinkan override API via localStorage (hanya untuk debugging lokal). Matikan di production. */
  allowApiOverride: readBool('VITE_ALLOW_API_OVERRIDE', import.meta.env.DEV),

  /** Kunci PUBLIK Midtrans (Mid-client-...). Aman untuk browser. BUKAN server key. */
  midtransClientKey: readString('VITE_MIDTRANS_CLIENT_KEY', ''),
  midtransIsProduction: readBool('VITE_MIDTRANS_IS_PRODUCTION', false),

  /** Tarif fallback saat backend belum mengirim angka (satuan Rupiah / rasio). */
  serviceFee: readNumber('VITE_SERVICE_FEE', 3000),
  taxRate: readNumber('VITE_TAX_RATE', 0.1),
} as const
