import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsEnum, IsOptional } from 'class-validator';

export class SendNotificationDto {
  @ApiProperty({
    description: '이벤트 ID',
    example: 1,
  })
  @IsInt()
  eventId: number;

  @ApiProperty({
    description: '수신자 사용자 ID',
    example: 5,
  })
  @IsInt()
  userId: number;

  @ApiProperty({
    description: '알림 타입',
    enum: ['FCM', 'SMS'],
    example: 'FCM',
  })
  @IsEnum(['FCM', 'SMS'])
  type: 'FCM' | 'SMS';
}
