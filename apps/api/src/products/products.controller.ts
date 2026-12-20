import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators';
import { CatalogueService } from './catalogue.service';
import { ListProductsQuery } from './dto';
import { ProductsService } from './products.service';

/** Customer-facing catalogue. Open to guests so salons can browse before signing up. */
@ApiTags('catalogue')
@Public()
@Controller()
export class ProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly catalogue: CatalogueService,
  ) {}

  @Get('products')
  list(@Query() query: ListProductsQuery) {
    return this.products.listForCustomers(query);
  }

  /** Sidebar counts for Shop All (categories, brands, stock, price range) for the given filters. */
  @Get('products/facets')
  facets(@Query() query: ListProductsQuery) {
    return this.products.facets(query);
  }

  @Get('products/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.getForCustomers(id);
  }

  /** Everything the home page needs in one call. */
  @Get('catalogue/home')
  home() {
    return this.catalogue.home();
  }

  @Get('catalogue/categories')
  categories() {
    return this.catalogue.categories();
  }

  @Get('catalogue/categories/:slug')
  category(@Param('slug') slug: string) {
    return this.catalogue.category(slug);
  }

  @Get('catalogue/brands')
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'specialty', required: false })
  @ApiQuery({ name: 'letter', required: false })
  @ApiQuery({ name: 'category', required: false, description: 'Top-level category slug' })
  brands(
    @Query('q') q?: string,
    @Query('specialty') specialty?: string,
    @Query('letter') letter?: string,
    @Query('category') category?: string,
  ) {
    return this.catalogue.brands({
      q: q?.slice(0, 100),
      specialty: specialty?.slice(0, 80),
      letter: letter && /^[A-Za-z]$/.test(letter) ? letter : undefined,
      category: category && /^[a-z0-9-]{1,80}$/.test(category) ? category : undefined,
    });
  }

  @Get('catalogue/brands/:slug')
  brand(@Param('slug') slug: string) {
    return this.catalogue.brand(slug);
  }
}
