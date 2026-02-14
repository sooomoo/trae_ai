/**
 * Animation easing functions with LUT (Look-Up Table) for better performance
 */

// LUT size - higher values provide more accuracy but use more memory
const LUT_SIZE = 1024;

// Easing function type
type EasingFunction = (t: number) => number;

// Easing function interface with LUT
export interface Easing {
  // Get eased value for a given progress (0-1)
  getValue(t: number): number;
}

// Base easing class with LUT implementation
abstract class BaseEasing implements Easing {
  protected lut: number[];

  constructor(easingFn: EasingFunction) {
    // Precompute LUT
    this.lut = new Array(LUT_SIZE);
    for (let i = 0; i < LUT_SIZE; i++) {
      const t = i / (LUT_SIZE - 1);
      this.lut[i] = easingFn(t);
    }
  }

  /**
   * Get eased value from LUT
   * @param t Progress value between 0 and 1
   */
  getValue(t: number): number {
    // Clamp t to [0, 1]
    t = Math.max(0, Math.min(1, t));
    
    // Calculate index in LUT
    const index = Math.round(t * (LUT_SIZE - 1));
    
    // Return value from LUT
    return this.lut[index];
  }
}

// Linear easing
export class LinearEasing extends BaseEasing {
  constructor() {
    super((t) => t);
  }
}

// EaseInSine
export class EaseInSine extends BaseEasing {
  constructor() {
    super((t) => 1 - Math.cos((t * Math.PI) / 2));
  }
}

// EaseOutSine
export class EaseOutSine extends BaseEasing {
  constructor() {
    super((t) => Math.sin((t * Math.PI) / 2));
  }
}

// EaseInOutSine
export class EaseInOutSine extends BaseEasing {
  constructor() {
    super((t) => -(Math.cos(Math.PI * t) - 1) / 2);
  }
}

// EaseInQuad
export class EaseInQuad extends BaseEasing {
  constructor() {
    super((t) => t * t);
  }
}

// EaseOutQuad
export class EaseOutQuad extends BaseEasing {
  constructor() {
    super((t) => 1 - (1 - t) * (1 - t));
  }
}

// EaseInOutQuad
export class EaseInOutQuad extends BaseEasing {
  constructor() {
    super((t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  }
}

// EaseInCubic
export class EaseInCubic extends BaseEasing {
  constructor() {
    super((t) => t * t * t);
  }
}

// EaseOutCubic
export class EaseOutCubic extends BaseEasing {
  constructor() {
    super((t) => 1 - Math.pow(1 - t, 3));
  }
}

// EaseInOutCubic
export class EaseInOutCubic extends BaseEasing {
  constructor() {
    super((t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  }
}

// EaseInExpo
export class EaseInExpo extends BaseEasing {
  constructor() {
    super((t) => t === 0 ? 0 : Math.pow(2, 10 * t - 10));
  }
}

// EaseOutExpo
export class EaseOutExpo extends BaseEasing {
  constructor() {
    super((t) => t === 1 ? 1 : 1 - Math.pow(2, -10 * t));
  }
}

// EaseInOutExpo
export class EaseInOutExpo extends BaseEasing {
  constructor() {
    super((t) => {
      if (t === 0) return 0;
      if (t === 1) return 1;
      return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
    });
  }
}

// Elastic easing (橡皮筋效果)
export class EaseOutElastic extends BaseEasing {
  constructor() {
    super((t) => {
      if (t === 0) return 0;
      if (t === 1) return 1;
      const c4 = (2 * Math.PI) / 3;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
    });
  }
}

// Easing function registry
export const easingFunctions = {
  linear: new LinearEasing(),
  easeInSine: new EaseInSine(),
  easeOutSine: new EaseOutSine(),
  easeInOutSine: new EaseInOutSine(),
  easeInQuad: new EaseInQuad(),
  easeOutQuad: new EaseOutQuad(),
  easeInOutQuad: new EaseInOutQuad(),
  easeInCubic: new EaseInCubic(),
  easeOutCubic: new EaseOutCubic(),
  easeInOutCubic: new EaseInOutCubic(),
  easeInExpo: new EaseInExpo(),
  easeOutExpo: new EaseOutExpo(),
  easeInOutExpo: new EaseInOutExpo(),
  easeOutElastic: new EaseOutElastic()
};

// Get easing function by name
export function getEasing(name: string): Easing {
  return easingFunctions[name as keyof typeof easingFunctions] || easingFunctions.linear;
}

// Easing function names
export type EasingName = keyof typeof easingFunctions;
