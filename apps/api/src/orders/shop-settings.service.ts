import { Injectable } from '@nestjs/common';
import { DEFAULT_SHOP_SETTINGS, SHOP_SETTING_KEYS, type ShopSettings } from '@bossone/shared';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Delivery fee, free-delivery amount and cash-on-delivery limit.
 * Stored in system_settings so the Owner can change them without a code change; defaults apply until then.
 */
@Injectable()
export class ShopSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<ShopSettings> {
    const rows = await this.prisma.systemSetting.findMany({ where: { key: { in: Object.values(SHOP_SETTING_KEYS) } } });
    const value = (key: keyof ShopSettings) => rows.find((r) => r.key === SHOP_SETTING_KEYS[key])?.value;
    const num = (key: keyof ShopSettings) => {
      const v = Number(value(key));
      return Number.isFinite(v) && v >= 0 ? v : DEFAULT_SHOP_SETTINGS[key];
    };
    return {
      deliveryFee: num('deliveryFee'),
      freeDeliveryFrom: num('freeDeliveryFrom'),
      codMaxTotal: num('codMaxTotal'),
    };
  }
}
