// Cơ Trưởng — 10 chuyến bay có thật, chỉ chơi được ở mức Cơ Trưởng.
// Nội dung lấy từ báo cáo điều tra và tài liệu dẫn ở `src` của từng chuyến. Điều gì nguồn không nói rõ
// thì ghi rõ là chưa chắc. Độ cao, khoảng cách, thứ tự sự việc giữ theo chuyến thật; sân bay là sân
// trong game đóng vai sân thật (`stand`). Luật của từng sự cố nằm ở incidents.js.

/**
 * Máy bay của các chuyến có thật. Cùng cấu trúc với PLANES. Khối lượng lúc xảy ra sự cố, diện tích cánh,
 * lực đẩy và kích thước là số gần đúng theo thông số công bố; các hệ số khí động chỉnh cho hợp mô hình bay.
 * windmill: lực cản thêm của mỗi động cơ đã tắt.
 */
const jet = {
  engines: 2, lapse: 0.0018, spool: 4.5, cl0: 0.25, cla: 5.4, clmax: 1.45, cd0: 0.022, k: 0.042, cdGear: 0.015, windmill: 0.003,
  idle: 0.12, pMax: 0.3, pLag: 0.5, nGain: 0.7, nLag: 0.55, tailDeg: 11.5, kind: 'Phản lực', pros: '',
};
export const REAL_PLANES = {
  bac111: { ...jet, id: 'bac111', name: 'BAC One-Eleven 500', seats: 119, mass: 40000, wing: 95.8, thrust: 55800, burn: 0.9,
    vr: 135, vref: 129, vmo: 340, vfe: [999, 230, 215, 195, 177], vle: 250, cruiseKt: 280, model: { plainTips: true, len: 32.6, span: 28.5, radius: 1.7, jet: true, rear: true, color: 0x1d2f5f } },
  b732: { ...jet, id: 'b732', name: 'Boeing 737-200', seats: 113, mass: 42000, wing: 91, thrust: 64500, burn: 0.9,
    vr: 138, vref: 130, vmo: 340, vfe: [999, 230, 215, 195, 180], vle: 270, cruiseKt: 280, model: { plainTips: true, len: 30.5, span: 28.4, radius: 1.9, jet: true, color: 0xd9682b } },
  b733: { ...jet, id: 'b733', name: 'Boeing 737-300', seats: 140, mass: 48000, wing: 105, thrust: 89000, burn: 1,
    vr: 138, vref: 131, vmo: 340, vfe: [999, 230, 215, 195, 180], vle: 270, cruiseKt: 280, model: { plainTips: true, len: 33.4, span: 28.9, radius: 1.9, jet: true, color: 0x2456a8 } },
  b737: { ...jet, id: 'b737', name: 'Boeing 737-700', seats: 143, mass: 56000, wing: 124.6, thrust: 107000, burn: 1,
    vr: 138, vref: 130, vmo: 340, vfe: [999, 250, 215, 195, 180], vle: 270, cruiseKt: 280, model: { len: 33.6, span: 35.8, radius: 1.9, jet: true, color: 0x2b4bb5 } },
  a320: { ...jet, id: 'a320', name: 'Airbus A320', seats: 150, mass: 68500, wing: 122.6, thrust: 120000, burn: 1,
    vr: 148, vref: 138, vmo: 350, vfe: [999, 230, 200, 185, 177], vle: 250, cruiseKt: 280, model: { len: 37.6, span: 34.1, radius: 2, jet: true, color: 0x39495e } },
  b762: { ...jet, id: 'b762', name: 'Boeing 767-200', seats: 205, mass: 95000, wing: 283, thrust: 213000, burn: 1.7, windmill: 0.006,
    spool: 6, pMax: 0.24, pLag: 0.7, nLag: 0.75, vr: 135, vref: 125, vmo: 360, vfe: [999, 240, 220, 200, 180], vle: 270, cruiseKt: 280, model: { plainTips: true, len: 48.5, span: 47.6, radius: 2.5, jet: true, color: 0xc8322b } },
  a310: { ...jet, id: 'a310', name: 'Airbus A310-300', seats: 218, mass: 130000, wing: 219, thrust: 262000, burn: 2,
    spool: 6, pMax: 0.26, pLag: 0.65, nLag: 0.7, vr: 150, vref: 139, vmo: 360, vfe: [999, 240, 220, 200, 180], vle: 270, cruiseKt: 290, model: { len: 46.7, span: 43.9, radius: 2.8, jet: true, color: 0x2a5ca8 } },
  a332: { ...jet, id: 'a332', name: 'Airbus A330-200', seats: 362, mass: 155000, wing: 361.6, thrust: 316000, burn: 2.4,
    spool: 6, pMax: 0.22, pLag: 0.8, nGain: 0.6, nLag: 0.85, vr: 145, vref: 130, vmo: 330, vfe: [999, 235, 220, 200, 185], vle: 250, cruiseKt: 290, model: { len: 58.8, span: 60.3, radius: 2.8, jet: true, color: 0x2f7fb8 } },
  b742: { ...jet, id: 'b742', name: 'Boeing 747-200', seats: 400, engines: 4, mass: 270000, wing: 511, thrust: 222000, burn: 2,
    spool: 7, pMax: 0.2, pLag: 0.9, nGain: 0.6, nLag: 0.95, windmill: 0.0015, vr: 160, vref: 146, vmo: 365, vfe: [999, 260, 235, 210, 190], vle: 280, cruiseKt: 290, model: { plainTips: true, len: 70.6, span: 59.6, radius: 3.4, jet: true, engines: 4, color: 0x1d2f5f } },
};

/** Phụ cấp huấn luyện khi hoàn thành (mỗi sao), các mốc sao. Bay hỏng không mất tiền. */
export const REAL_RULES = { starPay: 30000000, satK: 0.35, calmSat: 60, calmGain: 0.03, softFpm: 360, ditchFpm: 500, maxDamage: 10 };

/** Thời gian còn tỉnh táo (giây) khi không có oxy, theo độ cao khoang (ft): bảng dùng trong huấn luyện phi công. */
export const TUC = [[10000, 1e9], [18000, 1500], [22000, 600], [25000, 240], [28000, 165], [30000, 90], [35000, 45], [40000, 18]];

/**
 * Các chuyến. start.air: dist m tính từ sân đích dọc đường tiếp cận, alt ft trên sân, ias kt;
 * out: bay ra xa sân; climbTo: lái tự động đang leo tới độ cao này (ft).
 * real: ngày, đường bay thật, số người, kết cục, sân nào đóng vai sân nào, bạn đóng vai ai.
 * inc: loại sự cố và các con số của nó (xem incidents.js). clock: giờ thật lúc màn chơi bắt đầu.
 */
const F = (o) => ({ minSat: 0, cruiseFt: 9000, sched: 1500, events: [], ...o });
export const REAL_FLIGHTS = [
  F({
    id: 101, code: 'BA5390', name: 'Kính buồng lái bung ra', from: 'VDM', to: 'VLC', plane: 'bac111', time: 'sang', pax: 81, fuelKg: 9000,
    weather: { wind: [80, 5], turb: 0.03 }, start: { air: { dist: 62000, alt: 16600, ias: 270, climbTo: 23000 } },
    inc: { kind: 'windscreen', at: 14, upset: 4, jam: 25, safeFt: 11000 },
    real: {
      date: '10/6/1990', route: 'Birmingham → Málaga', clock: 7.547, tz: 'giờ UTC', onboard: 87, died: 0, stand: 'Làng Chài đóng vai sân bay Southampton',
      role: 'Bạn là cơ phó Alastair Aitchison', blurb: 'Đang leo qua 17.300 ft thì kính trước bên trái bung ra. Bạn phải giành lại quyền điều khiển, xuống thấp và hạ cánh.',
      tasks: ['Giành lại quyền điều khiển khi máy bay lao xuống', 'Hạ xuống dưới 11.000 ft để có đủ oxy', 'Hạ cánh trong tiếng gió át cả bộ đàm'],
      after: 'Áp suất trong khoang đẩy nửa người trên của cơ trưởng Tim Lancaster ra ngoài. Tiếp viên Nigel Ogden giữ chặt, khi Ogden kiệt sức thì hai đồng nghiệp thay. Cơ phó hạ cánh sau 22 phút, cả 87 người sống sót. Kính được thay 27 giờ trước đó bằng 90 con ốc sai cỡ. Lancaster trở lại làm việc sau chưa đầy 5 tháng.',
      src: [['Code 7700, tóm tắt báo cáo AAIB', 'https://code7700.com/case_study_british_airways_5390.htm'], ['Wikipedia', 'https://en.wikipedia.org/wiki/British_Airways_Flight_5390']],
    },
  }),
  F({
    id: 102, code: 'AQ243', name: 'Mất nóc khoang khách', from: 'VLC', to: 'VDX', plane: 'b732', time: 'trua', pax: 90, fuelKg: 7000,
    weather: { wind: [140, 7], turb: 0.05 }, start: { air: { dist: 62000, alt: 24000, ias: 280, ap: true } },
    inc: { kind: 'roof', at: 12, safeFt: 10000, engineDist: 22000, slowKt: 170, slowTurb: 0.55, maxG: 1.6, gDamage: 22, flap: 1 },
    real: {
      date: '28/4/1988', route: 'Hilo → Honolulu', clock: 13.763, tz: 'giờ Hawaii', onboard: 95, died: 1, stand: 'Đảo Xa đóng vai sân bay Kahului (đảo Maui)',
      role: 'Bạn là cơ trưởng Robert Schornstheimer', blurb: 'Ở 24.000 ft, khoảng 5,5 m nóc thân phía trước bung ra. Thân máy bay rất yếu và càng bay chậm càng khó điều khiển.',
      tasks: ['Đeo mặt nạ oxy và hạ độ cao khẩn cấp', 'Kéo cần thật nhẹ: thân máy bay đang yếu', 'Giữ khoảng 170 kt tới lúc chạm đất, cánh tà chỉ ở mức 1', 'Động cơ trái sẽ hỏng khi tiếp cận'],
      after: 'Tiếp viên trưởng Clarabelle Lansing bị cuốn ra ngoài và thiệt mạng. 94 người còn lại sống sót, 65 người bị thương. Máy bay hạ cánh sau 13 phút. Lớp keo ở mối ghép thân bị bong làm sinh vết nứt mỏi, hơi muối làm ăn mòn nặng thêm, và chương trình bảo dưỡng của hãng không phát hiện ra.',
      src: [['FAA', 'https://www.faa.gov/lessons_learned/transport_airplane/accidents/N73711'], ['Aviation Safety Network', 'https://aviation-safety.net/wikibase/326559'], ['Wikipedia', 'https://en.wikipedia.org/wiki/Aloha_Airlines_Flight_243']],
    },
  }),
  F({
    id: 103, code: 'AC143', name: 'Tàu lượn Gimli', from: 'VDM', to: 'VVS', plane: 'b762', time: 'chieu', pax: 61, fuelKg: 14, deadEngine: 0,
    weather: { wind: [160, 6], turb: 0.03 }, start: { air: { dist: 83000, alt: 35500, ias: 230, ap: true } },
    inc: { kind: 'glide', ratKt: [130, 210], minAuth: 0.45, flap: 0, noseGear: true, bestKt: 220 },
    real: {
      date: '23/7/1983', route: 'Montréal → Ottawa → Edmonton', clock: 0, noClock: true, onboard: 69, died: 0, stand: 'Vịnh Sương đóng vai căn cứ cũ Gimli',
      role: 'Bạn là cơ trưởng Bob Pearson', blurb: 'Máy bay cất cánh với chưa tới một nửa số nhiên liệu cần thiết vì nhầm pound với kg. Động cơ thứ hai sắp tắt ở 35.000 ft, cách Gimli 45 hải lý (83 km).',
      tasks: ['Lượn ở khoảng 220 kt, đừng để quá chậm: tua-bin gió yếu đi thì cần lái nặng', 'Không có cánh tà: tới nơi còn cao thì bay trượt cạnh (Q hoặc E, nghiêng cánh ngược lại)', 'Thả càng bằng trọng lực, càng mũi không khóa được'],
      after: 'Bob Pearson và cơ phó Maurice Quintal lượn 17 phút xuống Gimli, một căn cứ không quân cũ đang có sự kiện đua xe. Pearson bay trượt cạnh để bớt độ cao. Càng mũi gập lại, ma sát giúp máy bay dừng trước đám đông. Cả 69 người sống sót, không ai bị thương nặng. Đồng hồ nhiên liệu hôm đó đã hỏng nên không ai thấy số sai.',
      src: [['Báo cáo Lockwood, bản do FAA đăng', 'https://www.faa.gov/sites/faa.gov/files/2024-12/AirCanada143_C-GAUN.pdf'], ['Wikipedia', 'https://en.wikipedia.org/wiki/Gimli_Glider']],
    },
  }),
  F({
    id: 104, code: 'TS236', name: 'Lượn trên Đại Tây Dương', from: 'VLC', to: 'VDM', plane: 'a332', time: 'dem', pax: 293, fuelKg: 14, deadEngine: 1, sched: 1800,
    weather: { wind: [350, 7], turb: 0.03 }, start: { air: { dist: 120000, alt: 34600, ias: 230, ap: true } },
    inc: { kind: 'glide', ratKt: [120, 190], minAuth: 0.6, flap: 0, bestKt: 210 },
    real: {
      date: '24/8/2001', route: 'Toronto → Lisbon', clock: 6.43, tz: 'giờ UTC', onboard: 306, died: 0, stand: 'Đảo Mẹ đóng vai sân bay Lajes (quần đảo Azores)',
      role: 'Bạn là cơ trưởng Robert Piché', blurb: 'Nhiên liệu đã rò hết qua động cơ phải. Động cơ phải tắt từ trước, động cơ trái sắp tắt ở 34.500 ft, cách Lajes 65 hải lý (120 km).',
      tasks: ['Lượn 120 km tới sân trong đêm', 'Tới gần mà còn quá cao thì bay một vòng 360° và lượn chữ S', 'Đáp nhanh, khoảng 200 kt, không có cánh tà'],
      after: 'Ống nhiên liệu của động cơ phải bị cọ nứt vì lắp phụ tùng không cùng phiên bản. Tổ lái tưởng máy tính báo sai nên cho động cơ phải lấy nhiên liệu từ thùng trái, và số đó cũng chảy ra chỗ rò. Robert Piché và cơ phó Dirk DeJager lượn 19 phút, tới nơi còn khoảng 13.000 ft nên bay một vòng 360 độ. Cả 306 người sống sót, 18 người bị thương khi thoát hiểm.',
      src: [['FAA', 'https://faa.gov/lessons_learned/transport_airplane/accidents/C-GITS'], ['Code 7700', 'https://code7700.com/case_study_air_transat_236.htm'], ['Wikipedia', 'https://en.wikipedia.org/wiki/Air_Transat_Flight_236']],
    },
  }),
  F({
    id: 105, code: 'BA9', name: 'Tro núi lửa trong đêm', from: 'VLC', to: 'VDM', plane: 'b742', time: 'dem', pax: 248, fuelKg: 60000, sched: 2400,
    weather: { wind: [180, 6], turb: 0.03 }, start: { air: { dist: 195000, alt: 37000, ias: 280, ap: true } },
    // Thứ tự tắt máy: 4, 2, rồi 1 và 3 gần như cùng lúc (chỉ số tính từ 0)
    inc: { kind: 'ash', fails: [[20, 3], [45, 1], [62, 0], [64, 2]], relightFt: 13500, relightGap: 9, relightOrder: [3, 2, 0, 1], againAfter: 45, bestKt: 250, haze: 0.8 },
    real: {
      date: '24/6/1982', route: 'Kuala Lumpur → Perth', clock: 20.695, tz: 'giờ Jakarta', onboard: 263, died: 0, stand: 'Đảo Mẹ đóng vai Jakarta',
      role: 'Bạn là cơ trưởng Eric Moody', blurb: 'Bay đêm ở 37.000 ft qua Indonesia. Kính buồng lái phát sáng lạ, radar thời tiết không thấy gì, rồi từng động cơ tắt.',
      tasks: ['Lượn ra khỏi đám tro, thử nổ máy lại liên tục (phím O)', 'Động cơ chỉ nổ lại khi xuống khoảng 13.500 ft', 'Hạ cánh khi kính bị tro mài mờ và không có kim báo độ dốc'],
      after: 'Tro của núi lửa Galunggung chảy ra trong buồng đốt làm nghẹt động cơ, khi nguội thì bong ra nên mới nổ lại được. Eric Moody nói với khách: “Chúng ta có một vấn đề nhỏ. Cả bốn động cơ đã ngừng hoạt động.” Khoảng 13 phút sau động cơ 4 nổ lại, rồi tới ba động cơ kia. Cả 263 người an toàn.',
      src: [['Wikipedia', 'https://en.wikipedia.org/wiki/British_Airways_Flight_009'], ['Code 7700', 'https://code7700.com/case_study_british_airways_9.htm'], ['SKYbrary', 'https://skybrary.aero/accidents-and-incidents/b742-en-route-south-southeast-jakarta-indonesia-1982']],
    },
  }),
  F({
    id: 106, code: 'US1549', name: 'Đáp xuống sông Hudson', from: 'VDM', to: 'VLC', plane: 'a320', time: 'chieu', pax: 150, fuelKg: 9000, sched: 900,
    weather: { wind: [180, 6], turb: 0.03 },
    inc: { kind: 'birds', atFt: 2800, ditch: { maxFpm: 800, maxBank: 7, maxKt: 165, minPitch: 1, maxPitch: 16 } },
    real: {
      date: '15/1/2009', route: 'New York LaGuardia → Charlotte', clock: 15.41, tz: 'giờ New York', onboard: 155, died: 0, stand: 'Đảo Mẹ đóng vai LaGuardia, mặt biển đóng vai sông Hudson',
      role: 'Bạn là cơ trưởng Chesley Sullenberger', blurb: 'Bạn cất cánh từ Đảo Mẹ. Ở khoảng 2.800 ft, đàn ngỗng làm cả hai động cơ mất gần hết lực đẩy. Từ lúc đó tới khi chạm nước ở ngoài đời chỉ có 3 phút rưỡi.',
      tasks: ['Bật động cơ phụ APU (phím O) để giữ hệ thống chống thất tốc', 'Chọn: quay lại sân bay hay đáp xuống nước', 'Đáp nước: thu càng, cánh bằng, chậm và êm (dưới 800 ft/phút, ở đời thật khoảng 125 kt)'],
      after: 'Sullenberger bật APU ngay, sớm hơn thứ tự trong danh mục kiểm tra, rồi đáp xuống sông với cánh tà ở mức 2. Phà tới sau khoảng 3 phút. Cả 155 người sống sót, 5 người bị thương nặng. NTSB kết luận đáp xuống sông là lựa chọn có khả năng sống sót cao nhất.',
      src: [['FAA', 'https://www.faa.gov/lessons_learned/transport_airplane/accidents/N160US'], ['Kết luận của NTSB', 'https://www.faa.gov/sites/faa.gov/files/2025-04/usairways1549_findings.pdf'], ['Wikipedia', 'https://en.wikipedia.org/wiki/US_Airways_Flight_1549']],
    },
  }),
  F({
    id: 107, code: 'TA110', name: 'Đáp xuống con đê cỏ', from: 'VLC', to: 'DE', plane: 'b733', time: 'chieu', pax: 38, fuelKg: 6000,
    weather: { wind: [100, 5], turb: 0.05, storms: [[-29000, 27000, 3500]] }, start: { air: { dist: 44000, alt: 16500, ias: 250, ap: true } },
    inc: { kind: 'hail', at: 14, apuFt: 10500, relightT: 20, hot: 14, bestKt: 220 },
    real: {
      date: '24/5/1988', route: 'Belize → New Orleans', clock: 0, noClock: true, onboard: 45, died: 0, stand: 'Đê Cỏ là dải cỏ mới trong game, đóng vai con đê gần New Orleans',
      role: 'Bạn là cơ trưởng Carlos Dárdano', blurb: 'Bay giữa hai vùng mưa mạnh thì gặp mưa đá ở 16.500 ft (khoảng 5.000 m), cả hai động cơ tắt và máy bay mất điện.',
      tasks: ['Xuống khoảng 10.500 ft thì bật APU (phím O) để có điện lại', 'Động cơ nổ lại nhưng không lên nổi vòng quay và quá nhiệt: phải tắt', 'Đáp xuống con đê cỏ hẹp bên cạnh con kênh'],
      after: 'Dárdano định đáp xuống kênh, cơ phó Dionisio Lopez nhìn thấy con đê và đề nghị đáp ở đó. Cả 45 người sống sót, chỉ vài người bị thương nhẹ. Các nguồn chính thức không nói rõ càng có được thả hay không; hồ sơ NTSB ghi máy bay không hư hại gì thêm khi đáp nên game cho bạn đáp bằng bánh. Máy bay được thay động cơ rồi cất cánh từ một con đường gần đó.',
      src: [['Hồ sơ NTSB', 'https://www.faa.gov/sites/faa.gov/files/2022-11/NTSB_TACA_Brief.pdf'], ['FAA', 'https://www.faa.gov/lessons_learned/transport_airplane/accidents/N75356'], ['Wikipedia', 'https://en.wikipedia.org/wiki/TACA_Flight_110']],
    },
  }),
  F({
    id: 108, code: 'HCY522', name: 'Công tắc điều áp', from: 'VLC', to: 'VLC', plane: 'b733', time: 'sang', pax: 115, fuelKg: 9000, sched: 1800,
    weather: { wind: [90, 6], turb: 0.03 }, start: { air: { dist: 16000, alt: 10400, ias: 270, out: true, climbTo: 34000 } },
    inc: { kind: 'pressure', hornFt: 12000, paxMaskFt: 14000, safeFt: 10000 },
    real: {
      date: '14/8/2005', route: 'Larnaca → Athens', clock: 9.19, tz: 'giờ địa phương', onboard: 121, died: 121, stand: 'Làng Chài đóng vai sân bay Larnaca',
      role: 'Bạn ở vị trí tổ lái, với cơ hội làm điều mà họ đã không kịp làm', blurb: 'Công tắc điều áp còn ở chế độ tay (MAN) sau lần bảo dưỡng. Máy bay đang leo và không khí trong khoang loãng dần. Một hồi còi sắp kêu.',
      tasks: ['Còi kêu khi đang bay: đeo mặt nạ oxy trước (phím O)', 'Tìm nguyên nhân sau: trả công tắc điều áp về AUTO', 'Hạ xuống dưới 10.000 ft và quay về hạ cánh'],
      after: 'Ngoài đời, cả 121 người trên máy bay đã thiệt mạng. Còi báo độ cao khoang giống hệt còi báo cấu hình cất cánh nên tổ lái nghe nhầm, vẫn cho máy bay leo và ngất vì thiếu oxy. Máy bay tự bay tới khi cạn nhiên liệu. Tiếp viên Andreas Prodromou vào được buồng lái khi nhiên liệu gần như đã hết. Bài học để lại: nghe còi thì đeo mặt nạ trước, tìm nguyên nhân sau.',
      src: [['Báo cáo điều tra của Hy Lạp, bản do FAA đăng', 'https://www.faa.gov/sites/faa.gov/files/2022-11/Helios737_AccidentReport.pdf'], ['Wikipedia', 'https://en.wikipedia.org/wiki/Helios_Airways_Flight_522']],
    },
  }),
  F({
    id: 109, code: 'SU593', name: 'Lái tự động ngắt một phần', from: 'VDX', to: 'VVS', plane: 'a310', time: 'dem', pax: 63, fuelKg: 20000, sched: 600,
    weather: { wind: [270, 5], turb: 0.02 }, start: { air: { dist: 60000, alt: 33100, ias: 290, ap: true } },
    inc: { kind: 'upset', at: 14, slow: 1.8, fast: 9, takeDeg: 45, reach: 2.5, hold: 12, maxLossFt: 6000, maxG: 2.2 },
    real: {
      date: '23/3/1994', route: 'Moskva → Hồng Kông', clock: 0, noClock: true, onboard: 75, died: 75, stand: 'Vùng biển trong game đóng vai bầu trời Siberia',
      role: 'Bạn ở ghế cơ phó, với cơ hội làm điều mà tổ lái đã không kịp làm', blurb: 'Đang bay đêm ở 10.100 m bằng lái tự động, ghế trái không có phi công ngồi. Phần lái tự động giữ cánh sẽ ngắt mà không có tiếng còi nào.',
      tasks: ['Máy bay nghiêng dần, bạn với tới cần lái chậm vài giây', 'Đưa cánh về bằng trước, kéo cần thật nhẹ sau', 'Giữ bay bằng 12 giây là hoàn thành, không cần hạ cánh'],
      after: 'Ngoài đời, cả 75 người trên máy bay đã thiệt mạng. Cơ trưởng thay ca để con ngồi vào ghế lái; lực giữ trên cần làm ngắt phần lái tự động điều khiển cánh, chỉ có một đèn báo và không có âm thanh. Tổ lái kéo cần quá tay nên máy bay thất tốc lần nữa. Theo Wikipedia, sau lần xoay đầu tiên, nếu buông cần thì máy bay có thể tự trở về bay bằng.',
      src: [['Aviation Safety Network', 'https://aviation-safety.net/wikibase/325005'], ['B3A', 'https://www.baaa-acro.com/node/473582'], ['Wikipedia', 'https://en.wikipedia.org/wiki/Aeroflot_Flight_593']],
    },
  }),
  F({
    id: 110, code: 'WN1380', name: 'Gãy cánh quạt động cơ', from: 'VLC', to: 'VDX', plane: 'b737', time: 'trua', pax: 144, fuelKg: 9000,
    weather: { wind: [140, 7], turb: 0.04 }, start: { air: { dist: 92000, alt: 32500, ias: 280, ap: true } },
    inc: { kind: 'fanblade', at: 12, roll: 41, safeFt: 10000, flap: 1 },
    real: {
      date: '17/4/2018', route: 'New York LaGuardia → Dallas', clock: 11.047, tz: 'giờ địa phương', onboard: 149, died: 1, stand: 'Đảo Xa đóng vai sân bay Philadelphia',
      role: 'Bạn là cơ trưởng Tammie Jo Shults', blurb: 'Ở khoảng 32.500 ft, một cánh quạt của động cơ trái gãy. Máy bay nghiêng mạnh sang trái và khoang mất áp suất.',
      tasks: ['Cân lại cánh khi máy bay nghiêng trái 41°', 'Đeo mặt nạ oxy (phím O) và hạ độ cao', 'Đạp E giữ hướng vì chỉ còn động cơ phải', 'Hạ cánh nhanh, khoảng 170 kt, cánh tà chỉ ở mức 1'],
      after: 'Cánh quạt gãy vì vết nứt mỏi, làm vỏ động cơ vỡ rời. Một mảnh vỏ động cơ đập vào thân gần cửa sổ hàng ghế 14, cửa sổ bật ra. Một hành khách thiệt mạng và 8 hành khách bị thương nhẹ. Tammie Jo Shults, cựu phi công Hải quân Mỹ, hạ cánh ở Philadelphia sau 17 phút với 148 người sống sót.',
      src: [['Báo cáo NTSB AAR-19/03', 'https://www.ntsb.gov/investigations/AccidentReports/Reports/AAR1903.pdf'], ['Aviation Safety Network', 'https://aviation-safety.net/wikibase/319674'], ['CBS News', 'https://www.cbsnews.com/newyork/news/tammie-jo-shults-southwest-pilot']],
    },
  }),
];
