import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useToast } from './ToastContext';

const CartContext = createContext(null);
const CART_STORAGE_KEY = 'asap_sky_cart_v2';

export function CartProvider({ children }) {
  const { notify } = useToast();
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items]);

  // Same beat with different licenses = distinct cart items; prevent unintended duplicate of exact beat+license
  const addBeatToCart = useCallback(
    (beat, license) => {
      if (!beat || !license) {
        notify('Please select a valid license before adding a beat to your cart.', 'error');
        return;
      }
      if (license.is_sold || beat.is_exclusive_sold) {
        notify('This exclusive beat or license has already been sold.', 'error');
        return;
      }

      const cartKey = `beat:${beat.id}:${license.id}`;
      setItems((prev) => {
        const exists = prev.find((i) => i.cart_key === cartKey);
        if (exists) {
          notify(`"${beat.title}" (${license.name}) is already in your cart.`, 'info');
          return prev;
        }
        notify(`Added "${beat.title}" — ${license.name} to cart.`, 'success');
        return [
          ...prev,
          {
            cart_key: cartKey,
            item_type: 'beat',
            product_id: beat.id,
            slug: beat.slug,
            title: beat.title,
            artwork_url: beat.artwork_url,
            license_id: license.id,
            license_name: license.name,
            delivery_formats: license.delivery_formats,
            is_exclusive: Boolean(license.is_exclusive),
            unit_price_rwf: Number(license.price_rwf),
            quantity: 1,
          },
        ];
      });
      setIsDrawerOpen(true);
    },
    [notify]
  );

  const addKitToCart = useCallback(
    (kit, qty = 1) => {
      if (!kit || !kit.is_available) {
        notify('This sound kit is currently unavailable.', 'error');
        return;
      }
      const cartKey = `kit:${kit.id}`;
      setItems((prev) => {
        const existing = prev.find((i) => i.cart_key === cartKey);
        if (existing) {
          const nextQty = Math.min(10, existing.quantity + qty);
          notify(`Updated "${kit.title}" quantity in cart.`, 'success');
          return prev.map((i) => (i.cart_key === cartKey ? { ...i, quantity: nextQty } : i));
        }
        notify(`Added "${kit.title}" to cart.`, 'success');
        return [
          ...prev,
          {
            cart_key: cartKey,
            item_type: 'kit',
            product_id: kit.id,
            slug: kit.slug,
            title: kit.title,
            artwork_url: kit.artwork_url,
            license_id: null,
            license_name: 'Royalty-Free Kit License',
            delivery_formats: kit.file_formats || 'ZIP / WAV',
            is_exclusive: false,
            unit_price_rwf: Number(kit.price_rwf),
            quantity: Math.max(1, Math.min(10, qty)),
          },
        ];
      });
      setIsDrawerOpen(true);
    },
    [notify]
  );

  const updateItemQuantity = useCallback((cartKey, quantity) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.cart_key !== cartKey) return item;
        if (item.item_type === 'beat') return { ...item, quantity: 1 };
        return { ...item, quantity: Math.max(1, Math.min(10, Number(quantity) || 1)) };
      })
    );
  }, []);

  const removeFromCart = useCallback((cartKey) => {
    setItems((prev) => prev.filter((i) => i.cart_key !== cartKey));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totalCount = useMemo(
    () => items.reduce((sum, i) => sum + (Number(i.quantity) || 1), 0),
    [items]
  );

  const estimatedSubtotalRwf = useMemo(
    () => items.reduce((sum, i) => sum + Number(i.unit_price_rwf) * Number(i.quantity || 1), 0),
    [items]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        totalCount,
        estimatedSubtotalRwf,
        isDrawerOpen,
        setIsDrawerOpen,
        addBeatToCart,
        addKitToCart,
        updateItemQuantity,
        removeFromCart,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
