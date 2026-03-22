export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface RGBA extends RGB {
  a: number;
}

export interface HSL {
  h: number;
  s: number;
  l: number;
}

export const isHSL = (color: any): color is HSL => 'h' in color && 's' in color && 'l' in color;
export const IsRGB = (color: any): color is RGB => 'r' in color && 'g' in color && 'b' in color;
export const IsRGBA = (color: any): color is RGBA => IsRGB(color) && 'a' in color;

export function parseColor(color: string): RGB | RGBA | HSL | null {
  if (!color) return null;
  if (color.startsWith('#')) {
    color = color.slice(1);
    let r, g, b, a = 1;
    switch (color.length) {
      case 8:
        r = parseInt(color.slice(0, 2), 16);
        g = parseInt(color.slice(2, 4), 16);
        b = parseInt(color.slice(4, 6), 16);
        a = parseInt(color.slice(6, 8), 16);
        return { r, g, b, a };
      case 4:
        r = parseInt(color[0]! + color[0]!, 16);
        g = parseInt(color[1]! + color[1]!, 16);
        b = parseInt(color[2]! + color[2]!, 16);
        a = parseInt(color[3]! + color[3]!, 16);
        return { r, g, b, a };
      case 6:
        r = parseInt(color.slice(0, 2), 16);
        g = parseInt(color.slice(2, 4), 16);
        b = parseInt(color.slice(4, 6), 16);
        return { r, g, b, a };
      case 3:
        r = parseInt(color[0]! + color[0]!, 16);
        g = parseInt(color[1]! + color[1]!, 16);
        b = parseInt(color[2]! + color[2]!, 16);
        return { r, g, b, a };
      default:
        return null;
    }
  } else if (color.startsWith('rgba')) {
    const rgbMatch = color.match(/^rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
    if (rgbMatch) {
      return {
        r: parseInt(rgbMatch[1]!, 10),
        g: parseInt(rgbMatch[2]!, 10),
        b: parseInt(rgbMatch[3]!, 10),
        a: 1
      };
    }
  } else if (color.startsWith('rgba')) {
    const rgbaMatch = color.match(/^rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)$/i);
    if (rgbaMatch) {
      return {
        r: parseInt(rgbaMatch[1]!, 10),
        g: parseInt(rgbaMatch[2]!, 10),
        b: parseInt(rgbaMatch[3]!, 10),
        a: rgbaMatch[4] ? parseFloat(rgbaMatch[4]!) : 1
      };
    }
  } else if (color.startsWith('hsl')) {
    const hslMatch = color.match(/^hsl\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
    if (hslMatch) {
      return {
        h: parseInt(hslMatch[1]!, 10),
        s: parseInt(hslMatch[2]!, 10),
        l: parseInt(hslMatch[3]!, 10),
      };
    }
  }

  return null;
}

export function rgbToString(color: RGB | RGBA | HSL): string {
  if ('a' in color && color.a < 1) {
    return `rgba(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}, ${color.a.toFixed(2)})`;
  } else if (isHSL(color)) {
    return `hsl(${Math.round(color.h)}, ${Math.round(color.s)}, ${Math.round(color.l)})`;
  }
  const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`;
}

export function lerpColor(from: string, to: string, progress: number): string {
  const fromColor = parseColor(from);
  const toColor = parseColor(to);

  if (!fromColor || !toColor) {
    return progress < 0.5 ? from : to;
  }
  if (isHSL(fromColor) && isHSL(toColor)) {
    const h = fromColor.h + (toColor.h - fromColor.h) * progress;
    const s = fromColor.s + (toColor.s - fromColor.s) * progress;
    const l = fromColor.l + (toColor.l - fromColor.l) * progress;
    return rgbToString({ h, s, l });
  } else if (IsRGB(fromColor) && IsRGB(toColor)) {
    const r = fromColor.r + (toColor.r - fromColor.r) * progress;
    const g = fromColor.g + (toColor.g - fromColor.g) * progress;
    const b = fromColor.b + (toColor.b - fromColor.b) * progress;
    const a = ('a' in fromColor ? fromColor.a : 1) + (('a' in toColor ? toColor.a : 1) - ('a' in fromColor ? fromColor.a : 1)) * progress;
    return rgbToString({ r, g, b, a });
  }
  return '';
}

export function isColorValue(value: any): boolean {
  if (typeof value !== 'string') return false;
  return /^#/.test(value) || /^rgb/.test(value) || /^hsl/.test(value);
}
