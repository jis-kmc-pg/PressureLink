import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import axios from 'axios';

@Injectable()
export class SmsProvider {
  private readonly logger = new Logger(SmsProvider.name);
  private readonly serviceId: string;
  private readonly accessKey: string;
  private readonly secretKey: string;
  private readonly fromNumber: string;
  private readonly apiUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.serviceId = this.configService.get<string>('NCP_SERVICE_ID')!;
    this.accessKey = this.configService.get<string>('NCP_ACCESS_KEY')!;
    this.secretKey = this.configService.get<string>('NCP_SECRET_KEY')!;
    this.fromNumber = this.configService.get<string>('SMS_FROM_NUMBER')!;

    if (!this.serviceId || !this.accessKey || !this.secretKey || !this.fromNumber) {
      this.logger.error('Naver Cloud SMS credentials are missing');
      throw new Error('NCP_SMS_CONFIG_MISSING');
    }

    this.apiUrl = `https://sens.apigw.ntruss.com/sms/v2/services/${this.serviceId}/messages`;
  }

  async send(phoneNumber: string, message: string): Promise<void> {
    try {
      const timestamp = Date.now().toString();
      const signature = this.makeSignature(timestamp);

      const response = await axios.post(
        this.apiUrl,
        {
          type: 'SMS',
          contentType: 'COMM',
          countryCode: '82',
          from: this.fromNumber,
          content: message,
          messages: [{ to: phoneNumber }],
        },
        {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'x-ncp-apigw-timestamp': timestamp,
            'x-ncp-iam-access-key': this.accessKey,
            'x-ncp-apigw-signature-v2': signature,
          },
        }
      );

      this.logger.log(`SMS sent to ${phoneNumber}: ${response.data.requestId}`);
    } catch (error) {
      this.logger.error(`SMS send failed: ${error.message}`);
      throw error;
    }
  }

  async sendBulk(phoneNumbers: string[], message: string): Promise<void> {
    if (phoneNumbers.length === 0) {
      this.logger.warn('No phone numbers to send SMS');
      return;
    }

    try {
      const timestamp = Date.now().toString();
      const signature = this.makeSignature(timestamp);

      const response = await axios.post(
        this.apiUrl,
        {
          type: 'SMS',
          contentType: 'COMM',
          countryCode: '82',
          from: this.fromNumber,
          content: message,
          messages: phoneNumbers.map((to) => ({ to })),
        },
        {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'x-ncp-apigw-timestamp': timestamp,
            'x-ncp-iam-access-key': this.accessKey,
            'x-ncp-apigw-signature-v2': signature,
          },
        }
      );

      this.logger.log(
        `SMS bulk sent to ${phoneNumbers.length} recipients: ${response.data.requestId}`
      );
    } catch (error) {
      this.logger.error(`SMS bulk send failed: ${error.message}`);
      throw error;
    }
  }

  private makeSignature(timestamp: string): string {
    const method = 'POST';
    const space = ' ';
    const newLine = '\n';
    const url = `/sms/v2/services/${this.serviceId}/messages`;

    const hmac = crypto.createHmac('sha256', this.secretKey);
    const message = method + space + url + newLine + timestamp + newLine + this.accessKey;
    const signature = hmac.update(message).digest('base64');

    return signature;
  }
}
