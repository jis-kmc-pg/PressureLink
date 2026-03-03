import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';

export class AssignUserDto {
  @ApiProperty({
    description: '할당할 사용자 ID',
    example: 2,
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  userId: number;
}
