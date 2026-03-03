import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'login_id', unique: true, length: 50 })
  loginId: string;

  @Column({ name: 'password_hash', length: 255 })
  passwordHash: string;

  @Column({ length: 50 })
  name: string;

  @Column({ length: 20 })
  phone: string;

  @Column({ length: 20, default: 'FIELD' })
  role: 'ADMIN' | 'FIELD';

  @Column({ name: 'fcm_token', length: 500, nullable: true })
  fcmToken?: string;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  /**
   * 응답에서 비밀번호 제외
   */
  toJSON() {
    const { passwordHash, ...result } = this;
    return result;
  }
}
