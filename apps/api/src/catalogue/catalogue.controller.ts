import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/decorators';
import { CatalogueService } from './catalogue.service';

@Public()
@Controller('catalogue')
export class CatalogueController {
  constructor(
    private readonly catalogue: CatalogueService,
  ) {}

  @Get('products')
  products() {
    return this.catalogue.products();
  }

  @Get('brands')
  brands() {
    return this.catalogue.brands();
  }

  @Get('categories')
  categories() {
    return this.catalogue.categories();
  }
}
