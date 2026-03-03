import { calculateDistance } from './distance.util';

describe('calculateDistance', () => {
  it('should calculate distance from Seoul to Busan', () => {
    // 서울: 37.5665, 126.9780
    // 부산: 35.1796, 129.0756
    // 실제 거리: 약 325km
    const distance = calculateDistance(37.5665, 126.9780, 35.1796, 129.0756);
    expect(distance).toBeCloseTo(325, 0); // 오차 ±1km
  });

  it('should return 0 for same location', () => {
    const distance = calculateDistance(37.5665, 126.9780, 37.5665, 126.9780);
    expect(distance).toBe(0);
  });

  it('should calculate short distance accurately', () => {
    // 서울시청 → 광화문: 약 0.6km
    const distance = calculateDistance(37.5663, 126.9779, 37.5720, 126.9769);
    expect(distance).toBeCloseTo(0.64, 1); // 소수점 1자리까지
  });

  it('should handle negative coordinates', () => {
    // 남반구, 서반구 좌표
    const distance = calculateDistance(-33.8688, 151.2093, -37.8136, 144.9631);
    // 시드니 → 멜버른: 약 714km
    expect(distance).toBeCloseTo(714, 0);
  });

  it('should return distance rounded to 2 decimal places', () => {
    const distance = calculateDistance(37.5665, 126.9780, 37.5700, 126.9850);
    // 소수점 2자리까지만
    expect(distance.toString().split('.')[1]?.length || 0).toBeLessThanOrEqual(2);
  });
});
