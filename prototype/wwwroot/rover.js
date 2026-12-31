import * as T from './three.js';
import { RoundedBoxGeometry } from './addons/geometries/RoundedBoxGeometry.js';
import { batch } from './transport.js';
import { cabin } from './road-crew-cabin.js';

// The chassis, glazing and rolling assemblies are independent batches. Build
// a single tyre/rim and reuse it on both axles and on the tailgate.
const rubber = 0x242728,
  black = 0x11191a,
  frame = 0x39403d,
  zinc = 0x9ca69f;
const paint = 0xb78e51,
  pale = 0xe6c98d,
  orange = 0xf38c25,
  sides = [-1, 1];
const pi = Math.PI;
function wheel(material) {
  const w = batch(new T.Group(), 'AllTerrain', material);
  const hub = (color, r, x, width) => w.tube(color, r, [x, 0, 0], [x + width, 0, 0], r, 24);
  hub(black, 0.429, -0.14, 0.28);
  hub(rubber, 0.397, -0.163, 0.325);
  hub(black, 0.279, 0.15, 0.019);
  hub(zinc, 0.245, 0.157, 0.021);
  hub(frame, 0.213, 0.16, 0.022);
  hub(black, 0.125, 0.17, 0.032);
  hub(zinc, 0.083, 0.2, 0.016);
  for (let i = 0; i < 24; i++) {
    const t = (i * pi) / 12,
      c = Math.cos(t),
      s = Math.sin(t);
    w.box(rubber, 0, 0.421 * c, 0.421 * s, 0.31, 0.048, 0.079, t, 0, 0);
    if (i % 3 === 0) {
      w.box(black, 0.183, 0.161 * c, 0.161 * s, 0.012, 0.08, 0.055, t);
      w.tube(pale, 0.013, [0.2, 0.1 * c, 0.1 * s], [0.219, 0.1 * c, 0.1 * s], 0.013, 6);
    }
  }
  return w.finish();
}
function stencil(chassis) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ink = c.getContext('2d');
  ink.fillStyle = '#182124';
  ink.fillRect(0, 0, 512, 128);
  ink.strokeStyle = '#c9c5ab';
  ink.lineWidth = 6;
  ink.strokeRect(6, 6, 500, 116);
  ink.font = 'bold 96px monospace';
  ink.textAlign = 'center';
  ink.fillStyle = '#eee1bb';
  ink.fillText('LF–07', 256, 98);
  for (const x of [32, 480]) {
    ink.fillStyle = '#647374';
    ink.beginPath();
    ink.arc(x, 64, 7, 0, Math.PI * 2);
    ink.fill();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const tag = new T.Mesh(new T.PlaneGeometry(0.61, 0.153), new T.MeshLambertMaterial({ map }));
  tag.position.set(0.33, 0.86, 2.09);
  chassis.add(tag);
}

// Decal uses only one transparent quad. It stays on the road when the
// suspension rolls under braking or the body leans out of a bend.
function contact(root) {
  const shadow = new T.Mesh(
    new T.PlaneGeometry(4.6, 6.4).rotateX(-pi / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;
        float boxFade(vec2 v, vec2 dim, float blur) {
          return 1.-smoothstep(.0,blur,length(max(abs(v)-dim,vec2(.0))));
        }
        void main(){
          vec2 p=(v-.5)*vec2(4.6,6.4);
          float tyre=boxFade(abs(p)-vec2(1.,1.38),vec2(.15),.22);
          float body=boxFade(p,vec2(.77,1.55),.77);
          float shadow=boxFade(p+vec2(.48,.3),vec2(.95,1.88),.6);
          gl_FragColor=vec4(.022,.016,.018,min(.91,.43*shadow+.4*body+.43*tyre));
        }`,
    }),
  );
  shadow.position.y = 0.04;
  root.add(shadow);
}
export function rover(scene, maps) {
  const root = new T.Group(),
    body = new T.Group();
  scene.add(root);
  root.add(body);
  contact(root);
  const metal = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.57,
    metalness: 0.24,
    envMap: maps.reflection,
    envMapIntensity: 0.63,
    side: T.DoubleSide,
  });
  const glass = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.16,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    metalness: 0.62,
    envMap: maps.reflection,
    envMapIntensity: 0.78,
    side: T.DoubleSide,
  });
  // Paint picks up fine abrasion and heavier dust along the running boards.
  // Sample in local space so the grime stays attached while steering.
  metal.onBeforeCompile = (shader) => {
    shader.uniforms.patina = { value: maps.rusty_metal_02_diff };
    shader.vertexShader =
      'varying vec3 panelPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\npanelPoint=position;',
      );
    shader.fragmentShader =
      'uniform sampler2D patina; varying vec3 panelPoint;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 stamp=panelPoint.xy+vec2(.86,.23)*panelPoint.z;
      float wear=texture2D(patina,stamp*.86).g;
      float dust=(1.-smoothstep(.43,1.45,panelPoint.y))*(.02+wear*.16);
      diffuseColor.rgb*=.72+.85*wear;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.31,.14),dust);
      `,
      );
  };
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float skyBand=smoothstep(.08,.32,normalize(vViewPosition).y);
      outgoingLight+=vec3(.12,.185,.21)*(.07+skyBand*.72);
      #include <opaque_fragment>`,
    );
  };
  const b = batch(body, 'Outrider', metal),
    g = batch(body, 'Windows', glass);
  const { box, tube } = b;
  const tint = 0x395262;
  function rounded(color, x, y, z, w, h, d, r, rx = 0) {
    b.add(new RoundedBoxGeometry(w, h, d, 1, r).rotateX(rx).translate(x, y, z), color);
  }
  box(black, 0, 0.55, 0, 1.71, 0.33, 4.02);
  // Partition the rocker, engine bay and load bed. Side doors must
  // expose an actual opening down to the footwell.
  box(frame, 0, 0.733, 0, 1.84, 0.066, 4.08);
  rounded(paint, 0, 0.997, -1.454, 1.91, 0.492, 1.076, 0.05);
  rounded(paint, 0, 0.997, 1.535, 1.91, 0.492, 1.06, 0.05);
  const seats = cabin(body, b, metal, glass);
  rounded(paint, 0, 1.21, -1.49, 1.86, 0.14, 1.12, 0.044, -0.072);
  for (let j = 0; j < 6; j++)
    box(black, 0, 1.315 - j * 0.005, -1.17 - j * 0.068, 0.68, 0.018, 0.042, -0.072);
  // Angled A-pillars, body seams, bull bars, fenders and running boards.
  for (const k of sides) {
    const x = k * 0.94,
      u = k * 0.81;
    for (const z of [-1.015, 0.2, 1.06, 1.48]) {
      tube(paint, 0.053, [x, 1.24, z], [u, 1.91, z < 0 ? -0.56 : z * 0.87]);
    }
    box(black, k * 0.96, 0.77, 0, 0.082, 0.088, 3.97);
    box(zinc, k * 1.005, 0.54, 0, 0.17, 0.062, 1.65);
    for (const z of [-1.38, 1.38]) {
      box(black, k * 0.949, 0.83, z, 0.27, 0.29, 0.89);
      rounded(frame, k * 1.009, 0.992, z, 0.317, 0.124, 0.88, 0.042);
      for (const l of sides)
        box(frame, k * 1.009, 0.856, z + l * 0.469, 0.317, 0.116, 0.366, l * 0.94);
      box(pale, k * 1.011, 1.055, z, 0.26, 0.014, 0.776);
      box(rubber, k * 0.998, 0.478, z + 0.51, 0.288, 0.46, 0.046);
    }
    box(paint, k * 0.79, 1.91, 0.35, 0.094, 0.074, 1.93);
    for (const z of [-0.45, 0.96]) tube(black, 0.038, [k * 0.71, 1.944, z], [k * 0.71, 2.06, z]);
    tube(black, 0.031, [k * 0.71, 2.055, -0.53], [k * 0.71, 2.055, 1.21]);
    box(black, k * 0.751, 0.995, -2.047, 0.307, 0.19, 0.04);
    box(0xffedbc, k * 0.75, 1.015, -2.071, 0.25, 0.112, 0.038);
    box(black, k * 0.807, 0.993, 2.073, 0.245, 0.369, 0.062);
    box(orange, k * 0.807, 1.115, 2.109, 0.205, 0.067, 0.022);
    box(0xa71c12, k * 0.807, 0.996, 2.109, 0.205, 0.123, 0.022);
    box(pale, k * 0.807, 0.886, 2.109, 0.205, 0.046, 0.022);
    for (const z of [-2.096, 2.11]) {
      if (k === 1) rounded(frame, 0, 0.676, z, 2.002, 0.191, 0.185, 0.045);
      box(black, k * 0.671, 0.663, z, 0.195, 0.193, 0.24);
      tube(orange, 0.028, [k * 0.43, 0.588, z], [k * 0.43, 0.49, z]);
    }
  }
  g.panel(
    tint,
    [-0.907, 1.247, -1.023],
    [-0.804, 1.905, -0.568],
    [0.804, 1.905, -0.568],
    [0.907, 1.247, -1.023],
  );
  g.panel(
    tint,
    [-0.91, 1.212, 1.556],
    [-0.804, 1.894, 1.32],
    [0.804, 1.894, 1.32],
    [0.91, 1.212, 1.556],
  );
  rounded(paint, 0, 1.923, 0.38, 1.642, 0.097, 1.947, 0.047);
  rounded(black, 0, 2.035, -0.533, 1.28, 0.13, 0.143, 0.03);
  for (let i = -6; i <= 6; i++) box(0xffe6ac, i * 0.092, 2.035, -0.606, 0.077, 0.069, 0.013);
  box(black, 0, 1.88, 1.366, 1.63, 0.072, 0.088);
  box(0xb62c17, 0, 1.88, 1.416, 0.47, 0.051, 0.014);
  for (const k of sides) {
    // Cabin seals, hinges and wound recovery points.
    tube(black, 0.044, [k * 0.57, 0.65, -2.213], [k * 0.57, 1.119, -2.21]);
    tube(black, 0.031, [k * 0.83, 0.85, 2.17], [k * 0.83, 0.76, 2.17]);
    box(orange, k * 0.837, 0.722, 2.216, 0.114, 0.057, 0.018);
    for (let i = 0; i < 5; i++)
      box(zinc, k * (0.141 + 0.084 * i), 0.678, 2.204, 0.039, 0.085, 0.022, 0, 0, k * 0.49);
    box(black, k * 0.868, 1.48, 1.979, 0.075, 0.56, 0.116);
    box(pale, k * 0.74, 1.242, 2.092, 0.25, 0.05, 0.025);
    tube(zinc, 0.03, [k * 0.75, 1.927, 1.196], [k * 0.924, 1.241, 1.613]);
  }
  tube(black, 0.045, [-0.57, 1.117, -2.21], [0.57, 1.117, -2.21]);
  box(black, 0, 1.244, -2.063, 1.124, 0.036, 0.04);
  box(black, 0, 0.979, -2.043, 1.096, 0.324, 0.082);
  for (let i = -4; i <= 4; i++) box(zinc, i * 0.113, 0.98, -2.09, 0.042, 0.26, 0.033);
  for (let i = 0; i < 7; i++) box(frame, 0, 2.005, -0.48 + i * 0.27, 1.455, 0.054, 0.064);
  for (let i = 0; i < 3; i++)
    tube(frame, 0.024, [-0.96, 1.267 + i * 0.072, 2.023], [0.96, 1.267 + i * 0.072, 2.023]);
  box(black, 0, 1.327, 1.765, 1.845, 0.208, 0.51);
  box(frame, 0, 1.367, 1.765, 1.863, 0.082, 0.54);
  // Keep the roof clear for the remote gun mount.
  for (const x of [0.24, 0.54]) {
    rounded(0xaa422b, x, 1.438, 1.787, 0.257, 0.591, 0.387, 0.052);
    box(black, x, 1.457, 1.787, 0.052, 0.639, 0.422);
    box(zinc, x, 1.555, 1.996, 0.239, 0.02, 0.023, 0.0, 0, 0.68);
    box(zinc, x, 1.555, 1.996, 0.239, 0.02, 0.023, 0.0, 0, -0.68);
  }
  tube(black, 0.018, [0.821, 1.239, 1.936], [0.932, 2.692, 2.073], 0.008);
  tube(orange, 0.018, [0.923, 2.596, 2.066], [0.932, 2.692, 2.073]);
  b.finish();
  g.finish();
  stencil(body);
  const tyre = wheel(metal);
  tyre.position.set(-0.349, 1.26, 2.113);
  tyre.rotation.y = -pi / 2;
  body.add(tyre);
  const wheels = [];
  for (const k of sides)
    for (const z of [-1.38, 1.38]) {
      const swivel = new T.Group(),
        part = tyre.clone();
      part.position.set(0, 0, 0);
      part.rotation.set(0, 0, 0);
      swivel.add(part);
      swivel.position.set(k * 0.976, 0.451, z);
      root.add(swivel);
      wheels.push({ swivel, part, k, z });
    }
  const lamps = batch(
    body,
    'Brakes',
    new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  );
  for (const k of sides) lamps.box(0xff4740, k * 0.807, 0.996, 2.124, 0.203, 0.093, 0.013);
  const brake = lamps.finish();
  brake.visible = false;
  function update(v, still) {
    root.position.set(v.x, 0, v.z);
    root.rotation.y = -v.yaw;
    brake.visible = v.acceleration < -2;
    body.rotation.z = still ? 0 : 0.044 * v.steer * Math.min(1, Math.abs(v.speed) / 9);
    body.rotation.x = still ? 0 : 0.003 * v.acceleration;
    body.position.y = still
      ? 0
      : Math.min(1, Math.abs(v.speed) * 0.13) * 0.012 * Math.sin(v.roll * 0.68);
    for (const { swivel, part, k, z } of wheels) {
      swivel.rotation.y = (k < 0 ? pi : 0) - (z < 0 ? v.steer * 0.43 : 0);
      part.rotation.x = -k * v.roll;
    }
  }
  return Object.assign(update, { root, body, ...seats });
}
