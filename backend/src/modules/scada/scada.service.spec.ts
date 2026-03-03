import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { ScadaService } from './scada.service';
import { EventsService } from '../events/events.service';
import { DataSource } from 'typeorm';
import { GetTrendDto } from './dto/get-trend.dto';

describe('ScadaService', () => {
  let service: ScadaService;
  let mockDataSource: jest.Mocked<DataSource>;
  let mockEventsService: jest.Mocked<EventsService>;

  beforeEach(async () => {
    // Mock DataSource
    mockDataSource = {
      query: jest.fn(),
    } as any;

    // Mock EventsService
    mockEventsService = {
      create: jest.fn(),
      findRecent: jest.fn(),
    } as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScadaService,
        {
          provide: 'SCADA_DATA_SOURCE',
          useValue: mockDataSource,
        },
        {
          provide: EventsService,
          useValue: mockEventsService,
        },
      ],
    }).compile();

    service = module.get<ScadaService>(ScadaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getTrend', () => {
    it('should return trend data for 24h range', async () => {
      const getTrendDto: GetTrendDto = {
        regulatorId: 'REG-001',
        range: '24h',
        interval: 10,
      };

      const mockData = [
        { timestamp: new Date('2026-02-24T10:00:00Z'), pressure: 70.5 },
        { timestamp: new Date('2026-02-24T10:10:00Z'), pressure: 72.3 },
        { timestamp: new Date('2026-02-24T10:20:00Z'), pressure: 68.9 },
        { timestamp: new Date('2026-02-24T10:30:00Z'), pressure: 75.2 },
        { timestamp: new Date('2026-02-24T10:40:00Z'), pressure: 71.8 },
      ];

      mockDataSource.query.mockResolvedValue(mockData);

      const result = await service.getTrend(getTrendDto);

      expect(result).toBeDefined();
      expect(result.regulatorId).toBe('REG-001');
      expect(result.range).toBe('24h');
      expect(result.dataPoints).toBeGreaterThan(0);
      expect(result.avgPressure).toBeCloseTo(71.74, 1);
      expect(result.minPressure).toBe(68.9);
      expect(result.maxPressure).toBe(75.2);
      expect(result.data.length).toBeGreaterThan(0);
      expect(result.data[0]).toHaveProperty('timestamp');
      expect(result.data[0]).toHaveProperty('pressure');
    });

    it('should return trend data for 1h range', async () => {
      const getTrendDto: GetTrendDto = {
        regulatorId: 'REG-002',
        range: '1h',
        interval: 5,
      };

      const mockData = [
        { timestamp: new Date('2026-02-25T10:00:00Z'), pressure: 65.0 },
        { timestamp: new Date('2026-02-25T10:05:00Z'), pressure: 66.5 },
        { timestamp: new Date('2026-02-25T10:10:00Z'), pressure: 64.8 },
      ];

      mockDataSource.query.mockResolvedValue(mockData);

      const result = await service.getTrend(getTrendDto);

      expect(result.regulatorId).toBe('REG-002');
      expect(result.range).toBe('1h');
      expect(result.dataPoints).toBe(3);
      expect(mockDataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE regulator_id = @0'),
        expect.arrayContaining(['REG-002', expect.any(Date)]),
      );
    });

    it('should return trend data for 7d range', async () => {
      const getTrendDto: GetTrendDto = {
        regulatorId: 'REG-003',
        range: '7d',
        interval: 60,
      };

      const mockData = Array.from({ length: 168 }, (_, i) => ({
        timestamp: new Date(Date.now() - i * 3600000),
        pressure: 70 + Math.random() * 10,
      }));

      mockDataSource.query.mockResolvedValue(mockData);

      const result = await service.getTrend(getTrendDto);

      expect(result.regulatorId).toBe('REG-003');
      expect(result.range).toBe('7d');
      expect(result.dataPoints).toBeGreaterThan(0);
      expect(result.avgPressure).toBeGreaterThan(0);
      expect(result.minPressure).toBeGreaterThan(0);
      expect(result.maxPressure).toBeGreaterThan(0);
    });

    it('should throw NotFoundException when no data found', async () => {
      const getTrendDto: GetTrendDto = {
        regulatorId: 'INVALID-REG',
        range: '24h',
        interval: 10,
      };

      mockDataSource.query.mockResolvedValue([]);

      await expect(service.getTrend(getTrendDto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should sample data correctly with interval', async () => {
      const getTrendDto: GetTrendDto = {
        regulatorId: 'REG-004',
        range: '24h',
        interval: 30,
      };

      // 10분 간격 데이터 생성 (144개)
      const mockData = Array.from({ length: 144 }, (_, i) => ({
        timestamp: new Date(Date.now() - i * 600000), // 10분 간격
        pressure: 70 + Math.sin(i / 10) * 5,
      }));

      mockDataSource.query.mockResolvedValue(mockData);

      const result = await service.getTrend(getTrendDto);

      // 30분 간격으로 샘플링되었으므로 약 48개 예상
      expect(result.dataPoints).toBeLessThan(mockData.length);
      expect(result.dataPoints).toBeGreaterThan(0);
    });

    it('should calculate statistics correctly', async () => {
      const getTrendDto: GetTrendDto = {
        regulatorId: 'REG-005',
        range: '24h',
        interval: 10,
      };

      const now = Date.now();
      const mockData = [
        { timestamp: new Date(now), pressure: 100.0 },
        { timestamp: new Date(now + 600000), pressure: 50.0 }, // +10분
        { timestamp: new Date(now + 1200000), pressure: 75.0 }, // +20분
      ];

      mockDataSource.query.mockResolvedValue(mockData);

      const result = await service.getTrend(getTrendDto);

      expect(result.avgPressure).toBe(75.0);
      expect(result.minPressure).toBe(50.0);
      expect(result.maxPressure).toBe(100.0);
    });

    it('should round pressure values to 2 decimal places', async () => {
      const getTrendDto: GetTrendDto = {
        regulatorId: 'REG-006',
        range: '24h',
        interval: 10,
      };

      const mockData = [
        { timestamp: new Date(), pressure: 70.123456 },
        { timestamp: new Date(), pressure: 72.987654 },
      ];

      mockDataSource.query.mockResolvedValue(mockData);

      const result = await service.getTrend(getTrendDto);

      result.data.forEach((point) => {
        const decimalPlaces = point.pressure.toString().split('.')[1]?.length || 0;
        expect(decimalPlaces).toBeLessThanOrEqual(2);
      });
    });

    it('should use default values when not provided', async () => {
      const getTrendDto: GetTrendDto = {
        regulatorId: 'REG-007',
      };

      const mockData = [
        { timestamp: new Date(), pressure: 70.0 },
        { timestamp: new Date(), pressure: 75.0 },
      ];

      mockDataSource.query.mockResolvedValue(mockData);

      const result = await service.getTrend(getTrendDto);

      expect(result.range).toBe('24h'); // default
      expect(result.dataPoints).toBeGreaterThan(0);
    });
  });

  describe('getRegulatorLocation', () => {
    it('should return location data', async () => {
      const mockLocation = [{ latitude: '37.5665', longitude: '126.9780' }];
      mockDataSource.query.mockResolvedValue(mockLocation);

      const result = await service.getRegulatorLocation('REG-001');

      expect(result).toBeDefined();
      expect(result?.latitude).toBe(37.5665);
      expect(result?.longitude).toBe(126.978);
    });

    it('should return null when location not found', async () => {
      mockDataSource.query.mockResolvedValue([]);

      const result = await service.getRegulatorLocation('INVALID-REG');

      expect(result).toBeNull();
    });

    it('should return null when query fails', async () => {
      mockDataSource.query.mockRejectedValue(new Error('DB error'));

      const result = await service.getRegulatorLocation('REG-001');

      expect(result).toBeNull();
    });
  });
});
