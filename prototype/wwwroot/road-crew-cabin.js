import * as T from './three.js';
import { batch } from './transport.js';
import { mergeGeometries } from './addons/utils/BufferGeometryUtils.js';

const frame = 0x39403d,
  black = 0x171d1f,
  paint = 0xb78e51,
  zinc = 0x9ca69f,
  tint = 0x395262;
export const seatX = 0.448,
  frontZ = -0.075,
  backZ = 0.768;
export const hinge = (rear) => (rear ? 0.202 : -0.914);
export const swing = 1.17;

// Pivot about the leading edge of the physical door. The closed copies share
// the chassis draw. Moving panels are only drawn during entry and exit.
export function cabin(body, b, metal, glass) {
  const doors = [];
  const parked = [],
    panes = [];
  const rim = batch(body, 'SteeringWheel', metal);
  rim.add(new T.TorusGeometry(0.172, 0.017, 6, 20), black);
  rim.box(frame, 0, 0, 0, 0.32, 0.04, 0.033);
  rim.box(frame, 0, -0.079, 0, 0.023, 0.157, 0.032);
  rim.box(black, 0, 0, 0, 0.104, 0.085, 0.063);
  const wheel = rim.finish();
  wheel.rotation.order = 'YXZ';
  wheel.rotation.x = -0.38;
  wheel.position.set(-seatX, 1.228, -0.54);
  b.box(frame, 0, 1.094, -0.837, 1.72, 0.193, 0.31);
  b.box(black, 0, 1.19, -0.826, 1.658, 0.08, 0.29);
  b.box(black, 0, 0.875, -0.218, 0.184, 0.251, 0.89);
  for (const side of [-1, 1]) {
    b.box(frame, side * 0.919, 0.977, 0.191, 0.077, 0.474, 0.056);
    b.panel(
      tint,
      [side * 0.943, 1.208, 1.019],
      [side * 0.813, 1.884, 0.932],
      [side * 0.813, 1.884, 1.318],
      [side * 0.943, 1.208, 1.559],
    );
    for (const rear of [false, true]) {
      const z = rear ? backZ : frontZ;
      b.box(black, side * seatX, 0.815, z - 0.109, 0.575, 0.166, 0.486);
      b.box(frame, side * seatX, 0.896, z - 0.113, 0.546, 0.069, 0.447);
      b.box(black, side * seatX, 1.164, z + 0.176, 0.526, 0.637, 0.116, 0.132);
      b.box(frame, side * seatX, 1.534, z + 0.23, 0.249, 0.168, 0.111, 0.132);

      const pivot = new T.Group();
      pivot.position.set(side * 0.94, 0, hinge(rear));
      body.add(pivot);
      const door = batch(pivot, 'DoorSkin', metal),
        window = batch(pivot, 'DoorGlass', glass);
      const length = rear ? 0.811 : 1.086;
      door.box(paint, 0, 1.006, length / 2, 0.053, 0.482, length - 0.021);
      door.box(black, -side * 0.037, 1.011, length / 2, 0.038, 0.398, length - 0.055);
      door.box(frame, side * 0.029, 1.25, length / 2, 0.033, 0.052, length - 0.015);
      door.box(0xe6c98d, side * 0.038, 0.88, length / 2, 0.019, 0.041, length - 0.023);
      door.box(black, side * 0.049, 1.137, length - 0.143, 0.041, 0.051, 0.156);
      door.box(zinc, side * 0.07, 1.139, length - 0.143, 0.016, 0.029, 0.131);
      door.box(frame, -side * 0.071, 1.09, length * 0.56, 0.061, 0.046, 0.325);
      door.box(zinc, -side * 0.086, 1.173, length * 0.41, 0.021, 0.024, 0.138);
      for (const y of [0.945, 1.101]) door.box(zinc, side * 0.041, y, 0.04, 0.039, 0.067, 0.049);
      const lowA = [0, 1.255, 0.01],
        highA = [-side * 0.13, 1.868, rear ? 0 : 0.35];
      const highB = [-side * 0.13, 1.868, length - (rear ? 0.085 : 0.022)],
        lowB = [0, 1.255, length - 0.01];
      window.panel(tint, lowA, highA, highB, lowB);
      door.tube(black, 0.021, highA, highB);
      door.tube(frame, 0.02, lowA, highA);
      door.tube(frame, 0.023, lowB, highB);
      if (!rear) {
        door.tube(black, 0.027, [0, 1.288, 0.22], [side * 0.19, 1.381, 0.22]);
        door.box(frame, side * 0.212, 1.421, 0.22, 0.225, 0.147, 0.082);
        door.box(zinc, side * 0.212, 1.421, 0.266, 0.192, 0.112, 0.014);
      }
      for (const [mesh, target] of [
        [door.finish(), parked],
        [window.finish(), panes],
      ]) {
        // Preserve the baked vertex colours while combining stationary doors.
        target.push(mesh.geometry.clone().translate(pivot.position.x, 0, pivot.position.z));
      }
      pivot.visible = false;
      doors.push(pivot);
    }
  }
  const shut = new T.Mesh(mergeGeometries(parked), metal),
    windows = new T.Mesh(mergeGeometries(panes), glass);
  body.add(shut, windows);
  function open(driver, engineer, mechanic, right = 0) {
    const active = right > 0 || driver > 0 || engineer > 0 || mechanic > 0;
    if (!active && shut.visible) return;
    shut.visible = windows.visible = !active;
    for (const door of doors) door.visible = active;
    doors[0].rotation.y = -swing * driver;
    doors[1].rotation.y = -swing * engineer;
    doors[2].rotation.y = swing * right;
    doors[3].rotation.y = swing * mechanic;
  }
  return { open, wheel };
}
