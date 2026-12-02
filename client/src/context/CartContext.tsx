import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ProductKind } from '../types'

export interface CartItem {
  kind: ProductKind
  id: string
  slug: string
  title: string
  price: number
  coverUrl: string | null
}

interface CartContextValue {
  items: CartItem[]
  total: number
  add: (item: CartItem) => void
  remove: (kind: ProductKind, id: string) => void
  clear: () => void
  has: (kind: ProductKind, id: string) => boolean
}

const STORAGE_KEY = 'asap_sky_cart'
const CartContext = createContext<CartContextValue | null>(null)

function loadCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is CartItem =>
        typeof item === 'object' &&
        item !== null &&
        (item.kind === 'beat' || item.kind === 'kit') &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.price === 'number',
    )
  } catch {
    return []
  }
}

/** The shopping cart, kept in localStorage. Prices are re-checked by the server at checkout. */
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(loadCart)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      // Storage can be unavailable; the cart still works for this visit.
    }
  }, [items])

  const add = useCallback((item: CartItem) => {
    setItems((current) =>
      current.some((existing) => existing.kind === item.kind && existing.id === item.id)
        ? current
        : [...current, item],
    )
  }, [])

  const remove = useCallback((kind: ProductKind, id: string) => {
    setItems((current) => current.filter((item) => !(item.kind === kind && item.id === id)))
  }, [])

  const clear = useCallback(() => setItems([]), [])

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      total: items.reduce((sum, item) => sum + item.price, 0),
      add,
      remove,
      clear,
      has: (kind, id) => items.some((item) => item.kind === kind && item.id === id),
    }),
    [items, add, remove, clear],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart(): CartContextValue {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used inside CartProvider')
  return context
}
