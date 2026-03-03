import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as admin from 'firebase-admin';

export interface FcmMessage {
  title: string;
  body: string;
  data?: Record<string, string>;
}

@Injectable()
export class FcmProvider implements OnModuleInit {
  private readonly logger = new Logger(FcmProvider.name);
  private firebaseApp: admin.app.App;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const projectId = this.configService.get<string>('FIREBASE_PROJECT_ID');
    const clientEmail = this.configService.get<string>('FIREBASE_CLIENT_EMAIL');
    const privateKey = this.configService
      .get<string>('FIREBASE_PRIVATE_KEY')
      ?.replace(/\\n/g, '\n'); // 환경 변수의 개행 문자 복원

    if (!projectId || !clientEmail || !privateKey) {
      this.logger.error('Firebase credentials are missing');
      throw new Error('FIREBASE_CONFIG_MISSING');
    }

    this.firebaseApp = admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });

    this.logger.log('Firebase Admin SDK initialized');
  }

  async send(token: string, message: FcmMessage): Promise<void> {
    try {
      const fcmMessage = this.buildMessage(token, message);
      const response = await admin.messaging().send(fcmMessage);
      this.logger.log(`FCM message sent: ${response}`);
    } catch (error) {
      this.handleError(error, token);
      throw error;
    }
  }

  async sendBulk(tokens: string[], message: FcmMessage): Promise<void> {
    if (tokens.length === 0) {
      this.logger.warn('No FCM tokens to send');
      return;
    }

    try {
      const fcmMessages = tokens.map((token) => this.buildMessage(token, message));
      const response = await admin.messaging().sendAll(fcmMessages);

      this.logger.log(
        `FCM bulk sent: ${response.successCount}/${tokens.length} succeeded`
      );

      // 실패한 토큰 로깅
      response.responses.forEach((resp, idx) => {
        if (!resp.success) {
          this.logger.warn(`FCM failed for token ${idx}: ${resp.error?.message}`);
        }
      });
    } catch (error) {
      this.logger.error(`FCM bulk send failed: ${error.message}`);
      throw error;
    }
  }

  private buildMessage(token: string, message: FcmMessage): admin.messaging.Message {
    return {
      token,
      notification: {
        title: message.title,
        body: message.body,
      },
      data: message.data || {},
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
        },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
          },
        },
      },
    };
  }

  private handleError(error: any, token: string): void {
    if (
      error.code === 'messaging/invalid-registration-token' ||
      error.code === 'messaging/registration-token-not-registered'
    ) {
      this.logger.warn(`Invalid FCM token: ${token.substring(0, 10)}...`);
      // TODO: users.fcmToken을 null로 업데이트하는 로직 추가 필요
    } else {
      this.logger.error(`FCM send error: ${error.code} - ${error.message}`);
    }
  }
}
