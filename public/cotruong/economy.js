// Cơ Trưởng — hãng bay của người chơi: máy bay sở hữu, sửa chữa, nâng cấp, mua máy bay.
// Chỉ có luật, không đụng tới giao diện hay nơi lưu, nên kiểm thử được bằng Node.
import { PLANES, FLIGHTS, LICENSE, ECONOMY, UPGRADES } from './data.js';

const newPlane = () => ({ damage: 0, up: {} });

/**
 * Bổ sung phần hãng bay cho dữ liệu lưu (kể cả bản lưu cũ chưa có).
 * Bản cũ cho lái phản lực miễn phí: loại nào đã bay xong chuyến thì được giữ luôn.
 */
export function ensureAirline(save) {
  if (!save.planes) {
    save.planes = {};
    for (const f of FLIGHTS) if (save.done && save.done[f.id]) save.planes[f.plane] = newPlane();
  }
  if (!save.planes.prop) save.planes.prop = newPlane();
  if (!save.planes[save.sel]) save.sel = 'prop';
  return save;
}

/** Thông số máy bay sau nâng cấp. up: { engine, brake, radar, seat } bậc 0..3. */
export function upgradedSpec(id, up = {}) {
  const p = PLANES[id], it = UPGRADES.items;
  return { ...p, thrust: p.thrust * (1 + it.engine.step * (up.engine || 0)), brakeK: 1 + it.brake.step * (up.brake || 0) };
}

/** Tiền sửa hết hư hại của máy bay id. */
export const repairCost = (save, id) => Math.round(save.planes[id].damage * PLANES[id].repairPct);
/** Máy bay hư quá nặng, phải sửa mới được bay. */
export const isGrounded = (save, id) => save.planes[id].damage >= ECONOMY.grounded;

/** Sửa máy bay về như mới. Thiếu tiền thì ghi nợ, để không bao giờ bị kẹt không bay được. */
export function repair(save, id) {
  if (!save.planes[id]) return false;
  const cost = repairCost(save, id);
  if (cost <= 0) return false;
  save.money -= cost;
  save.planes[id].damage = 0;
  return true;
}

/** Giá bậc nâng cấp tiếp theo, hoặc null nếu đã tối đa. */
export function upgradeCost(save, id, item) {
  const lv = save.planes[id].up[item] || 0;
  if (lv >= UPGRADES.costMul.length) return null;
  return Math.round(PLANES[id].upgradeBase * UPGRADES.items[item].cost * UPGRADES.costMul[lv]);
}

/** Mua bậc nâng cấp tiếp theo. Trả về true nếu mua được. */
export function buyUpgrade(save, id, item) {
  if (!save.planes[id] || !UPGRADES.items[item]) return false;
  const cost = upgradeCost(save, id, item);
  if (cost == null || save.money < cost) return false;
  save.money -= cost;
  save.planes[id].up[item] = (save.planes[id].up[item] || 0) + 1;
  return true;
}

/** Lý do chưa mua được máy bay id (chuỗi rỗng nếu mua được). */
export function buyBlock(save, id, stars) {
  if (save.planes[id]) return 'Đã có';
  if (stars < LICENSE[id]) return `Cần bằng lái: ${LICENSE[id]}★ (bạn có ${stars}★)`;
  if (save.money < PLANES[id].price) return 'Chưa đủ tiền';
  return '';
}

/** Mua máy bay id. Trả về true nếu mua được. */
export function buyPlane(save, id, stars) {
  if (!PLANES[id] || buyBlock(save, id, stars)) return false;
  save.money -= PLANES[id].price;
  save.planes[id] = newPlane();
  save.sel = id;
  return true;
}

/** Ghi kết quả một chuyến vào hãng: cộng trừ tiền, máy bay mang hư hại về xưởng. */
export function settle(save, id, result) {
  save.money += result.money.profit;
  save.flights++;
  const p = save.planes[id];
  if (p) p.damage = Math.min(100, p.damage + result.damage);
}
