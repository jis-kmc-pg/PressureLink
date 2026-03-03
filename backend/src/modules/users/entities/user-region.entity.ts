import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from './user.entity';

@Entity('user_regions')
@Index(['userId', 'regulatorId'], { unique: true })
export class UserRegion {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_id' })
  @Index()
  userId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'regulator_id', type: 'nvarchar', length: 50 })
  @Index()
  regulatorId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
