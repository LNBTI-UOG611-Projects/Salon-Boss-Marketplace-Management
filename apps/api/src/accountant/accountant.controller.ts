import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { AuditService } from '../audit/audit.service';
import { BillingService, type PdfFile } from '../billing/billing.service';
import { DocumentQueryDto } from '../billing/dto';
import { actorOf } from '../common/actor';
import { AccountantService } from './accountant.service';
import { AdjustmentsService } from './adjustments.service';
import { CashService } from './cash.service';
import { AccListQuery, AdjustmentDecisionDto, ClosingDayQuery, CreateAdjustmentDto, DifferenceReviewDto, RecordHandoverDto, RecordRefundDto } from './dto';

interface FileResponse {
  setHeader(name: string, value: string): void;
  send(body: Buffer): void;
}

function sendPdf(res: FileResponse, file: PdfFile) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
  res.setHeader('Content-Length', String(file.body.length));
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(file.body);
}

/**
 * Accountant workspace API. Every route needs a signed-in staff account with `finance.close`
 * (granted to the Accountant role only); write routes also need the permission of that action.
 * Decisions that already have an endpoint elsewhere (returns, cancellations, credit notes,
 * expenses, daily closing) are not duplicated here: the screens call those endpoints.
 */
@ApiTags('accountant')
@ApiBearerAuth()
@RequirePermissions('finance.close')
@Controller('accountant')
export class AccountantController {
  constructor(
    private readonly acc: AccountantService,
    private readonly cash: CashService,
    private readonly corrections: AdjustmentsService,
    private readonly billing: BillingService,
    private readonly audit: AuditService,
  ) {}

  /* ---- Overview ---- */

  @Get('dashboard')
  dashboard(@Query() q: AccListQuery) {
    return this.acc.dashboard(q);
  }

  @Get('orders')
  orders(@Query() q: AccListQuery) {
    return this.acc.orders(q);
  }

  @Get('orders/:id')
  order(@Param('id', ParseUUIDPipe) id: string) {
    return this.acc.order(id);
  }

  @Get('customers')
  customers(@Query() q: AccListQuery) {
    return this.acc.customers(q);
  }

  @Get('customers/:id')
  customer(@Param('id', ParseUUIDPipe) id: string) {
    return this.acc.customer(id);
  }

  /* ---- Payments & collections ---- */

  @RequirePermissions('finance.close', 'payments.verify')
  @Get('online-payments')
  onlinePayments(@Query() q: AccListQuery) {
    return this.acc.onlinePayments(q);
  }

  @RequirePermissions('finance.close', 'payments.reconcile')
  @Get('cod')
  cod(@Query() q: AccListQuery) {
    return this.cash.cod(q);
  }

  @RequirePermissions('finance.close', 'payments.reconcile')
  @Get('cod/deliverers/:delivererId/pending')
  pending(@Param('delivererId', ParseUUIDPipe) delivererId: string) {
    return this.cash.pendingCollections(delivererId);
  }

  @RequirePermissions('finance.close', 'payments.reconcile')
  @Get('handovers')
  handovers(@Query() q: AccListQuery) {
    return this.cash.handovers(q);
  }

  @RequirePermissions('finance.close', 'payments.reconcile')
  @Post('handovers')
  recordHandover(@CurrentUser() user: AuthUser, @Body() body: RecordHandoverDto) {
    return this.cash.recordHandover(user, body);
  }

  @Get('outstanding')
  outstanding(@Query() q: AccListQuery) {
    return this.acc.outstanding(q);
  }

  @RequirePermissions('finance.close', 'payments.reconcile')
  @Get('differences')
  differences(@Query() q: AccListQuery) {
    return this.corrections.differences(q);
  }

  @RequirePermissions('finance.close', 'payments.reconcile')
  @Post('differences/:key/review')
  reviewDifference(@CurrentUser() user: AuthUser, @Param('key', ParseUUIDPipe) key: string, @Body() body: DifferenceReviewDto) {
    return this.corrections.reviewDifference(user, key, body);
  }

  /* ---- Financial operations ---- */

  @RequirePermissions('finance.close', 'returns.decide')
  @Get('refunds')
  refunds(@Query() q: AccListQuery) {
    return this.corrections.refunds(q);
  }

  @RequirePermissions('finance.close', 'returns.decide')
  @Post('refunds')
  recordRefund(@CurrentUser() user: AuthUser, @Body() body: RecordRefundDto) {
    return this.corrections.recordRefund(user, body);
  }

  @RequirePermissions('finance.close', 'adjustments.manage')
  @Get('adjustments')
  adjustments(@Query() q: AccListQuery) {
    return this.corrections.adjustments(q);
  }

  @RequirePermissions('finance.close', 'adjustments.manage')
  @Post('adjustments')
  createAdjustment(@CurrentUser() user: AuthUser, @Body() body: CreateAdjustmentDto) {
    return this.corrections.createAdjustment(user, body);
  }

  @RequirePermissions('finance.close', 'adjustments.manage')
  @Post('adjustments/:id/decision')
  decideAdjustment(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: AdjustmentDecisionDto) {
    return this.corrections.decideAdjustment(user, id, body.approve, body.note);
  }

  @RequirePermissions('finance.close', 'adjustments.manage')
  @Get('approvals')
  approvals() {
    return this.corrections.approvals();
  }

  /* ---- Documents (PDFs are generated by the billing module) ---- */

  @RequirePermissions('finance.close', 'credit_notes.issue')
  @Get('documents')
  documents(@Query() q: AccListQuery) {
    return this.acc.documents(q);
  }

  @RequirePermissions('finance.close', 'credit_notes.issue')
  @Get('documents/invoice/:orderId')
  invoice(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.billing.anyInvoice(orderId);
  }

  @RequirePermissions('finance.close', 'credit_notes.issue')
  @Get('documents/invoice/:orderId/pdf')
  @ApiProduces('application/pdf')
  async invoicePdf(@CurrentUser() user: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string, @Query() q: DocumentQueryDto, @Res() res: FileResponse) {
    const file = await this.billing.anyInvoiceFile(orderId, q.kind ?? 'invoice');
    await this.audit.record({ ...actorOf(user), action: 'document.invoice.export', entityType: 'Order', entityId: orderId, newValues: { file: file.fileName, kind: q.kind ?? 'invoice' } });
    sendPdf(res, file);
  }

  @RequirePermissions('finance.close', 'credit_notes.issue')
  @Get('documents/credit-note/:id/pdf')
  @ApiProduces('application/pdf')
  async creditNotePdf(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: FileResponse) {
    const file = await this.billing.anyCreditNoteFile(id);
    await this.audit.record({ ...actorOf(user), action: 'document.credit_note.export', entityType: 'CreditNote', entityId: id, newValues: { file: file.fileName } });
    sendPdf(res, file);
  }

  /* ---- Records ---- */

  @Get('closing-day')
  closingDay(@Query() q: ClosingDayQuery) {
    return this.cash.closingDay(q.date);
  }
}
