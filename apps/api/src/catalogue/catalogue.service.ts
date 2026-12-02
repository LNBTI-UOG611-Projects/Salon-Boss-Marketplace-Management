import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const VISIBLE: Prisma.ProductWhereInput = {
  status: 'ACTIVE',
  listPrice: { not: null },
  customerVisible: true,
  category: { customerVisible: true },
};

@Injectable()
export class CatalogueService {
  constructor(private readonly prisma: PrismaService) {}

  async products() {
    return this.prisma.product.findMany({
      where: VISIBLE,
      select: {
        id: true,
        name: true,
        listPrice: true,
        inStock: true,
        brand: {
          select: { name: true, slug: true },
        },
        category: {
          select: { name: true, slug: true },
        },
      },
      orderBy: { name: 'asc' },
      take: 100,
    });
  }

  async brands() {
    return this.prisma.brand.findMany({
      where: { products: { some: VISIBLE } },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    });
  }

  async categories() {
    return this.prisma.category.findMany({
      where: { customerVisible: true },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    });
  }
}
