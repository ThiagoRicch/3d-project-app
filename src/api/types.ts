// Tipos que espelham as respostas da API (3d-project-api).

export type Role = 'ADMIN' | 'CUSTOMER'

export interface UserView {
  id: number
  name: string
  email: string
  role: Role
  emailVerified: boolean
  twoFactorEnabled: boolean
  twoFactorPending: boolean
}

export interface AuthResponse {
  accessToken: string
  expiresIn: number
  user: UserView
}

export interface Category {
  id: number
  slug: string
  name: string
  section: Section
}

export type Section = 'notebooks' | 'pens' | 'art' | 'office' | 'bags'

export interface Product {
  id: number
  sku: string
  name: string
  description: string
  priceCents: number
  stock: number
  categorySlug: string
  categoryName: string
  section: Section
  imageUrl: string | null
  active: boolean
}

export interface Page<T> {
  items: T[]
  page: number
  totalPages: number
  total: number
}

export interface StoreInfo {
  name: string
  openHour: number
  closeHour: number
  open: boolean
  freeShippingThresholdCents: number
  shippingRegions: { name: string; priceCents: number }[]
  preparationNotice: string
  lowStockThreshold?: number
  /** false = a API recusa pedidos (sem pagamento real). Ausente em APIs antigas = ligado. */
  checkoutEnabled?: boolean
  /** false = cadastro e recuperação de senha desligados (sem e-mail real). */
  signupEnabled?: boolean
}

export interface Quote {
  regionName: string
  shippingCents: number
  freeShipping: boolean
  freeThresholdCents: number
  missingForFreeCents: number
}

export type OrderStatus = 'PENDING_PAYMENT' | 'PAID' | 'PREPARED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED'
export type PaymentMethod = 'PIX' | 'CARD'

export interface OrderItem {
  productId: number
  name: string
  unitPriceCents: number
  quantity: number
}

export interface OrderView {
  id: number
  status: OrderStatus
  paymentMethod: PaymentMethod
  subtotalCents: number
  shippingCents: number
  totalCents: number
  shippingRegion: string
  address: {
    recipient: string
    cep: string
    street: string
    number: string
    complement: string | null
    district: string
    city: string
    state: string
  }
  trackingCode: string | null
  shippingMethod: string | null
  createdAt: string
  expiresAt: string | null
  paidAt: string | null
  preparedAt: string | null
  shippedAt: string | null
  deliveredAt: string | null
  cancelledAt: string | null
  cancelReason: string | null
  items: OrderItem[]
  history: { status: OrderStatus; at: string; actor: string | null; note: string | null }[]
  payment: { status: string; method: string; pixCode: string | null; simulated: boolean } | null
  customerName: string | null
  customerEmail: string | null
}

export interface Today {
  date: string
  counter: { count: number; revenueCents: number }
  online: { count: number; revenueCents: number }
  totalCount: number
  totalCents: number
  payment: { pixCount: number; pixCents: number; cardCount: number; cardCents: number }
  topProducts: { name: string; units: number }[]
  ordersToPrepare: number
  ordersPendingPayment: number
  hourly: { hour: number; count: number; revenueCents: number }[]
  generatedAt: string
}

export interface Day {
  date: string
  counterCents: number
  onlineCents: number
  counterCount: number
  onlineCount: number
}

export interface Environment {
  now: string
  timezone: string
  sunrise: string
  sunset: string
  raining: boolean
  precipitationMm: number
  location: string
  temperatureC: number | null
  weatherCode: number
  description: string
  source: string
  storeOpen: boolean
  openHour: number
  closeHour: number
  storeName: string
}

export interface ShippingRegion {
  id: number
  name: string
  states: string | null
  cepFrom: string | null
  cepTo: string | null
  priceCents: number
  active: boolean
  sortOrder: number
}

export interface Settings {
  storeName: string
  openHour: number
  closeHour: number
  freeShippingThresholdCents: number
  simulatorSpeed: number
  lowStockThreshold: number
  preparationNotice: string
}

export interface AuditRow {
  id: number
  at: string
  actor: string | null
  action: string
  target: string | null
  details: string | null
  ip: string | null
  requestId: string | null
}

export interface SessionRow {
  id: string
  createdAt: string
  ip: string | null
  userAgent: string | null
  current: boolean
}

// ---- eventos em tempo real (SSE) ----
export type LiveEvent =
  | {
      type: 'counter_sale'
      data: {
        id: number
        at: string
        paymentMethod: 'PIX' | 'CARD'
        totalCents: number
        archetype: Archetype
        items: { name: string; section: Section; quantity: number }[]
      }
    }
  | { type: 'visitor'; data: { at: string; archetype: Archetype; sections: Section[] } }
  | { type: 'order_paid'; data: { orderId: number; at: string; paymentMethod: PaymentMethod; totalCents: number; itemCount: number } }
  | { type: 'order_status'; data: { orderId: number; status: OrderStatus; at: string } }

export type Archetype = 'STUDENT' | 'PARENT' | 'PROFESSIONAL' | 'ARTIST' | 'CURIOUS'
