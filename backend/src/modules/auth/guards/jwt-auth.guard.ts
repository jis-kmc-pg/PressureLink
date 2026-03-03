import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * JWT 인증 가드
 *
 * @example
 * ```typescript
 * @UseGuards(JwtAuthGuard)
 * @Get('/protected')
 * protectedRoute(@CurrentUser() user: User) {
 *   return user;
 * }
 * ```
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
