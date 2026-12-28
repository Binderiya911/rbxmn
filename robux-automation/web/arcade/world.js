import * as T from 'three';

const dark = 0x18233e,
  ink = 0x273959,
  white = 0xf6faff,
  yellow = 0xffba19,
  red = 0xff344c,
  blue = 0x2162ff,
  mint = 0x33f4cc;
const { PI, sin, cos } = Math;
const list = (n) => Array.from({ length: n }, (_, i) => i);

export function world(canvas, id, cover = false) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: cover
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(55, 1, 0.05, 380);
  scene.add(camera);
  const sky = id === 'duel' ? 0xff987d : id === 'blaster' ? 0x645ccc : 0x77d7ff;
  scene.background = new T.Color(sky);
  scene.fog = new T.Fog(sky, 30, 96);
  const sun = new T.DirectionalLight(0xfff0db, 2.35);
  sun.position.set(10, 23, 12);
  scene.add(sun, sun.target, new T.HemisphereLight(0xffffff, 0xaabbee, 1.95));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 0.1, far: 80 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  const cube = new T.BoxGeometry(),
    materials = new Map(),
    shapes = new Set([cube]);
  const fixed = new T.Group();
  scene.add(fixed);
  function group(parent = scene, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  function paint(color, lit = true) {
    const key = String(color) + lit;
    if (!materials.has(key))
      materials.set(
        key,
        lit ? new T.MeshStandardMaterial({ color, roughness: 0.83 }) : new T.MeshBasicMaterial({ color })
      );
    return materials.get(key);
  }
  function box(parent, x, y, z, w, h, d, color, lit = true) {
    const mesh = new T.Mesh(cube, paint(color, lit));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = mesh.receiveShadow = lit;
    parent.add(mesh);
    return mesh;
  }
  // Bake the scenery into two instanced draws, including multicoloured studs.
  function batch() {
    fixed.updateMatrixWorld(true);
    for (const lit of [true, false]) {
      const meshes = [];
      fixed.traverse((o) => {
        if (o.isMesh && !!o.material.isMeshStandardMaterial === lit) meshes.push(o);
      });
      if (!meshes.length) continue;
      const batch = new T.InstancedMesh(cube, paint(white, lit), meshes.length);
      batch.castShadow = batch.receiveShadow = lit;
      meshes.forEach((m, i) => {
        batch.setMatrixAt(i, m.matrixWorld);
        batch.setColorAt(i, m.material.color);
      });
      scene.add(batch);
    }
    scene.remove(fixed);
  }
  const slab = (...a) => box(fixed, ...a);
  function pine(x, y, z, k = 1) {
    slab(x, y + k, z, 0.55 * k, 2 * k, 0.55 * k, 0x904f33);
    for (let i = 0; i < 3; i++)
      slab(
        x,
        y + (2 + i) * k,
        z,
        (3 - i * 0.65) * k,
        1.4 * k,
        (3 - i * 0.65) * k,
        [0x108d69, 0x21b55f, 0x5ad044][i]
      );
  }
  function city(depth, night) {
    for (let i = -10; i <= 10; i++) {
      const h = 5 + ((i * i * 13 + 17) % 21);
      const x = i * 4.2,
        z = -depth - Math.abs(i % 4) * 3;
      slab(x, h / 2 - 11, z, 4, h, 4, night ? 0x362d71 : 0x664276);
      slab(x, h - 11, z, 3, 0.3, 3, ink);
      for (let j = 0; j < h - 1; j += 1.3)
        for (let k = -1; k <= 1; k++) {
          if ((i + k + Math.floor(j)) % 3)
            slab(x + k, j - 10, z + 2.02, 0.65, 0.52, 0.04, night ? 0x78edff : 0xffd787, false);
        }
    }
  }
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4;
    const x = sin(a) * 62,
      z = cos(a) * 62,
      y = 13 + (i % 5) * 3;
    slab(x, y, z, 12, 2.5, 8, white, false);
    slab(x + 2, y + 1, z, 5, 4, 6, white, false);
  }

  function avatar(color, robot = false, hat = false) {
    const root = group(),
      torso = group(root, 0, 1.12);
    box(torso, 0, 0.6, 0, 1.32, 1.23, 0.76, color);
    box(torso, 0, 0.1, 0, 1.36, 0.23, 0.78, dark);
    box(torso, 0, 0.6, 0.4, 0.45, 0.44, 0.065, white).rotation.z = 0.18;
    box(torso, 0, 0.6, 0.45, 0.22, 0.22, 0.035, color).rotation.z = 0.18;
    const head = group(torso, 0, 1.74);
    const skin = robot ? ink : 0xffcf63;
    box(head, 0, 0, 0, 1.12, 1.04, 1.04, skin);
    if (robot) {
      box(head, 0, 0, 0.5, 1.05, 0.5, 0.16, dark);
      box(head, 0, 0, 0.6, 0.84, 0.17, 0.08, 0xff3c60, false);
      box(head, 0, 0.47, 0, 1.27, 0.25, 1.14, color);
      box(head, 0, 0.75, 0, 0.1, 0.4, 0.11, dark);
      box(head, 0, 0.94, 0, 0.23, 0.23, 0.23, red, false);
    } else {
      for (const sign of [-1, 1]) {
        box(head, sign * 0.215, 0.02, 0.526, 0.08, 0.19, 0.04, dark);
        box(head, sign * 0.16, -0.195, 0.526, 0.07, 0.08, 0.04, dark);
        if (!hat) box(head, sign * 0.5, 0.23, 0, 0.18, 0.43, 1.08, dark);
      }
      box(head, 0, -0.25, 0.53, 0.29, 0.06, 0.035, dark);
      box(head, 0, 0.46, 0, 1.22, 0.32, 1.16, hat ? yellow : dark);
      box(head, 0, 0.62, 0, 0.95, 0.21, 1.05, hat ? yellow : dark);
      if (hat) box(head, 0, 0.36, 0.16, 1.42, 0.12, 1.26, 0xff8f13);
      else {
        box(head, 0, 0.27, 0, 1.25, 0.15, 1.18, color);
        box(head, 0.45, 0.79, 0.1, 0.35, 0.39, 0.9, dark).rotation.z = -0.4;
      }
    }
    const arms = [],
      legs = [];
    for (const sign of [-1, 1]) {
      const leg = group(root, sign * 0.33, 1.15);
      box(leg, 0, -0.51, 0, 0.61, 1.06, 0.7, ink);
      box(leg, 0, -1, 0.06, 0.63, 0.29, 0.86, robot ? color : white);
      const arm = group(torso, sign * 0.97, 1.08);
      box(arm, 0, -0.4, 0, 0.58, 0.92, 0.76, color);
      box(arm, 0, -1, 0, 0.55, 0.48, 0.68, skin);
      if (!robot && !hat) {
        box(arm, 0, -1.16, 0, 0.76, 0.61, 0.88, color);
        box(arm, 0, -0.83, 0, 0.69, 0.1, 0.82, white);
      }
      arms.push(arm);
      legs.push(leg);
    }
    return {
      root,
      arms,
      legs,
      torso,
      head,
      walk(t, m = 1) {
        for (let i = 0; i < 2; i++) {
          legs[i].rotation.x = sin(t + i * PI) * m * 0.54;
          arms[i].rotation.x = sin(t - i * PI) * m * -0.45;
        }
        torso.position.y = 1.12 + Math.abs(sin(t)) * 0.08 * m;
      }
    };
  }

  function outpost() {
    city(34, true);
    slab(0, -0.42, -10, 22, 0.8, 42, 0x465276);
    for (let i = -9; i <= 9; i += 3) {
      slab(i, 0, -10, 0.045, 0.04, 40, ink);
      for (let j = 0; j < 13; j++) slab(i, 0.03, 4 - j * 2.8, 0.22, 0.07, 0.22, 0x65759f);
    }
    for (let j = 0; j <= 12; j++) slab(0, 0, 5 - j * 3, 20, 0.04, 0.045, ink);
    for (const sign of [-1, 1]) {
      slab(sign * 7.6, 0.02, -10, 0.22, 0.1, 40, mint, false);
      slab(sign * 10, 1, -10, 1.5, 3, 42, dark);
      for (let i = 0; i < 6; i++) {
        const z = -i * 5;
        slab(sign * 9.5, 3, z, 1.8, 7, 2.4, ink);
        slab(sign * 8.57, 3, z, 0.15, 4, 0.35, 0x45eaff, false);
        slab(sign * 9.5, 6.3, z, 2.3, 0.3, 3, 0x9463ff, false);
        if (i % 2) {
          slab(sign * 8, 1.1, z, 2.2, 2.2, 2.4, 0xfa7527);
          for (const dx of [-0.68, 0.68]) slab(sign * 8 + dx, 1.12, z, 0.18, 2.3, 2.5, dark);
        }
      }
      slab(sign * 6, 4, -24, 1, 8, 1, 0x7265fa);
    }
    slab(0, 8, -24, 13, 1.5, 1, ink);
    slab(0, 7.4, -23.4, 11, 0.2, 0.1, 0xff5aef, false);
    const laser = group();
    for (const sign of [-1, 1]) box(laser, sign * 1.25, 0.08, -7, 0.1, 0.06, 14, red, false);
    const wall = box(laser, 0, 1.15, -7, 2.5, 0.12, 14, 0xff305a, false);
    const gun = group(camera, 0.36, -0.32, -0.77);
    box(gun, 0, 0, 0, 0.27, 0.24, 0.85, 0x165bd7);
    box(gun, 0, 0.12, 0, 0.21, 0.09, 0.78, dark);
    box(gun, 0, 0.14, 0.17, 0.12, 0.1, 0.15, ink);
    box(gun, 0, 0.15, 0.25, 0.08, 0.035, 0.02, mint, false);
    box(gun, 0, 0, -0.46, 0.21, 0.21, 0.22, dark);
    box(gun, 0, 0, -0.58, 0.19, 0.19, 0.07, yellow);
    box(gun, -0.14, 0.045, 0.02, 0.02, 0.06, 0.54, mint, false);
    box(gun, -0.09, -0.18, 0.23, 0.33, 0.24, 0.39, yellow);
    const beam = box(scene, 0, 0, 0, 1, 1, 1, mint, false);
    const bots = list(5).map((i) => avatar([red, 0xff7d23, red, 0xa740fb, red][i], true));
    return (s, t) => {
      laser.visible = !!s.warning;
      if (s.warning) {
        laser.position.x = s.warning.x;
        wall.position.y = s.frame < s.warning.at ? 0.09 : 1.2;
        wall.scale.y = s.frame < s.warning.at ? 0.05 : 1.4;
      }
      camera.position.set(s.x, 2.4, 0);
      camera.rotation.set(0, 0, 0);
      const firing = s.shot && s.frame - s.shot.frame < 3;
      gun.position.z = -0.77 + (firing ? 0.07 : 0);
      gun.rotation.x = s.reload ? -0.75 : -0.08;
      gun.position.y = -0.32 + 0.012 * sin(t * 4);
      gun.rotation.y = 0.16;
      beam.visible = !!firing;
      if (firing) {
        const a = new T.Vector3(s.x + 0.22, 2.1, -1.31),
          b = new T.Vector3(
            s.x + (s.shot.ax * s.shot.d) / 10000,
            2.4 + (s.shot.ay * s.shot.d) / 10000,
            -s.shot.d
          );
        beam.position.lerpVectors(a, b, 0.5);
        beam.scale.set(0.055, 0.055, a.distanceTo(b));
        beam.lookAt(b);
      }
      bots.forEach((bot, i) => {
        const b = s.bots[i];
        bot.root.visible = !!b;
        if (!b) return;
        bot.root.position.set(b.x, 0, -b.d);
        bot.root.scale.setScalar(b.boss ? 1.38 : 1);
        bot.root.rotation.y = Math.atan2(s.x - b.x, b.d);
        bot.torso.rotation.x = b.flash ? -0.4 : 0;
        bot.walk(t * 7 + i);
        bot.arms[0].rotation.x = -1.3;
      });
    };
  }

  function tycoon() {
    slab(0, -1.05, 0, 24, 2, 18, 0x49bd65);
    slab(0, -0.1, 0.4, 17, 0.26, 10.7, 0xcad6ea);
    for (let x = -8; x <= 8; x++) for (let z = -4; z < 6; z++) slab(x, 0.04, z, 0.35, 0.09, 0.35, 0xdbe7f4);
    for (let j = -3; j <= 3; j++) {
      pine(j * 3.3, 0, -7 + 0.4 * sin(j), 0.7 + 0.13 * (j % 3));
      if (j % 2) pine(j > 0 ? 10 : -10, 0, j * 1.9, 0.82);
    }
    const lines = list(4).map((i) => {
      const g = group(scene, 0, 0, 3 - i * 2);
      box(g, 0, 0.38, 0, 13, 0.68, 1.62, dark);
      box(g, 0, 0.76, 0, 12.9, 0.1, 1.38, 0x536181);
      for (const sign of [-1, 1]) box(g, 0, 0.77, sign * 0.78, 13, 0.19, 0.12, yellow);
      box(g, -6, 1.86, 0, 1.6, 3.5, 1.76, [blue, 0x9337fc, 0x07adab, red][i]);
      box(g, -5.19, 1.7, 0, 0.09, 1.46, 1.42, dark);
      box(g, -6, 3.68, 0, 1.86, 0.22, 1.87, white);
      box(g, -6, 3.9, 0, 0.6, 0.3, 0.6, mint, false);
      box(g, 6, 0.96, 0, 1.28, 0.7, 1.75, 0x25c679);
      return g;
    });
    const forge = group();
    for (const z of [-4, 4]) box(forge, 0, 1.65, z, 1.4, 3.1, 0.55, 0xee6029);
    box(forge, 0, 3.22, 0, 1.65, 0.9, 8.6, 0xfe792e);
    const stacks = list(3).map((i) => box(forge, 0, 4, -2 + 2 * i, 0.9, 1.1, 0.82, dark));
    for (let j = 0; j < 3; j++) box(forge, -0.41, 3.25, j - 1, 0.3, 0.1, 0.5, yellow);
    const speed = list(3).map((i) => box(scene, 3 + i, 0.9, 4, 0.64, 0.55, 0.5, blue));
    const gems = list(36).map(() => box(scene, 0, 0, 0, 0.62, 0.62, 0.62, mint));
    const worker = avatar(0xff8521, false, true);
    worker.root.scale.setScalar(0.84);
    const rocket = group(scene, 7, 0, -5);
    const flame = box(rocket, 0, -1, 0, 0.93, 2, 0.93, yellow, false);
    box(rocket, 0, 2, 0, 1.6, 4, 1.6, white);
    box(rocket, 0, 4.35, 0, 1.28, 0.8, 1.28, red);
    box(rocket, 0, 4.97, 0, 0.66, 0.5, 0.66, red);
    box(rocket, 0, 2.9, 0.81, 0.8, 0.7, 0.11, blue);
    for (const sign of [-1, 1]) box(rocket, sign, 1, 0, 0.58, 1.65, 1.8, red);
    return (s, t) => {
      camera.position.set(9, 14, 18);
      camera.lookAt(0, 1, 0);
      lines.forEach((g, i) => (g.visible = i <= s.level[0]));
      forge.visible = s.level[1] > 0;
      stacks.forEach((g, i) => (g.visible = i < s.level[1]));
      speed.forEach((g, i) => (g.visible = i < s.level[2]));
      gems.forEach((g, i) => {
        const o = s.ores[i];
        g.visible = !!o;
        if (!o) return;
        g.position.set(-5 + o.pos * 11, 1.36 + 0.08 * sin(t * 6 + i), 3 - o.lane * 2);
        g.rotation.set(0.6, t * 2 + i, 0.65);
        g.material = paint(o.gem ? yellow : o.pos > 0.45 && forge.visible ? 0xff5c8d : 0x06fff1);
      });
      worker.root.position.set(3.9 * sin(t * 0.74), 0.1, 5.1);
      worker.root.rotation.y = cos(t * 0.74);
      worker.walk(t * 6);
      if (s.cd > 2) worker.arms[0].rotation.x = -2;
      flame.visible = s.won;
      rocket.position.y = s.won ? (s.flight || 0) ** 2 * 20 : s.cash >= 1200 ? 0.5 + 0.2 * sin(t * 4) : 0;
      rocket.scale.setScalar(s.level.some((n) => n < 2) ? 0.62 : 1);
    };
  }

  function ring() {
    city(19, false);
    slab(0, -1.65, 0, 18, 3, 11, dark);
    slab(0, -0.1, 0, 16, 0.2, 9, 0x6675be);
    for (let i = -7; i <= 7; i++) slab(i, 0.008, 0, 0.045, 0.01, 9, 0x485587);
    for (let i = -4; i <= 4; i++) slab(0, 0.008, i, 16, 0.01, 0.045, 0x485587);
    for (const sign of [-1, 1]) {
      slab(sign * 7.5, 0.02, 0, 0.5, 0.06, 9, sign > 0 ? red : blue);
      slab(sign * 7.5, 1.55, -4, 0.72, 3.3, 0.72, dark);
      slab(sign * 7.5, 3.3, -4, 0.88, 0.25, 0.88, yellow, false);
      for (let i = 0; i < 3; i++) slab(0, 0.7 + i * 0.79, -4, 15, 0.12, 0.13, [red, white, blue][i]);
      for (let i = 0; i < 4; i++) {
        slab(sign * (4 + i * 0.8), 4, -9, 0.14, 4, 0.18, 0xff64ff, false).rotation.z = sign * -0.35;
      }
    }
    const a = avatar(blue),
      b = avatar(red),
      champ = avatar(0x922bdd);
    const warning = group();
    box(warning, 0, 0.32, 0, 0.22, 0.65, 0.22, red, false);
    box(warning, 0, -0.23, 0, 0.22, 0.22, 0.22, red, false);
    return (s, t) => {
      const mid = (s.x + s.enemy) / 2;
      camera.position.set(mid * 0.5 + 1, 3.25, Math.max(8.1, 5 + (s.enemy - s.x) * 0.8));
      camera.lookAt(mid * 0.68, 1.68, 0);
      const rival = s.stage === 1 ? b : champ;
      b.root.visible = s.stage === 1;
      champ.root.visible = s.stage === 2;
      warning.visible = !!s.wind;
      warning.position.set(s.enemy, 4.26 + 0.15 * sin(t * 10), 0);
      for (const [g, x, dir, hit, punch, defend] of [
        [a, s.x, 1, s.hurt, s.punch, s.guard],
        [rival, s.enemy, -1, s.stun || s.intermission, s.attack, s.wind]
      ]) {
        g.root.position.set(x, 0, 0);
        g.root.rotation.y = dir * 1.25;
        g.root.rotation.z = dir * (s.intermission && g === rival ? -1.45 : hit ? 0.25 : punch ? -0.23 : 0);
        g.walk(t * 6, 0.19);
        g.arms[0].rotation.x = defend ? -2.3 : punch ? -1.55 : -0.9;
        g.arms[1].rotation.x = defend ? -2.3 : punch && s.heavy ? -1.55 : -1.02;
        g.arms[0].scale.y = punch ? 1.38 : 1;
        g.legs[0].rotation.x = 0.36;
        g.legs[1].rotation.x = -0.36;
      }
    };
  }

  const update = { blaster: outpost, factory: tycoon, duel: ring }[id]();
  batch();
  const sparks = list(12).map((_, i) => box(scene, 0, 0, 0, 0.15, 0.15, 0.15, i % 2 ? yellow : white, false));
  let burst, burstTime;
  let ratio = 0;
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    ratio = w / h;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.setSize(w, h, false);
    camera.aspect = ratio;
    camera.fov = (2 * Math.atan(Math.tan((PI * 53) / 360) * Math.max(1, 1.5 / ratio)) * 180) / PI;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(() => {
    resize();
    renderer.render(scene, camera);
  });
  observer.observe(canvas);
  resize();
  return {
    aim(e) {
      const rect = canvas.getBoundingClientRect();
      const k = 10000 * Math.tan((camera.fov * PI) / 360);
      return [
        Math.round((((e.clientX - rect.x) / rect.width) * 2 - 1) * ratio * k),
        Math.round((1 - ((e.clientY - rect.y) / rect.height) * 2) * k)
      ];
    },
    draw(s) {
      const t = s.frame / 30;
      update(s, t);
      if (s.burst) {
        burst = s.burst;
        burstTime = t;
      }
      const dt = t - burstTime;
      sparks.forEach((g, i) => {
        g.visible = dt < 0.42;
        if (!g.visible) return;
        g.position.set(
          burst[0] + cos(i * 5) * dt * 5,
          burst[1] + sin(i * 5) * dt * 6 - 6 * dt * dt,
          burst[2] + dt * (i % 4)
        );
        g.rotation.z = i + dt * 12;
      });
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      scene.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
      });
      materials.forEach((m) => m.dispose());
      shapes.forEach((g) => g.dispose());
      sun.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
