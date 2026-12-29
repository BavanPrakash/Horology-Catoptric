/**
 * Mechanical interlocking gear train solver.
 * Propagates angular velocity from powered driver gears across meshed neighbors
 * using exact tooth-ratio scaling and alternating spin direction.
 */

/**
 * Determine whether two gears are physically meshed within tolerance.
 * @param {object} a
 * @param {object} b
 * @param {number} [tolerance]
 * @returns {boolean}
 */
export function areGearsMeshed(a, b, tolerance = 8) {
  const dist = Math.hypot(a.x - b.x, a.y - b.y);
  return Math.abs(dist - (a.radius + b.radius)) <= tolerance;
}

/**
 * Solve angular velocities for every gear in a train given powered gear IDs.
 * @param {Array<object>} gears
 * @param {Record<string, number>} driverSpeeds Map of driver gear ID -> angular velocity (rad/s)
 * @param {number} [tolerance]
 * @returns {{ speeds: Record<string, number>, jammed: boolean }}
 */
export function solveGearTrain(gears, driverSpeeds, tolerance = 8) {
  /** @type {Record<string, number>} */
  const speeds = {};
  const byId = new Map(gears.map((g) => [g.id, g]));
  /** @type {string[]} */
  const queue = [];
  let jammed = false;

  for (const [id, speed] of Object.entries(driverSpeeds)) {
    if (!byId.has(id) || speed === 0) continue;
    speeds[id] = speed;
    queue.push(id);
  }

  while (queue.length > 0) {
    const currentId = queue.shift();
    const current = byId.get(currentId);
    const currentSpeed = speeds[currentId];

    for (const neighbor of gears) {
      if (neighbor.id === currentId) continue;
      if (!areGearsMeshed(current, neighbor, tolerance)) continue;

      const ratio = current.teeth / neighbor.teeth;
      const expectedSpeed = -currentSpeed * ratio;

      if (speeds[neighbor.id] === undefined) {
        speeds[neighbor.id] = expectedSpeed;
        queue.push(neighbor.id);
      } else if (Math.abs(speeds[neighbor.id] - expectedSpeed) > 1e-3) {
        jammed = true;
      }
    }
  }

  if (jammed) {
    for (const g of gears) {
      speeds[g.id] = 0;
    }
  } else {
    for (const g of gears) {
      if (speeds[g.id] === undefined) {
        speeds[g.id] = 0;
      }
    }
  }

  return { speeds, jammed };
}

/**
 * Advance gear rotation angles for a simulation step.
 * @param {Array<object>} gears
 * @param {Record<string, number>} speeds
 * @param {number} dt
 */
export function stepGears(gears, speeds, dt) {
  for (const gear of gears) {
    gear.angularVelocity = speeds[gear.id] ?? 0;
    gear.angle = (gear.angle ?? 0) + gear.angularVelocity * dt;
  }
}
