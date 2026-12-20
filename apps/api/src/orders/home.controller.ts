import { Controller, DefaultValuePipe, Get, ParseIntPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { HomeService } from './home.service';

@ApiTags('account')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('account/home')
export class HomeController {
  constructor(private readonly home: HomeService) {}

  /** Personalised home: greeting, interests, regular products, picks, favourite brands, last order. */
  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.home.home(user);
  }

  @Get('selected-products')
  selectedProducts(
    @CurrentUser() user: AuthUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('q') q?: string,
  ) {
    return this.home.selectedProducts(user, page, typeof q === 'string' ? q : '');
  }
}
