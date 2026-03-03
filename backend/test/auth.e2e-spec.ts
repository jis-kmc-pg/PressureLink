import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../src/modules/users/entities/user.entity';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';

describe('Auth E2E', () => {
  let app: INestApplication;
  let userRepository: Repository<User>;
  let testUser: User;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();

    // Global prefix
    app.setGlobalPrefix('api/v1');

    // Global Pipes
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();

    userRepository = moduleFixture.get<Repository<User>>(
      getRepositoryToken(User),
    );

    // 테스트용 사용자 생성
    const hashedPassword = await bcrypt.hash('test123', 12);
    testUser = userRepository.create({
      loginId: 'testuser',
      passwordHash: hashedPassword,
      name: '테스트 사용자',
      phone: '010-1111-2222',
      role: 'FIELD',
      isActive: true,
    });
    await userRepository.save(testUser);
  });

  afterAll(async () => {
    // 테스트 사용자 삭제
    if (testUser) {
      await userRepository.delete(testUser.id);
    }
    await app.close();
  });

  describe('POST /api/v1/auth/login', () => {
    it('로그인 성공', () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          loginId: 'testuser',
          password: 'test123',
        })
        .expect(200)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.accessToken).toBeDefined();
          expect(res.body.data.refreshToken).toBeDefined();
          expect(res.body.data.user.loginId).toBe('testuser');
          expect(res.body.data.user.name).toBe('테스트 사용자');
          expect(res.body.data.user.role).toBe('FIELD');
          expect(res.body.data.user.passwordHash).toBeUndefined(); // 비밀번호 해시는 노출 안됨
        });
    });

    it('잘못된 비밀번호로 401 에러', () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          loginId: 'testuser',
          password: 'wrongpassword',
        })
        .expect(401)
        .expect((res) => {
          expect(res.body.success).toBe(false);
          expect(res.body.error).toBeDefined();
        });
    });

    it('존재하지 않는 사용자로 401 에러', () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          loginId: 'nonexistent',
          password: 'password',
        })
        .expect(401);
    });

    it('유효성 검증 실패 (빈 값)', () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          loginId: '',
          password: '',
        })
        .expect(400);
    });
  });

  describe('GET /api/v1/users/me', () => {
    it('인증 없이 401 에러', () => {
      return request(app.getHttpServer())
        .get('/api/v1/users/me')
        .expect(401);
    });

    it('인증 성공 시 사용자 정보 반환', async () => {
      // 먼저 로그인하여 토큰 획득
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          loginId: 'testuser',
          password: 'test123',
        });

      const { accessToken } = loginRes.body.data;

      // 토큰을 사용하여 사용자 정보 조회
      return request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.loginId).toBe('testuser');
          expect(res.body.data.name).toBe('테스트 사용자');
          expect(res.body.data.role).toBe('FIELD');
          expect(res.body.data.passwordHash).toBeUndefined(); // 비밀번호 해시는 노출 안됨
        });
    });

    it('잘못된 토큰으로 401 에러', () => {
      return request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);
    });
  });

  describe('POST /api/v1/auth/refresh', () => {
    it('Refresh Token으로 새 Access Token 발급', async () => {
      // 로그인하여 Refresh Token 획득
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          loginId: 'testuser',
          password: 'test123',
        });

      const { refreshToken } = loginRes.body.data;

      // Refresh Token으로 새 Access Token 발급
      return request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({
          refreshToken,
        })
        .expect(200)
        .expect((res) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.accessToken).toBeDefined();
          // refreshToken은 반환되지 않음 (accessToken만 재발급)
        });
    });

    it('잘못된 Refresh Token으로 401 에러', () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({
          refreshToken: 'invalid-refresh-token',
        })
        .expect(401);
    });
  });
});
