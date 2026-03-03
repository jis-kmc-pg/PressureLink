import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { JwtPayload, LoginResponse } from './interfaces/jwt-payload.interface';
import { User } from '../users/entities/user.entity';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * 사용자 인증
   * @param loginId - 로그인 ID
   * @param password - 평문 비밀번호
   * @returns User 객체 (인증 성공 시)
   * @throws UnauthorizedException (인증 실패 시)
   */
  async validateUser(loginId: string, password: string): Promise<User> {
    const user = await this.usersService.findByLoginId(loginId);

    if (!user) {
      throw new UnauthorizedException('INVALID_CREDENTIALS');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      throw new UnauthorizedException('INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('ACCOUNT_DISABLED');
    }

    return user;
  }

  /**
   * 로그인 (토큰 발급)
   * @param loginDto - 로그인 정보
   * @returns AccessToken, RefreshToken, User 정보
   */
  async login(loginDto: LoginDto): Promise<LoginResponse> {
    const user = await this.validateUser(loginDto.loginId, loginDto.password);

    const { accessToken, refreshToken } = this.generateTokens(user);

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        loginId: user.loginId,
        name: user.name,
        role: user.role,
      },
    };
  }

  /**
   * JWT 토큰 쌍 생성
   * @param user - 사용자 객체
   * @returns Access Token (1시간), Refresh Token (14일)
   */
  private generateTokens(user: User): {
    accessToken: string;
    refreshToken: string;
  } {
    const payload: JwtPayload = {
      sub: user.id,
      loginId: user.loginId,
      role: user.role,
    };

    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.get<string>('jwt.secret'),
      expiresIn: this.configService.get<string>('jwt.accessTokenExpiry'),
    });

    const refreshToken = this.jwtService.sign(payload, {
      secret: this.configService.get<string>('jwt.secret'),
      expiresIn: this.configService.get<string>('jwt.refreshTokenExpiry'),
    });

    return { accessToken, refreshToken };
  }

  /**
   * Refresh Token으로 Access Token 재발급
   * @param refreshToken - Refresh Token
   * @returns 새 Access Token
   * @throws UnauthorizedException (토큰 검증 실패 시)
   */
  async refreshToken(refreshToken: string): Promise<{ accessToken: string }> {
    try {
      const payload = this.jwtService.verify<JwtPayload>(refreshToken, {
        secret: this.configService.get<string>('jwt.secret'),
      });

      const user = await this.usersService.findById(payload.sub);

      if (!user || !user.isActive) {
        throw new UnauthorizedException('TOKEN_INVALID');
      }

      const newPayload: JwtPayload = {
        sub: user.id,
        loginId: user.loginId,
        role: user.role,
      };

      const accessToken = this.jwtService.sign(newPayload, {
        secret: this.configService.get<string>('jwt.secret'),
        expiresIn: this.configService.get<string>('jwt.accessTokenExpiry'),
      });

      return { accessToken };
    } catch (error) {
      throw new UnauthorizedException('TOKEN_EXPIRED');
    }
  }
}
