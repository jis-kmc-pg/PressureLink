import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { UserRegion } from './entities/user-region.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(UserRegion)
    private readonly userRegionRepository: Repository<UserRegion>,
  ) {}

  /**
   * ID로 사용자 조회
   * @param id - 사용자 ID
   * @returns User 객체 또는 null
   */
  async findById(id: number): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id, isActive: true },
    });
  }

  /**
   * 로그인 ID로 사용자 조회
   * @param loginId - 로그인 ID
   * @returns User 객체 또는 null
   */
  async findByLoginId(loginId: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { loginId, isActive: true },
    });
  }

  /**
   * 비밀번호 변경
   * @param userId - 사용자 ID
   * @param currentPassword - 현재 비밀번호
   * @param newPassword - 새 비밀번호
   * @throws UnauthorizedException (현재 비밀번호 불일치)
   * @throws NotFoundException (사용자 없음)
   */
  async changePassword(
    userId: number,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException('USER_NOT_FOUND');
    }

    const isPasswordValid = await bcrypt.compare(
      currentPassword,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('INVALID_CURRENT_PASSWORD');
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    await this.userRepository.update(userId, {
      passwordHash: newPasswordHash,
      updatedAt: new Date(),
    });
  }

  /**
   * 역할별 사용자 조회
   * @param role - 사용자 역할 ('ADMIN' | 'FIELD')
   * @returns 해당 역할의 사용자 목록
   */
  async findByRole(role: 'ADMIN' | 'FIELD'): Promise<User[]> {
    return this.userRepository.find({
      where: { role, isActive: true },
    });
  }

  /**
   * 사용자 담당 지역(정압기) 조회
   * @param userId - 사용자 ID
   * @returns 정압기 ID 목록
   */
  async getUserRegions(userId: number): Promise<string[]> {
    const userRegions = await this.userRegionRepository.find({
      where: { userId },
    });

    return userRegions.map((ur) => ur.regulatorId);
  }
}
