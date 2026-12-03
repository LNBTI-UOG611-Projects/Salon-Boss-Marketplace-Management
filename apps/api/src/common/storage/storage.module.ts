import { Global, Module } from '@nestjs/common';
import { SmsService } from '../sms/sms.service';
import { SupabaseAdminService } from '../supabase/supabase-admin.service';
import { StorageService } from './storage.service';

/** Shared infrastructure services: Supabase admin client, private storage, SMS. */
@Global()
@Module({
  providers: [SupabaseAdminService, StorageService, SmsService],
  exports: [SupabaseAdminService, StorageService, SmsService],
})
export class StorageModule {}
