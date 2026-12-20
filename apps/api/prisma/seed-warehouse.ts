/**
 * Warehouse, Stock Manager, Quality Control & Returns Operational Seed Data.
 *
 * Idempotent script: populates realistic warehouse locations, initial physical stock & movements,
 * GRN inbound receipts, open customer orders across PLACED / PICKED / QC_PASSED / DELIVERED stages,
 * order collections, order packings, QC inspections, stock count batches, customer return cases,
 * business exceptions, and assigned staff performance goals.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Warehouse, Stock Manager, QC & Returns operational data...');

  const [owner, stock, qc, accountant, service, customer] = await Promise.all([
    prisma.user.findUnique({ where: { email: 'owner@bossone.test' } }),
    prisma.user.findUnique({ where: { email: 'stock@bossone.test' } }),
    prisma.user.findUnique({ where: { email: 'qc@bossone.test' } }),
    prisma.user.findUnique({ where: { email: 'accountant@bossone.test' } }),
    prisma.user.findUnique({ where: { email: 'service@bossone.test' } }),
    prisma.user.findUnique({ where: { email: 'customer@bossone.test' } }),
  ]);

  if (!owner || !stock || !qc || !accountant || !customer) {
    throw new Error('Base users missing. Run base seed.ts first.');
  }

  // 1. Warehouse Stock Locations
  const locationDefs = [
    { code: 'WH01-A', name: 'Colombo Central DC · Bay Sector A', note: 'High-velocity hair care & serums' },
    { code: 'WH01-B', name: 'Colombo Central DC · Bay Sector B', note: 'Colour technical & treatments' },
    { code: 'WH01-Q', name: 'Quarantine & Lab Hold Bay Q-02', note: 'QC inspection & reverse logistics hold' },
    { code: 'WH01-D', name: 'Bulk Overflow & Staging Dock D', note: 'Master carton staging & dock intake' },
  ];
  const locations = [];
  for (const loc of locationDefs) {
    const saved = await prisma.stockLocation.upsert({
      where: { code: loc.code },
      update: { name: loc.name, note: loc.note, isActive: true },
      create: loc,
    });
    locations.push(saved);
  }
  console.log(`  Stock locations: ${locations.length}`);

  // 2. Ensure InventoryLevels & realistic quantities on active variants
  const variants = await prisma.productVariant.findMany({
    where: { isActive: true, product: { status: 'ACTIVE' } },
    take: 30,
    include: { product: { include: { brand: true, images: { take: 1 } } }, inventory: true },
    orderBy: { sku: 'asc' },
  });

  if (variants.length < 6) {
    throw new Error('Not enough product variants found. Run catalogue seed first.');
  }

  for (const [idx, v] of variants.entries()) {
    const loc = locations[idx % 2];
    const basePhysical = idx === 0 ? 48 : idx === 1 ? 18 : idx === 2 ? 0 : 120 + (idx % 6) * 36;
    const damaged = idx === 0 ? 12 : idx === 4 ? 6 : 0;
    const quarantined = idx === 1 ? 6 : idx === 3 ? 12 : 0;
    const lowAt = Math.max(24, v.moq * 2);

    if (!v.inventory || v.inventory.physicalQty === 0) {
      await prisma.inventoryLevel.upsert({
        where: { variantId: v.id },
        update: {
          physicalQty: basePhysical,
          damagedQty: damaged,
          quarantinedQty: quarantined,
          lowStockAt: lowAt,
          locationId: loc.id,
        },
        create: {
          variantId: v.id,
          physicalQty: basePhysical,
          damagedQty: damaged,
          quarantinedQty: quarantined,
          lowStockAt: lowAt,
          locationId: loc.id,
        },
      });

      if (basePhysical > 0) {
        await prisma.stockMovement.create({
          data: {
            variantId: v.id,
            kind: 'RECEIVED',
            physicalDelta: basePhysical,
            damagedDelta: damaged,
            quarantinedDelta: quarantined,
            reason: `Opening warehouse stock allocation (${loc.code})`,
            actorId: stock.id,
          },
        });
      }
    }
  }
  console.log(`  Inventory levels initialized for ${variants.length} active SKUs`);

  // 3. Inbound GRN Receipts (1 CONFIRMED, 1 DRAFT with variance)
  if ((await prisma.stockReceipt.count()) === 0) {
    const r1 = await prisma.stockReceipt.create({
      data: {
        source: 'EXTERNAL_PO',
        consignor: 'Keune Haircosmetics Lanka (Pvt) Ltd',
        reference: 'INV-KEU-2026-8841',
        locationId: locations[0].id,
        status: 'CONFIRMED',
        confirmedAt: new Date(Date.now() - 2 * 3600_000),
        note: 'Morning dock Bay 03 intake — all master carton seals verified.',
        receivedById: stock.id,
        lines: {
          create: [
            { variantId: variants[3].id, documentedQty: 96, actualQty: 96, note: 'Matched 100%' },
            { variantId: variants[4].id, documentedQty: 48, actualQty: 48, note: 'Matched 100%' },
          ],
        },
      },
    });

    await prisma.stockReceipt.create({
      data: {
        source: 'OWNER_HUB',
        consignor: 'Kandy Central Hub Transfer',
        reference: 'TRF-KDY-9021',
        locationId: locations[1].id,
        status: 'DRAFT',
        note: '1 outer carton seal split on unloading; awaiting Stock Manager confirmation.',
        receivedById: stock.id,
        lines: {
          create: [
            { variantId: variants[0].id, documentedQty: 48, actualQty: 36, note: '-12 units short on dock count' },
            { variantId: variants[5].id, documentedQty: 72, actualQty: 72, note: 'Intact cartons' },
          ],
        },
      },
    });
    console.log(`  Stock receipts (GRN) seeded (confirmed #${r1.number} + 1 draft)`);
  }

  // 4. Customer Orders for Warehouse Collection, Packing & QC Queues
  let address = await prisma.address.findFirst({ where: { userId: customer.id } });
  if (!address) {
    address = await prisma.address.create({
      data: {
        userId: customer.id,
        label: 'Colombo 07 Flagship Salon',
        recipientName: 'Salon Manager',
        phone: '+94112345678',
        line1: '48/2 Ward Place',
        city: 'Colombo 07',
        district: 'Colombo',
        province: 'Western',
        postalCode: '00700',
        isDefault: true,
      },
    });
  }

  // Helper to create realistic orders at any lifecycle stage
  const createTestOrder = async (
    status: 'PLACED' | 'PICKED' | 'QC_PASSED' | 'DELIVERED',
    chosen: { v: (typeof variants)[number]; qty: number }[],
    hoursAgo: number,
  ) => {
    const placedAt = new Date(Date.now() - hoursAgo * 3600_000);
    const lines = chosen.map((c) => {
      const unit = Number(c.v.price ?? 1850);
      return { ...c, unit, total: Math.round(unit * c.qty * 100) / 100 };
    });
    const subtotal = lines.reduce((s, l) => s + l.total, 0);
    return prisma.order.create({
      data: {
        userId: customer.id,
        checkoutToken: crypto.randomUUID(),
        status,
        paymentMethod: 'CASH_ON_DELIVERY',
        paymentStatus: status === 'DELIVERED' ? 'PAID' : 'PENDING',
        subtotal,
        deliveryFee: 0,
        total: subtotal,
        itemCount: lines.length,
        unitCount: lines.reduce((s, l) => s + l.qty, 0),
        addressId: address!.id,
        shipLabel: address!.label,
        shipName: address!.recipientName,
        shipPhone: address!.phone,
        shipLine1: address!.line1,
        shipCity: address!.city,
        shipDistrict: address!.district,
        shipProvince: address!.province,
        shipPostal: address!.postalCode,
        placedAt,
        items: {
          create: lines.map((l) => ({
            productId: l.v.productId,
            variantId: l.v.id,
            sku: l.v.sku,
            productName: l.v.product.name,
            brandName: l.v.product.brand?.name ?? null,
            variantName: l.v.name,
            packLabel: l.v.packLabel,
            unitsPerPack: l.v.unitsPerPack,
            imagePath: l.v.product.images[0]?.storagePath ?? null,
            quantity: l.qty,
            unitPrice: l.unit,
            lineTotal: l.total,
          })),
        },
        events: {
          create: [{ status, actorId: customer.id, createdAt: placedAt }],
        },
      },
      include: { items: true },
    });
  };

  const placedCount = await prisma.order.count({ where: { status: 'PLACED' } });
  if (placedCount === 0) {
    // Two PLACED orders awaiting warehouse collection
    await createTestOrder('PLACED', [{ v: variants[3], qty: 24 }, { v: variants[4], qty: 12 }], 3);
    await createTestOrder('PLACED', [{ v: variants[5], qty: 12 }, { v: variants[6], qty: 24 }], 2);

    // Two PICKED orders: one awaiting Order Packing, one already packed & awaiting QC Inspection
    const pickedForPacking = await createTestOrder('PICKED', [{ v: variants[3], qty: 36 }, { v: variants[0], qty: 24 }], 4);
    await prisma.orderCollection.create({
      data: {
        orderId: pickedForPacking.id,
        billRef: `WH-BILL-${9000 + pickedForPacking.number}`,
        status: 'CONFIRMED',
        confirmedAt: new Date(Date.now() - 2 * 3600_000),
        officerId: stock.id,
        note: 'Collected from Bay Sector A; 4 units short on second line.',
        lines: {
          create: pickedForPacking.items.map((it, idx) => ({
            orderItemId: it.id,
            orderedQty: it.quantity,
            pickedQty: idx === 1 ? Math.max(1, it.quantity - 4) : it.quantity,
            note: idx === 1 ? 'Rear pick slot short by 4 units' : 'Matched 100%',
          })),
        },
      },
    });

    const pickedReadyForQc = await createTestOrder('PICKED', [{ v: variants[4], qty: 24 }, { v: variants[5], qty: 12 }], 5);
    await prisma.orderCollection.create({
      data: {
        orderId: pickedReadyForQc.id,
        billRef: `WH-BILL-${9000 + pickedReadyForQc.number}`,
        status: 'CONFIRMED',
        confirmedAt: new Date(Date.now() - 3 * 3600_000),
        officerId: stock.id,
        lines: {
          create: pickedReadyForQc.items.map((it) => ({
            orderItemId: it.id,
            orderedQty: it.quantity,
            pickedQty: it.quantity,
          })),
        },
      },
    });
    await prisma.orderPacking.create({
      data: {
        orderId: pickedReadyForQc.id,
        cartons: 3,
        sealId: `SEAL-WH01-${1000 + pickedReadyForQc.number}`,
        note: '3 master cartons sealed with security tape; transferred to QC Bay.',
        status: 'CONFIRMED',
        packedById: stock.id,
        confirmedAt: new Date(Date.now() - 90 * 60_000),
      },
    });
    console.log('  Orders seeded for Collection (2 PLACED), Packing (1 PICKED), and QC Inspection (1 PACKED)');
  }

  // 5. Physical Stock Count Batches (1 DRAFT + 1 SUBMITTED)
  if ((await prisma.stockCount.count()) === 0) {
    await prisma.stockCount.create({
      data: {
        status: 'SUBMITTED',
        note: 'Weekly high-value rack audit — 4 unit discrepancy on Bay A-04.',
        submittedById: stock.id,
        witnessId: qc.id,
        locationId: locations[0].id,
        lines: {
          create: [
            { variantId: variants[0].id, systemQty: 48, countedQty: 44, reason: '4 bottles missing from rear shelf' },
            { variantId: variants[3].id, systemQty: 120, countedQty: 120 },
          ],
        },
      },
    });

    await prisma.stockCount.create({
      data: {
        status: 'DRAFT',
        note: 'Shift A active floor count for Sector B.',
        submittedById: stock.id,
        locationId: locations[1].id,
        lines: {
          create: [
            { variantId: variants[4].id, systemQty: 156, countedQty: 156 },
            { variantId: variants[5].id, systemQty: 192, countedQty: 190, reason: 'Recounting open tray' },
          ],
        },
      },
    });
    console.log('  Stock count batches seeded (1 SUBMITTED + 1 DRAFT)');
  }

  // 6. Customer Return Cases across workflow stages (QC_VERIFIED, RECEIVED, AWAITING_RETURN)
  if ((await prisma.returnCase.count()) === 0) {
    // Case A: QC_VERIFIED -> Ready for Stock Manager classification!
    const ordRet1 = await createTestOrder('DELIVERED', [{ v: variants[0], qty: 24 }], 26);
    const item1 = ordRet1.items[0];
    const insp1 = await prisma.deliveryInspection.create({
      data: {
        orderId: ordRet1.id,
        customerId: customer.id,
        status: 'SUBMITTED',
        note: 'Outer carton damp on arrival; 12 bottles had crushed caps.',
        submittedAt: new Date(Date.now() - 8 * 3600_000),
        lines: {
          create: [{ orderItemId: item1.id, accepted: 0, damaged: 24, note: 'Transit damage on outer carton' }],
        },
      },
    });
    await prisma.returnCase.create({
      data: {
        orderId: ordRet1.id,
        customerId: customer.id,
        inspectionId: insp1.id,
        status: 'QC_VERIFIED',
        requestedOutcome: 'CREDIT_NOTE',
        customerNote: 'Client reported transit damage on outer carton (24 units).',
        decidedOutcome: 'CREDIT_NOTE',
        returnAuthorised: true,
        decisionNote: 'Approved partial credit note; return goods to Colombo DC.',
        decidedById: accountant.id,
        decidedAt: new Date(Date.now() - 6 * 3600_000),
        receivedById: stock.id,
        receivedAt: new Date(Date.now() - 4 * 3600_000),
        qcById: qc.id,
        qcAt: new Date(Date.now() - 2 * 3600_000),
        qcNote: '12 units factory seal intact; 12 units cap crushed.',
        lines: {
          create: [
            {
              orderItemId: item1.id,
              requestedQty: 24,
              verifiedQty: 24,
              qcGoodQty: 12,
              qcDamagedQty: 12,
              qcReviewQty: 0,
              qcNote: '12 sellable, 12 damaged',
            },
          ],
        },
        events: {
          create: [
            { actorId: customer.id, actorRole: 'CUSTOMER', status: 'OPEN', note: 'Customer opened return request' },
            { actorId: accountant.id, actorRole: 'ACCOUNTANT', status: 'AWAITING_RETURN', note: 'Accountant authorized physical return & credit note' },
            { actorId: stock.id, actorRole: 'STOCK_MANAGER', status: 'RECEIVED', note: 'Goods arrived at WH01 Dock Bay 02' },
            { actorId: qc.id, actorRole: 'QUALITY_CONTROLLER', status: 'QC_VERIFIED', note: 'QC verified 12 good / 12 damaged' },
          ],
        },
      },
    });

    // Case B: RECEIVED -> Ready for Quality Controller on-dock verification!
    const ordRet2 = await createTestOrder('DELIVERED', [{ v: variants[3], qty: 12 }], 20);
    const item2 = ordRet2.items[0];
    const insp2 = await prisma.deliveryInspection.create({
      data: {
        orderId: ordRet2.id,
        customerId: customer.id,
        status: 'SUBMITTED',
        note: 'Incorrect shade variant dispatched vs salon colour order.',
        submittedAt: new Date(Date.now() - 5 * 3600_000),
        lines: {
          create: [{ orderItemId: item2.id, accepted: 0, incorrect: 12, note: 'Unopened master pack returned' }],
        },
      },
    });
    await prisma.returnCase.create({
      data: {
        orderId: ordRet2.id,
        customerId: customer.id,
        inspectionId: insp2.id,
        status: 'RECEIVED',
        requestedOutcome: 'REPLACEMENT',
        customerNote: 'Unopened pack returned for replacement.',
        decidedOutcome: 'REPLACEMENT',
        returnAuthorised: true,
        decisionNote: 'Replacement approved upon seal verification.',
        decidedById: accountant.id,
        decidedAt: new Date(Date.now() - 4 * 3600_000),
        receivedById: stock.id,
        receivedAt: new Date(Date.now() - 1 * 3600_000),
        lines: {
          create: [{ orderItemId: item2.id, requestedQty: 12 }],
        },
        events: {
          create: [
            { actorId: customer.id, actorRole: 'CUSTOMER', status: 'OPEN', note: 'Customer requested replacement' },
            { actorId: accountant.id, actorRole: 'ACCOUNTANT', status: 'AWAITING_RETURN', note: 'Accountant authorized return' },
            { actorId: stock.id, actorRole: 'STOCK_MANAGER', status: 'RECEIVED', note: 'Received at Bay 04; awaiting QC seal check' },
          ],
        },
      },
    });

    // Case C: AWAITING_RETURN -> Authorised by Accountant, waiting for Stock Manager to mark physical arrival
    const ordRet3 = await createTestOrder('DELIVERED', [{ v: variants[4], qty: 6 }], 14);
    const item3 = ordRet3.items[0];
    const insp3 = await prisma.deliveryInspection.create({
      data: {
        orderId: ordRet3.id,
        customerId: customer.id,
        status: 'SUBMITTED',
        note: '6 bottles reported leaking inside inner sleeve.',
        submittedAt: new Date(Date.now() - 3 * 3600_000),
        lines: {
          create: [{ orderItemId: item3.id, accepted: 0, damaged: 6, note: 'Nozzle leakage' }],
        },
      },
    });
    await prisma.returnCase.create({
      data: {
        orderId: ordRet3.id,
        customerId: customer.id,
        inspectionId: insp3.id,
        status: 'AWAITING_RETURN',
        requestedOutcome: 'REFUND',
        customerNote: '6 bottles leaking inside shrink wrap.',
        decidedOutcome: 'REFUND',
        returnAuthorised: true,
        decisionNote: 'Return authorised; deliverer bringing parcel back to WH01.',
        decidedById: accountant.id,
        decidedAt: new Date(Date.now() - 2 * 3600_000),
        lines: {
          create: [{ orderItemId: item3.id, requestedQty: 6 }],
        },
        events: {
          create: [
            { actorId: customer.id, actorRole: 'CUSTOMER', status: 'OPEN', note: 'Customer requested refund' },
            { actorId: accountant.id, actorRole: 'ACCOUNTANT', status: 'AWAITING_RETURN', note: 'Return authorised by Finance' },
          ],
        },
      },
    });
    console.log('  Customer return cases seeded (1 QC_VERIFIED, 1 RECEIVED for QC, 1 AWAITING_RETURN for Dock)');
  }

  // 7. Business Exceptions for Stock Manager Console
  if ((await prisma.businessException.count({ where: { area: 'STOCK' } })) === 0) {
    await prisma.businessException.create({
      data: {
        area: 'STOCK',
        type: 'COLLECTION_SHORTAGE',
        severity: 'CRITICAL',
        status: 'OWNER_DECISION_REQUIRED',
        department: 'STOCK_MANAGER',
        title: `${variants[0].sku}: Collection shortage (-4 units) in Bay Sector A`,
        details: 'Primary pick face exhausted during Wave 4 picking; partial dispatch authorization requested from Main Owner.',
        variantId: variants[0].id,
        expectedQty: 24,
        actualQty: 20,
        raisedById: stock.id,
        actions: {
          create: [
            { actorId: stock.id, actorRoles: ['STOCK_MANAGER'], action: 'RAISED', note: 'Shortage slip filed during order collection' },
          ],
        },
      },
    });

    await prisma.businessException.create({
      data: {
        area: 'STOCK',
        type: 'DAMAGED_STOCK',
        severity: 'MEDIUM',
        status: 'OPEN',
        department: 'STOCK_MANAGER',
        title: `${variants[1].sku}: 6 units held in Quarantine Bay Q-02 >48h`,
        details: 'Awaiting secondary QC seal integrity check before releasing to active sellable inventory.',
        variantId: variants[1].id,
        expectedQty: 6,
        actualQty: 6,
        raisedById: stock.id,
        actions: {
          create: [
            { actorId: stock.id, actorRoles: ['STOCK_MANAGER'], action: 'RAISED', note: 'Quarantine SLA reminder triggered' },
          ],
        },
      },
    });
    console.log('  Stock business exceptions seeded (2 open cases)');
  }

  // 8. Assigned Staff Performance Goals (Stock Manager & QC)
  if ((await prisma.goal.count()) === 0) {
    const start = new Date(Date.now() - 7 * 86_400_000);
    const nextWeek = new Date(Date.now() + 14 * 86_400_000);
    const lastMonth = new Date(Date.now() - 10 * 86_400_000);

    await prisma.goal.createMany({
      data: [
        {
          name: 'Prepare & Collect 25 Wholesale Salon Orders',
          description: 'Maintain accurate wholesale pack-to-unit picking and GRN dock intake across Wave 1–4 dispatches.',
          scope: 'INDIVIDUAL',
          assigneeId: stock.id,
          role: 'STOCK_MANAGER',
          metric: 'ORDERS_PREPARED',
          target: 25,
          startDate: start,
          deadline: nextWeek,
          reviewPeriod: 'Monthly Sprint',
          instructions: 'Attach warehouse bill reference and flag any short-picks immediately.',
          status: 'ACTIVE',
          createdById: owner.id,
        },
        {
          name: 'Submit 6 Physical Stock Count Reconciliations',
          description: 'Complete weekly physical shelf counts across Sector A & B high-value racks.',
          scope: 'TEAM',
          role: 'STOCK_MANAGER',
          metric: 'STOCK_COUNTS_SUBMITTED',
          target: 6,
          startDate: start,
          deadline: nextWeek,
          reviewPeriod: 'Monthly Sprint',
          status: 'ACTIVE',
          createdById: owner.id,
        },
        {
          name: 'Prior Month Cycle Count Reconciliation Target',
          description: 'Complete physical shelf counts across Sector A & B high-value racks.',
          scope: 'INDIVIDUAL',
          assigneeId: stock.id,
          role: 'STOCK_MANAGER',
          metric: 'STOCK_COUNTS_SUBMITTED',
          target: 4,
          startDate: new Date(Date.now() - 35 * 86_400_000),
          deadline: lastMonth,
          reviewPeriod: 'Prior Month',
          status: 'COMPLETED',
          resultValue: 4,
          closedAt: lastMonth,
          feedback: '100% cycle count compliance achieved on schedule.',
          createdById: owner.id,
        },
        {
          name: 'Pass 25 Packed Orders Through 5-Point QC Check',
          description: 'Complete 5-point seal, expiry, and quantity checks on packed orders before wave cutoff.',
          scope: 'INDIVIDUAL',
          assigneeId: qc.id,
          role: 'QUALITY_CONTROLLER',
          metric: 'QC_INSPECTIONS_PASSED',
          target: 25,
          startDate: start,
          deadline: nextWeek,
          reviewPeriod: 'Monthly Sprint',
          status: 'ACTIVE',
          createdById: owner.id,
        },
      ],
    });
    console.log('  Performance goals seeded for Stock Manager & Quality Controller');
  }

  console.log('Operational seed complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
