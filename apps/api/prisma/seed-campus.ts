/**
 * Synthetic, repeatable storefront data for the isolated campus database only.
 * This script is intentionally independent of seed.ts and never deletes or resets data.
 */
import { PrismaClient, RoleCode, StockMovementKind, UserType } from '@prisma/client';

const DATABASE_PORT = '54332';
const IMAGE_PATHS = [
  '/storefront/products/placeholder-care.svg',
  '/storefront/products/placeholder-style.svg',
  '/storefront/products/placeholder-colour.svg',
] as const;

function assertCampusDatabase(): void {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error('Campus seed blocked: set DATABASE_URL to the isolated local campus database on port 54332.');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Campus seed blocked: DATABASE_URL must be a valid PostgreSQL URL for the campus database.');
  }
  if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname) || url.port !== DATABASE_PORT) {
    throw new Error('Campus seed blocked: only a loopback PostgreSQL database on port 54332 is permitted.');
  }
  const direct = process.env.DIRECT_URL;
  if (direct) {
    let directUrl: URL;
    try {
      directUrl = new URL(direct);
    } catch {
      throw new Error('Campus seed blocked: DIRECT_URL must also target the isolated campus database.');
    }
    if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(directUrl.hostname) || directUrl.port !== DATABASE_PORT) {
      throw new Error('Campus seed blocked: DIRECT_URL must target loopback port 54332.');
    }
  }
}

const brands = [
  ['Aurelia Strand', 'aurelia-strand'], ['Morrow & Mane', 'morrow-mane'],
  ['Velvet Current', 'velvet-current'], ['Juniper Crown', 'juniper-crown'],
  ['Cinder Bloom', 'cinder-bloom'], ['Northlight Form', 'northlight-form'],
  ['Serein Studio', 'serein-studio'], ['Kindred Tress', 'kindred-tress'],
] as const;

const categoryGroups = [
  { name: 'Hair Care', slug: 'campus-hair-care', icon: 'water_drop', children: [
    ['Shampoo', 'campus-shampoo'], ['Conditioner', 'campus-conditioner'], ['Treatments & Masks', 'campus-treatments'],
  ] },
  { name: 'Hair Styling', slug: 'campus-hair-styling', icon: 'auto_awesome', children: [
    ['Styling Creams', 'campus-styling-creams'], ['Sprays & Mists', 'campus-styling-sprays'], ['Finishing & Texture', 'campus-finishing'],
  ] },
  { name: 'Hair Colour', slug: 'campus-hair-colour', icon: 'palette', children: [
    ['Permanent Colour', 'campus-permanent-colour'], ['Toners & Gloss', 'campus-toners'], ['Developer & Lightener', 'campus-developer'],
  ] },
] as const;

const productSets = [
  [
    ['Moisture Balance Shampoo', 'gentle daily cleanser for dry or textured hair', 3950],
    ['Scalp Reset Shampoo', 'clarifying wash for a clean, comfortable scalp', 4250],
    ['Colour Shield Conditioner', 'softening conditioner made for colour-treated hair', 4650],
    ['Repair Bond Mask', 'salon treatment mask for brittle lengths and ends', 6250],
    ['Silk Rinse Conditioner', 'lightweight detangling conditioner for fine hair', 4450],
    ['Botanical Hydration Wash', 'moisturising backbar shampoo with a fresh botanical feel', 5100],
  ],
  [
    ['Sculpting Curl Cream', 'flexible curl definition with a soft, touchable finish', 3900],
    ['Airy Volume Mousse', 'light hold mousse for lift at the roots and movement', 3650],
    ['Thermal Veil Spray', 'lightweight heat styling primer for professional use', 4250],
    ['Matte Texture Paste', 'workable matte paste for separation and control', 3400],
    ['Flexible Finish Mist', 'brushable finishing spray with flexible hold', 3800],
    ['Gloss Drop Serum', 'smoothing serum for shine and polished ends', 4650],
  ],
  [
    ['Permanent Cream Colour 4N', 'professional permanent cream colour in natural brown', 2950],
    ['Permanent Cream Colour 6A', 'professional permanent cream colour in cool dark blonde', 2950],
    ['Demi Gloss 7.3', 'sheer demi gloss in warm golden blonde', 3250],
    ['Developer Cream 20 Vol', 'controlled cream developer for salon colour services', 2450],
    ['Clay Lightener', 'dust-reduced lightener for clean, even lift', 4950],
    ['Colour Protect Post-Treatment', 'after-colour care to support shine and softness', 3150],
  ],
] as const;

const sizeVariants = [
  { label: '250 ml', attributes: { size: '250ml' }, multiplier: 1, unitsPerPack: null as number | null, moq: 2 },
  { label: '1 L salon size', attributes: { size: '1000ml' }, multiplier: 2.65, unitsPerPack: null as number | null, moq: 1 },
];

const staff = [
  { email: 'owner@campus.test', name: 'Campus Demo Owner', code: 'CAMP-EMP-01', role: RoleCode.OWNER_ADMIN },
  { email: 'service.manager@campus.test', name: 'Campus Demo Service Manager', code: 'CAMP-EMP-02', role: RoleCode.SERVICE_MANAGER },
  { email: 'stock.manager@campus.test', name: 'Campus Demo Stock Manager', code: 'CAMP-EMP-03', role: RoleCode.STOCK_MANAGER },
  { email: 'quality.controller@campus.test', name: 'Campus Demo Quality Controller', code: 'CAMP-EMP-04', role: RoleCode.QUALITY_CONTROLLER },
  { email: 'deliverer@campus.test', name: 'Campus Demo Deliverer', code: 'CAMP-EMP-05', role: RoleCode.DELIVERER },
  { email: 'accountant@campus.test', name: 'Campus Demo Accountant', code: 'CAMP-EMP-06', role: RoleCode.ACCOUNTANT },
] as const;

async function main(): Promise<void> {
  assertCampusDatabase();
  const prisma = new PrismaClient();
  try {
    const users = new Map<string, string>();
    for (const person of staff) {
      const user = await prisma.user.upsert({
        where: { email: person.email }, update: {},
        create: { email: person.email, fullName: person.name, employeeCode: person.code, userType: UserType.STAFF },
      });
      users.set(person.role, user.id);
    }
    const ownerId = users.get(RoleCode.OWNER_ADMIN)!;
    for (const person of staff) {
      const userId = users.get(person.role)!;
      await prisma.userRole.upsert({
        where: { userId_role: { userId, role: person.role } }, update: {},
        create: { userId, role: person.role, grantedById: userId === ownerId ? null : ownerId },
      });
    }

    const brandIds: string[] = [];
    for (const [index, [name, slug]] of brands.entries()) {
      const brand = await prisma.brand.upsert({
        where: { slug }, update: {},
        create: { name, slug, wordmark: name.toUpperCase(), specialty: 'Professional Hair', cardTag: 'CAMPUS DEMO',
          tagline: 'Fictional professional haircare for campus demonstrations', description: 'Synthetic demonstration brand; not a commercial catalogue.',
          featureTags: ['Campus demo', 'Professional'], highlights: ['Synthetic catalogue'], featured: index < 4, sortOrder: index + 1 },
      });
      brandIds.push(brand.id);
    }

    const categoryIds: string[][] = [];
    for (const [groupIndex, group] of categoryGroups.entries()) {
      const parent = await prisma.category.upsert({
        where: { slug: group.slug }, update: {},
        create: { name: group.name, slug: group.slug, groupName: group.name, icon: group.icon,
          shortDescription: 'Professional hair products for salon demonstrations', customerVisible: true, sortOrder: groupIndex + 1 },
      });
      const children: string[] = [];
      for (const [childIndex, [name, slug]] of group.children.entries()) {
        const child = await prisma.category.upsert({
          where: { slug }, update: {},
          create: { name, slug, parentId: parent.id, groupName: group.name, icon: group.icon,
            customerVisible: true, sortOrder: childIndex + 1 },
        });
        children.push(child.id);
      }
      categoryIds.push(children);
    }

    const stockActorId = users.get(RoleCode.STOCK_MANAGER)!;
    let productsCreated = 0;
    let variantsCreated = 0;
    for (let brandIndex = 0; brandIndex < brands.length; brandIndex += 1) {
      for (let productIndex = 0; productIndex < 6; productIndex += 1) {
        const groupIndex = productIndex < 2 ? 0 : productIndex < 4 ? 1 : 2;
        const subcategoryIndex = (brandIndex + productIndex) % 3;
        const [productName, description, basePrice] = productSets[groupIndex][productIndex % 6];
        const sku = `CAMP-${String(brandIndex + 1).padStart(2, '0')}-${String(productIndex + 1).padStart(2, '0')}`;
        const featured = (brandIndex * 6 + productIndex) % 7 === 0;
        const newArrival = (brandIndex * 6 + productIndex) % 8 < 2;
        const quantities = [36, 7, 0, 18, 3, 24];
        const primaryQty = quantities[(brandIndex + productIndex) % quantities.length];
        const product = await prisma.product.upsert({
          where: { sku }, update: {},
          create: {
            sku, name: `${brands[brandIndex][0]} ${productName}`, description,
            summary: description, typeLabel: categoryGroups[groupIndex].name,
            status: 'ACTIVE', brandId: brandIds[brandIndex], categoryId: categoryIds[groupIndex][subcategoryIndex],
            createdById: ownerId, reviewedById: ownerId, reviewedAt: new Date(), featured,
            listPrice: basePrice, minMoq: 1, inStock: primaryQty > 0, customerVisible: true,
            createdAt: new Date(Date.now() - (newArrival ? 7 : 75) * 86400000),
          },
        });
        productsCreated += 1;
        const existingImage = await prisma.productImage.findFirst({ where: { productId: product.id } });
        if (!existingImage) {
          await prisma.productImage.create({ data: { productId: product.id, storagePath: IMAGE_PATHS[groupIndex], sortOrder: 0 } });
        }
        for (const [variantIndex, size] of sizeVariants.entries()) {
          const variantSku = `${sku}-${variantIndex === 0 ? '250' : '1L'}`;
          const price = Math.round(basePrice * size.multiplier);
          const availableQty = variantIndex === 0 ? primaryQty : Math.max(0, primaryQty * 3);
          const variant = await prisma.productVariant.upsert({
            where: { sku: variantSku }, update: {},
            create: {
              productId: product.id, sku: variantSku, name: size.label, attributes: size.attributes,
              price, moq: size.moq, moqOverride: size.moq, orderIncrement: size.moq,
              unitsPerPack: size.unitsPerPack, availableQty,
              restockNote: availableQty === 0 ? 'Campus demo: restock expected in 5 days.' : null,
            },
          });
          variantsCreated += 1;
          for (const tier of [
            { minQty: 6, unitPrice: Math.round(price * 0.95), label: 'Salon case' },
            { minQty: 12, unitPrice: Math.round(price * 0.9), label: 'Studio volume' },
          ]) {
            await prisma.priceTier.upsert({
              where: { variantId_minQty: { variantId: variant.id, minQty: tier.minQty } }, update: {},
              create: { variantId: variant.id, ...tier },
            });
          }
          const inventory = await prisma.inventoryLevel.findUnique({ where: { variantId: variant.id } });
          if (!inventory) {
            await prisma.$transaction(async (tx) => {
              await tx.inventoryLevel.create({ data: { variantId: variant.id, physicalQty: availableQty, lowStockAt: 8 } });
              await tx.stockMovement.create({ data: {
                variantId: variant.id, kind: StockMovementKind.RECEIVED, physicalDelta: availableQty,
                reason: `Campus synthetic opening stock for ${variantSku}`, actorId: stockActorId,
              } });
            });
          }
        }
      }
    }
    console.info(`Campus demonstration seed complete: ${brands.length} fictional brands, ${productsCreated} products, ${variantsCreated} variants; existing product and inventory records were preserved.`);
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Campus seed failed.');
  process.exitCode = 1;
});
