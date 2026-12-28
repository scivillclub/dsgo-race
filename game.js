// 서버가 판정하는 주행 규칙. 트랙은 타원 고리이고, 네 지점을 순서대로 지나면 한 바퀴.
export const W = 960, H = 600, CX = 480, CY = 300, OUT = [430, 260], IN = [250, 110];
const inside = (x, y, [a, b]) => ((x - CX) / a) ** 2 + ((y - CY) / b) ** 2 <= 1;
export const onRoad = (x, y) => inside(x, y, OUT) && !inside(x, y, IN);
// 0 아래(출발선) → 1 왼쪽 → 2 위 → 3 오른쪽 (시계 방향)
export const quarter = (x, y) => (Math.round(Math.atan2(y - CY, x - CX) / (Math.PI / 2)) + 3) % 4;

export const spawn = (n) => ({ x: CX - (n % 4) * 26, y: CY + 165 + (n % 3) * 24, angle: Math.PI, speed: 0, next: 1, laps: 0, lapStart: 0, keys: {} });

export function step(car, dt, now) {
  const { up, down, left, right } = car.keys;
  const road = onRoad(car.x, car.y), top = road ? 260 : 90;
  car.speed += (up ? 220 : down ? -180 : 0) * dt;
  car.speed *= Math.pow(road ? 0.6 : 0.15, dt);
  car.speed = Math.max(-80, Math.min(top, car.speed));
  const grip = Math.min(1, Math.abs(car.speed) / 80) * Math.sign(car.speed);
  car.angle += ((right ? 1 : 0) - (left ? 1 : 0)) * 2.8 * grip * dt;
  car.x = Math.max(10, Math.min(W - 10, car.x + Math.cos(car.angle) * car.speed * dt));
  car.y = Math.max(10, Math.min(H - 10, car.y + Math.sin(car.angle) * car.speed * dt));
  // 지점을 순서대로 지나야 랩이 올라간다 (거꾸로 돌거나 가로지르면 인정 안 됨)
  if (road && quarter(car.x, car.y) === car.next) {
    if (car.next === 0) {
      const time = car.lapStart ? (now - car.lapStart) / 1000 : 0;
      car.laps++; car.lapStart = now; car.next = 1;
      return time;
    }
    car.next = (car.next + 1) % 4;
  }
  return 0;
}
