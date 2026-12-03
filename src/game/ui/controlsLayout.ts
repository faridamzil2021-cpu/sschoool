export type TouchControlId =
  | 'stick'
  | 'interact'
  | 'jump'
  | 'crouch'
  | 'flashlight'
  | 'phone'
  | 'medkit';

export interface ControlPosition {
  x: number;
  y: number;
}

export interface TouchControlsConfig {
  opacity: number; // 0.25 .. 1.0
  positions: Record<TouchControlId, ControlPosition>;
}

export const TOUCH_CONTROL_SIZES: Record<TouchControlId, { w: number; h: number }> = {
  stick: { w: 92, h: 92 },
  interact: { w: 44, h: 44 },
  jump: { w: 44, h: 44 },
  crouch: { w: 44, h: 44 },
  flashlight: { w: 44, h: 44 },
  phone: { w: 40, h: 40 },
  medkit: { w: 40, h: 40 },
};

export const DEFAULT_TOUCH_CONTROLS_CONFIG: TouchControlsConfig = {
  opacity: 0.85,
  positions: {
    stick: { x: 14, y: 614 },
    interact: { x: 1170, y: 614 },
    jump: { x: 1222, y: 614 },
    crouch: { x: 1170, y: 664 },
    flashlight: { x: 1222, y: 664 },
    medkit: { x: 1122, y: 616 },
    phone: { x: 1122, y: 666 },
  },
};

const STORAGE_KEY = 'snake_school_touch_controls_v1';

export function clampControlPosition(id: TouchControlId, pos: ControlPosition): ControlPosition {
  const size = TOUCH_CONTROL_SIZES[id];
  return {
    x: Math.round(Math.max(6, Math.min(1280 - size.w - 6, pos.x))),
    y: Math.round(Math.max(48, Math.min(720 - size.h - 6, pos.y))),
  };
}

export function cloneDefaultTouchControlsConfig(): TouchControlsConfig {
  return {
    opacity: DEFAULT_TOUCH_CONTROLS_CONFIG.opacity,
    positions: {
      stick: { ...DEFAULT_TOUCH_CONTROLS_CONFIG.positions.stick },
      interact: { ...DEFAULT_TOUCH_CONTROLS_CONFIG.positions.interact },
      jump: { ...DEFAULT_TOUCH_CONTROLS_CONFIG.positions.jump },
      crouch: { ...DEFAULT_TOUCH_CONTROLS_CONFIG.positions.crouch },
      flashlight: { ...DEFAULT_TOUCH_CONTROLS_CONFIG.positions.flashlight },
      phone: { ...DEFAULT_TOUCH_CONTROLS_CONFIG.positions.phone },
      medkit: { ...DEFAULT_TOUCH_CONTROLS_CONFIG.positions.medkit },
    },
  };
}

export function loadTouchControlsConfig(): TouchControlsConfig {
  const fallback = cloneDefaultTouchControlsConfig();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<TouchControlsConfig>;
    const opacity =
      typeof parsed.opacity === 'number' && Number.isFinite(parsed.opacity)
        ? Math.max(0.25, Math.min(1, parsed.opacity))
        : fallback.opacity;
    const positions = { ...fallback.positions };
    if (parsed.positions && typeof parsed.positions === 'object') {
      (Object.keys(fallback.positions) as TouchControlId[]).forEach((id) => {
        const candidate = parsed.positions?.[id];
        if (
          candidate &&
          typeof candidate.x === 'number' &&
          typeof candidate.y === 'number' &&
          Number.isFinite(candidate.x) &&
          Number.isFinite(candidate.y)
        ) {
          positions[id] = clampControlPosition(id, candidate);
        }
      });
    }
    return { opacity, positions };
  } catch {
    return fallback;
  }
}

export function saveTouchControlsConfig(cfg: TouchControlsConfig): TouchControlsConfig {
  const normalized: TouchControlsConfig = {
    opacity: Math.max(0.25, Math.min(1, cfg.opacity)),
    positions: {
      stick: clampControlPosition('stick', cfg.positions.stick),
      interact: clampControlPosition('interact', cfg.positions.interact),
      jump: clampControlPosition('jump', cfg.positions.jump),
      crouch: clampControlPosition('crouch', cfg.positions.crouch),
      flashlight: clampControlPosition('flashlight', cfg.positions.flashlight),
      phone: clampControlPosition('phone', cfg.positions.phone),
      medkit: clampControlPosition('medkit', cfg.positions.medkit),
    },
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage quota failures
    }
  }
  return normalized;
}

export function resetTouchControlsConfig(): TouchControlsConfig {
  const fresh = cloneDefaultTouchControlsConfig();
  return saveTouchControlsConfig(fresh);
}
