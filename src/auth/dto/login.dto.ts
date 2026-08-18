import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'ana@example.com' })
  @IsString()
  identifier: string;

  @ApiProperty({ example: 'Contraseña123!' })
  @IsString()
  @MinLength(1)
  password: string;
}
