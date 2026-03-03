import { ApiProperty } from '@nestjs/swagger';

export class TrendDataPoint {
  @ApiProperty({
    description: '타임스탬프',
    example: '2026-02-25T10:00:00.000Z',
    type: String,
  })
  timestamp: Date;

  @ApiProperty({
    description: '압력 값',
    example: 75.5,
    type: Number,
  })
  pressure: number;
}

export class TrendResponseDto {
  @ApiProperty({
    description: '정압기 ID',
    example: 'REG-001',
    type: String,
  })
  regulatorId: string;

  @ApiProperty({
    description: '시간 범위',
    example: '24h',
    type: String,
  })
  range: string;

  @ApiProperty({
    description: '데이터 포인트 수',
    example: 144,
    type: Number,
  })
  dataPoints: number;

  @ApiProperty({
    description: '평균 압력',
    example: 72.3,
    type: Number,
  })
  avgPressure: number;

  @ApiProperty({
    description: '최소 압력',
    example: 65.0,
    type: Number,
  })
  minPressure: number;

  @ApiProperty({
    description: '최대 압력',
    example: 82.5,
    type: Number,
  })
  maxPressure: number;

  @ApiProperty({
    description: '트렌드 데이터',
    type: [TrendDataPoint],
  })
  data: TrendDataPoint[];
}
