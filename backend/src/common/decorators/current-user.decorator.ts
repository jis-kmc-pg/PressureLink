import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { User } from '../../modules/users/entities/user.entity';

/**
 * 현재 인증된 사용자 정보를 가져오는 데코레이터
 *
 * @example
 * ```typescript
 * @Get('/me')
 * @UseGuards(JwtAuthGuard)
 * getMe(@CurrentUser() user: User) {
 *   return user;
 * }
 * ```
 */
export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): User => {
    const request = ctx.switchToHttp().getRequest();
    return request.user; // JwtStrategy에서 주입된 User 객체
  },
);
