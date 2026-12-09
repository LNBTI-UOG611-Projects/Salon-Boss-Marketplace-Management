import { Global, Module } from '@nestjs/common';
import { OwnerExceptionsController, StaffExceptionsController } from './exceptions.controller';
import { ExceptionsService } from './exceptions.service';

/** Business exceptions recorded by departments and decided by the Owner where needed. */
@Global()
@Module({
  controllers: [StaffExceptionsController, OwnerExceptionsController],
  providers: [ExceptionsService],
  exports: [ExceptionsService],
})
export class ExceptionsModule {}
