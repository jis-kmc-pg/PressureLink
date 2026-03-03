import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Event } from '../../events/entities/event.entity';
import { User } from '../../users/entities/user.entity';

export type NotificationType = 'FCM' | 'SMS';
export type NotificationStatus = 'PENDING' | 'SENT' | 'FAILED';

@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'event_id' })
  @Index('IX_notifications_event_id')
  eventId: number;

  @ManyToOne(() => Event, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'event_id' })
  event: Event;

  @Column({ name: 'user_id' })
  @Index('IX_notifications_user_id')
  userId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'nvarchar', length: 10 })
  type: NotificationType;

  @Column({
    type: 'nvarchar',
    length: 20,
    default: 'PENDING',
  })
  status: NotificationStatus;

  @Column({ type: 'nvarchar', length: 500 })
  message: string;

  @Column({ name: 'sent_at', nullable: true })
  sentAt?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
