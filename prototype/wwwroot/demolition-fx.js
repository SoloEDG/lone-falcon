import * as T from './three.js';
import { clearance } from './chase.js';
import { instances, flush, noiseSource } from './freight-props.js';

const { smoothstep: ease, clamp } = T.MathUtils;
const pi = Math.PI,
  tau = pi * 2;

// Bake an irregular density field and a small directional lighting term once.
// Sampling this volume slice per billow avoids a ray-march on phone GPUs.
function billowMap() {
  const n = 192,
    data = new Uint8Array(n * n * 4),
    r = noiseSource();
  const table = Float32Array.from({ length: 128 * 128 }, r);
  const at = (x, y) => table[(x & 127) + ((y & 127) << 7)];
  function band(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y);
    const a = ease(x - i, 0, 1),
      b = ease(y - j, 0, 1);
    return (
      (at(i, j) * (1 - a) + a * at(i + 1, j)) * (1 - b) +
      (at(i, j + 1) * (1 - a) + a * at(i + 1, j + 1)) * b
    );
  }
  const density = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (2 * i) / n - 1,
        y = (2 * j) / n - 1,
        rad = x * x + y * y;
      let f = 3.2 * vary(x, y),
        sum = 0;
      for (let k = 1; k <= 5; k++) {
        sum += Math.abs(0.5 - band(x * f + 9 * k, y * f + 31 * k)) * (1.11 / (k * k));
        f *= 2.04;
      }
      const p = j * n + i;
      density[p] = clamp((0.87 - rad) * 1.02 + sum - 0.35, 0, 1) * (1 - ease(rad, 0.6, 0.985));
      data[p * 4] = 255 * density[p];
      data[p * 4 + 2] = clamp(255 * sum * 1.57, 0, 255);
      data[p * 4 + 3] = 255;
    }
  function vary(x, y) {
    return 1 + 0.14 * Math.sin(3 * x + 4 * y);
  }
  for (let i = 0; i < density.length; i++) {
    const light = 0.53 + 1.6 * ((density[i - 3 * n - 2] ?? 0) - (density[i + 3 * n + 2] ?? 0));
    data[i * 4 + 1] = 255 * clamp(light, 0, 1);
  }
  const tex = new T.DataTexture(data, n, n);
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Four packed values per instance row. Only the centres are transformed.
// angle lives in UV space so wide dust sheets stay close to the ground.
export function clouds(scene) {
  const material = new T.ShaderMaterial({
    uniforms: { field: { value: billowMap() } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 sampleUV;
      varying vec3 params;
      varying float height;
      void main(){
        vec4 mv=viewMatrix*vec4(instanceMatrix[3].xyz,1.);
        vec4 shape=instanceMatrix[0];
        sampleUV=mat2(shape.z,shape.w,-shape.w,shape.z)*(uv-.5)+.5;
        params=instanceMatrix[1].xyz;
        params.x*=smoothstep(.14,.85,-mv.z);
        vec2 offset=position.xy*shape.xy;
        height=instanceMatrix[3].y+dot(viewMatrix[1].xy,offset);
        mv.xy+=offset;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform sampler2D field;
      varying vec2 sampleUV;
      varying vec3 params;
      varying float height;
      void main(){
        vec3 fieldSample=texture2D(field,sampleUV).rgb;
        float smoke=fieldSample.r;
        float floorFade=smoothstep(-.025,.26+fieldSample.b*.33,height);
        float alpha=params.x*smoothstep(.015,.54,smoke)*floorFade;
        if(alpha<.008)discard;
        float shade=(fieldSample.g*.4+.54+fieldSample.b*.17)*mix(.59,1.,smoothstep(.0,1.16,height));
        vec3 colour;
        if(params.y>1.5){
          // From carbon-black edges through incandescent vapour to a hot core.
          float heat=smoke*.78+params.z-.36+fieldSample.b*.31;
          colour=mix(vec3(.053,.026,.015),vec3(.96,.067,.002),smoothstep(.03,.41,heat));
          colour=mix(colour,vec3(1.,.46,.016),smoothstep(.41,.7,heat));
          colour=mix(colour,vec3(1.,.972,.73),smoothstep(.68,1.05,heat));
          alpha=min(1.,alpha*1.42);
        }else{
          vec3 tint=params.y>0.5?vec3(.48,.55,.61):params.y<-.5?vec3(.39,.258,.135):vec3(.095,.084,.078);
          colour=tint*shade*params.z;
        }
        gl_FragColor=vec4(colour,alpha);
        #include <colorspace_fragment>
      }`,
  });
  const limit = 112;
  const mesh = instances(scene, new T.PlaneGeometry(), material, limit, 'Billows');
  mesh.renderOrder = 3;
  const matrix = mesh.instanceMatrix.array;
  const storage = Array.from({ length: limit }, () => ({}));
  const pending = [];
  function add(x, y, z, w, h, angle, alpha, kind, heat, priority = 1) {
    if (pending.length === limit || alpha <= 0.008) return;
    const m = storage[pending.length];
    m.x = x;
    m.y = y;
    m.z = z;
    m.w = w;
    m.h = h;
    m.angle = angle;
    m.alpha = alpha;
    m.kind = kind;
    m.heat = heat;
    m.priority = priority;
    pending.push(m);
  }
  // Budget actual viewport area, not a fixed particle count. Entering a
  // cloud or zooming in must not stack dozens of fullscreen alpha passes.
  const view = new T.Vector3();
  const byDepth = (a, b) => b.d - a.d;
  const byImportance = (a, b) => a.priority - b.priority;
  function draw(camera, fast) {
    if (!pending.length && !mesh.visible) return;
    const projection = camera.projectionMatrix.elements;
    let area = 0,
      count = 0;
    for (const p of pending) {
      view.set(p.x, p.y, p.z).applyMatrix4(camera.matrixWorldInverse);
      const d = -view.z;
      if (d <= 0.14) continue;
      const fx = (0.5 * projection[0]) / d,
        fy = (0.5 * projection[5]) / d;
      const x = 0.5 + view.x * fx,
        y = 0.5 + view.y * fy;
      const w = fx * p.w * 0.5,
        h = fy * p.h * 0.5;
      const width = Math.min(1, x + w) - Math.max(0, x - w);
      const height = Math.min(1, y + h) - Math.max(0, y - h);
      if (width <= 0 || height <= 0) continue;
      p.d = d;
      p.cost = width * height;
      area += p.cost;
      pending[count++] = p;
    }
    pending.length = count;
    const budget = fast ? 1.96 : 3.15;
    if (area > budget) {
      pending.sort(byImportance);
      let keep = 0,
        left = budget;
      for (const p of pending) {
        if (p.cost > left && keep) continue;
        left -= p.cost;
        pending[keep++] = p;
      }
      pending.length = keep;
    }
    pending.sort(byDepth);
    let i = 0;
    for (const p of pending) {
      matrix[i] = p.w;
      matrix[i + 1] = p.h;
      matrix[i + 2] = Math.cos(p.angle);
      matrix[i + 3] = Math.sin(p.angle);
      matrix[i + 4] = p.alpha;
      matrix[i + 5] = p.kind;
      matrix[i + 6] = p.heat;
      matrix[i + 12] = p.x;
      matrix[i + 13] = p.y;
      matrix[i + 14] = p.z;
      i += 16;
    }
    mesh.count = pending.length;
    pending.length = 0;
    flush(mesh);
  }
  return { add, draw };
}

// Clamp the initial fan at walls. The shader depth test handles foreground
// occluders. Individual chips and embers also sweep each step against cover.
export function fan(blocks, x, z, count, radius) {
  return Array.from({ length: count }, (_, i) => {
    const a = i * 2.399963;
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const available = clearance(blocks, x, 0.74, z, dx * radius, 0, dz * radius, 0);
    return { dx, dz, reach: radius * available };
  });
}

export function concealment(puffs, dirs, x, z, r, t, fast, still, end) {
  if (t < 0.52 || t >= end || !dirs) return;
  const fade = (1 - ease(t, end - 1.62, end)) * ease(t, 0.52, 0.91);
  const pulse = still ? 0 : t;
  const size = 0.12 + r;
  const n = fast ? 9 : 15;
  for (let i = 0; i < n; i++) {
    const { dx, dz, reach } = dirs[i];
    const ring = i < 7 ? 0.61 : 0.37;
    const side = Math.min(size * ring, reach * 0.65);
    const high = 0.13 + size * (i < 7 ? 0.226 : 0.38) + 0.12 * Math.sin(i * 7 + pulse);
    const w = size * (fast ? 1.52 : 1.26) * (1 + 0.077 * Math.sin(7 * i + pulse * 1.23));
    puffs.add(
      x + dx * side,
      high,
      z + dz * side,
      w,
      w * 0.82,
      i * 2 + pulse * 0.123 * (i % 2 ? 1 : -1),
      fade * (fast ? 0.97 : 0.91),
      1,
      0.54 + high * 0.25 + 0.12 * Math.cos(i * 74),
      0.7 + i * 0.13,
    );
  }
  // The low, dense band covers feet at the boundary of the tactical screen.
  puffs.add(x, 0.21 * size, z, 2.3 * size, 1.21 * size, 0.78 + pulse * 0.04, fade, 1, 0.7, 0);
}

export function fireball(puffs, event, fast, still) {
  const { x, z, dirs, oil, age: t, breaks } = event;
  const rise = still ? 0.58 : 1;
  if (!oil) {
    const fade = 1 - ease(t, 0.075, breaks ? 1.1 : 0.49);
    for (let i = 0; i < (breaks ? 6 : 2); i++) {
      const { dx, dz, reach } = dirs[i];
      const k = Math.min(reach, 0.14 + t * (breaks ? 1.9 : 0.35));
      const radius = (breaks ? 0.69 : 0.24) + t * (breaks ? 1.91 : 0.88);
      puffs.add(
        x + dx * k,
        event.y + t * 0.63 + 0.13 * Math.sin(i),
        z + dz * k,
        radius,
        radius,
        i + t,
        fade * 0.58,
        -1,
        0.83 + 0.1 * i,
        1.3 + i * 0.22,
      );
    }
    return;
  }
  // Dust is pushed radially along the ground before the sooty plume rises.
  if (t < 1.33)
    for (let i = 0; i < (fast ? 5 : 9); i++) {
      const { dx, dz, reach } = dirs[i];
      const d = Math.min(reach * 0.77, 0.46 + 3.47 * (1 - Math.exp(-t * 3.7)));
      puffs.add(
        x + dx * d,
        0.21 + t * 0.32,
        z + dz * d,
        1.21 + t * 3.25,
        0.59 + t * 1.03,
        i - t * 0.42,
        (1 - ease(t, 0.22, 1.33)) * 0.63,
        -1,
        1.23,
        1.8 + i * 0.14,
      );
    }
  if (t > 0.08)
    for (let i = 0; i < (fast ? 6 : 10); i++) {
      const { dx, dz, reach } = dirs[i];
      const k = Math.min(reach * 0.86, (0.74 + 0.62 * Math.sin(4.6 * i)) * (1 - Math.exp(-3 * t)));
      const width = 1.56 + 1.79 * ease(t, 0, 1.34) + t * 0.61;
      const y = 0.85 + t * rise * (0.88 + 0.92 * (i % 3)) + 0.396 * Math.cos(i * 17);
      puffs.add(
        x + dx * k,
        y,
        z + dz * k,
        width,
        width,
        i * 2 + t * 0.39,
        ease(t, 0.08, 0.5) * (1 - ease(t, 0.64 + i * 0.064, 3.54)) * 0.88,
        0,
        0.29 + t * 0.28 + 0.13 * (i % 4),
        0.55 + i * 0.19,
      );
    }
  if (t < 0.93)
    for (let i = 0; i < (fast ? 7 : 13); i++) {
      const { dx, dz, reach } = dirs[i];
      const life = t / (0.55 + 0.38 * Math.abs(Math.sin(23 * i)));
      if (life >= 1) continue;
      const spread = 1 - Math.exp(-10 * t);
      const k = Math.min(reach * 0.87, spread * (i === 0 ? 0 : 0.76 + 0.62 * Math.cos(i * 0.83)));
      const width =
        (i ? 0.55 : 1.18) + spread * (1.72 + 0.52 * Math.cos(i * 5)) * (1 - life * 0.48);
      const y = 0.71 + rise * t * ((i % 3) + 1) * 1.59 + 0.37 * Math.sin(7 * i);
      puffs.add(
        x + dx * k,
        y,
        z + dz * k,
        width,
        width * (1 + t * 0.59),
        i * 1.24 - t * 0.85,
        1 - ease(life, 0.5, 1),
        2,
        0.6 + 0.12 * Math.sin(i) - 0.69 * life,
        0.21 + i * 0.12,
      );
    }
}

// All explosions share these rings of instanced fragments and hot streaks.
// Reuse sleeping slots, and never leave invisible particles simulating.
export function fragments(scene, blocks, maps) {
  const shape = new T.BoxGeometry();
  const p = shape.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, p.getX(i) + p.getZ(i) * 0.23 + p.getY(i) * 0.068);
    if (p.getX(i) > 0) p.setZ(i, p.getZ(i) * 0.72);
  }
  shape.computeVertexNormals();
  const chips = instances(
    scene,
    shape,
    new T.MeshStandardMaterial({ roughness: 0.8, envMap: maps.reflection, envMapIntensity: 0.41 }),
    164,
    'Fragments',
  );
  const sparks = instances(
    scene,
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ toneMapped: false }),
    108,
    'HotStreaks',
  );
  const colour = new T.Color();
  for (const m of [chips, sparks]) {
    m.setColorAt(0, colour);
    m.instanceColor.setUsage(T.DynamicDrawUsage);
    m.receiveShadow = m === chips;
  }
  const random = noiseSource(978);
  const active = Array.from({ length: 144 }, () => ({ life: 0 }));
  const mark = new T.Object3D(),
    dir = new T.Vector3(),
    axis = new T.Vector3(1, 0, 0);
  let head = 0,
    live = 0;
  // Debris has no steering. Solve the swept horizontal path once at
  // launch; subsequent ground bounces only shorten that same path.
  function hitTime(v) {
    let end = v.life;
    const invX = 1 / (v.vx || 1e-8),
      invZ = 1 / (v.vz || 1e-8);
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const centre = (b[0] - v.x) * invX,
        radius = (b[2] * 0.5 + 0.016) * Math.abs(invX);
      let near = Math.max(0, centre - radius),
        far = Math.min(end, centre + radius);
      if (near > far) continue;
      const depth = (b[1] - v.z) * invZ,
        d = (b[3] * 0.5 + 0.016) * Math.abs(invZ);
      near = Math.max(near, depth - d);
      far = Math.min(far, depth + d);
      if (near > far) continue;
      const y0 = v.y + (v.vy - 4.905 * near) * near;
      const y1 = v.y + (v.vy - 4.905 * far) * far;
      if (Math.min(y0, y1) <= b[4] + 0.016) end = near;
    }
    return end;
  }
  function emit(e, fast, still) {
    const { x, y, z, oil, breaks } = e;
    const pieces = oil ? 23 : breaks ? 29 : 9;
    const normal = e.normal;
    const total = oil ? 99 : pieces;
    for (let i = 0; i < (fast || still ? total * 0.55 : total); i++) {
      const ember = i >= pieces;
      const a = i * 2.399963 + random() * 0.42;
      const d =
        (0.66 + random() * 0.65) * (ember ? 9 : oil ? 5 : breaks ? 3 : 1.565) * (still ? 0.53 : 1);
      const v = active[head++ % active.length];
      v.life = ember
        ? 0.22 + random() * 0.61
        : breaks
          ? 2 + random() * 1.22
          : 0.74 + random() * 0.56;
      v.ember = ember;
      v.vx = d * Math.cos(a);
      v.vz = d * Math.sin(a);
      v.vy = (0.2 + random()) * (ember ? 9 : oil ? 5.24 : 3.16) * (still ? 0.53 : 1);
      v.x = x;
      v.y = y;
      v.z = z;
      if (!breaks) {
        // Emit outside the still-solid sheet, towards the entry side.
        v.x += normal.x * 0.117;
        v.y += normal.y * 0.117;
        v.z += normal.z * 0.117;
        v.vx += normal.x * 2.11;
        v.vy += normal.y * 1.4;
        v.vz += normal.z * 2.11;
      }
      v.turn = random() * 5 + 5;
      v.angle = a;
      v.len = ember
        ? 0.41
        : oil
          ? 0.071 + random() * 0.28
          : breaks
            ? 0.15 + random() * 0.68
            : 0.066 + random() * 0.18;
      v.h = ember ? 0.015 : oil ? 0.026 : breaks ? 0.042 : 0.017;
      v.depth = ember ? 0.013 : oil ? 0.123 : breaks ? 0.11 : 0.031;
      v.color = ember
        ? 0xffd179
        : oil
          ? i % 3
            ? 0x53291c
            : 0xad5630
          : [0xbe8052, 0x865631, 0xe2b179, 0x68432c][i % 4];
      v.age = 0;
      v.wall = hitTime(v);
    }
    live = 1;
  }
  function draw(dt, rows) {
    if (!live) return;
    live = 0;
    chips.count = sparks.count = 0;
    function push(mesh, tint) {
      if (mesh.count >= mesh.instanceMatrix.count) return;
      mark.updateMatrix();
      mesh.setColorAt(mesh.count, colour.setHex(tint));
      mesh.setMatrixAt(mesh.count++, mark.matrix);
    }
    for (const row of rows)
      if (!row.hp) {
        const { x, z, oil } = row;
        live = 2;
        for (let j = 0; j < 5; j++) {
          const a = j * 2.4 + x;
          mark.position.set(x + Math.cos(a) * 0.48, 0.034 + j * 0.013, z + Math.sin(a) * 0.35);
          mark.scale.set(oil ? 0.33 : 0.69 + 0.39 * Math.sin(j), oil ? 0.071 : 0.051, 0.16);
          mark.rotation.set(0.16 * Math.sin(a), a, 0.086 * Math.cos(j));
          push(chips, oil ? 0x42261b : j % 2 ? 0x855735 : 0xbf8751);
        }
      }
    for (const v of active) {
      if (v.life <= 0) continue;
      const step = Math.min(dt, 0.066);
      v.life -= step;
      v.age += step;
      if (v.life <= 0) continue;
      live = 1;
      const dx = v.vx * step,
        dz = v.vz * step,
        dy = (v.vy - 4.905 * step) * step;
      if (v.vx !== 0 || v.vz !== 0) {
        if (v.age >= v.wall) v.vx = v.vz = 0;
        else {
          v.x += dx;
          v.z += dz;
        }
      }
      v.y += dy;
      v.vy -= 9.81 * step;
      if (v.y < v.h) {
        v.y = v.h;
        v.vy = Math.abs(v.vy) * 0.24;
        v.vx *= 0.6;
        v.vz *= 0.6;
        if (v.vy < 0.5) v.vx = v.vz = 0;
      }
      mark.position.set(v.x, v.y, v.z);
      const fade = ease(v.life, 0, 0.195);
      if (v.ember) {
        dir.set(v.vx, v.vy, v.vz);
        const speed = dir.length();
        if (speed < 0.2) continue;
        mark.quaternion.setFromUnitVectors(axis, dir.normalize());
        mark.scale.set(Math.min(0.55, 0.023 * speed) * fade, v.h, v.depth);
        push(sparks, v.life > 0.4 ? 0xffefb1 : v.life > 0.16 ? 0xff9a18 : 0xee4a0e);
      } else {
        const arc = Math.min(1, v.y * 1.87);
        mark.rotation.set(
          arc * v.age * v.turn,
          v.angle + v.age * 0.56,
          Math.cos(v.age * v.turn) * arc,
        );
        mark.scale.set(v.len * fade, v.h, v.depth * fade);
        push(chips, v.color);
      }
    }
    for (const mesh of [chips, sparks]) {
      mesh.instanceColor.needsUpdate = true;
      flush(mesh);
    }
    if (live === 2) live = 0;
  }
  function clear() {
    for (const v of active) v.life = 0;
    live = 1;
  }
  return { emit, draw, clear };
}
