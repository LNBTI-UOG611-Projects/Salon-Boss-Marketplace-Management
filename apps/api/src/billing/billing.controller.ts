import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, RequirePermissions } from '../auth/decorators';
import { BillingService, type PdfFile } from './billing.service';
import { DocumentQueryDto, IssueCreditNoteDto, ListInvoicesQueryDto } from './dto';

/** Minimal response shape (Express) used to stream a PDF. */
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

/** Invoices, receipts and credit notes (H17) and My Loyalty & Rewards (H18). Own documents only. */
@ApiTags('account-billing')
@ApiBearerAuth()
@RequirePermissions('account.self')
@Controller('account')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('invoices')
  invoices(@CurrentUser() user: AuthUser, @Query() query: ListInvoicesQueryDto) {
    return this.billing.invoices(user, query);
  }

  @Get('invoices/:orderId')
  invoice(@CurrentUser() user: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.billing.invoice(user, orderId);
  }

  /** Genuine server-generated PDF (?kind=invoice|receipt). */
  @Get('invoices/:orderId/pdf')
  @ApiProduces('application/pdf')
  async invoicePdf(@CurrentUser() user: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string, @Query() q: DocumentQueryDto, @Res() res: FileResponse) {
    sendPdf(res, await this.billing.invoiceFile(user, orderId, q.kind ?? 'invoice'));
  }

  @Get('credit-notes')
  creditNotes(@CurrentUser() user: AuthUser) {
    return this.billing.creditNotes(user);
  }

  @Get('credit-notes/:id/pdf')
  @ApiProduces('application/pdf')
  async creditNotePdf(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: FileResponse) {
    sendPdf(res, await this.billing.creditNoteFile(user, id));
  }

  @Get('loyalty')
  loyalty(@CurrentUser() user: AuthUser) {
    return this.billing.loyalty(user);
  }
}

/** Staff contract: the Accountant issues credit notes. No staff screen is built here. */
@ApiTags('manage / credit-notes')
@ApiBearerAuth()
@RequirePermissions('credit_notes.issue')
@Controller('manage/credit-notes')
export class ManageCreditNotesController {
  constructor(private readonly billing: BillingService) {}

  @Post()
  issue(@CurrentUser() user: AuthUser, @Body() body: IssueCreditNoteDto) {
    return this.billing.issueCreditNote(user, body);
  }
}
