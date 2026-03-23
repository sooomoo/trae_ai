import type { Renderer, RendererInitOptions } from './canvas.render';
import type { Element, RectElement, TextElement, LineElement, PathElement, ImageElement } from './canvas.share';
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
  private ellipsisWidth: number = 0;
  private nineSliceCache: Map<string, HTMLCanvasElement> = new Map();
  private roundedRectCache: Map<string, HTMLCanvasElement> = new Map();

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
    this.ctx.font = this.defaultFont;
    this.ellipsisWidth = this.ctx.measureText('...').width;

    return Promise.resolve();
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
   * Clear the 9-slice cache
   */
  private clearNineSliceCache(): void {
    this.nineSliceCache.clear();
  }

  /**
   * Clear the rounded rect cache
   */
  private clearRoundedRectCache(): void {
    this.roundedRectCache.clear();
  }

  /**
   * Clear all caches
   */
  private clearAllCaches(): void {
    this.clearNineSliceCache();
    this.clearRoundedRectCache();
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
    this.clearAllCaches();
  }

  /**
   * Destroy the renderer
   */
  destroy(): void {
    this.clearAllCaches();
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
        case ElementType.IMAGE:
          this.renderImage(element as ImageElement);
          break;
      }
    }
  }

  /**
   * Render a rectangle (with caching for rounded rectangles)
   */
  private renderRect(element: RectElement): void {
    if (!this.ctx) return;

    const left = (element as any).__renderX ?? element.left ?? 0;
    const top = (element as any).__renderY ?? element.top ?? 0;
    const { width = 0, height = 0, borderRadius, fill, stroke, strokeWidth = 0, opacity = 1 } = element;

    if (!fill && !stroke) return;

    this.ctx.save();
    this.ctx.globalAlpha = opacity;

    if (borderRadius && (fill || stroke)) {
      const cacheKey = this.getRoundedRectCacheKey(width, height, borderRadius, fill, stroke, strokeWidth);
      let cachedCanvas = this.roundedRectCache.get(cacheKey);

      const cacheWidth = Math.round(width);
      const cacheHeight = Math.round(height);
      if (!cachedCanvas) {
        console.log('create new canvas', cacheKey, cacheWidth, cacheHeight);
        cachedCanvas = document.createElement('canvas');
        cachedCanvas.width = cacheWidth * this.dpr;
        cachedCanvas.height = cacheHeight * this.dpr;
        cachedCanvas.style.width = `${cacheWidth}px`;
        cachedCanvas.style.height = `${cacheHeight}px`;
        const cachedCtx = cachedCanvas.getContext('2d')!;
        cachedCtx.scale(this.dpr, this.dpr);
        this.drawRoundedRectToCanvas(cachedCtx, cacheWidth, cacheHeight, borderRadius, fill, stroke, strokeWidth);
        this.roundedRectCache.set(cacheKey, cachedCanvas);
      }

      this.ctx.drawImage(cachedCanvas, left, top, cacheWidth, cacheHeight);
      // this.ctx.beginPath();
      // this.ctx.roundRect(left, top, width, height, borderRadius);
      // if (fill) {
      //   this.ctx.fillStyle = fill;
      //   this.ctx.fill();
      // }

      // if (stroke) {
      //   this.ctx.strokeStyle = stroke;
      //   this.ctx.lineWidth = strokeWidth;
      //   this.ctx.stroke();
      // }
    } else {
      this.ctx.beginPath();
      this.ctx.rect(left, top, width, height);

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
   * Generate cache key for rounded rectangle
   */
  private getRoundedRectCacheKey(
    width: number,
    height: number,
    borderRadius: number | number[] | undefined,
    fill: string | undefined,
    stroke: string | undefined,
    strokeWidth: number
  ): string {
    const radiusStr = Array.isArray(borderRadius) ? borderRadius.join('-') : String(borderRadius ?? 0);
    return `${width}-${height}-${radiusStr}-${fill ?? ''}-${stroke ?? ''}-${strokeWidth}`;
  }

  /**
   * Draw rounded rectangle to canvas context
   */
  private drawRoundedRectToCanvas(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    borderRadius: number | number[] | undefined,
    fill: string | undefined,
    stroke: string | undefined,
    strokeWidth: number
  ): void {
    ctx.beginPath();
    const halfStrokeWidth = strokeWidth / 2;
    ctx.roundRect(halfStrokeWidth, halfStrokeWidth, width - strokeWidth, height - strokeWidth, borderRadius);

    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }

    if (stroke && strokeWidth > 0) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      ctx.stroke();
    }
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

    const { measurements: processedMeasurements } = this.wrapText(this.ctx.font, text, maxWidth, maxLines);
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
  private wrapText(font: string, text: string, maxWidth?: number, maxLines?: number): CachedTextResult {
    const cacheKey = `${font}-${text}-${maxWidth}-${maxLines}`;
    const cached = this.textWrapCache.get(cacheKey);
    if (cached) return cached;

    if (!maxWidth || !this.ctx) {
      const metrics = this.ctx ? this.ctx.measureText(text) : { width: 0 } as TextMetrics;
      const measurements = [{ text, width: metrics.width, metrics }];
      const result: CachedTextResult = { measurements, maxLines: undefined };
      this.textWrapCache.set(cacheKey, result);
      return result;
    }

    this.ctx.font = font;
    const measurements: TextMeasurement[] = [];
    let remainingText = text;
    while (remainingText.length > 0) {
      const fullMetrics = this.ctx.measureText(remainingText);
      if (fullMetrics.width <= maxWidth) {
        measurements.push({ text: remainingText, width: fullMetrics.width, metrics: fullMetrics });
        break;
      }

      const splitIndex = this.binarySearchSplit(remainingText, maxWidth);
      const lineText = remainingText.slice(0, splitIndex);
      const metrics = this.ctx.measureText(lineText);
      measurements.push({ text: lineText, width: metrics.width, metrics });
      if (maxLines && measurements.length >= maxLines) break; // 超过最大行数，就没有必要继续测量了
      remainingText = remainingText.slice(splitIndex);
    }

    if (maxLines && measurements.length >= maxLines) {
      const lastLineIndex = maxLines - 1;
      const lastMeasurement = measurements[lastLineIndex];
      const availableWidth = maxWidth - this.ellipsisWidth;
      if (lastMeasurement && lastMeasurement.width > availableWidth) {
        const lastLine = lastMeasurement.text;
        for (let j = lastLine.length - 1; j >= 0; j--) {
          const clipText = lastLine.slice(0, j);
          const clipWidth = this.ctx.measureText(clipText).width;
          if (clipWidth <= availableWidth) {
            const tmpTxt = clipText + '...';
            measurements[lastLineIndex] = { ...lastMeasurement, text: tmpTxt, };
            break;
          }
        }
      }
    }

    const result: CachedTextResult = { measurements: measurements, maxLines };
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

  /**
   * Render an image
   */
  private renderImage(element: ImageElement): void {
    if (!this.ctx || !element.image) return;

    const left = (element as any).__renderX ?? element.left ?? 0;
    const top = (element as any).__renderY ?? element.top ?? 0;
    const { width = element.image.width, height = element.image.height, opacity = 1, objectFit = 'fill', slice } = element;

    this.ctx.save();
    this.ctx.globalAlpha = opacity;

    const img = element.image;

    if (slice) {
      this.renderSlicedImage(element, left, top, width, height, img, slice);
      this.ctx.restore();
      return;
    }

    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    let dx = left, dy = top, dw = width, dh = height;

    if (objectFit === 'contain') {
      const imgRatio = img.width / img.height;
      const containerRatio = width / height;
      if (imgRatio > containerRatio) {
        dh = width / imgRatio;
        dy = top + (height - dh) / 2;
      } else {
        dw = height * imgRatio;
        dx = left + (width - dw) / 2;
      }
    } else if (objectFit === 'cover') {
      const imgRatio = img.width / img.height;
      const containerRatio = width / height;
      if (imgRatio > containerRatio) {
        sw = img.height * containerRatio;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / containerRatio;
        sy = (img.height - sh) / 2;
      }
    } else if (objectFit === 'none') {
      dw = img.width;
      dh = img.height;
    } else if (objectFit === 'scale-down') {
      const imgRatio = img.width / img.height;
      const containerRatio = width / height;
      if (img.width <= width && img.height <= height) {
        dw = img.width;
        dh = img.height;
      } else if (imgRatio > containerRatio) {
        dh = width / imgRatio;
        dy = top + (height - dh) / 2;
      } else {
        dw = height * imgRatio;
        dx = left + (width - dw) / 2;
      }
    }

    this.ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);

    this.ctx.restore();
  }

  /**
   * Render an image with 9-slice scaling (with caching)
   */
  private renderSlicedImage(
    element: ImageElement,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    img: HTMLImageElement,
    slice: { top?: number; right?: number; bottom?: number; left?: number }
  ): void {
    const top = slice.top ?? 0;
    const right = slice.right ?? 0;
    const bottom = slice.bottom ?? 0;
    const left = slice.left ?? 0;

    const cacheKey = `${element.src}-${left}-${top}-${right}-${bottom}-${Math.round(dw)}-${Math.round(dh)}`;

    let cachedCanvas = this.nineSliceCache.get(cacheKey);

    const cacheWidth = Math.round(dw) * this.dpr;
    const cacheHeight = Math.round(dh) * this.dpr;
    if (!cachedCanvas || cachedCanvas.width !== cacheWidth || cachedCanvas.height !== cacheHeight) {
      cachedCanvas = document.createElement('canvas');
      cachedCanvas.width = cacheWidth;
      cachedCanvas.height = cacheHeight;
      cachedCanvas.style.width = `${Math.round(dw)}px`;
      cachedCanvas.style.height = `${Math.round(dh)}px`;
      const cachedCtx = cachedCanvas.getContext('2d')!;
      cachedCtx.scale(this.dpr, this.dpr);

      this.drawSlicedImageToCanvas(cachedCtx, img, dw, dh, left, top, right, bottom);
      this.nineSliceCache.set(cacheKey, cachedCanvas);
    }

    this.ctx!.drawImage(cachedCanvas, dx, dy, dw, dh);
  }

  /**
   * Draw 9-slice image to a canvas context
   */
  private drawSlicedImageToCanvas(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    dw: number,
    dh: number,
    left: number,
    top: number,
    right: number,
    bottom: number
  ): void {
    const imgWidth = img.width;
    const imgHeight = img.height;

    const centerX = imgWidth - left - right;
    const centerY = imgHeight - top - bottom;

    const centerWidth = centerX > 0 ? dw - left - right : 0;
    const centerHeight = centerY > 0 ? dh - top - bottom : 0;

    ctx.drawImage(img, 0, 0, left, top, 0, 0, left, top);
    ctx.drawImage(img, left, 0, centerX, top, left, 0, centerWidth, top);
    ctx.drawImage(img, imgWidth - right, 0, right, top, left + centerWidth, 0, right, top);

    ctx.drawImage(img, 0, top, left, centerY, 0, top, left, centerHeight);
    ctx.drawImage(img, left, top, centerX, centerY, left, top, centerWidth, centerHeight);
    ctx.drawImage(img, imgWidth - right, top, right, centerY, left + centerWidth, top, right, centerHeight);

    ctx.drawImage(img, 0, imgHeight - bottom, left, bottom, 0, top + centerHeight, left, bottom);
    ctx.drawImage(img, left, imgHeight - bottom, centerX, bottom, left, top + centerHeight, centerWidth, bottom);
    ctx.drawImage(img, imgWidth - right, imgHeight - bottom, right, bottom, left + centerWidth, top + centerHeight, right, bottom);
  }
}

/**
 * Create a 2D renderer instance
 */
export function createRenderer2D(): Renderer {
  return new Renderer2D();
}
