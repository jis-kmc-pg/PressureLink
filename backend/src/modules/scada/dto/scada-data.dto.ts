import { ApiProperty } from '@nestjs/swagger';

export class ScadaDataDto {
  @ApiProperty({
    description: '정압기 ID',
    example: 'REG-001',
  })
  regulatorId: string;

  @ApiProperty({
    description: '압력 값',
    example: 85.5,
  })
  pressure: number;

  @ApiProperty({
    description: '타임스탬프',
    example: '2026-02-24T10:00:00Z',
  })
  timestamp: Date;

  @ApiProperty({
    description: '침입 타이머 (초)',
    example: 120,
  })
  intrusionTimer: number;
}
