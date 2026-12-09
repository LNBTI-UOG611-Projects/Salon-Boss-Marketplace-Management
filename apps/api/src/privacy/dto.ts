import { ApiProperty } from '@nestjs/swagger';
import { Equals, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  currentPassword: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(200)
  newPassword: string;
}

/** Account deletion (H22): password again, plus the word DELETE typed by the customer. */
export class DeleteAccountDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  password: string;

  @ApiProperty({ example: 'DELETE' })
  @IsString()
  @Equals('DELETE', { message: 'Type DELETE to confirm' })
  confirm: string;
}
