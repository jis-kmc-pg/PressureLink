import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export type EventType =
  | 'INTRUSION'
  | 'PRESSURE_HIGH'
  | 'PRESSURE_LOW'
  | 'MAINTENANCE';

export type EventSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type EventStatus = 'PENDING' | 'IN_PROGRESS' | 'RESOLVED';

@Entity('events')
export class Event {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'regulator_id', length: 50 })
  @Index('IX_events_regulator_id')
  regulatorId: string;

  @Column({ type: 'nvarchar', length: 20 })
  type: EventType;

  @Column({ type: 'nvarchar', length: 20 })
  severity: EventSeverity;

  @Column({
    type: 'nvarchar',
    length: 20,
    default: 'PENDING',
  })
  @Index('IX_events_status')
  status: EventStatus;

  @Column({ type: 'nvarchar', length: 500, nullable: true })
  description?: string;

  @Column({ name: 'detected_at' })
  @Index('IX_events_created_at')
  detectedAt: Date;

  @Column({ name: 'resolved_at', nullable: true })
  resolvedAt?: Date;

  @Column({ name: 'assigned_user_id', nullable: true })
  assignedUserId?: number;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_user_id' })
  assignedUser?: User;

  @Column({ name: 'created_by' })
  createdBy: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
