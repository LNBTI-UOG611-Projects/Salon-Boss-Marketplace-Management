import { Injectable, Logger } from '@nestjs/common';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { loadEnv } from '../../config/env';

/**
 * Server-only Supabase client using the service-role key.
 * NEVER expose this client or its key to web/mobile.
 */
@Injectable()
export class SupabaseAdminService {
  private readonly logger = new Logger(SupabaseAdminService.name);
  readonly client: SupabaseClient | null;

  constructor() {
    const env = loadEnv();
    this.client = env.SUPABASE_SERVICE_ROLE_KEY
      ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;
    if (!this.client) {
      this.logger.warn('SUPABASE_SERVICE_ROLE_KEY not set: storage and auth admin features are disabled.');
    }
  }

  require(): SupabaseClient {
    if (!this.client) {
      throw new Error('Supabase admin is not configured (set SUPABASE_SERVICE_ROLE_KEY in apps/api/.env)');
    }
    return this.client;
  }

  /**
   * Checks a password without keeping a session: signs in on a throw-away client, then signs that
   * session out again. Used before a password change and before deleting an account.
   */
  async passwordIsCorrect(email: string, password: string): Promise<boolean> {
    const env = loadEnv();
    if (!env.SUPABASE_SERVICE_ROLE_KEY) return false;
    const probe = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await probe.auth.signInWithPassword({ email, password });
    if (error || !data.session) return false;
    await this.require().auth.admin.signOut(data.session.access_token, 'local').catch(() => undefined);
    return true;
  }

  /** Whether the Supabase account's email address has been confirmed. */
  async isEmailConfirmed(authUserId: string): Promise<boolean> {
    if (!this.client) return false;
    const { data, error } = await this.client.auth.admin.getUserById(authUserId);
    if (error || !data.user) return false;
    return !!data.user.email_confirmed_at;
  }
}
