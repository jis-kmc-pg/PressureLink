import { IsString, IsNotEmpty, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({
    description: '로그인 ID',
    example: 'admin',
  })
  @IsString()
  @IsNotEmpty()
  loginId: string;

  @ApiProperty({
    description: '비밀번호',
    example: 'admin123',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password: string;
}
