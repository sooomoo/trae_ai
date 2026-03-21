import type { Renderer, RendererInitOptions } from './canvas.render';
import type { Element, RectElement, TextElement, LineElement, PathElement } from './canvas.share';
import { ElementType } from './canvas.share';

type CanvasType = HTMLCanvasElement | OffscreenCanvas;
type ContextType = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

interface TextMeasurement {
  text: string;
  width: number;
  metrics: TextMetrics;
}

interface CachedTextResult {
  measurements: TextMeasurement[];
  maxLines: number | undefined;
}

/**
 * 2D Renderer implementation using Canvas 2D context
 */
export class Renderer2D implements Renderer {
  private canvas: CanvasType | null = null;
  private ctx: ContextType | null = null;
  private dpr: number = 1;
  private width: number = 0;
  private height: number = 0;
  private defaultFont: string = '16px "Ubuntu Sans Mono", "阿里巴巴普惠体 3.0", "Courier New", monospace';
  private textWrapCache: Map<string, CachedTextResult> = new Map();
  private charWidthCache: Map<string, TextMetrics> = new Map();
  private commonChars: string = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789，。！？；："\'（）【】';
  private ellipsisWidth: number = 0;

  init(canvas: CanvasType, options: RendererInitOptions): Promise<void> {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D context');
    }
    this.ctx = ctx as ContextType;
    this.dpr = options.dpr;
    this.defaultFont = options.font || this.defaultFont;
    this.width = options.width;
    this.height = options.height;

    console.log('2D Renderer initialized with dpr:', options);

    this.ctx.textBaseline = 'top';

    this.resize(options.width, options.height, options.dpr);

    this.preMeasureCommonChars();

    return Promise.resolve();
  }

  /**
   * Pre-measure common characters for faster text wrapping
   */
  private preMeasureCommonChars(): void {
    if (!this.ctx) return;
    this.ctx.font = this.defaultFont;

    for (const char of this.commonChars) {
      this.charWidthCache.set(char, this.ctx.measureText(char));
    }

    this.ellipsisWidth = this.ctx.measureText('...').width;
    console.log('Pre-measured common characters:', this.charWidthCache);
  }

  /**
   * Clear the canvas
   */
  clear(): void {
    if (!this.ctx || !this.canvas) return;

    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /**
   * Resize the canvas
   */
  resize(width: number, height: number, dpr: number): void {
    if (!this.ctx || !this.canvas) return;

    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = width * dpr;
    this.canvas.height = height * dpr;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /**
   * Destroy the renderer
   */
  destroy(): void {
    this.canvas = null;
    this.ctx = null;
  }

  /**
   * Render elements
   */
  render(elements: Element[]): void {
    if (!this.ctx) return;
    this.clear();

    for (const element of elements) {
      switch (element.type) {
        case ElementType.RECT:
          this.renderRect(element as RectElement);
          break;
        case ElementType.TEXT:
          this.renderText(element as TextElement);
          break;
        case ElementType.LINE:
          this.renderLine(element as LineElement);
          break;
        case ElementType.PATH:
          this.renderPath(element as PathElement);
          break;
      }
    }
  }

  /**
   * Render a rectangle
   */
  private renderRect(element: RectElement): void {
    if (!this.ctx) return;

    const left = (element as any).__renderX ?? element.left ?? 0;
    const top = (element as any).__renderY ?? element.top ?? 0;
    const { width = 0, height = 0, borderRadius, fill, stroke, strokeWidth = 1, opacity = 1 } = element;

    this.ctx.save();
    this.ctx.globalAlpha = opacity;

    if (fill || stroke) {
      this.ctx.beginPath();

      if (borderRadius) {
        this.ctx.roundRect(left, top, width, height, borderRadius)
      } else {
        this.ctx.rect(left, top, width, height);
      }

      if (fill) {
        this.ctx.fillStyle = fill;
        this.ctx.fill();
      }

      if (stroke) {
        this.ctx.strokeStyle = stroke;
        this.ctx.lineWidth = strokeWidth;
        this.ctx.stroke();
      }
    }

    this.ctx.restore();
  }

  /**
   * Render text
   */
  private renderText(element: TextElement): void {
    if (!this.ctx) return;

    const left = (element as any).__renderX ?? element.left ?? 0;
    const top = (element as any).__renderY ?? element.top ?? 0;
    const { text = '', font, fill, stroke, strokeWidth = 1, opacity = 1, textAlign = 'left', textBaseline = 'top', maxWidth, lineHeight, maxLines } = element;

    this.ctx.save();
    this.ctx.globalAlpha = opacity;
    this.ctx.font = font || this.defaultFont;
    this.ctx.textAlign = textAlign;
    this.ctx.textBaseline = textBaseline;

    const { measurements: processedMeasurements } = this.wrapText(text, maxWidth, maxLines);

    const actualLineHeight = lineHeight || parseInt(this.ctx.font) * 1.2;

    let x = left;
    let y = top;

    if (textAlign === 'center') {
      x = left + (maxWidth || this.width - left) / 2;
    } else if (textAlign === 'right') {
      x = left + (maxWidth || this.width - left);
    }

    let lineX = element.isAnimating ? x : Math.round(x);
    let lineY = y;

    for (let i = 0; i < processedMeasurements.length; i++) {
      const line = processedMeasurements[i]?.text || '';

      lineY = y + i * actualLineHeight;
      if (!element.isAnimating) {
        lineY = Math.round(lineY);
      }

      if (stroke) {
        this.ctx.strokeStyle = stroke;
        this.ctx.lineWidth = strokeWidth;
        this.ctx.strokeText(line, lineX, lineY);
      }

      if (fill) {
        this.ctx.fillStyle = fill;
        this.ctx.fillText(line, lineX, lineY);
      }
    }

    this.ctx.restore();
  }

  /**
   * Wrap text to fit max width using binary search for better performance
   */
  private wrapText(text: string, maxWidth?: number, maxLines?: number): CachedTextResult {
    const cacheKey = `${this.defaultFont}-${text}-${maxWidth}-${maxLines}`;
    const cached = this.textWrapCache.get(cacheKey);
    if (cached) return cached;

    if (!maxWidth || !this.ctx) {
      const metrics = this.ctx ? this.ctx.measureText(text) : { width: 0 } as TextMetrics;
      const measurements = [{ text, width: metrics.width, metrics }];
      const result: CachedTextResult = { measurements, maxLines: undefined };
      this.textWrapCache.set(cacheKey, result);
      return result;
    }

    this.ctx.font = this.defaultFont;
    const lines: string[] = [];
    const measurements: TextMeasurement[] = [];
    let remainingText = text;

    while (remainingText.length > 0) {
      const fullWidth = this.ctx.measureText(remainingText).width;

      if (fullWidth <= maxWidth) {
        lines.push(remainingText);
        measurements.push({
          text: remainingText,
          width: fullWidth,
          metrics: this.ctx.measureText(remainingText)
        });
        break;
      }

      const splitIndex = this.binarySearchSplit(remainingText, maxWidth);
      const lineText = remainingText.slice(0, splitIndex);
      lines.push(lineText);
      measurements.push({
        text: lineText,
        width: this.ctx.measureText(lineText).width,
        metrics: this.ctx.measureText(lineText)
      });
      remainingText = remainingText.slice(splitIndex);
    }

    let processedMeasurements = measurements;
    if (maxLines && measurements.length > maxLines) {
      processedMeasurements = measurements.slice(0, maxLines);

      if (processedMeasurements.length > 0) {
        const lastLineIndex = processedMeasurements.length - 1;
        const lastMeasurement = processedMeasurements[lastLineIndex];
        const availableWidth = maxWidth - this.ellipsisWidth;

        if (lastMeasurement && lastMeasurement.width > availableWidth) {
          const lastLine = lastMeasurement.text;
          for (let j = lastLine.length - 1; j >= 0; j--) {
            const clipText = lastLine.slice(0, j);
            const clipWidth = this.ctx.measureText(clipText).width;
            if (clipWidth <= availableWidth) {
              const tmpTxt = clipText + '...';
              processedMeasurements[lastLineIndex] = {
                text: tmpTxt,
                width: this.ctx.measureText(tmpTxt).width,
                metrics: this.ctx.measureText(tmpTxt)
              };
              break;
            }
          }
        }
      }
    }

    const result: CachedTextResult = { measurements: processedMeasurements, maxLines };
    this.textWrapCache.set(cacheKey, result);
    return result;
  }

  private binarySearchSplit(text: string, maxWidth: number): number {
    let low = 0;
    let high = text.length;
    let mid = 0;

    while (low < high) {
      mid = Math.floor((low + high + 1) / 2);
      const testText = text.slice(0, mid);
      const testWidth = this.ctx!.measureText(testText).width;

      if (testWidth <= maxWidth) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }

    return low > 0 ? low : 1;
  }

  /**
   * Render a line
   */
  private renderLine(element: LineElement): void {
    if (!this.ctx || !element.points || element.points.length < 2) return;

    const left = (element as any).__renderX ?? element.left ?? 0;
    const top = (element as any).__renderY ?? element.top ?? 0;
    const { stroke = '#000000', strokeWidth = 1, opacity = 1, lineCap = 'butt', lineJoin = 'miter' } = element;

    this.ctx.save();
    this.ctx.globalAlpha = opacity;
    this.ctx.strokeStyle = stroke;
    this.ctx.lineWidth = strokeWidth;
    this.ctx.lineCap = lineCap;
    this.ctx.lineJoin = lineJoin;

    this.ctx.beginPath();
    const p = new Path2D();

    const [start, ...rest] = element.points;
    p.moveTo(left + start![0], top + start![1]);

    for (const point of rest) {
      p.lineTo(left + point[0]!, top + point[1]!);
    }

    this.ctx.stroke(p);
    this.ctx.restore();
  }

  /**
   * Render a path
   */
  private renderPath(element: PathElement): void {
    if (!this.ctx) return;

    const left = (element as any).__renderX ?? element.left ?? 0;
    const top = (element as any).__renderY ?? element.top ?? 0;
    const { commands, fill, stroke, strokeWidth = 1, opacity = 1, closed = false } = element;

    this.ctx.save();
    this.ctx.globalAlpha = opacity;

    this.ctx.beginPath();
    this.ctx.translate(left, top);
    const p = new Path2D();

    for (const cmd of commands) {
      switch (cmd.type) {
        case 'moveTo':
          p.moveTo(cmd.params[0]!, cmd.params[1]!);
          break;
        case 'lineTo':
          p.lineTo(cmd.params[0]!, cmd.params[1]!);
          break;
        case 'quadraticCurveTo':
          p.quadraticCurveTo(cmd.params[0]!, cmd.params[1]!, cmd.params[2]!, cmd.params[3]!);
          break;
        case 'bezierCurveTo':
          p.bezierCurveTo(cmd.params[0]!, cmd.params[1]!, cmd.params[2]!, cmd.params[3]!, cmd.params[4]!, cmd.params[5]!);
          break;
        case 'arc':
          p.arc(cmd.params[0]!, cmd.params[1]!, cmd.params[2]!, cmd.params[3]!, cmd.params[4]!);
          break;
        case 'arcTo':
          p.arcTo(cmd.params[0]!, cmd.params[1]!, cmd.params[2]!, cmd.params[3]!, cmd.params[4]!);
          break;
      }
    }

    if (closed) {
      p.closePath();
    }

    if (fill && fill !== 'none') {
      this.ctx.fillStyle = fill;
      this.ctx.fill(p);
    }

    if (stroke) {
      this.ctx.strokeStyle = stroke;
      this.ctx.lineWidth = strokeWidth;
      this.ctx.stroke(p);
    }

    this.ctx.restore();
  }
}

/**
 * Create a 2D renderer instance
 */
export function createRenderer2D(): Renderer {
  return new Renderer2D();
}
