import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { isOrderable, lineTotal, orderVariant, quantityProblem, roundUpToStep, unitPriceFor, type CartDto, type CartLineDto, type WishlistDto, type WishlistPageDto } from '@bossone/shared';
import type { AuthUser } from '../auth/auth-user';
import { PRODUCT_IMAGES_BUCKET, StorageService } from '../common/storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { onStorefront, ProductsService, VISIBLE, productInclude } from '../products/products.service';

const MAX_CART_LINES = 100;

const cartInclude = {
  items: {
    orderBy: { addedAt: 'asc' as const },
    include: {
      variant: {
        include: {
          priceTiers: { orderBy: { minQty: 'asc' as const } },
          product: {
            include: { brand: { select: { name: true } }, category: { select: { customerVisible: true } }, images: { orderBy: { sortOrder: 'asc' as const }, take: 1 } },
          },
        },
      },
    },
  },
};

/**
 * Cart and wishlist for signed-in customers (Section B).
 * Prices are always calculated on the server from the current price and volume tiers;
 * the client never sends prices. Checkout (Section C) copies them into the order.
 */
@Injectable()
export class ShopService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly products: ProductsService,
  ) {}

  /* ---------------- Cart ---------------- */

  async cart(user: AuthUser): Promise<CartDto> {
    const cart = await this.prisma.cart.findUnique({ where: { userId: user.id }, include: cartInclude });
    const items: CartLineDto[] = (cart?.items ?? []).map((item) => {
      const v = item.variant;
      const tiers = v.priceTiers.map((t) => ({ minQty: t.minQty, unitPrice: t.unitPrice.toFixed(2), label: t.label }));
      const base = v.price?.toFixed(2) ?? '0';
      const sellable = v.isActive && v.price !== null && onStorefront(v.product);
      const problem = sellable ? quantityProblem(item.quantity, v.moq, v.availableQty, v.orderIncrement) : 'No longer available';
      return {
        id: item.id,
        quantity: item.quantity,
        unitPrice: unitPriceFor(base, tiers, item.quantity).toFixed(2),
        lineTotal: lineTotal(base, tiers, item.quantity).toFixed(2),
        problem,
        product: {
          id: v.product.id,
          name: v.product.name,
          brandName: v.product.brand?.name ?? null,
          imageUrl: v.product.images[0] ? this.storage.publicUrl(PRODUCT_IMAGES_BUCKET, v.product.images[0].storagePath) : null,
        },
        variant: { id: v.id, sku: v.sku, name: v.name, price: v.price?.toFixed(2) ?? null, moq: v.moq, orderIncrement: v.orderIncrement, available: v.availableQty, packLabel: v.packLabel, unitsPerPack: v.unitsPerPack ?? null, tiers },
      };
    });
    const subtotal = items.reduce((sum, i) => sum + Number(i.lineTotal), 0);
    return {
      items,
      count: items.length,
      units: items.reduce((sum, i) => sum + i.quantity, 0),
      subtotal: subtotal.toFixed(2),
      ready: items.length > 0 && items.every((i) => !i.problem),
    };
  }

  /** Adds units of a variant. If it is already in the cart the quantities are combined. */
  async addToCart(user: AuthUser, variantId: string, quantity: number): Promise<CartDto> {
    const variant = await this.sellableVariant(variantId);
    const cart = await this.prisma.cart.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
    const existing = await this.prisma.cartItem.findUnique({ where: { cartId_variantId: { cartId: cart.id, variantId } } });
    // Adding to a line already in the cart: the combined amount is moved up to the next allowed step.
    const total = existing ? roundUpToStep(existing.quantity + quantity, variant.moq, variant.orderIncrement) : quantity;
    const problem = quantityProblem(total, variant.moq, variant.availableQty, variant.orderIncrement);
    if (problem) throw new BadRequestException(problem);

    if (existing) {
      await this.prisma.cartItem.update({ where: { id: existing.id }, data: { quantity: total } });
    } else {
      const lines = await this.prisma.cartItem.count({ where: { cartId: cart.id } });
      if (lines >= MAX_CART_LINES) throw new BadRequestException('Your cart is full');
      await this.prisma.cartItem.create({ data: { cartId: cart.id, variantId, quantity } });
    }
    return this.cart(user);
  }

  async setQuantity(user: AuthUser, itemId: string, quantity: number): Promise<CartDto> {
    const item = await this.ownedItem(user, itemId);
    const variant = await this.sellableVariant(item.variantId);
    const problem = quantityProblem(quantity, variant.moq, variant.availableQty, variant.orderIncrement);
    if (problem) throw new BadRequestException(problem);
    await this.prisma.cartItem.update({ where: { id: itemId }, data: { quantity } });
    return this.cart(user);
  }

  async removeItem(user: AuthUser, itemId: string): Promise<CartDto> {
    await this.ownedItem(user, itemId);
    await this.prisma.cartItem.delete({ where: { id: itemId } });
    return this.cart(user);
  }

  /** Empties the cart. */
  async clear(user: AuthUser): Promise<CartDto> {
    await this.prisma.cartItem.deleteMany({ where: { cart: { userId: user.id } } });
    return this.cart(user);
  }

  /** Moves a cart line to the wishlist ("Save for later"). */
  async saveForLater(user: AuthUser, itemId: string): Promise<CartDto> {
    const item = await this.ownedItem(user, itemId);
    const variant = await this.prisma.productVariant.findUnique({ where: { id: item.variantId }, select: { productId: true } });
    const savedPrice = variant ? await this.mainPrice(variant.productId) : null;
    await this.prisma.$transaction([
      ...(variant
        ? [this.prisma.wishlistItem.upsert({
            where: { userId_productId: { userId: user.id, productId: variant.productId } },
            update: {},
            create: { userId: user.id, productId: variant.productId, savedPrice },
          })]
        : []),
      this.prisma.cartItem.delete({ where: { id: itemId } }),
    ]);
    return this.cart(user);
  }

  /* ---------------- Wishlist ---------------- */

  async wishlist(user: AuthUser): Promise<WishlistDto> {
    const rows = await this.prisma.wishlistItem.findMany({
      where: { userId: user.id },
      orderBy: { addedAt: 'desc' },
      include: { product: { include: productInclude } },
    });
    // Hidden/discontinued products stay saved but are not shown.
    const visible = rows.filter((r) => onStorefront(r.product) && r.product.listPrice !== null);
    return {
      productIds: visible.map((r) => r.productId),
      items: visible.map((r) => this.products.toDto(r.product, true)),
    };
  }

  async addToWishlist(user: AuthUser, productId: string): Promise<WishlistDto> {
    const product = await this.prisma.product.findFirst({ where: { id: productId, ...VISIBLE } });
    if (!product) throw new NotFoundException('Product not found');
    await this.prisma.wishlistItem.upsert({
      where: { userId_productId: { userId: user.id, productId } },
      update: {},
      create: { userId: user.id, productId, savedPrice: await this.mainPrice(productId) },
    });
    return this.wishlist(user);
  }

  /** My Wishlist page (H17): saved products with when they were saved and price changes since. */
  async wishlistPage(user: AuthUser): Promise<WishlistPageDto> {
    const rows = await this.prisma.wishlistItem.findMany({
      where: { userId: user.id },
      orderBy: { addedAt: 'desc' },
      include: { product: { include: productInclude } },
    });
    const items = rows
      .filter((r) => onStorefront(r.product) && r.product.listPrice !== null)
      .map((r) => {
        const product = this.products.toDto(r.product, true);
        const now = orderVariant(product)?.price ?? null;
        const saved = r.savedPrice?.toFixed(2) ?? null;
        const priceChanged = now && saved && Number(now) !== Number(saved) ? (Number(now) > Number(saved) ? 'up' : 'down') : null;
        return {
          product,
          addedAt: r.addedAt.toISOString(),
          savedPrice: saved,
          priceChanged,
          available: isOrderable(product),
          notifyRestock: r.notifyRestock,
        } as WishlistPageDto['items'][number];
      });
    return { items };
  }

  /** "Notify me" on an out-of-stock wishlist item. */
  async setRestockAlert(user: AuthUser, productId: string, on: boolean): Promise<{ notifyRestock: boolean }> {
    const res = await this.prisma.wishlistItem.updateMany({ where: { userId: user.id, productId }, data: { notifyRestock: on } });
    if (res.count === 0) throw new NotFoundException('This product is not on your wishlist');
    return { notifyRestock: on };
  }

  async clearWishlist(user: AuthUser): Promise<WishlistDto> {
    await this.prisma.wishlistItem.deleteMany({ where: { userId: user.id } });
    return this.wishlist(user);
  }

  private async mainPrice(productId: string) {
    const v = await this.prisma.productVariant.findFirst({
      where: { productId, isActive: true, price: { not: null } },
      orderBy: [{ availableQty: 'desc' }, { createdAt: 'asc' }],
      select: { price: true },
    });
    return v?.price ?? null;
  }

  async removeFromWishlist(user: AuthUser, productId: string): Promise<WishlistDto> {
    await this.prisma.wishlistItem.deleteMany({ where: { userId: user.id, productId } });
    return this.wishlist(user);
  }

  /* ---------------- Helpers ---------------- */

  private async sellableVariant(variantId: string) {
    const variant = await this.prisma.productVariant.findUnique({ where: { id: variantId }, include: { product: { include: { category: { select: { customerVisible: true } } } } } });
    if (!variant || !variant.isActive || variant.price === null || !onStorefront(variant.product)) {
      throw new NotFoundException('This product is not available');
    }
    return variant;
  }

  private async ownedItem(user: AuthUser, itemId: string) {
    const item = await this.prisma.cartItem.findFirst({ where: { id: itemId, cart: { userId: user.id } } });
    if (!item) throw new NotFoundException('Cart item not found');
    return item;
  }
}
