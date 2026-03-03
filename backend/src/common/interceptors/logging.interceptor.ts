import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { Request } from 'express';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = context.switchToHttp();
    const request = ctx.getRequest<Request>();
    const { method, url, body } = request;
    const now = Date.now();

    // 비밀번호 필드 마스킹
    const sanitizedBody = this.sanitizeBody(body);

    this.logger.log(`[Request] ${method} ${url} ${JSON.stringify(sanitizedBody)}`);

    return next.handle().pipe(
      tap(() => {
        const responseTime = Date.now() - now;
        this.logger.log(`[Response] ${method} ${url} +${responseTime}ms`);
      }),
      catchError((err) => {
        const responseTime = Date.now() - now;
        this.logger.error(
          `[Error] ${method} ${url} +${responseTime}ms - ${err.message}`,
        );
        throw err;
      }),
    );
  }

  /**
   * 비밀번호 등 민감한 정보 마스킹
   */
  private sanitizeBody(body: any): any {
    if (!body || typeof body !== 'object') {
      return body;
    }

    const sanitized = { ...body };
    const sensitiveFields = ['password', 'currentPassword', 'newPassword', 'passwordHash'];

    sensitiveFields.forEach((field) => {
      if (sanitized[field]) {
        sanitized[field] = '***';
      }
    });

    return sanitized;
  }
}
