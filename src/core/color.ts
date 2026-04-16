// export interface RGB {
//   r: number;
//   g: number;
//   b: number;
// }

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface HSL {
  h: number;
  s: number;
  l: number;
}

export const isHSL = (color: any): color is HSL => 'h' in color && 's' in color && 'l' in color;
// export const IsRGB = (color: any): color is RGB => 'r' in color && 'g' in color && 'b' in color;
export const IsRGBA = (color: any): color is RGBA => 'r' in color && 'g' in color && 'b' in color && 'a' in color;

export function parseColor(color: string): RGBA | HSL | null {
  if (!color) return {r: 0, g: 0, b: 0, a: 0};
  if (color.startsWith('#')) {
    color = color.slice(1);
    let r, g, b, a = 255;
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
  } else if (color.startsWith('rgb')) {
    const rgbMatch = color.match(/^rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
    if (rgbMatch) {
      return {
        r: parseInt(rgbMatch[1]!, 10),
        g: parseInt(rgbMatch[2]!, 10),
        b: parseInt(rgbMatch[3]!, 10),
        a: 255
      };
    }
  } else if (color.startsWith('rgba')) {
    const rgbaMatch = color.match(/^rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)$/i);
    if (rgbaMatch) {
      return {
        r: parseInt(rgbaMatch[1]!, 10),
        g: parseInt(rgbaMatch[2]!, 10),
        b: parseInt(rgbaMatch[3]!, 10),
        a: rgbaMatch[4] ? parseFloat(rgbaMatch[4]!) : 255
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

export function toHex(n: number): string {
  return Math.floor(n).toString(16).padStart(2, '0');
}

export function rgbToString(color: RGBA | HSL): string {
  if (isHSL(color)) {
    return `hsl(${Math.floor(color.h)}, ${Math.floor(color.s)}, ${Math.floor(color.l)})`;
  }
  return `#${toHex(color.r % 256)}${toHex(color.g % 256)}${toHex(color.b % 256)}${toHex(color.a % 256)}`;
}

export function lerpColor(from: string, to: string, progress: number): string {
  const fromColor = parseColor(from);
  const toColor = parseColor(to);
  // console.log('lerpColor', from, fromColor, to, toColor, progress);

  if (!fromColor || !toColor) {
    return progress < 0.5 ? from : to;
  }
  if (isHSL(fromColor) && isHSL(toColor)) {
    const h = fromColor.h + (toColor.h - fromColor.h) * progress;
    const s = fromColor.s + (toColor.s - fromColor.s) * progress;
    const l = fromColor.l + (toColor.l - fromColor.l) * progress;
    return rgbToString({ h, s, l });
  } else if (IsRGBA(fromColor) && IsRGBA(toColor)) {
    const r = fromColor.r + (toColor.r - fromColor.r) * progress;
    const g = fromColor.g + (toColor.g - fromColor.g) * progress;
    const b = fromColor.b + (toColor.b - fromColor.b) * progress;
    const a = ('a' in fromColor ? fromColor.a : 1) + (('a' in toColor ? toColor.a : 1) - ('a' in fromColor ? fromColor.a : 1)) * progress;
    const tmpColor = rgbToString({ r, g, b, a });
    // console.log('lerpColor', r, g, b, a, tmpColor);
    return tmpColor;
  }
  return '';
}

export function isColorValue(value: any): boolean {
  if (typeof value !== 'string') return false;
  return /^#/.test(value) || /^rgb/.test(value) || /^hsl/.test(value);
}
