import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsEnum, IsOptional, MaxLength } from 'class-validator';
import { EventType, EventSeverity } from '../entities/event.entity';

export class CreateEventDto {
  @ApiProperty({
    description: '정압기 ID',
    example: 'REG-001',
  })
  @IsString()
  @MaxLength(50)
  regulatorId: string;

  @ApiProperty({
    description: '이벤트 타입',
    enum: ['INTRUSION', 'PRESSURE_HIGH', 'PRESSURE_LOW', 'MAINTENANCE'],
    example: 'PRESSURE_HIGH',
  })
  @IsEnum(['INTRUSION', 'PRESSURE_HIGH', 'PRESSURE_LOW', 'MAINTENANCE'])
  type: EventType;

  @ApiProperty({
    description: '심각도',
    enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    example: 'HIGH',
  })
  @IsEnum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  severity: EventSeverity;

  @ApiProperty({
    description: '이벤트 설명',
    example: '압력 임계값 초과: 120 (정상: ≤100)',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}
