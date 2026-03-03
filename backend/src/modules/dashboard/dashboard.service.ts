import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Event } from '../events/entities/event.entity';
import { User } from '../users/entities/user.entity';
import { DashboardSummaryDto } from './dto/dashboard-summary.dto';
import { DashboardStatisticsDto } from './dto/dashboard-statistics.dto';
import { UsersService } from '../users/users.service';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    private readonly usersService: UsersService,
  ) {}

  async getSummary(user: User): Promise<DashboardSummaryDto> {
    const qb = this.eventRepository.createQueryBuilder('event');

    if (user.role === 'FIELD') {
      const userRegions = await this.getUserRegions(user.id);
      if (userRegions.length > 0) {
        qb.andWhere('event.regulator_id IN (:...regions)', {
          regions: userRegions,
        });
      }
    }

    const total = await qb.getCount();

    const byStatus = await qb
      .select('event.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('event.status')
      .getRawMany();

    const bySeverity = await qb
      .select('event.severity', 'severity')
      .addSelect('COUNT(*)', 'count')
      .groupBy('event.severity')
      .getRawMany();

    return {
      total,
      byStatus: {
        PENDING: byStatus.find((s) => s.status === 'PENDING')?.count || 0,
        IN_PROGRESS:
          byStatus.find((s) => s.status === 'IN_PROGRESS')?.count || 0,
        RESOLVED: byStatus.find((s) => s.status === 'RESOLVED')?.count || 0,
      },
      bySeverity: {
        LOW: bySeverity.find((s) => s.severity === 'LOW')?.count || 0,
        MEDIUM: bySeverity.find((s) => s.severity === 'MEDIUM')?.count || 0,
        HIGH: bySeverity.find((s) => s.severity === 'HIGH')?.count || 0,
        CRITICAL:
          bySeverity.find((s) => s.severity === 'CRITICAL')?.count || 0,
      },
    };
  }

  async getRecentEvents(user: User, limit: number = 10): Promise<Event[]> {
    const qb = this.eventRepository.createQueryBuilder('event');

    if (user.role === 'FIELD') {
      const userRegions = await this.getUserRegions(user.id);
      if (userRegions.length > 0) {
        qb.andWhere('event.regulator_id IN (:...regions)', {
          regions: userRegions,
        });
      }
    }

    return qb.orderBy('event.detected_at', 'DESC').take(limit).getMany();
  }

  async getStatistics(user: User): Promise<DashboardStatisticsDto> {
    const qb = this.eventRepository.createQueryBuilder('event');

    if (user.role === 'FIELD') {
      const userRegions = await this.getUserRegions(user.id);
      if (userRegions.length > 0) {
        qb.andWhere('event.regulator_id IN (:...regions)', {
          regions: userRegions,
        });
      }
    }

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    qb.andWhere('event.detected_at >= :sevenDaysAgo', { sevenDaysAgo });

    const byType = await qb
      .select('event.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('event.type')
      .getRawMany();

    const byDate = await qb
      .select('CAST(event.detected_at AS DATE)', 'date')
      .addSelect('COUNT(*)', 'count')
      .groupBy('CAST(event.detected_at AS DATE)')
      .orderBy('date', 'ASC')
      .getRawMany();

    return { byType, byDate };
  }

  private async getUserRegions(userId: number): Promise<string[]> {
    return this.usersService.getUserRegions(userId);
  }
}
