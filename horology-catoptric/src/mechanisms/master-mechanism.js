const STATE_DORMANT = 'dormant';
const STATE_CHARGING = 'charging';
const STATE_ACTIVATED = 'activated';

/**
 * Creates a multi-condition Master Horological Mechanism that coordinates
 * optical alignment, escapement release, gravity state, and optional
 * counterweight seating. Never activates from a single condition alone.
 *
 * @param {{
 *   id: string,
 *   x?: number,
 *   y?: number,
 *   label?: string,
 *   requiredReceiverId?: string,
 *   requiredEscapementIds?: Array<string>,
 *   requiredGravityDirection?: number,
 *   minGravityRotations?: number,
 *   requiredZone?: { x: number, y: number, radius: number } | null,
 *   active?: boolean
 * }} config
 */
export function createMasterMechanism({
  id,
  x = 480,
  y = 324,
  label = 'MASTER SEAL',
  requiredReceiverId = 'level5-receiver-1',
  requiredEscapementIds = ['level5-escapement-1'],
  requiredGravityDirection = 2,
  minGravityRotations = 2,
  requiredZone = null,
  active = true,
}) {
  if (!id || typeof id !== 'string') {
    throw new Error('Master mechanism requires a non-empty string id.');
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error('Master mechanism requires finite numeric x and y coordinates.');
  }

  const escapementIds = Array.isArray(requiredEscapementIds)
    ? requiredEscapementIds.filter((v) => typeof v === 'string' && v.length > 0)
    : [];
  const hasZone = Boolean(
    requiredZone &&
      Number.isFinite(requiredZone.x) &&
      Number.isFinite(requiredZone.y) &&
      Number.isFinite(requiredZone.radius) &&
      requiredZone.radius > 0
  );

  const initialConditions = {
    opticalAligned: false,
    escapementActivated: false,
    gravityAligned: false,
    ...(hasZone ? { counterweightSeated: false } : {}),
  };

  const totalCount = Object.keys(initialConditions).length;
  const isActive = Boolean(active);

  return {
    id,
    x,
    y,
    label,
    requiredReceiverId,
    requiredEscapementIds: escapementIds,
    requiredGravityDirection,
    minGravityRotations: Math.max(0, Math.floor(minGravityRotations)),
    requiredZone: hasZone ? { ...requiredZone } : null,
    active: isActive,
    activated: false,
    activationCount: 0,
    state: STATE_DORMANT,
    metCount: 0,
    totalCount,
    conditions: { ...initialConditions },
    initial: Object.freeze({
      active: isActive,
      state: STATE_DORMANT,
      activated: false,
      activationCount: 0,
    }),
  };
}

function emptyConditionSnapshot(mechanism) {
  const base = {
    opticalAligned: false,
    escapementActivated: false,
    gravityAligned: false,
  };
  if (mechanism?.requiredZone) {
    base.counterweightSeated = false;
  }
  return base;
}

/**
 * Deterministically evaluates all puzzle conditions on the master mechanism.
 * Only activates when every required condition is simultaneously satisfied.
 *
 * @param {ReturnType<typeof createMasterMechanism>} mechanism
 * @param {{
 *   receivers?: Array,
 *   escapements?: Array,
 *   gravityState?: { direction?: number, rotationCount?: number },
 *   state?: { gravityDirection?: number, actions?: number },
 *   gravityBody?: { x?: number, y?: number } | null,
 *   trace?: { illuminatedReceiverIds?: Array<string> } | null
 * } | null} context
 */
export function evaluateMasterMechanism(mechanism, context) {
  if (!mechanism || !mechanism.active || !context || typeof context !== 'object') {
    if (mechanism && !mechanism.activated) {
      mechanism.activated = false;
      mechanism.state = STATE_DORMANT;
      mechanism.metCount = 0;
      mechanism.conditions = emptyConditionSnapshot(mechanism);
    }
    return {
      activated: Boolean(mechanism?.activated),
      justActivated: false,
      activationCount: mechanism?.activationCount ?? 0,
      state: mechanism?.activated ? STATE_ACTIVATED : STATE_DORMANT,
      metCount: mechanism?.activated ? mechanism.metCount : 0,
      totalCount: mechanism?.totalCount ?? 0,
      conditions: mechanism?.activated
        ? { ...mechanism.conditions }
        : emptyConditionSnapshot(mechanism),
    };
  }

  // Once activated, preserve latched state and trigger activationCount only once
  if (mechanism.activated) {
    return {
      activated: true,
      justActivated: false,
      activationCount: mechanism.activationCount ?? 1,
      state: STATE_ACTIVATED,
      metCount: mechanism.totalCount,
      totalCount: mechanism.totalCount,
      conditions: { ...mechanism.conditions },
    };
  }

  const receivers = Array.isArray(context.receivers) ? context.receivers : [];
  const escapements = Array.isArray(context.escapements) ? context.escapements : [];

  // 1. Optical alignment condition
  const targetReceiver = receivers.find(
    (r) => r && r.id === mechanism.requiredReceiverId && r.active !== false
  );
  const traceHits = context.trace?.illuminatedReceiverIds;
  const traceMatched = Array.isArray(traceHits)
    ? traceHits.includes(mechanism.requiredReceiverId)
    : true;
  const opticalAligned = Boolean(targetReceiver?.illuminated && traceMatched);

  // 2. Escapement-pallet condition
  const escapementActivated =
    mechanism.requiredEscapementIds.length > 0 &&
    mechanism.requiredEscapementIds.every((reqId) => {
      const esc = escapements.find((e) => e && e.id === reqId && e.active !== false);
      return Boolean(esc && esc.state === 'exit-released');
    });

  // 3. Four-direction gravity synchronization condition
  const gravityDir =
    context.gravityState?.direction ?? context.state?.gravityDirection ?? null;
  const rotationCount =
    context.gravityState?.rotationCount ??
    Math.floor(Math.max(0, context.state?.actions ?? 0) / 5);
  const gravityAligned =
    Number.isInteger(gravityDir) &&
    gravityDir === mechanism.requiredGravityDirection &&
    rotationCount >= mechanism.minGravityRotations;

  const conditions = {
    opticalAligned,
    escapementActivated,
    gravityAligned,
  };

  // 4. Optional counterweight zone seating condition
  if (mechanism.requiredZone) {
    const body = context.gravityBody;
    const seated = Boolean(
      body &&
        Number.isFinite(body.x) &&
        Number.isFinite(body.y) &&
        Math.hypot(body.x - mechanism.requiredZone.x, body.y - mechanism.requiredZone.y) <=
          mechanism.requiredZone.radius
    );
    conditions.counterweightSeated = seated;
  }

  const values = Object.values(conditions);
  const metCount = values.filter(Boolean).length;
  const totalCount = values.length;
  const allMet = totalCount > 0 && metCount === totalCount;

  mechanism.conditions = conditions;
  mechanism.metCount = metCount;
  mechanism.totalCount = totalCount;
  if (allMet) {
    mechanism.activated = true;
    mechanism.activationCount = (mechanism.activationCount ?? 0) + 1;
    mechanism.state = STATE_ACTIVATED;
  } else {
    mechanism.activated = false;
    mechanism.state = metCount > 0 ? STATE_CHARGING : STATE_DORMANT;
  }

  return {
    activated: mechanism.activated,
    justActivated: allMet,
    activationCount: mechanism.activationCount,
    state: mechanism.state,
    metCount,
    totalCount,
    conditions: { ...conditions },
  };
}

/**
 * Restores a master mechanism cleanly to its initial dormant state.
 *
 * @param {ReturnType<typeof createMasterMechanism> | null | undefined} mechanism
 */
export function resetMasterMechanism(mechanism) {
  if (!mechanism) {
    return mechanism;
  }
  mechanism.active = mechanism.initial?.active ?? true;
  mechanism.activated = false;
  mechanism.activationCount = 0;
  mechanism.state = STATE_DORMANT;
  mechanism.metCount = 0;
  mechanism.conditions = emptyConditionSnapshot(mechanism);
  return mechanism;
}
