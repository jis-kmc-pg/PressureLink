import { Controller, Get, Post, Put, Query, Body, UseGuards, ParseIntPipe, NotFoundException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { SendNotificationDto } from './dto/send-notification.dto';
import { NotificationSettingsDto } from './dto/notification-settings.dto';
import { EventsService } from '../events/events.service';

@ApiTags('Notifications')
@Controller('notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly eventsService: EventsService,
  ) {}

  @Post('send')
  @ApiOperation({ summary: '수동 알림 전송' })
  @ApiResponse({ status: 201, description: '알림 전송 성공' })
  @ApiResponse({ status: 404, description: '이벤트 또는 사용자를 찾을 수 없음' })
  async sendNotification(@Body() dto: SendNotificationDto) {
    const event = await this.eventsService.findOne(dto.eventId);
    if (!event) {
      throw new NotFoundException('EVENT_NOT_FOUND');
    }

    return this.notificationsService.sendToUser(dto.userId, event, dto.type);
  }

  @Get('history')
  @ApiOperation({ summary: '알림 히스토리' })
  @ApiQuery({ name: 'userId', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: '알림 히스토리 조회 성공' })
  async getHistory(
    @CurrentUser() user: User,
    @Query('userId', new ParseIntPipe({ optional: true })) userId?: number,
    @Query('page', new ParseIntPipe({ optional: true })) page?: number,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ) {
    const targetUserId = user.role === 'ADMIN' && userId ? userId : user.id;
    return this.notificationsService.getHistory(targetUserId, page, limit);
  }

  @Put('settings')
  @ApiOperation({ summary: '알림 설정 변경' })
  @ApiResponse({ status: 200, description: '알림 설정 업데이트 성공' })
  async updateSettings(
    @CurrentUser() user: User,
    @Body() dto: NotificationSettingsDto,
  ) {
    return this.notificationsService.updateSettings(user.id, dto);
  }
}
