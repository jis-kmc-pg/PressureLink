import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { FcmProvider, FcmMessage } from './fcm.provider';
import * as admin from 'firebase-admin';

// Firebase Admin SDK 모킹
jest.mock('firebase-admin', () => ({
  initializeApp: jest.fn(),
  credential: {
    cert: jest.fn(),
  },
  messaging: jest.fn(() => ({
    send: jest.fn(),
    sendAll: jest.fn(),
  })),
}));

describe('FcmProvider', () => {
  let provider: FcmProvider;
  let configService: ConfigService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FcmProvider,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: { [key: string]: string } = {
                FIREBASE_PROJECT_ID: 'test-project',
                FIREBASE_CLIENT_EMAIL: 'test@test.iam.gserviceaccount.com',
                FIREBASE_PRIVATE_KEY: 'test-private-key',
              };
              return config[key];
            }),
          },
        },
      ],
    }).compile();

    provider = module.get<FcmProvider>(FcmProvider);
    configService = module.get<ConfigService>(ConfigService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('onModuleInit', () => {
    it('should initialize Firebase Admin SDK', () => {
      const initAppSpy = jest.spyOn(admin, 'initializeApp');

      provider.onModuleInit();

      expect(initAppSpy).toHaveBeenCalled();
    });

    it('should throw error when Firebase credentials are missing', () => {
      jest.spyOn(configService, 'get').mockReturnValue(undefined);

      expect(() => provider.onModuleInit()).toThrow('FIREBASE_CONFIG_MISSING');
    });
  });

  describe('send', () => {
    beforeEach(() => {
      provider.onModuleInit();
    });

    it('should send FCM message successfully', async () => {
      const mockSend = jest.fn().mockResolvedValue('message-id');
      (admin.messaging as jest.Mock).mockReturnValue({ send: mockSend });

      const token = 'test-fcm-token';
      const message: FcmMessage = {
        title: 'Test Title',
        body: 'Test Body',
        data: { eventId: '123' },
      };

      await provider.send(token, message);

      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          token,
          notification: {
            title: message.title,
            body: message.body,
          },
          data: message.data,
        })
      );
    });

    it('should throw error when send fails', async () => {
      const mockSend = jest.fn().mockRejectedValue(new Error('FCM send failed'));
      (admin.messaging as jest.Mock).mockReturnValue({ send: mockSend });

      const token = 'test-fcm-token';
      const message: FcmMessage = {
        title: 'Test Title',
        body: 'Test Body',
      };

      await expect(provider.send(token, message)).rejects.toThrow('FCM send failed');
    });
  });

  describe('sendBulk', () => {
    beforeEach(() => {
      provider.onModuleInit();
    });

    it('should send bulk FCM messages successfully', async () => {
      const mockSendAll = jest.fn().mockResolvedValue({
        successCount: 2,
        failureCount: 0,
        responses: [
          { success: true },
          { success: true },
        ],
      });
      (admin.messaging as jest.Mock).mockReturnValue({ sendAll: mockSendAll });

      const tokens = ['token1', 'token2'];
      const message: FcmMessage = {
        title: 'Bulk Test',
        body: 'Bulk Body',
      };

      await provider.sendBulk(tokens, message);

      expect(mockSendAll).toHaveBeenCalled();
    });

    it('should handle empty tokens array', async () => {
      const mockSendAll = jest.fn();
      (admin.messaging as jest.Mock).mockReturnValue({ sendAll: mockSendAll });

      const tokens: string[] = [];
      const message: FcmMessage = {
        title: 'Test',
        body: 'Test',
      };

      await provider.sendBulk(tokens, message);

      expect(mockSendAll).not.toHaveBeenCalled();
    });

    it('should log failed tokens', async () => {
      const mockSendAll = jest.fn().mockResolvedValue({
        successCount: 1,
        failureCount: 1,
        responses: [
          { success: true },
          { success: false, error: { message: 'Invalid token' } },
        ],
      });
      (admin.messaging as jest.Mock).mockReturnValue({ sendAll: mockSendAll });

      const tokens = ['valid-token', 'invalid-token'];
      const message: FcmMessage = {
        title: 'Test',
        body: 'Test',
      };

      await provider.sendBulk(tokens, message);

      expect(mockSendAll).toHaveBeenCalled();
    });
  });

  describe('handleError', () => {
    beforeEach(() => {
      provider.onModuleInit();
    });

    it('should handle invalid registration token error', async () => {
      const error = {
        code: 'messaging/invalid-registration-token',
        message: 'Token is invalid',
      };

      const mockSend = jest.fn().mockRejectedValue(error);
      (admin.messaging as jest.Mock).mockReturnValue({ send: mockSend });

      const token = 'invalid-token';
      const message: FcmMessage = {
        title: 'Test',
        body: 'Test',
      };

      await expect(provider.send(token, message)).rejects.toMatchObject({
        code: 'messaging/invalid-registration-token',
      });
    });
  });
});
