import { Cache } from './cache';

export interface PathAABB {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface ParsedPath {
  path2D: Path2D;
  aabb: PathAABB | undefined;
}

type PathCommandType = 'M' | 'L' | 'H' | 'V' | 'C' | 'S' | 'Q' | 'T' | 'A' | 'Z';

interface ParsedCommand {
  type: PathCommandType;
  params: number[];
}

export class PathParser {
  private cache: Cache<ParsedPath>;

  constructor() {
    this.cache = new Cache<ParsedPath>({ defaultTTL: 300000 });
  }

  parse(d: string, dpr: number = 1, isApproximate: boolean = true): ParsedPath {
    d = d.toUpperCase();
    const key = `${d}_${dpr}_${isApproximate}`;

    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const result = this.doParse(d, dpr, isApproximate);
    this.cache.set(key, result);
    return result;
  }

  private doParse(d: string, dpr: number, isApproximate: boolean): ParsedPath {
    const commands = this.tokenize(d);
    if (commands.length === 0) {
      return { path2D: new Path2D(), aabb: undefined };
    }

    const path = new Path2D();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const updateBounds = (x: number, y: number) => {
      const sx = pixelSnap(x, dpr);
      const sy = pixelSnap(y, dpr);
      minX = Math.min(minX, sx);
      minY = Math.min(minY, sy);
      maxX = Math.max(maxX, sx);
      maxY = Math.max(maxY, sy);
    };

    let currentX = 0;
    let currentY = 0;
    let startX = 0;
    let startY = 0;
    let lastControlX = 0;
    let lastControlY = 0;
    let cp1x = 0, cp1y = 0;
    let tp1x = 0, tp1y = 0;

    for (const cmd of commands) {
      const params = cmd.params.map(p => pixelSnap(p, dpr));

      switch (cmd.type) {
        case 'M':
          currentX = params[0]!;
          currentY = params[1]!;
          startX = currentX;
          startY = currentY;
          path.moveTo(currentX, currentY);
          updateBounds(currentX, currentY);
          break;
        case 'L':
          currentX = params[0]!;
          currentY = params[1]!;
          path.lineTo(currentX, currentY);
          updateBounds(currentX, currentY);
          break;
        case 'H':
          currentX = params[0]!;
          path.lineTo(currentX, currentY);
          updateBounds(currentX, currentY);
          break;
        case 'V':
          currentY = params[0]!;
          path.lineTo(currentX, currentY);
          updateBounds(currentX, currentY);
          break;
        case 'C':
          path.bezierCurveTo(params[0]!, params[1]!, params[2]!, params[3]!, params[4]!, params[5]!);
          if (isApproximate) {
            this.updateCubicBoundsApprox(currentX, currentY, params[0]!, params[1]!, params[2]!, params[3]!, params[4]!, params[5]!, updateBounds);
          } else {
            this.updateCubicBounds(currentX, currentY, params[0]!, params[1]!, params[2]!, params[3]!, params[4]!, params[5]!, updateBounds);
          }
          lastControlX = params[2]!;
          lastControlY = params[3]!;
          currentX = params[4]!;
          currentY = params[5]!;
          break;
        case 'S':
          cp1x = currentX + (currentX - lastControlX);
          cp1y = currentY + (currentY - lastControlY);
          path.bezierCurveTo(cp1x, cp1y, params[0]!, params[1]!, params[2]!, params[3]!);
          if (isApproximate) {
            this.updateCubicBoundsApprox(currentX, currentY, cp1x, cp1y, params[0]!, params[1]!, params[2]!, params[3]!, updateBounds);
          } else {
            this.updateCubicBounds(currentX, currentY, cp1x, cp1y, params[0]!, params[1]!, params[2]!, params[3]!, updateBounds);
          }
          lastControlX = params[0]!;
          lastControlY = params[1]!;
          currentX = params[2]!;
          currentY = params[3]!;
          break;
        case 'Q':
          path.quadraticCurveTo(params[0]!, params[1]!, params[2]!, params[3]!);
          if (isApproximate) {
            this.updateQuadraticBoundsApprox(currentX, currentY, params[0]!, params[1]!, params[2]!, params[3]!, updateBounds);
          } else {
            this.updateQuadraticBounds(currentX, currentY, params[0]!, params[1]!, params[2]!, params[3]!, updateBounds);
          }
          lastControlX = params[0]!;
          lastControlY = params[1]!;
          currentX = params[2]!;
          currentY = params[3]!;
          break;
        case 'T':
          tp1x = currentX + (currentX - lastControlX);
          tp1y = currentY + (currentY - lastControlY);
          path.quadraticCurveTo(tp1x, tp1y, params[0]!, params[1]!);
          if (isApproximate) {
            this.updateQuadraticBoundsApprox(currentX, currentY, tp1x, tp1y, params[0]!, params[1]!, updateBounds);
          } else {
            this.updateQuadraticBounds(currentX, currentY, tp1x, tp1y, params[0]!, params[1]!, updateBounds);
          }
          lastControlX = tp1x;
          lastControlY = tp1y;
          currentX = params[0]!;
          currentY = params[1]!;
          break;
        case 'A':
          const rx = params[0]!;
          const ry = params[1]!;
          const rotation = params[2]!;
          const largeArcFlag = params[3]!;
          const sweepFlag = params[4]!;
          const endX = params.length >= 7 ? params[5]! : currentX;
          const endY = params.length >= 7 ? params[6]! : currentY;

          const arcStartX = currentX;
          const arcStartY = currentY;

          const center = this.calculateArcCenter(
            arcStartX, arcStartY, endX, endY, rx, ry, rotation, largeArcFlag === 1, sweepFlag === 1
          );

          if (!center) {
            path.lineTo(endX, endY);
          } else {
            const startAngle = Math.atan2(arcStartY - center.y, arcStartX - center.x);
            const endAngle = Math.atan2(endY - center.y, endX - center.x);
            const counterClockwise = sweepFlag === 0;

            path.ellipse(
              center.x, center.y, rx, ry,
              rotation * Math.PI / 180,
              startAngle, endAngle, counterClockwise
            );

            if (isApproximate) {
              this.updateArcBoundsApprox(center.x, center.y, rx, ry, updateBounds);
            } else {
              this.updateArcBounds(center.x, center.y, rx, ry, startAngle, endAngle, counterClockwise, updateBounds);
            }
          }

          currentX = endX;
          currentY = endY;
          break;
        case 'Z':
          path.closePath();
          currentX = startX;
          currentY = startY;
          break;
      }
    }

    const aabb = minX === Infinity || minY === Infinity
      ? undefined
      : { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };

    return { path2D: path, aabb };
  }

  private tokenize(d: string): ParsedCommand[] {
    const commands: ParsedCommand[] = [];
    const upperD = d.toUpperCase();
    const regex = /([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/g;

    for (const match of upperD.matchAll(regex)) {
      const type = match[1] as PathCommandType;
      const paramsStr = match[2]?.trim();
      if (paramsStr) {
        const params = paramsStr.match(/-?[\d.]+(?:e[-+]?\d+)?/gi);
        if (params) {
          const numbers = params.map(p => parseFloat(p));
          commands.push({ type, params: numbers });
        }
      } else {
        commands.push({ type, params: [] });
      }
    }

    return commands;
  }

  private updateQuadraticBounds(
    startX: number,
    startY: number,
    cpX: number,
    cpY: number,
    endX: number,
    endY: number,
    updateBounds: (x: number, y: number) => void
  ): void {
    updateBounds(startX, startY);
    updateBounds(endX, endY);

    const denominatorX = startX - 2 * cpX + endX;
    if (denominatorX !== 0) {
      const tX = (startX - cpX) / denominatorX;
      if (tX > 0 && tX < 1) {
        const x = Math.pow(1 - tX, 2) * startX + 2 * (1 - tX) * tX * cpX + Math.pow(tX, 2) * endX;
        const y = Math.pow(1 - tX, 2) * startY + 2 * (1 - tX) * tX * cpY + Math.pow(tX, 2) * endY;
        updateBounds(x, y);
      }
    }

    const denominatorY = startY - 2 * cpY + endY;
    if (denominatorY !== 0) {
      const tY = (startY - cpY) / denominatorY;
      if (tY > 0 && tY < 1) {
        const x = Math.pow(1 - tY, 2) * startX + 2 * (1 - tY) * tY * cpX + Math.pow(tY, 2) * endX;
        const y = Math.pow(1 - tY, 2) * startY + 2 * (1 - tY) * tY * cpY + Math.pow(tY, 2) * endY;
        updateBounds(x, y);
      }
    }
  }

  private updateCubicBounds(
    startX: number,
    startY: number,
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    endX: number,
    endY: number,
    updateBounds: (x: number, y: number) => void
  ): void {
    updateBounds(startX, startY);
    updateBounds(endX, endY);

    const solveCubic = (a: number, b: number, c: number, d: number): number[] => {
      if (a === 0) return solveQuadratic(b, c, d);
      const p = (3 * b * a - b * b) / (9 * a * a);
      const q = (2 * b * b * b - 9 * a * b * c + 27 * a * a * d) / (27 * a * a * a);
      const discriminant = p * p * p + q * q;
      if (discriminant > 0) {
        const u = Math.cbrt(-q + Math.sqrt(discriminant));
        const v = Math.cbrt(-q - Math.sqrt(discriminant));
        return [u + v - b / (3 * a)];
      } else if (discriminant === 0) {
        if (p === 0 && q === 0) {
          return [-b / (3 * a)];
        }
        return [2 * Math.cbrt(-q) - b / (3 * a), -Math.cbrt(-q) - b / (3 * a)];
      } else {
        const angle = Math.acos(-q / Math.sqrt(-p * p * p));
        const r = 2 * Math.sqrt(-p);
        return [
          r * Math.cos(angle / 3) - b / (3 * a),
          r * Math.cos((angle + 2 * Math.PI) / 3) - b / (3 * a),
          r * Math.cos((angle + 4 * Math.PI) / 3) - b / (3 * a)
        ];
      }
    };

    const solveQuadratic = (a: number, b: number, c: number): number[] => {
      const discriminant = b * b - 4 * a * c;
      if (discriminant < 0) return [];
      if (discriminant === 0) return [-b / (2 * a)];
      return [(-b + Math.sqrt(discriminant)) / (2 * a), (-b - Math.sqrt(discriminant)) / (2 * a)];
    };

    const bezierX = (t: number) => Math.pow(1 - t, 3) * startX + 3 * Math.pow(1 - t, 2) * t * cp1x + 3 * (1 - t) * Math.pow(t, 2) * cp2x + Math.pow(t, 3) * endX;
    const bezierY = (t: number) => Math.pow(1 - t, 3) * startY + 3 * Math.pow(1 - t, 2) * t * cp1y + 3 * (1 - t) * Math.pow(t, 2) * cp2y + Math.pow(t, 3) * endY;

    const rootsX = solveCubic(3 * (endX - 3 * cp2x + 3 * cp1x - startX), 6 * (cp2x - 2 * cp1x + startX), 3 * (cp1x - startX), startX - cp1x);
    const rootsY = solveCubic(3 * (endY - 3 * cp2y + 3 * cp1y - startY), 6 * (cp2y - 2 * cp1y + startY), 3 * (cp1y - startY), startY - cp1y);

    for (const t of rootsX) {
      if (t > 0 && t < 1) {
        updateBounds(bezierX(t), bezierY(t));
      }
    }
    for (const t of rootsY) {
      if (t > 0 && t < 1) {
        updateBounds(bezierX(t), bezierY(t));
      }
    }
  }

  private updateArcBounds(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    startAngle: number,
    endAngle: number,
    counterClockwise: boolean,
    updateBounds: (x: number, y: number) => void
  ): void {
    let start = startAngle;
    let end = endAngle;

    while (start < 0) {
      start += 2 * Math.PI;
      end += 2 * Math.PI;
    }

    if (end - start >= 2 * Math.PI) {
      updateBounds(cx - rx, cy - ry);
      updateBounds(cx + rx, cy + ry);
      return;
    }

    const checkAngle = (angle: number) => {
      while (angle < 0) angle += 2 * Math.PI;
      while (angle > 2 * Math.PI) angle -= 2 * Math.PI;
      return angle;
    };

    const angles = [start, end];
    for (let i = 0; i < 4; i++) {
      const quadrantAngle = i * Math.PI / 2;
      if (checkAngle(start) <= quadrantAngle && checkAngle(end) > quadrantAngle) {
        angles.push(quadrantAngle);
      }
    }

    for (const angle of angles) {
      const normalizedAngle = checkAngle(angle);
      const x = cx + rx * Math.cos(normalizedAngle);
      const y = cy + ry * Math.sin(normalizedAngle);
      updateBounds(x, y);
    }
  }

  private updateCubicBoundsApprox(
    startX: number,
    startY: number,
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    endX: number,
    endY: number,
    updateBounds: (x: number, y: number) => void
  ): void {
    updateBounds(startX, startY);
    updateBounds(endX, endY);
    updateBounds(cp1x, cp1y);
    updateBounds(cp2x, cp2y);
  }

  private updateQuadraticBoundsApprox(
    startX: number,
    startY: number,
    cpX: number,
    cpY: number,
    endX: number,
    endY: number,
    updateBounds: (x: number, y: number) => void
  ): void {
    updateBounds(startX, startY);
    updateBounds(endX, endY);
    updateBounds(cpX, cpY);
  }

  private updateArcBoundsApprox(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    updateBounds: (x: number, y: number) => void
  ): void {
    updateBounds(cx - rx, cy - ry);
    updateBounds(cx + rx, cy + ry);
    updateBounds(cx, cy - ry);
    updateBounds(cx, cy + ry);
  }

  private normalizeAngle(angle: number): number {
    while (angle < -Math.PI) {
      angle += 2 * Math.PI;
    }
    while (angle > Math.PI) {
      angle -= 2 * Math.PI;
    }
    return angle;
  }

  private calculateArcCenter(
    x1: number, y1: number,
    x2: number, y2: number,
    rx: number, ry: number,
    angle: number,
    largeArc: boolean,
    sweep: boolean
  ): { x: number, y: number } | null {
    const rad = angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const dx = (x1 - x2) / 2;
    const dy = (y1 - y2) / 2;

    const x1p = cos * dx + sin * dy;
    const y1p = -sin * dx + cos * dy;

    let r = rx * ry;
    let r2 = rx * rx - ry * ry;
    let xp = x1p * x1p;
    let yp = y1p * y1p;

    let radicand = r * (xp + yp) - r2 * xp - r2 * yp;
    if (radicand < 0) {
      radicand = 0;
    } else {
      radicand = Math.sqrt(radicand / (r2 * r2));
    }

    if (largeArc === sweep) {
      radicand = -radicand;
    }

    const cxp = (r2 * x1p + rx * ry * y1p) / (r2 * xp + r2 * yp);
    const cyp = (-rx * ry * x1p + r2 * y1p) / (r2 * xp + r2 * yp);

    const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
    const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;

    return { x: cx, y: cy };
  }
}

function pixelSnap(size: number, dpr: number): number {
  return Math.round(size * dpr) / dpr;
}

export const pathParser = new PathParser();
