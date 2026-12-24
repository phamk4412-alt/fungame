// Cơ Trưởng — hãng bay của người chơi: máy bay sở hữu, sửa chữa, nâng cấp, mua máy bay.
// Chỉ có luật, không đụng tới giao diện hay nơi lưu, nên kiểm thử được bằng Node.
import { PLANES, LICENSE, SAVE_VERSION, ECONOMY, UPGRADES } from './data.js';

const newPlane = () => ({ damage: 0, up: {} });

/** Bản lưu thuộc phiên bản cũ, phải bắt đầu lại từ đầu. */
export const isOldSave = (save) => save.ver !== SAVE_VERSION;
/** Bản lưu mới tinh, có sẵn tiền ban đầu. */
export const newSave = () => ensureAirline({ ver: SAVE_VERSION, best: {}, done: {}, money: ECONOMY.startMoney, startGiven: true, flights: 0 });

/** Cộng tiền ban đầu cho bản lưu có từ trước khi có khoản này. Trả về true nếu vừa cộng, mỗi bản lưu chỉ một lần. */
export function giveStartMoney(save) {
  if (save.startGiven) return false;
  save.money = (save.money || 0) + ECONOMY.startMoney;
  save.startGiven = true;
  return true;
}

/** Bổ sung phần hãng bay còn thiếu cho dữ liệu lưu. */
export function ensureAirline(save) {
  if (!save.planes) save.planes = {};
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
  if (save.money < -ECONOMY.maxDebt) return 'Hãng đang nợ quá 10 tỷ, trả bớt nợ mới mua được';
  return '';
}

/** Mua máy bay id, thiếu tiền thì ghi nợ. Trả về true nếu mua được. */
export function buyPlane(save, id, stars) {
  if (!PLANES[id] || buyBlock(save, id, stars)) return false;
  save.money -= PLANES[id].price;
  save.planes[id] = newPlane();
  save.sel = id;
  return true;
}

/** Số thứ tự ngày theo lịch trên máy người chơi (đổi ngày lúc 0 giờ). */
export const dayNumber = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);

/** Trạng thái điểm danh hôm nay: can (nhận được chưa), streak (hôm nay là ngày thứ mấy, 1..7), reward. */
export function dailyStatus(save, today = dayNumber()) {
  const d = save.daily || { day: -1, streak: 0 }, n = ECONOMY.daily.length;
  const can = today > d.day; // chỉnh đồng hồ lùi lại thì không nhận thêm được
  const streak = !can ? d.streak : today === d.day + 1 ? (d.streak % n) + 1 : 1;
  return { can, streak, reward: ECONOMY.daily[streak - 1] };
}

/** Điểm danh nhận tiền. Trả về số tiền nhận được, 0 nếu hôm nay đã nhận. */
export function claimDaily(save, today = dayNumber()) {
  const s = dailyStatus(save, today);
  if (!s.can) return 0;
  save.daily = { day: today, streak: s.streak };
  save.money += s.reward;
  return s.reward;
}

/** Ghi kết quả chuyến có thật: chỉ cộng phụ cấp phần sao hơn lần tốt nhất trước (best), nên không bay lại để lấy tiền mãi được. */
export function settleReal(save, result, best = 0) {
  const gain = result.nStars > best ? Math.round(result.money.profit * (result.nStars - best) / result.nStars) : 0;
  save.money += gain;
  save.flights++;
  return gain;
}

/** Ghi kết quả một chuyến vào hãng: cộng trừ tiền, máy bay mang hư hại về xưởng. */
export function settle(save, id, result) {
  save.money += result.money.profit;
  save.flights++;
  const p = save.planes[id];
  if (p) p.damage = Math.min(100, p.damage + result.damage);
}
