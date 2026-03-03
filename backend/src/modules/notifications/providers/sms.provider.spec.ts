import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { SmsProvider } from './sms.provider';
import axios from 'axios';

// Axios 모킹
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('SmsProvider', () => {
  let provider: SmsProvider;
  let configService: ConfigService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SmsProvider,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: { [key: string]: string } = {
                NCP_SERVICE_ID: 'test-service-id',
                NCP_ACCESS_KEY: 'test-access-key',
                NCP_SECRET_KEY: 'test-secret-key',
                SMS_FROM_NUMBER: '01012345678',
              };
              return config[key];
            }),
          },
        },
      ],
    }).compile();

    provider = module.get<SmsProvider>(SmsProvider);
    configService = module.get<ConfigService>(ConfigService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should initialize with valid configuration', () => {
      expect(provider).toBeDefined();
    });

    it('should throw error when SMS credentials are missing', () => {
      jest.spyOn(configService, 'get').mockReturnValue(undefined);

      expect(() => {
        new SmsProvider(configService);
      }).toThrow('NCP_SMS_CONFIG_MISSING');
    });
  });

  describe('send', () => {
    it('should send SMS successfully', async () => {
      const mockResponse = {
        data: {
          requestId: 'req-123',
          requestTime: '2026-02-25T10:00:00.000Z',
          statusCode: '202',
          statusName: 'success',
        },
      };

      mockedAxios.post.mockResolvedValue(mockResponse);

      const phoneNumber = '01098765432';
      const message = 'Test SMS message';

      await provider.send(phoneNumber, message);

      expect(mockedAxios.post).toHaveBeenCalledWith(
        expect.stringContaining('/sms/v2/services/'),
        expect.objectContaining({
          type: 'SMS',
          from: '01012345678',
          content: message,
          messages: [{ to: phoneNumber }],
        }),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Content-Type': 'application/json; charset=utf-8',
            'x-ncp-iam-access-key': 'test-access-key',
          }),
        })
      );
    });

    it('should throw error when SMS send fails', async () => {
      mockedAxios.post.mockRejectedValue(new Error('SMS API error'));

      const phoneNumber = '01098765432';
      const message = 'Test message';

      await expect(provider.send(phoneNumber, message)).rejects.toThrow('SMS API error');
    });
  });

  describe('sendBulk', () => {
    it('should send bulk SMS successfully', async () => {
      const mockResponse = {
        data: {
          requestId: 'req-456',
          requestTime: '2026-02-25T10:00:00.000Z',
          statusCode: '202',
          statusName: 'success',
        },
      };

      mockedAxios.post.mockResolvedValue(mockResponse);

      const phoneNumbers = ['01011111111', '01022222222', '01033333333'];
      const message = 'Bulk SMS test';

      await provider.sendBulk(phoneNumbers, message);

      expect(mockedAxios.post).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          messages: [
            { to: '01011111111' },
            { to: '01022222222' },
            { to: '01033333333' },
          ],
        }),
        expect.any(Object)
      );
    });

    it('should handle empty phone numbers array', async () => {
      const phoneNumbers: string[] = [];
      const message = 'Test';

      await provider.sendBulk(phoneNumbers, message);

      expect(mockedAxios.post).not.toHaveBeenCalled();
    });

    it('should throw error when bulk send fails', async () => {
      mockedAxios.post.mockRejectedValue(new Error('Bulk send failed'));

      const phoneNumbers = ['01011111111'];
      const message = 'Test';

      await expect(provider.sendBulk(phoneNumbers, message)).rejects.toThrow('Bulk send failed');
    });
  });

  describe('makeSignature', () => {
    it('should generate valid HMAC signature', async () => {
      const mockResponse = {
        data: {
          requestId: 'req-789',
        },
      };

      mockedAxios.post.mockResolvedValue(mockResponse);

      await provider.send('01012345678', 'Test');

      const postCall = mockedAxios.post.mock.calls[0];
      const headers = postCall[2]?.headers;

      expect(headers).toBeDefined();
      expect(headers!['x-ncp-apigw-signature-v2']).toBeDefined();
      expect(headers!['x-ncp-apigw-timestamp']).toBeDefined();
      expect(typeof headers!['x-ncp-apigw-signature-v2']).toBe('string');
    });
  });
});
