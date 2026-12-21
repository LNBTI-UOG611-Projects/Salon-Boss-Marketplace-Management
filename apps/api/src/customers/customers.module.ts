import { Module } from '@nestjs/common';
import { AccountController, AddressesController, SalonsController } from './account.controller';
import { AddressesService } from './addresses.service';
import { ManageVerificationController } from './manage-verification.controller';
import { ProfileService } from './profile.service';
import { PublicRegistrationController, RegistrationController } from './registration.controller';
import { RegistrationService } from './registration.service';
import { SalonsService } from './salons.service';
import { VerificationService } from './verification.service';

/** Section A (Member 01): customer account, salons, addresses and verification. */
@Module({
  controllers: [
    AccountController,
    SalonsController,
    AddressesController,
    ManageVerificationController,
    RegistrationController,
    PublicRegistrationController,
  ],
  providers: [ProfileService, VerificationService, SalonsService, AddressesService, RegistrationService],
  exports: [VerificationService, SalonsService, AddressesService],
})
export class CustomersModule {}
