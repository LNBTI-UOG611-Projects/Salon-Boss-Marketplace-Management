import { Injectable, Logger } from '@nestjs/common';
import { loadEnv } from '../../config/env';

/**
 * Sends SMS messages. The Sri Lankan SMS provider is not chosen yet.
 *
 * Development: messages are printed to the API console (look for "[SMS]").
 * Production: implement `sendViaProvider` for the chosen gateway and set SMS_PROVIDER.
 * A failed SMS is logged and reported to the caller; it never crashes the request.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger('SMS');

  async send(to: string, message: string): Promise<boolean> {
    const env = loadEnv();
    if (env.NODE_ENV !== 'production') {
      this.logger.log(`[SMS] to ${to}: ${message}`);
      return true;
    }
    try {
      return await this.sendViaProvider(to, message);
    } catch (err) {
      this.logger.error(`SMS to ${to} failed: ${(err as Error).message}`);
      return false;
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private async sendViaProvider(_to: string, _message: string): Promise<boolean> {
    throw new Error('No SMS provider configured. Implement SmsService.sendViaProvider.');
  }
}
