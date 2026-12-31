// Distances are in game metres per complete left/right gait cycle.
function blend(value, start, finish) {
  const t = Math.max(0, Math.min(1, (value - start) / (finish - start)));
  return t * t * (3 - 2 * t);
}

export function runWeight(speed) {
  return blend(speed, 2.16, 4.18);
}

export function strideLength(speed, stance, sideways = 0) {
  const walk = 0.97 + 0.65 * blend(speed, 0.12, 2.1);
  const run = 2.04 + 1.12 * blend(speed, 2.05, 6.5);
  const length = walk + (run - walk) * runWeight(speed);
  // Shorter steps for lateral shuffles, where the boots have to pass
  // each other without crossing. Keep the lower stances independent.
  const lateral = length - Math.max(0, length - 1.6) * Math.abs(sideways);
  const crouched = lateral + (1.52 - lateral) * Math.min(stance, 1);
  return crouched - 0.45 * Math.max(0, stance - 1);
}

// Each guard has its own timing. Choose a new gesture only at a transition,
// never roll a probability per frame, and fade back to aiming on contact.
export function patrolHabit(index, start = 0) {
  let seed = (Math.imul(index + 1, 0x9e3779b1) ^ start) >>> 0;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  let elapsed = -0.15 - random() * 1.65,
    duration = 0,
    kind = 0,
    side = 0;
  const shoulder = index % 2 ? 1 : -1;
  let sweep = index * 2.4;
  return {
    peek: 0,
    brace: 0,
    look: 0,
    check: 0,
    shift: 0,
    lift: 0,
    update(dt, guard, heading) {
      const quiet = guard.alive && !guard.search && !guard.sees && !guard.alert;
      elapsed += dt;
      sweep += dt;
      // A guard arriving at cover lowers the hips, then exposes a shoulder.
      // Keep the eye and muzzle aligned while acquiring a firing solution.
      const ready = guard.alive && !guard.walk && !guard.sees;
      const leaning = ready && (guard.cover || guard.flank);
      const brace =
        guard.alive && (guard.cover || guard.pursuit || guard.sees)
          ? guard.walk
            ? 0.46
            : guard.sees
              ? 0.35
              : 1
          : 0;
      const spring = 1 - Math.exp(-dt * 9);
      this.brace += (brace - this.brace) * spring;
      this.peek +=
        ((leaning ? shoulder * (0.61 + 0.39 * Math.sin(sweep * 3.2)) : 0) - this.peek) * spring;
      if (elapsed >= duration) {
        if (duration > 0 || !quiet) {
          duration = 0;
          elapsed = -0.52 - random() * 1.86;
        } else {
          side = random() < 0.5 ? -1 : 1;
          kind = Math.floor(random() * (guard.walk ? 2 : 4));
          duration = 0.84 + random() * 0.83;
        }
      }
      const t = duration > 0 && quiet ? elapsed / duration : 0;
      const amount = blend(t, 0, 0.27) * (1 - blend(t, 0.58, 1));
      const follow = 1 - Math.exp(-dt * (quiet ? 12 : 23));
      const look = Math.max(-0.38, Math.min(0.38, heading * 0.52));
      const scan = ready && guard.search ? 0.42 * Math.sin(2.83 * sweep) : 0;
      this.look +=
        (look + scan + this.peek * 0.24 + (kind === 0 ? side * amount * 0.48 : 0) - this.look) *
        follow;
      this.lift += ((kind === 1 ? amount : 0) - this.lift) * follow;
      this.check += ((kind === 2 && !guard.walk ? amount : 0) - this.check) * follow;
      this.shift += ((kind === 3 && !guard.walk ? side * amount : 0) - this.shift) * follow;
    },
  };
}

// Filter the lateral load and the settling step independently. Curving at
// speed banks the torso, whereas a stationary turn only pivots the feet.
export function bodyBalance() {
  let pace = 0;
  return {
    bank: 0,
    compress: 0,
    reset() {
      this.bank = this.compress = pace = 0;
    },
    update(dt, speed, yawRate) {
      if (!(dt > 0)) return;
      if (speed >= 9) return this.reset();
      const turn = Math.max(-1, Math.min(1, speed * yawRate / 10));
      this.bank += (0.136 * turn - this.bank) * (1 - Math.exp(-dt * 10));
      pace += (speed - pace) * (1 - Math.exp(-dt * 11));
      const braking = Math.min(1, Math.max(0, pace - speed) / 3.4);
      this.compress += (0.034 * braking - this.compress) * (1 - Math.exp(-dt * 21));
    },
  };
}
