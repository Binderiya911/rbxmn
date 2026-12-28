import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FLEET, STARTER, vehicle } from '../../src/services/coast-fleet.mjs';
import { road } from '../../src/services/coast.mjs';

import { optics, coastalWater } from './coast-light';
const V = T.Vector3;
function point(d, x, y = 0) {
  const a = road(d);
  return new V(a.x + a.nx * x, a.h + y, a.z + a.nz * x);
}
function skyDome() {
  return new T.Mesh(
    new T.SphereGeometry(460, 32, 18),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
      void main(){ ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 ray;
      float hash(vec2 p){return fract(sin(dot(p,vec2(22.1,184.27)))*1234.5);}
      float cloud(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
      }
      void main(){
        vec3 n=normalize(ray);
        vec3 color=mix(vec3(1.65,.94,.52),vec3(.024,.24,.49),smoothstep(.0,.44,n.y));
        vec2 p=n.xz*2./max(.06,n.y);
        float m=cloud(p)*.6+cloud(p*2.9)*.25+cloud(p*6.)*.15;
        color=mix(color,vec3(1.,.95,.86),smoothstep(.5,.83,m)*smoothstep(.04,.27,n.y)*.87);
        float sun=max(dot(n,normalize(vec3(-.56,.23,-1.))),0.);
        gl_FragColor=vec4(color+vec3(1.,.77,.4)*(.91*pow(sun,23.)+2.*pow(sun,470.)+12.*pow(sun,4900.)),1.);
      }`
    })
  );
}
function shadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 10, 32, 32, 32);
  grad.addColorStop(0, '#02030af5');
  grad.addColorStop(0.62, '#03050aad');
  grad.addColorStop(1, '#03050a00');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const mesh = new T.Mesh(
    new T.PlaneGeometry(3.9, 6.9),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.068;
  return mesh;
}
// Keep a small pool of terrain particles in world space as the car accelerates away.
function spray(scene) {
  const count = 42,
    particles = [],
    pose = new T.Object3D();
  const chips = new T.InstancedMesh(new T.IcosahedronGeometry(1), new T.MeshBasicMaterial(), count);
  const sand = new T.Color(0xf6b76a),
    rubber = new T.Color(0xaab3bd),
    spark = new T.Color(0xffed89);
  chips.frustumCulled = false;
  chips.count = 0;
  scene.add(chips);
  let lastTime = 0,
    carry = 0;
  return (car, t, paused) => {
    const dt = Math.min(0.07, t - lastTime);
    lastTime = t;
    if (paused) {
      particles.length = 0;
      chips.count = 0;
      return;
    }
    const gravel = Math.abs(car.x) > 6.8;
    if (car.v > 7 && (gravel || car.drift || car.hit)) {
      carry += dt * 80;
      while (carry >= 1) {
        carry--;
        if (particles.length >= count) break;
        const side = car.hit ? Math.sign(car.x) : Math.random() < 0.5 ? -1 : 1;
        const p = point(car.d - 1.67, car.x + side, 0.18);
        const r = road(car.d),
          kick = side * (0.9 + Math.random() * 2);
        const v = new V(r.nx * kick, 1 + Math.random() * 3, r.nz * kick);
        particles.push({
          p,
          v,
          age: 0,
          radius: 0.032 + 0.085 * Math.random(),
          color: car.hit ? spark : gravel ? sand : rubber
        });
      }
    }
    chips.count = 0;
    for (let i = particles.length - 1; i >= 0; i--) {
      const a = particles[i];
      a.age += dt;
      if (a.age > 0.43) {
        particles.splice(i, 1);
        continue;
      }
      a.v.y -= 10 * dt;
      pose.position.copy(a.p.addScaledVector(a.v, dt));
      pose.scale.setScalar(a.radius * (1 - a.age / 0.43));
      pose.rotation.set(i, a.age * 7, 0);
      pose.updateMatrix();
      chips.setColorAt(chips.count, a.color);
      chips.setMatrixAt(chips.count++, pose.matrix);
    }
    if (chips.count) chips.instanceMatrix.needsUpdate = chips.instanceColor.needsUpdate = true;
  };
}
function createCar(source, scene, model) {
  const root = new T.Group(),
    body = new T.Group(),
    wheels = [];
  root.visible = false;
  const baseShadow = shadow();
  baseShadow.scale.y = model.length / 4.52;
  baseShadow.scale.x = model.width / 2.22;
  scene.add(root);
  root.add(body, baseShadow);
  for (const obj of source) {
    const node = obj.clone();
    node.name = node.name.split('__').pop();
    node.castShadow = node.receiveShadow = true;
    if (node.name.startsWith('Wheel')) {
      root.add(node);
      wheels.push(node);
    } else body.add(node);
  }
  const paint = body.getObjectByName('Paint'),
    lamps = body.getObjectByName('Tail');
  paint.material = paint.material.clone();
  const dye = { value: new T.Color() };
  if (model.id === STARTER)
    paint.material.onBeforeCompile = (shader) => {
      shader.uniforms.rallyDye = dye;
      shader.uniforms.racerNumber = { value: 0 };
      shader.fragmentShader =
        'uniform vec3 rallyDye;uniform float racerNumber;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
      vec2 artwork=vec2(vMapUv.x,1.-vMapUv.y);
      vec2 plate=artwork.y<.625
        ?vec2((artwork.x-.5)*4.8,mod(artwork.y,.3125)*5.28-.676)
        :vec2((artwork.y-.8125)*5.6,(artwork.x-.5)*4.8+.16)*.65;
      if(racerNumber>0.&&abs(plate.x)<.32&&abs(plate.y)<.22){
         artwork=vec2(.5+(plate.x-1.33)/4.8,.8125+(plate.y+(racerNumber-2.)*.48)/5.6);
      }
      vec3 livery=texture2D(map,vec2(artwork.x,1.-artwork.y)).rgb;
      float mask=max(livery.r-max(livery.g,livery.b)*1.36,0.);
      diffuseColor.rgb*=livery+mask*(rallyDye-vec3(1.,0.,0.));`
        );
    };
  const lens = body.getObjectByName('Lens');
  lens.material = lens.material.clone();
  lens.material.emissive.setRGB(2.8, 2.05, 1.22);
  lamps.material = lamps.material.clone();
  lamps.material.emissive.setHex(0xff1200);
  const flames = [-1, 1].map((sign) => {
    const mesh = new T.Mesh(
      new T.ConeGeometry(0.156, 1.8, 9),
      new T.MeshBasicMaterial({ color: new T.Color(0.45, 3.1, 5.9) })
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(
      sign * 0.617,
      model.id === STARTER ? 0.385 : wheels[0].position.y * 0.92 - 0.085,
      model.length * 0.5 + 0.99
    );
    body.add(mesh);
    return mesh;
  });
  const front = wheels.find((w) => w.name === 'WheelFL'),
    rear = wheels.find((w) => w.name === 'WheelRL');
  let kit = -1;
  function update(car, color, t, parked) {
    root.visible = true;
    const { x, d, v, vx, boost, drift, steer, brake } = car;
    const center = point(d, x),
      nose = point(d - front.position.z, x),
      tail = point(d - rear.position.z, x);
    root.position.copy(center);
    root.position.y = (tail.y + nose.y) / 2 + 0.02;
    root.rotation.order = 'YXZ';
    root.rotation.y =
      Math.atan2(tail.x - nose.x, tail.z - nose.z) -
      Math.atan2(vx, Math.max(12, v)) -
      (drift ? 0.21 : 0.038) * steer;
    root.rotation.x = Math.atan2(nose.y - tail.y, rear.position.z - front.position.z);
    if (parked) {
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
    }
    body.rotation.z = steer * Math.min(v / 35, 1) * 0.056;
    body.rotation.x = brake ? -0.036 : boost ? 0.024 : 0;
    body.position.y =
      Math.min(1, v / 25) * (0.012 * Math.sin(t * 19) + 0.008 * Math.cos(t * 11)) +
      (car.hit ? 0.02 * Math.sin(t * 43) : 0);
    if (kit !== car.kit) {
      kit = car.kit;
      body.getObjectByName('Lights').visible = !!(kit & 1);
      body.getObjectByName('Wing').visible = !!(kit & 2);
      body.getObjectByName('Turbo').visible = !!(kit & 4);
      wheels.forEach((w) => (w.scale.x = kit & 8 ? 1.1 : 1));
    }
    if (model.id === STARTER) dye.value.set(color);
    else paint.material.color.set(color);
    lamps.material.emissiveIntensity = brake ? 5.5 : 1.28;
    for (const w of wheels) {
      w.rotation.order = 'YXZ';
      w.rotation.y = w.name.startsWith('WheelF') ? -steer * 0.29 : 0;
      w.rotation.x = -d / w.position.y;
    }
    flames.forEach((f) => {
      f.visible = !!boost;
      f.scale.y = 1 + 0.17 * Math.sin(40 * t);
    });
  }
  return { root, update };
}

export async function buildCoast(canvas) {
  const { scene: asset } = await new GLTFLoader().loadAsync('/coast/breakwater.gltf');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(56, 1, 0.12, 530),
    sky = skyDome();
  const small = matchMedia('(pointer:coarse)').matches;
  const fx = optics(renderer, small);
  const light = new T.DirectionalLight(0xffdbb1, 3.3);
  const fill = new T.HemisphereLight(0xd3eaff, 0xffad76, 1.32);
  const rim = new T.PointLight(0x64bcff, 55, 12);
  rim.position.set(-3, 3, 2.5);
  const keyLight = new T.PointLight(0xffb871, 34, 10);
  keyLight.position.set(3, 3, -3);
  scene.add(sky, light, fill, rim, keyLight);
  const parts = [],
    outside = [sky],
    pit = [rim, keyLight];
  let seaClock;
  for (const obj of [...asset.children]) {
    if (obj.name.startsWith('Fleet_')) continue;
    if (obj.name.startsWith('Coast') || obj.name === 'Water' || obj.name.startsWith('Pit')) {
      const garage = obj.name.startsWith('Pit');
      (garage ? pit : outside).push(obj);
      scene.add(obj);
      obj.receiveShadow = true;
      obj.castShadow = ['Coast_land', 'Coast_trim'].includes(obj.name);
      if (obj.name === 'PitGlow') {
        const original = obj.material;
        obj.material = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(3.4, 3.4, 3.4) });
        if (
          !asset.children.some((x) => x.material === original) &&
          !parts.some((x) => x.material === original)
        )
          original.dispose();
      }
      if (obj.name === 'Water') {
        obj.material.dispose();
        seaClock = coastalWater(obj);
      }
    } else parts.push(obj);
    if (obj.material.map) obj.material.map.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  }
  const cars = new Map(
    FLEET.map((model) => {
      const meshes = model.id === STARTER ? parts : asset.getObjectByName('Fleet_' + model.id).children;
      return [model.id, createCar(meshes, scene, model)];
    })
  );
  const sprayGravel = spray(scene);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  light.castShadow = true;
  const mapSize = small ? 768 : 1536;
  light.shadow.mapSize.set(mapSize, mapSize);
  light.shadow.normalBias = 0.032;
  light.shadow.bias = -0.0008;
  scene.add(light.target);
  const reflections = new T.WebGLCubeRenderTarget(small ? 64 : 128, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType
  });
  const capture = new T.CubeCamera(0.1, 530, reflections);
  let previousScene;
  function changeStage(garage) {
    previousScene = garage;
    pit.forEach((o) => (o.visible = garage));
    outside.forEach((o) => (o.visible = !garage));
    scene.fog = garage ? new T.FogExp2(0x27304c, 0.037) : new T.FogExp2(0xffcab0, 0.0052);
    const span = garage ? 7 : 36;
    Object.assign(light.shadow.camera, {
      left: -span,
      right: span,
      bottom: -span,
      top: span,
      near: 0.1,
      far: 152
    });
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.bias = garage ? -0.0004 : -0.0019;
    light.intensity = garage ? 2.6 : 3.7;
    fill.intensity = garage ? 0.96 : 1.58;
    scene.environment = null;
    cars.forEach(({ root }) => (root.visible = false));
    capture.position.copy(garage ? new V(0, 1.35, 0) : point(65, 0, 2));
    sky.position.copy(capture.position);
    capture.update(renderer, scene);
    scene.environment = reflections.texture;
    scene.environmentIntensity = garage ? 0.94 : 0.49;
  }
  let lastView = '';
  const resize = () => {
    lastView = '';
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.35 : 1.65, Math.sqrt(1728000 / (w * h))));
    renderer.setSize(w, h, false);
    fx.resize();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const obs = new ResizeObserver(resize);
  obs.observe(canvas);
  resize();
  const tint = ['#ff641e', '#2380ff', '#f43150', '#89e531'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let zoom = 0;
  return {
    draw(s, paint, garage, turn, t, previous, fraction, panel, view = {}) {
      // Render between authoritative ticks. Never modify the simulation for smoothing.
      const snapshot =
        fraction === 1
          ? s.cars
          : s.cars.map((car, i) => {
              const old = previous[i],
                smooth = { ...car };
              for (const key of ['x', 'd', 'v', 'vx', 'steer'])
                smooth[key] = old[key] + (car[key] - old[key]) * fraction;
              return smooth;
            });
      const finale = ['finish', 'result', 'credits'].includes(view.phase);
      const roll = finale ? Math.min(1, view.elapsed / 3.4) : 0;
      const { x, v, boost, hit, kit, model } = snapshot[0];
      const spec = vehicle(model);
      const d = snapshot[0].d + (reduced.matches ? 0 : Math.min(22, v * 0.6) * (1 - (1 - roll) ** 3));
      const key = garage ? [paint, turn, kit, panel, model].join('/') : finale && roll >= 1 ? view.phase : '';
      if (key && lastView === key) return;
      lastView = key;
      if (light.castShadow) {
        const focus = garage ? new V() : point(d + 15, x);
        light.target.position.copy(focus);
        light.position.copy(focus).add(garage ? new V(4, 8, -2) : new V(-32, 34, -49));
      }
      if (previousScene !== garage) changeStage(garage);
      seaClock.value = t;
      cars.forEach(({ root }) => (root.visible = false));
      snapshot.forEach((car, i) => {
        if (i && (garage || finale || car.arrival !== null)) return;
        const pose = finale
          ? { ...car, d, v: car.v * (1 - roll), vx: 0, steer: 0, boost: 0, hit: 0, brake: true }
          : car;
        cars.get(car.model).update(pose, i ? tint[i] : paint, t, garage);
      });
      sprayGravel(snapshot[0], t, garage || finale || reduced.matches || !v);
      if (garage) {
        const w = canvas.clientWidth,
          h = canvas.clientHeight;
        const portrait = w / h < 1.05;
        const tuning = panel === 'tuning' || panel === 'paint' || panel === 'fleet';
        const radius = 6.25;
        const height = (tuning ? 2.72 : 1.91) + (spec.height - 1.67) * 0.63;
        camera.position.set(radius * Math.cos(turn), height, -radius * Math.sin(turn));
        camera.lookAt(0, spec.height * 0.49, 0);
        const width =
          (portrait ? 6.7 : tuning ? 9.1 : 9.85) * Math.max(0.96, spec.length / 4.6, spec.height / 2.31);
        camera.fov =
          (2 *
            Math.atan(
              Math.max(
                panel === 'fleet' && h < 520 ? 2.35 : 1.65,
                spec.height * (panel === 'fleet' && h < 520 ? 1.25 : 0.87),
                width / 2 / camera.aspect
              ) / radius
            ) *
            180) /
          Math.PI;
        camera.setViewOffset(
          w,
          h,
          portrait ? 0 : -w * (panel === 'fleet' ? 0.144 : tuning ? 0.07 : 0.135),
          h *
            (portrait
              ? panel === 'fleet'
                ? 0.199
                : 0.157
              : panel === 'fleet' && h < 520
                ? 0.132
                : tuning
                  ? 0.082
                  : -0.008),
          w,
          h
        );
      } else if (view.phase === 'intro' || finale) {
        if (camera.view?.enabled) camera.clearViewOffset();
        const portrait = camera.aspect < 0.92;
        const p = reduced.matches ? 1 : finale ? roll : Math.min(1, view.elapsed / 4);
        const angle = 1.59 - p * 1.05;
        const radius = (portrait ? 10.3 : 6.7) + spec.length - 4.3;
        const lateral = Math.min(8, Math.max(-8, x + Math.cos(angle) * radius * (x > 2 ? -1 : 1)));
        camera.position.copy(
          point(
            d + Math.sin(angle) * radius,
            lateral,
            spec.height * 0.74 + (finale ? 1.3 * p : 2.6 * (1 - p))
          )
        );
        camera.lookAt(point(d, x, spec.height * 0.48));
        camera.fov = portrait ? 65 : 47;
        if (!finale) {
          // Sweep past the outside of the grid rather than through the front row.
          const orbit = 1.53 - p * 1.57;
          const size = portrait ? 9.35 : 7.83;
          camera.position.copy(point(3 + Math.sin(orbit) * size, -Math.cos(orbit) * size, 6.2 - 4.4 * p));
          camera.lookAt(point(3 * (1 - p), -p * 2, 1.02));
          camera.fov = portrait ? 72 : 54;
        }
        if (finale && view.phase !== 'finish' && !portrait) {
          const w = canvas.clientWidth,
            h = canvas.clientHeight;
          camera.setViewOffset(w, h, -w * 0.222, 0, w, h);
        }
      } else {
        if (camera.view?.enabled) camera.clearViewOffset();
        zoom += ((boost && !reduced.matches ? 1 : 0) - zoom) * 0.12;
        const portrait = camera.aspect < 0.8;
        const extra = spec.height - 1.6;
        const high = portrait ? 1.25 : 1;
        const back = point(
          d - (view.far ? 11.2 : 8.45) * high - v * 0.021 - extra,
          x * (portrait ? 0.99 : 0.92),
          (view.far ? 5.3 : 3.63) + extra * 1.5 + v * 0.009
        );
        const ahead = portrait ? point(d + 5, x * 0.97, 2.03) : point(d + 11, x * 0.79, 1.15);
        camera.position.copy(back);
        if (hit && !reduced.matches) camera.position.x += Math.sin(t * 71) * hit * 0.011;
        camera.lookAt(ahead);
        camera.fov = 54 + Math.min(12, v * 0.22) + zoom * 6 + Math.max(0, 1.2 - camera.aspect) * 11;
      }
      sky.position.copy(camera.position);
      camera.updateProjectionMatrix();
      fx.render(scene, camera);
    },
    dispose() {
      obs.disconnect();
      const resources = new Set();
      for (const group of [asset, scene])
        group.traverse((o) => {
          if (o.isMesh) {
            if (o.isInstancedMesh) resources.add(o);
            resources.add(o.geometry);
            resources.add(o.material);
            for (const map of Object.values(o.material)) if (map?.isTexture) resources.add(map);
          }
        });
      resources.forEach((x) => x.dispose());
      reflections.dispose();
      fx.dispose();
      light.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
