import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification } from './entities/notification.entity';
import { Event } from '../events/entities/event.entity';
import { FcmProvider, FcmMessage } from './providers/fcm.provider';
import { SmsProvider } from './providers/sms.provider';
import { UsersService } from '../users/users.service';
import { PaginatedResponse } from '../../common/interfaces/paginated-response.interface';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    private readonly fcmProvider: FcmProvider,
    private readonly smsProvider: SmsProvider,
    private readonly usersService: UsersService,
  ) {}

  async sendToUser(
    userId: number,
    event: Event,
    type: 'FCM' | 'SMS',
  ): Promise<Notification> {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('USER_NOT_FOUND');
    }

    const messageText = this.buildMessageText(event);
    const notification = this.notificationRepository.create({
      eventId: event.id,
      userId,
      type,
      message: messageText,
      status: 'PENDING',
    });

    try {
      if (type === 'FCM') {
        if (!user.fcmToken) {
          throw new Error('FCM_TOKEN_NOT_REGISTERED');
        }
        const fcmMessage = this.buildFcmMessage(event);
        await this.fcmProvider.send(user.fcmToken, fcmMessage);
      } else if (type === 'SMS') {
        await this.smsProvider.send(user.phone, messageText);
      }

      notification.status = 'SENT';
      notification.sentAt = new Date();
      this.logger.log(`알림 전송 성공: ${type} to User ${userId}`);
    } catch (error) {
      notification.status = 'FAILED';
      this.logger.error(`알림 전송 실패: ${type} to User ${userId}`, error);
    }

    return this.notificationRepository.save(notification);
  }

  async sendBulk(
    userIds: number[],
    event: Event,
    type: 'FCM' | 'SMS',
  ): Promise<Notification[]> {
    const promises = userIds.map((userId) =>
      this.sendToUser(userId, event, type),
    );

    return Promise.all(promises);
  }

  async sendAutoNotification(event: Event): Promise<void> {
    // HIGH/CRITICAL 이벤트만 알림 전송
    if (!['HIGH', 'CRITICAL'].includes(event.severity)) {
      return;
    }

    // 담당자가 지정된 경우 담당자에게만 전송
    if (event.assignedUserId) {
      await this.sendToUser(event.assignedUserId, event, 'FCM');

      // CRITICAL은 SMS도 전송
      if (event.severity === 'CRITICAL') {
        await this.sendToUser(event.assignedUserId, event, 'SMS');
      }

      return;
    }

    // 담당자 미지정 시 ADMIN 전체에게 전송
    const admins = await this.usersService.findByRole('ADMIN');
    const adminIds = admins.map((admin) => admin.id);

    await this.sendBulk(adminIds, event, 'FCM');

    if (event.severity === 'CRITICAL') {
      await this.sendBulk(adminIds, event, 'SMS');
    }
  }

  async getHistory(
    userId?: number,
    page: number = 1,
    limit: number = 20,
  ): Promise<PaginatedResponse<Notification>> {
    const qb = this.notificationRepository.createQueryBuilder('notification');

    if (userId) {
      qb.andWhere('notification.user_id = :userId', { userId });
    }

    qb.orderBy('notification.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateSettings(userId: number, settings: any): Promise<any> {
    // TODO: UserNotificationSettings 엔티티와 함께 구현
    // 현재는 설정값을 반환만 함
    this.logger.log(`알림 설정 업데이트: User ${userId}`, settings);
    return {
      userId,
      ...settings,
      updatedAt: new Date(),
    };
  }

  private buildFcmMessage(event: Event): FcmMessage {
    const severityEmoji = {
      LOW: '🔵',
      MEDIUM: '🟡',
      HIGH: '🟠',
      CRITICAL: '🔴',
    };

    return {
      title: `${severityEmoji[event.severity]} [${event.type}] ${event.regulatorId}`,
      body: event.description || '이벤트 발생',
      data: {
        eventId: event.id.toString(),
        type: event.type,
        severity: event.severity,
        regulatorId: event.regulatorId,
      },
    };
  }

  private buildMessageText(event: Event): string {
    const severityEmoji = {
      LOW: '🔵',
      MEDIUM: '🟡',
      HIGH: '🟠',
      CRITICAL: '🔴',
    };

    return `${severityEmoji[event.severity]} [${event.type}] ${event.regulatorId}\n${event.description}`;
  }
}
