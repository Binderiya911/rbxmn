// Public garage catalogue. The server resolves all purchases from these records.
// Speeds in m/s, acceleration in m/s² and boost duration in 30 Hz ticks.
export const STARTER = 'kestrel';
export const PAINTS = [
  '#ff6116',
  '#00d5ec',
  '#ff173e',
  '#ffcf26',
  '#a2ef27',
  '#906fff',
  '#efefea',
  '#34425d',
  '#154ece',
  '#008772',
  '#161921',
  '#e5bf83'
];
export const PAINT_NAMES = [
  'Галт улбар',
  'Номхон далай',
  'Гал улаан',
  'Алт',
  'Лайм',
  'Ягаан болор',
  'Цасан цагаан',
  'Шөнө',
  'Кобальт',
  'Ойн ногоон',
  'Хар',
  'Элсэн шар'
];
export const FLEET = [
  {
    id: STARTER,
    name: 'Kestrel 07',
    category: 'Купе',
    style: 'Тэнцвэртэй',
    price: 0,
    color: 0,
    speed: 43,
    dirt: 27,
    accel: 12,
    grip: 1,
    steer: 0.29,
    slip: 2.05,
    boost: 44,
    impact: 0.68,
    length: 4.52,
    width: 2.22,
    height: 1.67,
    mods: [
      ['Гэрлийн багц', 10],
      ['Спойлер', 25, 'grip', 0.13],
      ['Турбо', 40, 'boost', 12],
      ['Ралли дугуй', 30, 'dirt', 9]
    ]
  },
  {
    id: 'lynx',
    name: 'Lynx R4',
    category: 'Ралли',
    style: 'Огцом эргэлт',
    price: 30,
    color: 6,
    speed: 42,
    dirt: 30,
    accel: 13.6,
    grip: 1.18,
    steer: 0.39,
    slip: 2.36,
    boost: 46,
    impact: 0.61,
    length: 4,
    width: 2.15,
    height: 1.64,
    mods: [
      ['Шөнийн гэрэл', 10],
      ['Дээврийн далавч', 20, 'grip', 0.09],
      ['Интеркулер', 30, 'accel', 1.6],
      ['Шорооны дугуй', 25, 'dirt', 6]
    ]
  },
  {
    id: 'storm',
    name: 'Storm RS',
    category: 'Ралли',
    style: 'Хурдан гараа',
    price: 60,
    color: 8,
    speed: 44,
    dirt: 31,
    accel: 14,
    grip: 1.09,
    steer: 0.34,
    slip: 2.27,
    boost: 39,
    impact: 0.64,
    length: 4.46,
    width: 2.18,
    height: 1.57,
    mods: [
      ['Манангийн гэрэл', 12],
      ['Өндөр далавч', 30, 'grip', 0.11],
      ['Хос турбо', 35, 'boost', 10],
      ['Гүн хээтэй дугуй', 30, 'dirt', 6]
    ]
  },
  {
    id: 'nomad',
    name: 'Nomad XR',
    category: 'Жийп',
    style: 'Бартаат зам',
    price: 45,
    color: 2,
    speed: 42.5,
    dirt: 36,
    accel: 11.6,
    grip: 1.05,
    steer: 0.26,
    slip: 2.54,
    boost: 47,
    impact: 0.79,
    length: 4.45,
    width: 2.25,
    height: 2.02,
    mods: [
      ['Ралли гэрэл', 15],
      ['Аяллын багц', 25, 'impact', 0.08],
      ['Агаар сорогч', 30, 'accel', 1.5],
      ['Элсний дугуй', 20, 'dirt', 4]
    ]
  },
  {
    id: 'mesa',
    name: 'Mesa 86',
    category: 'Жийп',
    style: 'Тогтвортой',
    price: 65,
    color: 9,
    speed: 43.5,
    dirt: 34,
    accel: 11.5,
    grip: 1.01,
    steer: 0.25,
    slip: 2.41,
    boost: 48,
    impact: 0.76,
    length: 4.66,
    width: 2.26,
    height: 2.13,
    mods: [
      ['LED гэрэл', 12],
      ['Хамгаалалтын тор', 25, 'impact', 0.09],
      ['Өндөр сорогч', 35, 'speed', 1.5],
      ['Бартааны дугуй', 25, 'dirt', 6]
    ]
  },
  {
    id: 'viper',
    name: 'Rebel 68',
    category: 'Масл кар',
    style: 'Хүчтэй дрифт',
    price: 80,
    color: 10,
    speed: 47,
    dirt: 24,
    accel: 13.2,
    grip: 0.89,
    steer: 0.22,
    slip: 1.48,
    boost: 43,
    impact: 0.67,
    length: 4.87,
    width: 2.24,
    height: 1.47,
    mods: [
      ['Нэмэлт гэрэл', 10],
      ['Нам спойлер', 25, 'grip', 0.115],
      ['Компрессор', 40, 'speed', 2],
      ['Өргөн дугуй', 25, 'grip', 0.06]
    ]
  },
  {
    id: 'jackal',
    name: 'Jackal TT',
    category: 'Пикап',
    style: 'Шороон дээр хурдан',
    price: 95,
    color: 3,
    speed: 44,
    dirt: 38,
    accel: 11.4,
    grip: 0.96,
    steer: 0.235,
    slip: 1.92,
    boost: 51,
    impact: 0.78,
    length: 5.1,
    width: 2.41,
    height: 2.01,
    mods: [
      ['Baja гэрэл', 15],
      ['Амортизатор', 35, 'grip', 0.106],
      ['Хос сорогч', 35, 'accel', 1.7],
      ['Цөлийн дугуй', 30, 'dirt', 4]
    ]
  },
  {
    id: 'atlas',
    name: 'Atlas T4',
    category: 'Ачааны машин',
    style: 'Мөргөлтөд тэсвэртэй',
    price: 110,
    color: 1,
    speed: 43,
    dirt: 37,
    accel: 11.1,
    grip: 0.93,
    steer: 0.207,
    slip: 2.66,
    boost: 55,
    impact: 0.87,
    length: 5.29,
    width: 2.46,
    height: 2.82,
    mods: [
      ['Цувааны гэрэл', 15],
      ['Ган хамгаалалт', 30, 'impact', 0.06],
      ['Хос турбин', 40, 'boost', 11],
      ['Хүнд даацын дугуй', 35, 'dirt', 4]
    ]
  }
];
const slots = ['Lights', 'Wing', 'Turbo', 'Tires'];
const effects = {
  grip: (v) => 'Эргэлтийн барьц +' + Math.round(v * 100) + '%',
  dirt: (v) => 'Шороон дээр +' + Math.round(v * 3.6) + ' км/ц',
  boost: (v) => 'Нитро +' + (v / 30).toFixed(2) + ' с',
  accel: (v) => 'Хурдасгал +' + v + ' м/с²',
  speed: (v) => 'Дээд хурд +' + Math.round(v * 3.6) + ' км/ц',
  impact: (v) => 'Мөргөлтийн хурдны алдагдал −' + Math.round(v * 100) + ' нэгж'
};
for (const car of FLEET)
  car.parts = car.mods.map(([name, price, stat, value], i) => ({
    id: (car.id === STARTER ? '' : car.id + '/') + slots[i],
    icon: slots[i],
    bit: 1 << i,
    name,
    price,
    stat,
    value,
    detail: stat ? effects[stat](value) : 'Гадна төрх • Нэмэлт гэрэл'
  }));
export const PARTS = FLEET.flatMap((car) => car.parts);
export const vehicle = (id) => FLEET.find((v) => v.id === id);
export function setup(id, kit = 0) {
  const spec = { ...vehicle(id) };
  for (const p of spec.parts) if (p.bit & kit && p.stat) spec[p.stat] += p.value;
  return spec;
}
export function performanceBars(s) {
  return [
    ['Дээд хурд', Math.round(3.6 * s.speed), 'км/ц', 180],
    ['Хурдасгал', +s.accel.toFixed(1), 'м/с²', 16],
    ['Барьц', Math.round(s.grip * 100), '', 130],
    ['Шороон зам', Math.round(3.6 * s.dirt), 'км/ц', 155],
    ['Нитро', +(s.boost / 30).toFixed(2), 'с', 2.25],
    ['Хамгаалалт', Math.round(s.impact * 100), '%', 100]
  ];
}
