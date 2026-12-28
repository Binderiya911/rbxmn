// 30 Hz deterministic simulation shared by the browser and the award service.
// A transcript contains only changes of input, never a client-provided score.
import { rally } from './coast.mjs';
export { LAP } from './coast.mjs';
export const HZ = 30;
export const games = [
  {
    id: 'blaster',
    name: 'Neon Outpost',
    category: 'Буудлага',
    seconds: 75,
    help: 'Гурван давлагааны 15 роботыг устга. Толгой руу оновол илүү хүчтэй. Улаан зурвасаас холдоорой.',
    controls: ['Зүүн', 'Баруун', 'Цэнэглэх'],
    keys: ['A', 'D', 'R'],
    tip: 'Робот дээр дарж буудна. A / D товчоор хажуу тийш хөдөлнө.'
  },
  {
    id: 'factory',
    name: 'Crystal Tycoon',
    category: 'Тайкун',
    seconds: 150,
    help: 'Талст олборлож, үйлдвэрээ өргөжүүл. Олборлогч, зуух, тууз тус бүрийг хоёр удаа сайжруулаад 1,200 зоосоор пуужин хөөргө.',
    controls: ['Олборлох', 'Олборлогч', 'Зуух', 'Тууз', 'Пуужин'],
    keys: ['Space', '1', '2', '3', '4'],
    tip: 'Олборлох товчийг давтан дар. Туузны төгсгөлд хүрсэн талст бүр орлого өгнө.'
  },
  {
    id: 'duel',
    name: 'Skyline Brawl',
    category: 'Тулаан',
    seconds: 100,
    help: 'Дээврийн талбайд хоёр өрсөлдөгчөө ял. Улаан дохиогоор хамгаалж, цохилтын дараа сөрөг дайралт хий. Эрч хүчээ хэмнээрэй.',
    controls: ['Зүүн', 'Баруун', 'Цохих', 'Хүчтэй', 'Хаах'],
    keys: ['A', 'D', 'J', 'K', 'L'],
    tip: 'J хурдан цохилт · K хүчтэй цохилт · L хамгаалалт. Цэнхэр зурвас эрч хүчийг заана.'
  },
  {
    id: 'rally',
    name: 'Turbo Coast',
    category: 'Уралдаан',
    seconds: 120,
    help: 'Хоёр тойрогт гурван өрсөлдөгчөө гүйцээрэй.',
    controls: ['Зүүн', 'Баруун', 'Хий', 'Тоормос', 'Нитро'],
    keys: ['A', 'D', 'W', 'S', 'Space'],
    tip: 'Эргэлтэд тоормослож, дрифтээр нитрогоо цэнэглээрэй.'
  }
];
export const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
export const prices = (s) => [
  0,
  [40, 180, 540][s.level[0]],
  [65, 210, 650][s.level[1]],
  [55, 165, 480][s.level[2]],
  1200
];

function blaster(s, rand) {
  Object.assign(s, {
    x: 0,
    hp: 100,
    ammo: 10,
    reload: 0,
    cd: 0,
    kills: 0,
    stage: 1,
    bots: [],
    next: 0,
    spawned: 0
  });
  function spawn() {
    const slot = s.spawned++ % 5;
    const boss = slot === 4 && s.stage === 3;
    const hp = boss ? 6 : s.stage === 1 ? 1 : 2;
    s.bots.push({
      id: s.spawned,
      base: [-4, 3, 0, 5, -3][slot],
      x: 0,
      d: 16 + rand() * 6,
      hp,
      max: hp,
      boss,
      flash: 0,
      phase: rand() * 6
    });
  }
  spawn();
  spawn();
  spawn();
  return (mask, pressed, ax, ay) => {
    s.x = clamp(s.x + (((mask >> 1) & 1) - (mask & 1)) * 0.16, -4, 4);
    if (s.reload && --s.reload === 0) s.ammo = 10;
    if (s.cd) s.cd--;
    if (pressed & 4 && s.ammo < 10 && !s.reload) s.reload = 32;
    if (s.spawned < s.stage * 5 && s.frame >= s.next) {
      spawn();
      s.next = s.frame + 60;
    }
    for (const b of s.bots) {
      b.x = (b.base + Math.sin(s.frame * 0.047 + b.phase) * 1.65) * Math.min(1, b.d / 11);
      b.d -= 0.038 + 0.009 * s.stage;
      if (b.flash) b.flash--;
      if (b.d < 3.3 && s.frame % 20 === 0) {
        s.hp -= 9;
        s.hurt = 7;
        s.fx = 'hit';
      }
      b.d = Math.max(b.d, 3.2);
    }
    // A sentry locks onto the player's current lane before its beam fires.
    if (s.frame % 105 === 60 && s.bots.length) {
      s.warning = { x: s.x, at: s.frame + 35 };
    }
    if (s.warning && s.frame === s.warning.at && Math.abs(s.x - s.warning.x) < 1.25) {
      s.hp -= 14;
      s.hurt = 10;
      s.fx = 'hit';
    }
    if (s.warning && s.frame > s.warning.at + 5) s.warning = null;
    if (mask & 8 && !s.cd && !s.reload) {
      s.cd = 5;
      if (--s.ammo === 0) s.reload = 38;
      let hit;
      for (const b of s.bots) {
        const scale = b.boss ? 1.38 : 1;
        const y = (2.4 + (ay * b.d) / 10000) / scale;
        if (
          Math.abs(s.x + (ax * b.d) / 10000 - b.x) < 1.12 * scale &&
          y > -0.12 &&
          y < 3.48 &&
          (!hit || b.d < hit.d)
        )
          hit = b;
      }
      s.shot = { ax, ay, d: hit?.d || 28, frame: s.frame };
      s.fx = 'shot';
      if (hit) {
        hit.flash = 4;
        hit.hp -= 2.4 + (ay * hit.d) / 10000 > 2.28 * (hit.boss ? 1.38 : 1) ? 2 : 1;
        if (hit.hp <= 0) {
          s.bots.splice(s.bots.indexOf(hit), 1);
          s.kills++;
          s.fx = 'pop';
          s.burst = [hit.x, 1.65, -hit.d];
        }
      }
    }
    if (!s.bots.length && s.spawned === s.stage * 5) {
      if (s.stage === 3) s.won = true;
      else {
        s.stage++;
        s.next = s.frame + 54;
        spawn();
        spawn();
      }
    }
    if (s.hp <= 0) s.lost = true;
  };
}

function factory(s, rand) {
  Object.assign(s, {
    cash: 20,
    level: [0, 0, 0],
    ores: [],
    production: 0,
    cd: 0,
    minted: 0,
    collect: 0,
    selected: 0
  });
  const drop = (lane, manual = false) => {
    const gem = rand() < 0.12;
    s.ores.push({ id: ++s.minted, lane, pos: 0, value: (manual ? 4 : 6) * (gem ? 3 : 1), gem });
  };
  return (mask, pressed) => {
    if (s.cd) s.cd--;
    if (s.collect) s.collect--;
    if (pressed & 1 && !s.cd) {
      drop(0, true);
      s.cd = 6;
      s.fx = 'mine';
      s.selected = 0;
    }
    for (let i = 1; i <= 4; i++) {
      const cost = prices(s)[i];
      if (!(pressed & (1 << i)) || !cost || cost > s.cash) continue;
      if (i === 4) {
        if (s.level.some((n) => n < 2)) continue;
        s.won = true;
      } else s.level[i - 1]++;
      s.selected = i;
      s.cash -= cost;
      s.fx = 'build';
    }
    if (++s.production >= 40 - 5 * s.level[2]) {
      s.production = 0;
      for (let lane = 0; lane <= s.level[0]; lane++) drop(lane);
    }
    for (const o of s.ores) {
      o.pos += 0.008 + 0.003 * s.level[2];
      if (o.pos >= 1) {
        s.cash += o.value * (1 + s.level[1]);
        s.collect = 5;
      }
    }
    s.ores = s.ores.filter((o) => o.pos < 1);
  };
}

function duel(s, rand) {
  Object.assign(s, {
    x: -2.4,
    enemy: 2.4,
    hp: 100,
    foe: 75,
    energy: 100,
    cd: 0,
    punch: 0,
    guard: false,
    stage: 1,
    wind: 0,
    stun: 0,
    attack: 0,
    idle: 18,
    intermission: 0
  });
  return (mask) => {
    if (s.intermission) {
      if (!--s.intermission) {
        s.foe = 110;
        s.hp = Math.min(100, s.hp + 40);
        s.energy = 100;
        s.x = -2.4;
        s.enemy = 2.4;
        s.wind = s.stun = s.cd = s.attack = s.punch = 0;
        s.idle = 12;
        s.stage++;
      }
      return;
    }
    for (const field of ['cd', 'punch', 'stun', 'attack', 'idle']) if (s[field]) s[field]--;
    const distance = () => s.enemy - s.x;
    s.guard = !!(mask & 16) && s.energy >= 2 && !s.cd;
    s.energy = clamp(s.energy + (s.guard ? -0.52 : s.cd ? 0.28 : 1.25), 0, 100);
    s.x = clamp(s.x + (((mask >> 1) & 1) - (mask & 1)) * (s.guard ? 0.055 : 0.12), -6, s.enemy - 2.12);
    if (!s.stun && !s.wind && !s.attack && distance() > 2.35) s.enemy -= s.stage === 1 ? 0.075 : 0.105;
    if (s.wind) {
      if (!--s.wind) {
        s.attack = 9;
        s.idle = 22;
        if (distance() < 3.2) {
          s.hp -= s.guard ? 1 : s.stage === 1 ? 15 : 21;
          s.hurt = s.guard ? 0 : 9;
          s.x = Math.max(-6, s.x - (s.guard ? 0.16 : 0.7));
          s.fx = s.guard ? 'block' : 'hit';
          if (s.guard) {
            s.stun = 24;
            s.energy = Math.min(100, s.energy + 20);
          }
        }
      }
    } else if (!s.stun && !s.idle && distance() < 2.85) {
      s.wind = (s.stage === 1 ? 24 : 15) + Math.floor(rand() * 9);
    }
    const heavy = !!(mask & 8);
    const cost = heavy ? 32 : 14;
    if (s.hp <= 0) {
      s.lost = true;
      return;
    }
    if (!s.cd && !s.guard && mask & 12 && s.energy >= cost) {
      s.heavy = heavy;
      s.punch = heavy ? 12 : 7;
      s.cd = heavy ? 23 : 11;
      s.energy -= cost;
      if (distance() < (heavy ? 3.05 : 2.55)) {
        s.foe = Math.max(0, s.foe - (heavy ? 19 : 8) * (s.stun ? 2 : 1));
        s.enemy = Math.min(6, s.enemy + (heavy ? 0.55 : 0.18));
        s.fx = 'hit';
        s.burst = [s.enemy - 0.6, 2, 0];
        if (!s.foe) {
          if (s.stage === 2) s.won = true;
          else s.intermission = 45;
        }
      }
    }
  };
}

export function round(id, seed, kit = 0, easy = false, model) {
  const game = games.find((g) => g.id === id);
  if (!game) throw Error('Unknown game');
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const s = { frame: 0, won: false, lost: false, hurt: 0, fx: '', burst: null };
  const update = { blaster, factory, duel, rally }[id](s, rand, kit, easy, model);
  let last = 0;
  function tick(mask = 0, ax = 0, ay = 0) {
    if (s.won || s.lost) return;
    s.frame++;
    s.fx = '';
    s.burst = null;
    if (s.hurt) s.hurt--;
    update(mask, mask & ~last, ax, ay);
    last = mask;
    if (!s.won && s.frame >= game.seconds * HZ) s.lost = true;
  }
  return { state: s, tick };
}

export function verify(game, seed, moves, elapsed, kit = 0, model) {
  if (
    !game ||
    !Number.isFinite(elapsed) ||
    elapsed > (game.seconds + (game.id === 'rally' ? 13 : 4)) * 1000 ||
    !Array.isArray(moves) ||
    !moves.length ||
    moves.length > 2200
  )
    return false;
  let previous = 0;
  for (const event of moves) {
    if (!Array.isArray(event) || event.length !== 4 || !event.every(Number.isSafeInteger)) return false;
    const [frame, mask, x, y] = event;
    if (
      frame <= previous ||
      frame > game.seconds * HZ ||
      mask < 0 ||
      mask > (game.id === 'rally' ? 63 : 31) ||
      (game.id === 'rally' && (Math.abs(x) > 100 || y !== 0 || !(mask & 4))) ||
      Math.abs(x) > 16000 ||
      Math.abs(y) > 10000
    )
      return false;
    previous = frame;
  }
  const { state, tick } = round(game.id, seed, kit, false, model);
  let index = 0,
    input = [0, 0, 0, 0];
  const maxFrame = Math.min(game.seconds * HZ, Math.floor((elapsed * HZ) / 1000) + 2);
  while (state.frame < maxFrame && !state.lost && !state.won) {
    if (moves[index]?.[0] === state.frame + 1) input = moves[index++];
    tick(input[1], input[2], input[3]);
  }
  return state.won && index === moves.length;
}
