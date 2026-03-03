import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { EventStatus } from '../entities/event.entity';

export class UpdateStatusDto {
  @ApiProperty({
    description: '이벤트 상태',
    enum: ['PENDING', 'IN_PROGRESS', 'RESOLVED'],
    example: 'RESOLVED',
  })
  @IsEnum(['PENDING', 'IN_PROGRESS', 'RESOLVED'])
  status: EventStatus;
}
