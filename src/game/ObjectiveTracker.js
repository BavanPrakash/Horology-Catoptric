/**
 * Gradual, data-driven objective tracker for puzzle chambers.
 * Introduces core mechanics one clear beat at a time without tutorial clutter.
 *
 * Supported objective types:
 *  - reach_element:  player walks within interaction reach of target optical element
 *  - hit_element:    optical sunbeam strikes target element ID (mirrors/reflectors/splitters)
 *  - light_receiver: sunbeam illuminates target solar receiver
 *  - charge_receiver: solar receiver reaches 100% charge, awakening attached gears
 *  - press_plate:    player or counterweight activates target pressure plate
 *  - open_gate:      target sliding shutter gate finishes retracting
 */

/**
 * Default fallback objectives for levels that do not declare custom onboarding steps.
 * @param {object} level
 */
export function createDefaultObjectives(level) {
  const receivers = level?.receivers ?? [];
  if (receivers.length === 0) return [];
  const label =
    receivers.length === 1
      ? 'Steer the golden sunbeam into the solar dial'
      : `Illuminate all ${receivers.length} solar dials simultaneously`;
  return [{ id: 'default-charge', type: 'all_receivers_charged', label }];
}

/**
 * Create a mutable objective state list from a level definition.
 * @param {object} level
 */
export function createObjectiveStates(level) {
  const defs =
    Array.isArray(level?.objectives) && level.objectives.length > 0
      ? level.objectives
      : createDefaultObjectives(level);

  return defs.map((def, idx) => ({
    ...def,
    done: false,
    active: idx === 0,
    progress: 0,
  }));
}

/**
 * Evaluate objective completion against live simulation state.
 * Completed objectives stay latched `done: true` so gradual progression feels steady.
 *
 * @param {Array<object>} states
 * @param {object} level
 * @param {object | null} player
 * @returns {string[]} IDs of objectives newly completed this tick
 */
export function updateObjectiveStates(states, level, player) {
  const newlyCompleted = [];
  if (!states || states.length === 0 || !level) return newlyCompleted;

  const hitSet = new Set(level.hitElementIds ?? []);
  const receiverById = new Map((level.receivers ?? []).map((r) => [r.id, r]));
  const plateById = new Map((level.pressurePlates ?? []).map((p) => [p.id, p]));
  const gateById = new Map((level.gates ?? []).map((g) => [g.id, g]));

  let foundActive = false;

  for (const obj of states) {
    if (!obj.done) {
      let satisfied = false;
      let progress = 0;

      if (obj.type === 'reach_element') {
        const target = [...(level.mirrors ?? []), ...(level.splitters ?? [])].find(
          (item) => item.id === obj.targetId
        );
        if (target && player) {
          const dist = Math.hypot(target.x - player.x, target.y - player.y);
          satisfied = player.nearestMirrorId === obj.targetId || dist <= 122;
          progress = satisfied ? 1 : Math.max(0, Math.min(1, 1 - (dist - 122) / 180));
        }
      } else if (obj.type === 'hit_element') {
        satisfied = hitSet.has(obj.targetId);
        progress = satisfied ? 1 : 0;
      } else if (obj.type === 'light_receiver') {
        const r = receiverById.get(obj.targetId);
        satisfied = Boolean(r?.lit);
        progress = satisfied ? 1 : 0;
      } else if (obj.type === 'charge_receiver') {
        const r = receiverById.get(obj.targetId);
        progress = r?.charge ?? 0;
        satisfied = progress >= 1;
      } else if (obj.type === 'press_plate') {
        const p = plateById.get(obj.targetId);
        satisfied = Boolean(p?.pressed);
        progress = p?.depressAmount ?? 0;
      } else if (obj.type === 'open_gate') {
        const g = gateById.get(obj.targetId);
        progress = g?.openAmount ?? 0;
        satisfied = Boolean(g?.isOpen);
      } else if (obj.type === 'all_receivers_charged') {
        const receivers = level.receivers ?? [];
        if (receivers.length > 0) {
          const sum = receivers.reduce((acc, r) => acc + (r.charge ?? 0), 0);
          progress = sum / receivers.length;
          satisfied = receivers.every((r) => (r.charge ?? 0) >= 1);
        }
      }

      obj.progress = progress;
      if (satisfied) {
        obj.done = true;
        obj.progress = 1;
        newlyCompleted.push(obj.id);
      }
    }

    if (!obj.done && !foundActive) {
      obj.active = true;
      foundActive = true;
    } else {
      obj.active = false;
    }
  }

  return newlyCompleted;
}
