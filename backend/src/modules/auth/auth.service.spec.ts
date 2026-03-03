import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';

describe('AuthService', () => {
  let service: AuthService;
  let usersService: UsersService;
  let jwtService: JwtService;
  let configService: ConfigService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: {
            findByLoginId: jest.fn(),
            findById: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
            verify: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'jwt.refreshTokenExpiry') return '14d';
              if (key === 'jwt.accessTokenExpiry') return '1h';
              return null;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    usersService = module.get<UsersService>(UsersService);
    jwtService = module.get<JwtService>(JwtService);
    configService = module.get<ConfigService>(ConfigService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('login', () => {
    it('유효한 자격 증명으로 토큰 발급', async () => {
      const mockUser = {
        id: 1,
        loginId: 'admin',
        passwordHash: await bcrypt.hash('admin123', 12),
        name: '관리자',
        phone: '010-1234-5678',
        role: 'ADMIN' as const,
        fcmToken: undefined,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        toJSON() {
          const { passwordHash, ...result } = this;
          return result;
        },
      };

      jest.spyOn(usersService, 'findByLoginId').mockResolvedValue(mockUser);
      jest
        .spyOn(jwtService, 'sign')
        .mockReturnValueOnce('mock-access-token')
        .mockReturnValueOnce('mock-refresh-token');

      const loginDto: LoginDto = {
        loginId: 'admin',
        password: 'admin123',
      };

      const result = await service.login(loginDto);

      expect(result.accessToken).toBe('mock-access-token');
      expect(result.refreshToken).toBe('mock-refresh-token');
      expect(result.user.loginId).toBe('admin');
      expect(result.user.name).toBe('관리자');
      expect(usersService.findByLoginId).toHaveBeenCalledWith('admin');
      expect(jwtService.sign).toHaveBeenCalledTimes(2);
    });

    it('잘못된 비밀번호로 에러 발생', async () => {
      const mockUser = {
        id: 1,
        loginId: 'admin',
        passwordHash: await bcrypt.hash('admin123', 12),
        name: '관리자',
        phone: '010-1234-5678',
        role: 'ADMIN' as const,
        fcmToken: undefined,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        toJSON() {
          const { passwordHash, ...result } = this;
          return result;
        },
      };

      jest.spyOn(usersService, 'findByLoginId').mockResolvedValue(mockUser);

      const loginDto: LoginDto = {
        loginId: 'admin',
        password: 'wrong-password',
      };

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.login(loginDto)).rejects.toThrow(
        'INVALID_CREDENTIALS',
      );
    });

    it('존재하지 않는 사용자로 에러 발생', async () => {
      jest.spyOn(usersService, 'findByLoginId').mockResolvedValue(null);

      const loginDto: LoginDto = {
        loginId: 'nonexistent',
        password: 'password',
      };

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('비활성 계정으로 에러 발생', async () => {
      const mockUser = {
        id: 1,
        loginId: 'admin',
        passwordHash: await bcrypt.hash('admin123', 12),
        name: '관리자',
        phone: '010-1234-5678',
        role: 'ADMIN' as const,
        fcmToken: undefined,
        isActive: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        toJSON() {
          const { passwordHash, ...result } = this;
          return result;
        },
      };

      jest.spyOn(usersService, 'findByLoginId').mockResolvedValue(mockUser);

      const loginDto: LoginDto = {
        loginId: 'admin',
        password: 'admin123',
      };

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.login(loginDto)).rejects.toThrow(
        'ACCOUNT_DISABLED',
      );
    });
  });
});
