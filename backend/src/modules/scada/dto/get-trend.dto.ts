import { IsNotEmpty, IsString, IsOptional, IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class GetTrendDto {
  @ApiProperty({
    description: '정압기 ID',
    example: 'REG-001',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  regulatorId: string;

  @ApiProperty({
    description: '시간 범위',
    example: '24h',
    enum: ['1h', '6h', '24h', '7d', '30d'],
    default: '24h',
  })
  @IsOptional()
  @IsIn(['1h', '6h', '24h', '7d', '30d'])
  range?: string = '24h';

  @ApiProperty({
    description: '데이터 간격 (분 단위)',
    example: 10,
    type: Number,
    default: 10,
  })
  @IsOptional()
  interval?: number = 10;
}
