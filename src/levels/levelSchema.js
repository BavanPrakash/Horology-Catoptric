import { WORLD } from '@/core/constants.js';

/**
 * Lightweight schema validation for puzzle level definitions.
 * @param {object} level
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateLevel(level) {
  const errors = [];
  if (!level || typeof level !== 'object') {
    return { valid: false, errors: ['Level must be an object.'] };
  }

  if (typeof level.id !== 'string' || level.id.trim() === '') {
    errors.push('Level requires a non-empty string id.');
  }
  if (typeof level.title !== 'string' || level.title.trim() === '') {
    errors.push('Level requires a non-empty string title.');
  }
  if (!Array.isArray(level.emitters) || level.emitters.length === 0) {
    errors.push('Level must define at least one emitter.');
  }
  if (!Array.isArray(level.receivers) || level.receivers.length === 0) {
    errors.push('Level must define at least one solar receiver.');
  }

  const ids = new Set();
  const checkUniqueId = (entity, group) => {
    if (!entity.id) {
      errors.push(`${group} entry is missing an id.`);
    } else if (ids.has(entity.id)) {
      errors.push(`Duplicate entity id "${entity.id}".`);
    } else {
      ids.add(entity.id);
    }
  };

  const checkBounds = (x, y, label) => {
    if (x < 0 || x > WORLD.WIDTH || y < 0 || y > WORLD.HEIGHT) {
      errors.push(`${label} (${x}, ${y}) is outside world bounds ${WORLD.WIDTH}x${WORLD.HEIGHT}.`);
    }
  };

  for (const e of level.emitters ?? []) {
    checkUniqueId(e, 'emitter');
    checkBounds(e.x, e.y, `emitter "${e.id}"`);
  }
  for (const m of level.mirrors ?? []) {
    checkUniqueId(m, 'mirror');
    checkBounds(m.x, m.y, `mirror "${m.id}"`);
    if (typeof m.length !== 'number' || m.length <= 0) {
      errors.push(`mirror "${m.id}" must have a positive length.`);
    }
  }
  for (const s of level.splitters ?? []) {
    checkUniqueId(s, 'splitter');
    checkBounds(s.x, s.y, `splitter "${s.id}"`);
    if (typeof s.length !== 'number' || s.length <= 0) {
      errors.push(`splitter "${s.id}" must have a positive length.`);
    }
  }
  for (const r of level.receivers ?? []) {
    checkUniqueId(r, 'receiver');
    checkBounds(r.x, r.y, `receiver "${r.id}"`);
    if (typeof r.radius !== 'number' || r.radius <= 0) {
      errors.push(`receiver "${r.id}" must have a positive radius.`);
    }
  }
  for (const gate of level.gates ?? []) {
    checkUniqueId(gate, 'gate');
    if (gate.drivenBy && !ids.has(gate.drivenBy)) {
      const receiverExists = (level.receivers ?? []).some((r) => r.id === gate.drivenBy);
      const plateExists = (level.pressurePlates ?? []).some((p) => p.id === gate.drivenBy);
      if (!receiverExists && !plateExists) {
        errors.push(`gate "${gate.id}" references unknown trigger "${gate.drivenBy}".`);
      }
    }
  }
  for (const plate of level.pressurePlates ?? []) {
    checkUniqueId(plate, 'pressurePlate');
    checkBounds(plate.x, plate.y, `pressurePlate "${plate.id}"`);
  }
  for (const weight of level.weights ?? []) {
    checkUniqueId(weight, 'weight');
    checkBounds(weight.x, weight.y, `weight "${weight.id}"`);
    if (typeof weight.radius !== 'number' || weight.radius <= 0) {
      errors.push(`weight "${weight.id}" must have a positive radius.`);
    }
  }
  for (const hazard of level.hazards ?? []) {
    checkUniqueId(hazard, 'hazard');
    if (hazard.type !== 'sweeper' && hazard.type !== 'piston') {
      errors.push(`hazard "${hazard.id}" must have type "sweeper" or "piston".`);
    }
    if (hazard.type === 'sweeper') {
      checkBounds(hazard.x, hazard.y, `hazard "${hazard.id}"`);
    }
    if (hazard.type === 'piston') {
      checkBounds(hazard.p1.x, hazard.p1.y, `hazard "${hazard.id}" p1`);
      checkBounds(hazard.p2.x, hazard.p2.y, `hazard "${hazard.id}" p2`);
    }
    if (hazard.brakedBy) {
      const hasR = (level.receivers ?? []).some((r) => r.id === hazard.brakedBy);
      const hasP = (level.pressurePlates ?? []).some((p) => p.id === hazard.brakedBy);
      if (!hasR && !hasP) {
        errors.push(`hazard "${hazard.id}" references unknown brake trigger "${hazard.brakedBy}".`);
      }
    }
  }
  for (const pad of level.gravityPads ?? []) {
    checkUniqueId(pad, 'gravityPad');
    checkBounds(pad.x, pad.y, `gravityPad "${pad.id}"`);
  }
  for (const relay of level.relays ?? []) {
    checkUniqueId(relay, 'relay');
    checkBounds(relay.x, relay.y, `relay "${relay.id}"`);
    if (typeof relay.radius !== 'number' || relay.radius <= 0) {
      errors.push(`relay "${relay.id}" must have a positive radius.`);
    }
  }
  for (const g of level.gears ?? []) {
    checkUniqueId(g, 'gear');
    if (typeof g.teeth !== 'number' || g.teeth < 6) {
      errors.push(`gear "${g.id}" must have at least 6 teeth.`);
    }
    if (typeof g.radius !== 'number' || g.radius <= 0) {
      errors.push(`gear "${g.id}" must have a positive radius.`);
    }
  }

  if (level.spawn) {
    checkBounds(level.spawn.x, level.spawn.y, 'player spawn');
  }
  if (level.bounds) {
    const { minX, minY, maxX, maxY } = level.bounds;
    if (minX >= maxX || minY >= maxY) {
      errors.push('level bounds must satisfy minX < maxX and minY < maxY.');
    }
  }
  if (level.environment?.spawnPad) {
    checkBounds(
      level.environment.spawnPad.x,
      level.environment.spawnPad.y,
      'environment spawnPad'
    );
  }

  return { valid: errors.length === 0, errors };
}
