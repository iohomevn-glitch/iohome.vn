"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { CartItem } from "@/types/database";

const CART_STORAGE_KEY = "iohome_cart_v1";
const VOUCHER_STORAGE_KEY = "iohome_voucher_v1";

interface CartContextValue {
  items: CartItem[];
  totalCount: number;
  subtotal: number;
  totalWeightGram: number;
  selectedVoucherCode: string;
  setSelectedVoucherCode: (code: string) => void;
  addItem: (item: Omit<CartItem, "key">) => void;
  addItemsBatch: (items: Omit<CartItem, "key">[]) => void;
  updateQty: (key: string, qty: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  hydrated: boolean;
}

const CartContext = createContext<CartContextValue | null>(null);

function makeKey(item: Omit<CartItem, "key">): string {
  return `${item.product_id}__${item.variant_id || "base"}__${
    item.is_addon ? "addon" : "main"
  }`;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [selectedVoucherCode, setSelectedVoucherCodeState] = useState<string>("");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setItems(parsed);
      }
      const savedVoucher = localStorage.getItem(VOUCHER_STORAGE_KEY);
      if (savedVoucher) setSelectedVoucherCodeState(savedVoucher);
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  }, [items, hydrated]);

  const setSelectedVoucherCode = useCallback((code: string) => {
    const clean = code.trim().toUpperCase();
    setSelectedVoucherCodeState(clean);
    try {
      if (clean) {
        localStorage.setItem(VOUCHER_STORAGE_KEY, clean);
      } else {
        localStorage.removeItem(VOUCHER_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  const addItemsBatch = useCallback((incoming: Omit<CartItem, "key">[]) => {
    setItems((prev) => {
      const next = [...prev];
      for (const raw of incoming) {
        const key = makeKey(raw);
        const idx = next.findIndex((x) => x.key === key);
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            quantity: next[idx].quantity + Math.max(1, raw.quantity),
          };
        } else {
          next.push({ ...raw, key, quantity: Math.max(1, raw.quantity) });
        }
      }
      return next;
    });
  }, []);

  const addItem = useCallback(
    (item: Omit<CartItem, "key">) => {
      addItemsBatch([item]);
    },
    [addItemsBatch]
  );

  const updateQty = useCallback((key: string, qty: number) => {
    setItems((prev) => {
      if (qty <= 0) return prev.filter((x) => x.key !== key);
      return prev.map((x) => (x.key === key ? { ...x, quantity: qty } : x));
    });
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((x) => x.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setSelectedVoucherCode("");
  }, [setSelectedVoucherCode]);

  const value = useMemo<CartContextValue>(() => {
    const totalCount = items.reduce((s, i) => s + i.quantity, 0);
    const subtotal = items.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    const totalWeightGram = items.reduce(
      (s, i) => s + (i.weight_gram || 300) * i.quantity,
      0
    );
    return {
      items,
      totalCount,
      subtotal,
      totalWeightGram,
      selectedVoucherCode,
      setSelectedVoucherCode,
      addItem,
      addItemsBatch,
      updateQty,
      removeItem,
      clearCart,
      hydrated,
    };
  }, [
    items,
    selectedVoucherCode,
    setSelectedVoucherCode,
    addItem,
    addItemsBatch,
    updateQty,
    removeItem,
    clearCart,
    hydrated,
  ]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart phải được dùng bên trong CartProvider.");
  }
  return ctx;
}
