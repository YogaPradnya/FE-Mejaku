import type {
  MenuItem,
  PortionOption,
  AddonOption,
  SpiceOption,
  Order,
  CartItem,
  SelectedItemConfig,
  PrepStatus,
  PaymentStatus,
} from '@/types'
import { getApiBaseUrl } from '@/api/client'
import { ENV } from '@/config/env'

/**
 * Gambar pengganti netral saat foto menu dari backend kosong / gagal dimuat.
 * Inline SVG agar tidak bergantung ke layanan gambar eksternal.
 */
export const FALLBACK_FOOD_IMAGE =
  'data:image/svg+xml;charset=UTF-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="#F5ECE1"/><g fill="none" stroke="#C2410C" stroke-width="14" opacity="0.55"><circle cx="400" cy="270" r="110"/><path d="M400 200v140M330 270h140M355 225l90 90M445 225l-90 90"/></g><text x="400" y="440" text-anchor="middle" font-family="sans-serif" font-size="36" font-weight="bold" fill="#78716C">MejaKu</text></svg>`
  )

// Backward-compat untuk import lama.
const DEFAULT_FOOD_IMAGE = FALLBACK_FOOD_IMAGE

/**
 * Normalisasi URL foto menu dari backend.
 * Backend mengirim `image` (URL Cloudinary penuh) atau null.
 * - URL absolut (http/https/data:/blob:) dipakai apa adanya.
 * - Path relatif (/storage/...) digabung dengan origin API.
 * - Kosong / tidak valid -> null (pemanggil memakai fallback).
 */
export function resolveBackendImage(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const v = value.trim()
  if (!v) return null
  if (/^(https?:\/\/|data:|blob:)/i.test(v)) return v
  if (v.startsWith('//')) return `https:${v}`
  const base = getApiBaseUrl().replace(/\/api\/?$/, '')
  if (v.startsWith('/')) return `${base}${v}`
  return `${base}/${v}`
}

/** Dipakai di @error pada <img> menu: ganti ke placeholder bila URL BE mati. */
export function handleMenuImgError(e: Event): void {
  const el = e.target as HTMLImageElement | null
  if (el && el.src !== FALLBACK_FOOD_IMAGE) el.src = FALLBACK_FOOD_IMAGE
}

function formatWibTime(value?: string | null): string | undefined {
  if (!value) return undefined
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return undefined
  const time = date.toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${time.replace('.', ':')} WIB`
}

function mapPaymentMethod(rawMethod?: string | null): 'qris' | 'bank_va' | 'cashier' {
  switch (rawMethod) {
    case 'bank_transfer':
      return 'bank_va'
    case 'cashier':
      return 'cashier'
    case 'qris':
    case 'midtrans':
    case 'e_wallet':
    default:
      return 'qris'
  }
}

function paymentMethodLabel(rawMethod?: string | null, fallbackLabel?: string | null): string {
  if (fallbackLabel) return fallbackLabel
  switch (rawMethod) {
    case 'bank_transfer':
      return 'Transfer Bank / VA'
    case 'cashier':
      return 'Kasir'
    case 'qris':
      return 'QRIS'
    case 'e_wallet':
      return 'Dompet Digital'
    case 'midtrans':
      return 'Midtrans'
    default:
      return 'QRIS'
  }
}

export function transformBackendMenuItem(raw: any): MenuItem {
  const portions: PortionOption[] = Array.isArray(raw.portions) && raw.portions.length > 0
    ? raw.portions.map((p: any) => ({
        id: String(p.id ?? p.name),
        name: p.name || 'Porsi Biasa',
        description: p.description || (String(p.name || '').toLowerCase().includes('jumbo') ? 'Ukuran porsi lebih besar' : 'Ukuran porsi standar'),
        price: Number(p.surcharge ?? p.price ?? p.extra_price ?? 0),
      }))
    : [
        {
          id: '1',
          name: 'Porsi Biasa',
          description: 'Ukuran porsi standar',
          price: 0,
        },
      ]

  const spiceSource: any[] | null = Array.isArray(raw.spice_levels)
    ? raw.spice_levels
    : Array.isArray(raw.spices)
      ? raw.spices
      : Array.isArray(raw.spiceLevels)
        ? raw.spiceLevels
        : null
  const spices: SpiceOption[] = spiceSource && spiceSource.length > 0
    ? spiceSource.map((s: any) => ({
        id: String(s.id ?? s.name),
        name: s.name,
        badge: s.level === 1 || s.sort_order === 2 ? 'Direkomendasikan' : undefined,
      }))
    : (raw.has_spice_option ? [
        { id: '1', name: 'Tidak Pedas' },
        { id: '2', name: 'Sedang', badge: 'Direkomendasikan' },
        { id: '3', name: 'Pedas' },
        { id: '4', name: 'Sangat Pedas' },
      ] : [
        { id: '1', name: 'Standar' },
      ])

  const addons: AddonOption[] = Array.isArray(raw.addons)
    ? raw.addons.map((a: any) => ({
        id: String(a.id ?? a.name),
        name: a.name,
        price: Number(a.price ?? a.surcharge ?? 0),
      }))
    : []

  const merchantName = typeof raw.merchant === 'object' && raw.merchant !== null
    ? (raw.merchant.name || 'Mitra MejaKu')
    : (typeof raw.merchant === 'string' && raw.merchant ? raw.merchant : (raw.merchant_name || 'Mitra MejaKu'))

  const img = resolveBackendImage(raw.image ?? raw.image_url ?? raw.imageUrl) || DEFAULT_FOOD_IMAGE
  const gallerySource: unknown = Array.isArray(raw.gallery)
    ? raw.gallery
    : Array.isArray(raw.images)
      ? raw.images
      : null
  const gallery = Array.isArray(gallerySource) && gallerySource.length > 0
    ? (gallerySource as any[]).map((g: any) => resolveBackendImage(typeof g === 'string' ? g : (g?.url ?? g?.image)) || img)
    : [img]

  const ratingValue = raw.rating ?? raw.average_rating ?? raw.avg_rating ?? raw.avgRating ?? 5.0
  const reviewsValue = raw.rating_count ?? raw.ratings_count ?? raw.reviews_count ?? raw.reviewsCount ?? raw.total_reviews ?? 0

  return {
    id: String(raw.id),
    slug: raw.slug || `menu-${raw.id}`,
    name: raw.name,
    merchant: merchantName,
    merchantBadge: raw.merchant_badge || raw.merchantBadge || 'Pujasera',
    rating: Number(ratingValue),
    reviewsCount: Number(reviewsValue),
    basePrice: Number(raw.base_price ?? raw.basePrice ?? raw.price ?? 0),
    description: raw.description || 'Hidangan lezat disajikan hangat langsung ke meja Anda.',
    badge: raw.badge || (Number(ratingValue) >= 4.8 ? 'POPULER' : undefined),
    image: img,
    gallery,
    portions,
    spices,
    addons,
    category: raw.category || raw.category_slug || raw.categorySlug || 'makanan-utama',
  }
}

export function transformBackendOrder(raw: any): Order {
  const orderNum = raw.order_number || String(raw.id || '')
  const orderItems: CartItem[] = Array.isArray(raw.items)
    ? raw.items.map((it: any, idx: number) => {
        const menuItem = it.menu_item || {}
        const portion: PortionOption = it.portion
          ? {
              id: String(it.portion.id),
              name: it.portion.name,
              description: it.portion.description || 'Ukuran porsi standar',
              price: Number(it.portion.surcharge || it.portion.price || 0),
            }
          : { id: '1', name: 'Porsi Biasa', description: 'Ukuran porsi standar', price: 0 }
        const spice: SpiceOption = it.spice_level
          ? { id: String(it.spice_level.id), name: it.spice_level.name }
          : { id: '1', name: 'Standar' }
        const addons: AddonOption[] = Array.isArray(it.addons)
          ? it.addons.map((a: any) => ({ id: String(a.id), name: a.name, price: Number(a.price || 0) }))
          : []
        const quantity = Number(it.quantity || 1)
        const unitPrice = Number(it.unit_price ?? it.price ?? 0)
        const lineTotal = Number(it.line_total ?? (unitPrice * quantity))

        return {
          cartId: `server-${menuItem.id || idx}-${idx}`,
          itemId: String(menuItem.id || idx + 1),
          slug: menuItem.slug || `menu-${menuItem.id || idx + 1}`,
          name: menuItem.name || 'Menu',
          merchant: menuItem.merchant?.name || 'Mitra MejaKu',
          image: resolveBackendImage(menuItem.image ?? menuItem.image_url) || DEFAULT_FOOD_IMAGE,
          basePrice: unitPrice,
          portion,
          spice,
          addons,
          quantity,
          unitPrice,
          subtotal: lineTotal,
          customerNote: it.notes || '',
        }
      })
    : []

  const firstItem: SelectedItemConfig = orderItems.length > 0
    ? {
        itemId: orderItems[0].itemId,
        name: orderItems[0].name,
        merchant: orderItems[0].merchant,
        image: orderItems[0].image,
        basePrice: orderItems[0].basePrice,
        portion: orderItems[0].portion,
        spice: orderItems[0].spice,
        addons: orderItems[0].addons,
        quantity: orderItems[0].quantity,
        unitPrice: orderItems[0].unitPrice,
        subtotal: orderItems[0].subtotal,
      }
    : {
        itemId: '1',
        name: 'Menu',
        merchant: 'Mitra MejaKu',
        image: DEFAULT_FOOD_IMAGE,
        basePrice: 0,
        portion: { id: '1', name: 'Porsi Biasa', description: 'Ukuran porsi standar', price: 0 },
        spice: { id: '1', name: 'Standar' },
        addons: [],
        quantity: 1,
        unitPrice: 0,
        subtotal: 0,
      }

  const isTakeAway = raw.delivery_type === 'take_away'
  const tableCode = isTakeAway ? 'TAKEAWAY' : raw.table?.code || ''
  const floorNum = parseInt(String(raw.table?.floor || '1').replace(/\D/g, ''), 10) || 1
  const payment = raw.payment || {}
  const rawPaymentMethod = payment.method || raw.payment_method

  return {
    id: orderNum,
    orderNumber: `#${orderNum}`,
    paymentCode: payment.payment_code || orderNum.replace(/-/g, ''),
    createdAt: raw.created_at || new Date().toISOString(),
    expiresAt: payment.expires_at || raw.expires_at || new Date(Date.now() + 18 * 60 * 1000).toISOString(),
    merchant: orderItems[0]?.merchant || 'Mitra MejaKu',
    table: {
      tableNumber: tableCode,
      floor: floorNum,
      isVerified: true,
      isTakeAway,
    },
    fulfillment: isTakeAway ? 'take_away' : raw.delivery_type === 'delivery' ? 'delivery' : 'dine_in',
    customerName: raw.customer_name || undefined,
    item: firstItem,
    items: orderItems,
    customerNote: raw.notes || '',
    promoCode: raw.promo_code || undefined,
    pricing: {
      subtotal: Number(raw.subtotal || 0),
      serviceFee: Number(raw.service_fee || 0),
      taxRate: Number(raw.tax_rate ?? ENV.taxRate),
      tax: Number(raw.tax || 0),
      discount: Number(raw.discount || 0),
      total: Number(raw.total || 0),
    },
    paymentMethod: mapPaymentMethod(rawPaymentMethod),
    paymentMethodLabel: paymentMethodLabel(rawPaymentMethod, payment.method_label),
    paymentStatus: (raw.payment_status as PaymentStatus) || 'pending',
    prepStatus: (raw.preparation_status as PrepStatus) || 'received',
    paymentTimestamp: formatWibTime(payment.paid_at),
  }
}

