'use client';

import type { CartDto, CustomerProfileDto, MeDto, WishlistDto } from '@bossone/shared';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/provider';
import { apiFetch, isNetworkError } from '@/lib/api';
import { createClient } from '@/lib/supabase';

interface Toast {
  id: number;
  tone: 'success' | 'error' | 'info';
  text: string;
}

export interface ShopState {
  /** null = still loading, false = guest */
  me: MeDto | null | false;
  /** Signed in with a customer account (can shop). */
  isCustomer: boolean;
  verified: boolean;
  profile: CustomerProfileDto | null;
  cart: CartDto | null;
  wishlistIds: Set<string>;
  drawer: 'cart' | 'wishlist' | null;
  openDrawer: (d: 'cart' | 'wishlist' | null) => void;
  addToCart: (variantId: string, quantity: number, productName: string) => Promise<boolean>;
  setCartQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeCartItem: (itemId: string) => Promise<void>;
  /** Reloads the cart from the server (after checkout, or when another tab changed it). */
  reloadCart: () => Promise<void>;
  /** Moves a cart line to the wishlist. */
  saveForLater: (itemId: string, productName: string) => Promise<void>;
  clearCart: () => Promise<void>;
  toggleWishlist: (productId: string, productName: string) => Promise<void>;
  wishlist: WishlistDto | null;
  loadWishlist: () => Promise<void>;
  toast: (text: string, tone?: Toast['tone']) => void;
  signOut: () => Promise<void>;
}

/** Exported for tests and previews (render pages with a fixed shopping state). */
export const ShopContext = createContext<ShopState | null>(null);

export function useShop(): ShopState {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop must be used inside <ShopProvider>');
  return ctx;
}

/**
 * Shared shopping state for the whole site: the signed-in user, cart, wishlist, the cart/wishlist
 * drawer and toast messages. Guests can browse everything; adding to cart or saving sends them to sign in.
 *
 * Built to never take the page down: every request is caught, the account loads once per user
 * (not on every token refresh), and a slow API leaves the site usable as a guest.
 */
export function ShopProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useT();
  const [me, setMe] = useState<MeDto | null | false>(null);
  const [profile, setProfile] = useState<CustomerProfileDto | null>(null);
  const [cart, setCart] = useState<CartDto | null>(null);
  const [wishlist, setWishlist] = useState<WishlistDto | null>(null);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(() => new Set());
  const [drawer, setDrawer] = useState<'cart' | 'wishlist' | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  /** Auth user id the account was last loaded for, so repeated SIGNED_IN events don't reload it. */
  const loadedFor = useRef<string | null | undefined>(undefined);
  const loading = useRef<Promise<void> | null>(null);

  const toast = useCallback((text: string, tone: Toast['tone'] = 'success') => {
    const id = nextId.current++;
    setToasts((list) => [...list.slice(-3), { id, tone, text }]);
    window.setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 4500);
  }, []);

  const reset = useCallback(() => {
    setMe(false);
    setProfile(null);
    setCart(null);
    setWishlist(null);
    setWishlistIds(new Set());
  }, []);

  const loadAccount = useCallback(
    async (force = false) => {
      if (loading.current) return loading.current;
      const run = (async () => {
        let session: { user: { id: string } } | null = null;
        try {
          session = (await createClient().auth.getSession()).data.session;
        } catch {
          session = null; // Supabase not configured: behave as a guest
        }
        const userId = session?.user.id ?? null;
        if (!force && loadedFor.current === userId) return;
        loadedFor.current = userId;
        if (!userId) {
          reset();
          return;
        }
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const user = await apiFetch<MeDto>('/me');
            setMe(user);
            if (user.permissions.includes('account.self')) {
              const [c, w, p] = await Promise.all([
                apiFetch<CartDto>('/cart').catch(() => null),
                apiFetch<WishlistDto>('/wishlist').catch(() => null),
                apiFetch<CustomerProfileDto>('/account/profile').catch(() => null),
              ]);
              setCart(c);
              setWishlist(w);
              setWishlistIds(new Set(w?.productIds ?? []));
              setProfile(p);
            }
            return;
          } catch (e) {
            // A network blip: try once more before giving up.
            if (attempt === 0 && isNetworkError(e)) {
              await new Promise((r) => setTimeout(r, 1500));
              continue;
            }
            loadedFor.current = undefined; // try again on the next auth event or page load
            reset();
            return;
          }
        }
      })();
      loading.current = run;
      try {
        await run;
      } finally {
        loading.current = null;
      }
    },
    [reset],
  );

  useEffect(() => {
    void loadAccount();
    let unsubscribe = () => {};
    try {
      const { data } = createClient().auth.onAuthStateChange((event) => {
        // Supabase also sends SIGNED_IN when a tab regains focus; loadAccount ignores it if the user is the same.
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
          // Run outside the auth callback (Supabase recommends not awaiting inside it).
          window.setTimeout(() => void loadAccount(event === 'USER_UPDATED'), 0);
        }
      });
      unsubscribe = () => data.subscription.unsubscribe();
    } catch {
      // not configured
    }
    return unsubscribe;
  }, [loadAccount]);

  // Another device can change this customer's cart, wishlist or profile while
  // this tab is in the background. Reconcile from the same authenticated API.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void loadAccount(true);
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadAccount]);

  // Close the drawer when the page changes.
  useEffect(() => {
    setDrawer(null);
  }, [pathname]);

  const isCustomer = !!me && me.permissions.includes('account.self');

  /** Guests are sent to sign in and come back to this page. Staff accounts can't shop. */
  const requireCustomer = useCallback((): boolean => {
    if (me === false || me === null) {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return false;
    }
    if (!me.permissions.includes('account.self')) {
      toast(t('shop.staffCannotOrder'), 'info');
      return false;
    }
    return true;
  }, [me, pathname, router, toast, t]);

  const addToCart = useCallback(
    async (variantId: string, quantity: number, productName: string) => {
      if (!requireCustomer()) return false;
      try {
        const next = await apiFetch<CartDto>('/cart/items', { method: 'POST', body: JSON.stringify({ variantId, quantity }) });
        setCart(next);
        toast(t('shop.added', { qty: quantity, name: productName }));
        return true;
      } catch (e) {
        toast((e as Error).message, 'error');
        return false;
      }
    },
    [requireCustomer, toast, t],
  );

  /** Latest request per cart line: a slow older reply never overwrites a newer quantity. */
  const cartRequest = useRef(0);
  const setCartQuantity = useCallback(
    async (itemId: string, quantity: number) => {
      const id = ++cartRequest.current;
      // Show the new quantity straight away; the server reply brings the new prices.
      setCart((c) => (c ? { ...c, items: c.items.map((i) => (i.id === itemId ? { ...i, quantity } : i)) } : c));
      try {
        const next = await apiFetch<CartDto>(`/cart/items/${itemId}`, { method: 'PATCH', body: JSON.stringify({ quantity }) });
        if (id === cartRequest.current) setCart(next);
      } catch (e) {
        toast((e as Error).message, 'error');
        if (id === cartRequest.current) {
          try {
            setCart(await apiFetch<CartDto>('/cart'));
          } catch {
            // keep what we have
          }
        }
      }
    },
    [toast],
  );

  const removeCartItem = useCallback(
    async (itemId: string) => {
      const id = ++cartRequest.current;
      try {
        const next = await apiFetch<CartDto>(`/cart/items/${itemId}`, { method: 'DELETE' });
        if (id === cartRequest.current) setCart(next);
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    },
    [toast],
  );

  const reloadCart = useCallback(async () => {
    if (!isCustomer) return;
    try {
      setCart(await apiFetch<CartDto>('/cart'));
    } catch {
      // keep the cart we have
    }
  }, [isCustomer]);

  const saveForLater = useCallback(
    async (itemId: string, productName: string) => {
      ++cartRequest.current;
      try {
        setCart(await apiFetch<CartDto>(`/cart/items/${itemId}/save-for-later`, { method: 'POST' }));
        const w = await apiFetch<WishlistDto>('/wishlist');
        setWishlist(w);
        setWishlistIds(new Set(w.productIds));
        toast(t('shop.savedForLater', { name: productName }), 'info');
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    },
    [toast, t],
  );

  const clearCart = useCallback(async () => {
    ++cartRequest.current;
    try {
      setCart(await apiFetch<CartDto>('/cart', { method: 'DELETE' }));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [toast]);

  const toggleWishlist = useCallback(
    async (productId: string, productName: string) => {
      if (!requireCustomer()) return;
      const saved = wishlistIds.has(productId);
      try {
        const next = await apiFetch<WishlistDto>(saved ? `/wishlist/${productId}` : '/wishlist', {
          method: saved ? 'DELETE' : 'POST',
          body: saved ? undefined : JSON.stringify({ productId }),
        });
        setWishlist(next);
        setWishlistIds(new Set(next.productIds));
        toast(saved ? t('shop.removedFromWishlist', { name: productName }) : t('shop.savedToWishlist', { name: productName }), saved ? 'info' : 'success');
      } catch (e) {
        toast((e as Error).message, 'error');
      }
    },
    [requireCustomer, toast, wishlistIds, t],
  );

  const loadWishlist = useCallback(async () => {
    if (!isCustomer) return;
    try {
      const w = await apiFetch<WishlistDto>('/wishlist');
      setWishlist(w);
      setWishlistIds(new Set(w.productIds));
    } catch {
      // keep what we have
    }
  }, [isCustomer]);

  const signOut = useCallback(async () => {
    try {
      await createClient().auth.signOut();
    } catch {
      // already signed out
    }
    loadedFor.current = null;
    reset();
    router.push('/');
  }, [reset, router]);

  const openDrawer = useCallback(
    (d: 'cart' | 'wishlist' | null) => {
      if (d && !requireCustomer()) return;
      setDrawer(d);
    },
    [requireCustomer],
  );

  const value = useMemo<ShopState>(
    () => ({
      me,
      isCustomer,
      verified: profile?.identityStatus === 'VERIFIED',
      profile,
      cart,
      wishlistIds,
      drawer,
      openDrawer,
      addToCart,
      setCartQuantity,
      removeCartItem,
      reloadCart,
      saveForLater,
      clearCart,
      toggleWishlist,
      wishlist,
      loadWishlist,
      toast,
      signOut,
    }),
    [me, isCustomer, profile, cart, wishlistIds, drawer, openDrawer, addToCart, setCartQuantity, removeCartItem, reloadCart, saveForLater, clearCart, toggleWishlist, wishlist, loadWishlist, toast, signOut],
  );

  return (
    <ShopContext.Provider value={value}>
      {children}
      <div className="toast-stack pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {toasts.map((item) => (
          <div
            key={item.id}
            role={item.tone === 'error' ? 'alert' : 'status'}
            className={`toast-in pointer-events-auto flex items-start gap-2 rounded-xl px-4 py-3 text-body-md shadow-raised ${
              item.tone === 'error' ? 'bg-error-container text-on-error-container' : 'bg-navy-deep text-on-navy'
            }`}
          >
            <span className="flex-1">{item.text}</span>
            <button
              type="button"
              aria-label={t('common.close')}
              onClick={() => setToasts((list) => list.filter((x) => x.id !== item.id))}
              className="-mr-1 rounded p-0.5 opacity-70 hover:opacity-100"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ShopContext.Provider>
  );
}
