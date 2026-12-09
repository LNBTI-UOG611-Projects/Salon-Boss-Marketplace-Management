import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { StockRowDto } from '@bossone/shared';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { StorageService } from '../common/storage/storage.service';
import { CountDraftsService } from './count-drafts.service';
import {
  CountCandidateQuery,
  EvidenceUploadDto,
  LocationCreateDto,
  LocationUpdateDto,
  StockConfigDto,
  StockCountDecisionDto,
  StockCountListQuery,
  SaveCountDraftDto,
  StockCountSubmitDto,
  StockListQuery,
  StockMoveDto,
} from './dto';
import { InventoryService } from './inventory.service';
import { LocationsService } from './locations.service';
import { STOCK_EVIDENCE_BUCKET, StockCountsService } from './stock-counts.service';

/** Filters and pages stock rows (the catalogue is small enough to work out flags in memory). */
export function pageStock(rows: StockRowDto[], q: StockListQuery) {
  const term = q.q?.trim().toLowerCase();
  const filtered = rows.filter((r) => {
    if (term && !`${r.sku} ${r.productName} ${r.variantName} ${r.brand ?? ''}`.toLowerCase().includes(term)) return false;
    if (q.category && r.category !== q.category) return false;
    if (q.flag === 'TRACKED') return r.tracked;
    if (q.flag && !r.flags.includes(q.flag)) return false;
    return true;
  });
  const pageSize = q.pageSize ?? 25;
  const page = Math.max(1, Math.min(q.page ?? 1, Math.max(1, Math.ceil(filtered.length / pageSize))));
  return { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pageSize };
}

/**
 * Stock Manager contract: physical stock work and stock counts. Screens for the Stock Manager are
 * built by that role's team member; the Owner cannot use these routes (no stock.count permission).
 */
@ApiTags('staff-stock')
@ApiBearerAuth()
@RequirePermissions('stock.count')
@Controller('staff/stock')
export class StaffStockController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly counts: StockCountsService,
    private readonly drafts: CountDraftsService,
    private readonly storage: StorageService,
  ) {}

  @Get()
  async list(@Query() q: StockListQuery) {
    return pageStock(await this.inventory.rows(), q);
  }

  @Post(':variantId/move')
  move(@CurrentUser() user: AuthUser, @Param('variantId', ParseUUIDPipe) variantId: string, @Body() body: StockMoveDto) {
    return this.inventory.move(user, variantId, body.action, body.quantity, body.reason);
  }

  @Put(':variantId/settings')
  configure(@CurrentUser() user: AuthUser, @Param('variantId', ParseUUIDPipe) variantId: string, @Body() body: StockConfigDto) {
    return this.inventory.configure(user, variantId, body);
  }

  @Post('evidence-upload')
  async evidenceUpload(@CurrentUser() user: AuthUser, @Body() body: EvidenceUploadDto) {
    const signed = await this.storage.signedUploadUrl(STOCK_EVIDENCE_BUCKET, `${user.id}/${randomUUID()}.${body.extension}`);
    return { signedUrl: signed.signedUrl, token: signed.token, path: signed.path };
  }

  @Post('counts')
  submitCount(@CurrentUser() user: AuthUser, @Body() body: StockCountSubmitDto) {
    return this.counts.submit(user, body);
  }

  @Get('counts')
  myCounts(@CurrentUser() user: AuthUser, @Query() q: StockCountListQuery) {
    return this.counts.list(q.status, user.id);
  }

  /* ---- UI11 Physical stock count & reconciliation ---- */

  /** Drafts this counter started, plus every count that has been submitted or decided. */
  @Get('count-board')
  countBoard(@CurrentUser() user: AuthUser) {
    return this.drafts.board(user);
  }

  /** Products that can be added to a draft, with their pack size and system quantity. */
  @Get('count-candidates')
  countCandidates(@Query() q: CountCandidateQuery) {
    return this.drafts.candidates(q.q, q.locationId, q.take);
  }

  @Get('count-board/:id')
  countBatch(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.batch(user, id);
  }

  /** Save the floor count so far. Changes no stock and is invisible to the Owner. */
  @Post('count-board/draft')
  saveDraft(@CurrentUser() user: AuthUser, @Body() body: SaveCountDraftDto) {
    return this.drafts.saveDraft(user, body);
  }

  /** Hand the draft to the Owner, who is the only one who can turn a difference into a movement. */
  @Post('count-board/:id/submit')
  submitDraft(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.submitDraft(user, id);
  }
}

/** Owner: stock oversight, stock-count decisions and stock locations. No routine stock changes. */
@ApiTags('owner-stock')
@ApiBearerAuth()
@RequirePermissions('owner.oversight', 'inventory.read')
@Controller('owner/stock')
export class OwnerStockController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly counts: StockCountsService,
    private readonly locations: LocationsService,
  ) {}

  @Get()
  async list(@Query() q: StockListQuery) {
    const rows = await this.inventory.rows();
    const categories = [...new Set(rows.map((r) => r.category).filter((c): c is string => !!c))].sort();
    return { summary: this.inventory.summarize(rows), categories, ...pageStock(rows, q) };
  }

  @Get('movements')
  movements() {
    return this.inventory.movements({}, 40);
  }

  @Get('variants/:variantId')
  async variant(@Param('variantId', ParseUUIDPipe) variantId: string) {
    const row = (await this.inventory.rows()).find((r) => r.variantId === variantId) ?? null;
    return { row, movements: await this.inventory.movements({ variantId }, 25) };
  }

  @Get('counts')
  countList(@Query() q: StockCountListQuery) {
    return this.counts.list(q.status);
  }

  @Get('counts/:id')
  count(@Param('id', ParseUUIDPipe) id: string) {
    return this.counts.get(id);
  }

  @RequirePermissions('stock.decide')
  @Post('counts/:id/decision')
  decide(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: StockCountDecisionDto) {
    return this.counts.decide(user, id, body.decision, body.note);
  }

  @Get('locations')
  locationList() {
    return this.locations.list();
  }

  @RequirePermissions('locations.manage')
  @Post('locations')
  createLocation(@CurrentUser() user: AuthUser, @Body() body: LocationCreateDto) {
    return this.locations.create(user, body);
  }

  @RequirePermissions('locations.manage')
  @Patch('locations/:id')
  updateLocation(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: LocationUpdateDto) {
    return this.locations.update(user, id, body);
  }
}
