import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user';
import { AddressesService } from './addresses.service';
import type { AddressDto } from './dto';

const customer = (id: string): AuthUser => ({ id, permissions: new Set(['account.self']) }) as unknown as AuthUser;

const base: AddressDto = {
  label: 'Ward Place salon',
  recipientName: 'Nimal Silva',
  phone: '0771234567',
  line1: 'No. 48/2, Ward Place',
  city: 'Colombo 07',
  district: 'Colombo',
  province: 'Western',
};

/** In-memory stand-in for the address table, honest about the writes the service makes. */
/** Prisma returns Decimal for lat/lng and a snapshot (not the live row) from reads. */
const dec = (v: unknown) => (typeof v === 'number' ? { toNumber: () => v } : (v ?? null));
const snap = (r: any) => ({ ...r, latitude: dec(r.latitude), longitude: dec(r.longitude) });

function makeDb(seed: Record<string, unknown>[] = []) {
  const rows: any[] = seed.map((r) => ({ deletedAt: null, isDefault: false, salon: null, ...r }));
  let nextId = rows.length + 1;
  const match = (r: any, where: any) =>
    (where.id === undefined || r.id === where.id) &&
    (where.userId === undefined || r.userId === where.userId) &&
    (where.deletedAt === undefined || r.deletedAt === where.deletedAt) &&
    (where.isDefault === undefined || r.isDefault === where.isDefault);

  const db: Record<string, unknown> = {
    address: {
      findMany: async ({ where }: any) => rows.filter((r) => match(r, where)).map(snap),
      findFirst: async ({ where }: any) => {
        const r = rows.find((x) => match(x, where));
        return r ? snap(r) : null;
      },
      count: async ({ where }: any) => rows.filter((r) => match(r, where)).length,
      create: async ({ data }: any) => {
        const row = { id: `addr${nextId++}`, salon: null, deletedAt: null, ...data };
        rows.push(row);
        return snap(row);
      },
      update: async ({ where, data }: any) => {
        const row = rows.find((r) => r.id === where.id)!;
        Object.assign(row, data);
        return snap(row);
      },
      updateMany: async ({ where, data }: any) => {
        const hit = rows.filter((r) => match(r, where));
        hit.forEach((r) => Object.assign(r, data));
        return { count: hit.length };
      },
    },
    salon: { findFirst: async ({ where }: any) => (where.id === 's1' && where.ownerId === 'cust1' ? { id: 's1' } : null) },
  };
  (db as any).$transaction = async (fn: (tx: unknown) => unknown) => fn(db);
  return { db: db as never, rows: () => rows };
}

describe('AddressesService - ownership', () => {
  it('lists only the signed-in customer’s own addresses', async () => {
    const { db } = makeDb([
      { id: 'a1', userId: 'cust1', ...base },
      { id: 'a2', userId: 'cust2', ...base, label: 'Someone else' },
    ]);
    const service = new AddressesService(db);
    const list = await service.list(customer('cust1'));
    expect(list.map((a) => a.id)).toEqual(['a1']);
  });

  it('refuses to update, delete or default another customer’s address', async () => {
    const { db } = makeDb([{ id: 'a2', userId: 'cust2', ...base }]);
    const service = new AddressesService(db);
    await expect(service.update(customer('cust1'), 'a2', base)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove(customer('cust1'), 'a2')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.setDefault(customer('cust1'), 'a2')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses to link an address to a salon the customer does not own', async () => {
    const { db } = makeDb();
    const service = new AddressesService(db);
    await expect(service.create(customer('cust2'), { ...base, salonId: 's1' })).rejects.toThrow(/unknown salon/i);
  });
});

describe('AddressesService - creation and updates', () => {
  it('saves a manually typed address with no pin at all', async () => {
    const { db } = makeDb();
    const service = new AddressesService(db);
    const saved = await service.create(customer('cust1'), base);
    expect(saved.latitude).toBeNull();
    expect(saved.longitude).toBeNull();
    expect(saved.locationSource).toBeNull();
    expect(saved.countryCode).toBe('LK');
    // First address is the default automatically.
    expect(saved.isDefault).toBe(true);
  });

  it('normalises a pin and records how it was obtained', async () => {
    const { db } = makeDb();
    const service = new AddressesService(db);
    const saved = await service.create(customer('cust1'), {
      ...base,
      latitude: 6.9147123456,
      longitude: 79.8612434321,
      locationSource: 'DEVICE_GPS',
      formattedAddress: '  No. 48/2, Ward Place, Colombo 07  ',
      googlePlaceId: 'place-abc',
    });
    expect(saved.latitude).toBe(6.914712);
    expect(saved.longitude).toBe(79.861243);
    expect(saved.locationSource).toBe('DEVICE_GPS');
    expect(saved.formattedAddress).toBe('No. 48/2, Ward Place, Colombo 07');
    expect(saved.googlePlaceId).toBe('place-abc');
  });

  it('rejects half a pin and an out-of-range pin', async () => {
    const { db } = makeDb();
    const service = new AddressesService(db);
    await expect(service.create(customer('cust1'), { ...base, latitude: 6.9 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.create(customer('cust1'), { ...base, latitude: 95, longitude: 79.8 }),
    ).rejects.toThrow(/-90 and 90/);
  });

  it('rejects a district that is not in the chosen province', async () => {
    const { db } = makeDb();
    const service = new AddressesService(db);
    await expect(
      service.create(customer('cust1'), { ...base, province: 'Northern', district: 'Colombo' }),
    ).rejects.toThrow(/not a district/i);
  });

  it('clears the pin when an edit removes it', async () => {
    const { db, rows } = makeDb();
    const service = new AddressesService(db);
    const saved = await service.create(customer('cust1'), { ...base, latitude: 6.9, longitude: 79.8 });
    await service.update(customer('cust1'), saved.id, base);
    const row = rows().find((r: any) => r.id === saved.id) as any;
    expect(row.latitude).toBeNull();
    expect(row.locationSource).toBeNull();
  });

  it('lets a customer keep several addresses', async () => {
    const { db } = makeDb();
    const service = new AddressesService(db);
    await service.create(customer('cust1'), base);
    await service.create(customer('cust1'), { ...base, label: 'Kandy branch' });
    expect((await service.list(customer('cust1'))).length).toBe(2);
  });
});

describe('AddressesService - one default per customer', () => {
  it('moves the default rather than adding a second one', async () => {
    const { db, rows } = makeDb();
    const service = new AddressesService(db);
    const first = await service.create(customer('cust1'), base);
    const second = await service.create(customer('cust1'), { ...base, label: 'Kandy', isDefault: true });
    const defaults = rows().filter((r: any) => r.userId === 'cust1' && r.isDefault);
    expect(defaults.map((r: any) => r.id)).toEqual([second.id]);
    expect(first.id).not.toBe(second.id);
  });

  it('setDefault leaves exactly one default', async () => {
    const { db, rows } = makeDb();
    const service = new AddressesService(db);
    const first = await service.create(customer('cust1'), base);
    await service.create(customer('cust1'), { ...base, label: 'Kandy', isDefault: true });
    await service.setDefault(customer('cust1'), first.id);
    expect(rows().filter((r: any) => r.isDefault).map((r: any) => r.id)).toEqual([first.id]);
  });

  it('deleting the default promotes another address and never leaves two', async () => {
    const { db, rows } = makeDb();
    const service = new AddressesService(db);
    const first = await service.create(customer('cust1'), base);
    await service.create(customer('cust1'), { ...base, label: 'Kandy' });
    await service.remove(customer('cust1'), first.id);
    const live = rows().filter((r: any) => !r.deletedAt);
    expect(live.filter((r: any) => r.isDefault).length).toBe(1);
    // Deleting is a soft delete: the row survives so order snapshots stay intact.
    expect(rows().find((r: any) => r.id === first.id)?.deletedAt).toBeInstanceOf(Date);
  });
});
