import { type Renderer, type RendererInitOptions } from './canvas.render';
import type { Element, RectElement, TextElement, LineElement, PathElement, ImageElement, Clip, RichTextElement, RichTextSegment } from './canvas.share';
import { ElementType } from './canvas.share';
import { Cache } from '../core/cache';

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
  private _width: number = 0;
  private _height: number = 0;
  private defaultFont: string = '14px system-ui, Avenir, Helvetica, Arial, sans-serif, monospace';

  public get width(): number { return this._width; }
  public get height(): number { return this._height; }
  private textWrapCache: Cache<CachedTextResult>;
  private ellipsisWidth: number = 0;
  private elementCache: Cache<OffscreenCanvas>;
  private _lastRenderElements: Element[] = [];

  constructor() {
    this.textWrapCache = new Cache<CachedTextResult>({ defaultTTL: 30000, cleanupInterval: 15000 });
    this.elementCache = new Cache<OffscreenCanvas>({ defaultTTL: 30000, cleanupInterval: 15000 });
  }

  init(canvas: CanvasType, options: RendererInitOptions): Promise<void> {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D context');
    }
    this.ctx = ctx as ContextType;
    this.dpr = options.dpr;
    this.defaultFont = options.font || this.defaultFont;
    this._width = options.width;
    this._height = options.height;

    console.log('2D Renderer initialized with dpr:', options);

    this.ctx.textBaseline = 'top';
    this.ctx.font = this.defaultFont;
    this.ellipsisWidth = this.ctx.measureText('...').width;

    this.resize(options.width, options.height, options.dpr);

    return Promise.resolve();
  }

  /**
   * Change the default font for the renderer
   * @param font New font to use
   */
  changeDefaultFont(font: string): void {
    this.defaultFont = font;
  }

  /**
   * Snap a value to physical pixels for crisp rendering
   * @param size The size value to snap
   */
  pixelSnap(size: number): number {
    const v = Math.round(size * this.dpr) / this.dpr;
    // return round3(v);
    return v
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
   * Clear all caches
   */
  clearCaches(): void {
    this.textWrapCache.clear();
    this.elementCache.clear();
  }

  /**
   * Resize the canvas
   */
  resize(width: number, height: number, dpr: number): void {
    if (!this.ctx || !this.canvas) return;
    const dprChanged = this.dpr !== dpr;

    this.dpr = dpr;
    this._width = width;  // 此处向下取整，确保像素整数
    this._height = height; // 此处向下取整，确保像素整数 
    const canvasWidth = this._width * dpr;
    const canvasHeight = this._height * dpr;
    this.canvas.width = Math.round(canvasWidth);
    this.canvas.height = Math.round(canvasHeight);
    console.log('2D Renderer resized to:', this._width, this._height, this.canvas.width, this.canvas.height, canvasWidth, canvasHeight);

    if (dprChanged) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.clearCaches();
    }
    this.render(this._lastRenderElements); // 此时需要绘制一下，防止闪烁
  }

  /**
   * Destroy the renderer
   */
  destroy(): void {
    this.textWrapCache.destroy();
    this.elementCache.destroy();
    this.canvas = null;
    this.ctx = null;
  }

  /**
   * Render elements
   */
  render(elements: Element[]): void {
    this._lastRenderElements = elements;
    if (!this.ctx) return;
    this.clear();

    for (const element of elements) {
      this.ctx.save();

      if (element.opacity && element.opacity !== 1) {
        this.ctx.globalAlpha = element.opacity;
      }

      const isAnimating = element.__isAnimating || false;
      const hasAnimatingAncestor = element.__hasAnimatingAncestor || false;

      const clipStack = element.__clipStack || [];
      for (const clipWithRef of clipStack) {
        const clipElementHasAnimatingAncestor = clipWithRef.element.__hasAnimatingAncestor || false;
        this.applyClip(clipWithRef.clip, clipWithRef.element, hasAnimatingAncestor || clipElementHasAnimatingAncestor);
      }

      if (element.clip) {
        this.applyClip(element.clip, element, hasAnimatingAncestor);
      }

      switch (element.type) {
        case ElementType.RECT:
          this.renderRect(element as RectElement, isAnimating, hasAnimatingAncestor);
          break;
        case ElementType.TEXT:
          this.renderText(element as TextElement, isAnimating, hasAnimatingAncestor);
          break;
        case ElementType.LINE:
          this.renderLine(element as LineElement, isAnimating, hasAnimatingAncestor);
          break;
        case ElementType.PATH:
          this.renderPath(element as PathElement, isAnimating, hasAnimatingAncestor);
          break;
        case ElementType.IMAGE:
          this.renderImage(element as ImageElement, isAnimating, hasAnimatingAncestor);
          break;
        case ElementType.RICH_TEXT:
          this.renderRichText(element as any, isAnimating, hasAnimatingAncestor);
          break;
      }

      this.ctx.restore();
    }
  }

  /**
   * Apply clip to the canvas context
   */
  private applyClip(clip: Clip, element: Element, shouldSnap: boolean): void {
    if (!this.ctx) return;

    const left = (element as any).__renderX ?? element.left ?? 0;
    const top = (element as any).__renderY ?? element.top ?? 0;

    const snap = (v: number) => shouldSnap ? this.pixelSnap(v) : v;

    this.ctx.beginPath();

    switch (clip.type) {
      case 'rect':
        this.ctx.rect(
          snap(left + clip.x),
          snap(top + clip.y),
          snap(clip.width),
          snap(clip.height)
        );
        break;

      case 'roundedRect':
        this.ctx.roundRect(
          snap(left + clip.x),
          snap(top + clip.y),
          snap(clip.width),
          snap(clip.height),
          clip.borderRadius
        );
        break;

      case 'path':
        const p = new Path2D();
        for (const cmd of clip.commands) {
          switch (cmd.type) {
            case 'moveTo':
              p.moveTo(snap(left + cmd.params[0]), snap(top + cmd.params[1]));
              break;
            case 'lineTo':
              p.lineTo(snap(left + cmd.params[0]), snap(top + cmd.params[1]));
              break;
            case 'quadraticCurveTo':
              p.quadraticCurveTo(
                snap(left + cmd.params[0]), snap(top + cmd.params[1]),
                snap(left + cmd.params[2]), snap(top + cmd.params[3])
              );
              break;
            case 'bezierCurveTo':
              p.bezierCurveTo(
                snap(left + cmd.params[0]), snap(top + cmd.params[1]),
                snap(left + cmd.params[2]), snap(top + cmd.params[3]),
                snap(left + cmd.params[4]), snap(top + cmd.params[5])
              );
              break;
            case 'arc':
              p.arc(
                snap(left + cmd.params[0]), snap(top + cmd.params[1]),
                snap(cmd.params[2]!), snap(cmd.params[3]!), snap(cmd.params[4]!)
              );
              break;
            case 'arcTo':
              p.arcTo(
                snap(left + cmd.params[0]), snap(top + cmd.params[1]),
                snap(left + cmd.params[2])!, snap(top + cmd.params[3]),
                snap(cmd.params[4]!)
              );
              break;
          }
        }
        if (clip.closed) {
          p.closePath();
        }
        this.ctx.clip(p);
        return;
    }

    this.ctx.clip();
  }

  /**
   * Render a rectangle (with caching for rounded rectangles)
   */
  private renderRect(element: RectElement, isAnimating: boolean, hasAnimatingAncestor: boolean): void {
    if (!this.ctx) return;

    let { borderRadius, fill, stroke, strokeWidth = 0 } = element;
    if (!fill && !stroke) return;

    let left = element.__renderX ?? element.left ?? 0;
    let top = element.__renderY ?? element.top ?? 0;
    let width = element.width ?? 0;
    let height = element.height ?? 0;
    const shouldSnap = !isAnimating && !hasAnimatingAncestor;
    if (shouldSnap) {
      left = this.pixelSnap(left);
      top = this.pixelSnap(top);
      width = this.pixelSnap(width);
      height = this.pixelSnap(height);
      strokeWidth = this.pixelSnap(strokeWidth);
    }

    if (borderRadius && (fill || stroke)) {
      this.ctx.beginPath();
      this.ctx.roundRect(left, top, width, height, borderRadius);
      if (fill) {
        this.ctx.fillStyle = fill;
        this.ctx.fill();
      }

      if (stroke) {
        this.ctx.strokeStyle = stroke;
        this.ctx.lineWidth = strokeWidth;
        this.ctx.stroke();
      }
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
  }

  /**
   * Render text
   */
  private renderText(element: TextElement, isAnimating: boolean, hasAnimatingAncestor: boolean): void {
    if (!this.ctx) return;

    let left = element.__renderX ?? element.left ?? 0;
    let top = element.__renderY ?? element.top ?? 0;

    const {
      text = '',
      font = this.defaultFont,
      fontSize: userFontSize,
      fontFamily: userFontFamily,
      fontWeight: userFontWeight,
      fontStyle: userFontStyle,
      textDecoration,
      textDecorationColor,
      textDecorationWidth,
      fill,
      stroke,
      strokeWidth = 0,
      textAlign = 'left',
      textBaseline = 'top',
      verticalAlign = 'top',
      maxWidth,
      maxLines
    } = element;

    let parsedFontSize: number | undefined;
    let parsedFontFamily = '';
    let parsedFontWeight = '';
    let parsedFontStyle = '';

    const fontParts = font.split(' ');
    for (let i = 0; i < fontParts.length; i++) {
      const part = fontParts[i]!;
      if (part.endsWith('px')) {
        parsedFontSize = parseFloat(part);
        parsedFontFamily = fontParts.slice(i + 1).join(' ');
        const beforeParts = fontParts.slice(0, i);
        for (const bp of beforeParts) {
          if (bp === 'italic' || bp === 'oblique') {
            parsedFontStyle = 'italic';
          } else if (!isNaN(Number(bp)) || bp === 'bold' || bp === 'lighter' || bp === 'bolder' || bp === 'normal') {
            parsedFontWeight = bp;
          }
        }
        break;
      }
    }

    const resolvedFontSize = userFontSize ?? parsedFontSize;
    const resolvedFontFamily = userFontFamily || parsedFontFamily || this.defaultFont.split('px')[1] || 'sans-serif';
    const resolvedFontWeight = userFontWeight ?? parsedFontWeight;
    let resolvedFontStyle = userFontStyle ?? parsedFontStyle;
    const resolvedLineHeight = element.lineHeight;

    let finalFontSize = resolvedFontSize;
    const shouldSnap = !isAnimating && !hasAnimatingAncestor;
    if (shouldSnap && finalFontSize) {
      finalFontSize = this.pixelSnap(finalFontSize);
    }

    let finalLineHeight = resolvedLineHeight;
    if (shouldSnap && finalLineHeight) {
      finalLineHeight = this.pixelSnap(finalLineHeight);
    }

    this.buildFont(finalFontSize, resolvedFontFamily, resolvedFontWeight);

    this.ctx.textAlign = textAlign;
    this.ctx.textBaseline = textBaseline;

    const { measurements: processedMeasurements } = this.wrapText(this.ctx.font, text, maxWidth, maxLines);
    const actualLineHeight = finalLineHeight || (finalFontSize || 14);
    const totalTextHeight = processedMeasurements.length * actualLineHeight;

    let x = left;
    let y = top;

    if (verticalAlign === 'middle' && element.height) {
      y = top + (element.height - totalTextHeight) / 2;
    } else if (verticalAlign === 'bottom' && element.height) {
      y = top + element.height - totalTextHeight;
    }

    const effectiveWidth = element.width || maxWidth || this._width - left;
    if (textAlign === 'center') {
      x = left + effectiveWidth / 2;
    } else if (textAlign === 'right') {
      x = left + effectiveWidth;
    }

    let lineX = shouldSnap ? this.pixelSnap(x) : x;
    let lineY = y;

    const decorationColor = textDecorationColor || fill || '#000000';
    const decorationWidth = textDecorationWidth ?? strokeWidth;

    if (resolvedFontStyle === 'italic') {
      this.ctx.translate(this.pixelSnap(0.25 * y + 2.5), 0);
      this.ctx.transform(1, 0, -0.25, 1, 0, 0);
    }

    for (let i = 0; i < processedMeasurements.length; i++) {
      const measurement = processedMeasurements[i]!;
      const line = measurement.text || '';

      lineY = y + i * actualLineHeight;
      if (shouldSnap) {
        lineY = this.pixelSnap(lineY);
      }

      if (stroke) {
        this.ctx.strokeStyle = stroke;
        this.ctx.lineWidth = shouldSnap ? this.pixelSnap(strokeWidth) : strokeWidth;
        this.ctx.strokeText(line, lineX, lineY);
      }

      if (fill) {
        this.ctx.fillStyle = fill;
        this.ctx.fillText(line, lineX, lineY);
      }

      if (textDecoration && textDecoration !== 'none') {
        this.renderTextDecoration(lineX, lineY, measurement, textDecoration, decorationColor, decorationWidth, shouldSnap);
      }
    }
  }

  /**
   * Build font string and set to context
   */
  private buildFont(fontSize: number | undefined, fontFamily: string | undefined, fontWeight?: number | string): void {
    const size = fontSize ? `${fontSize}px` : '14px';
    const family = fontFamily || this.defaultFont.split('px')[1] || 'sans-serif';
    const weight = fontWeight ? `${fontWeight}` : '';

    const parts = [weight, size, family].filter(p => p);
    this.ctx!.font = parts.join(' ');
  }

  /**
   * Render text decoration (underline, overline, line-through)
   */
  private renderTextDecoration(
    x: number,
    y: number,
    measurement: TextMeasurement,
    decoration: string,
    color: string,
    thickness: number,
    shouldSnap: boolean
  ): void {
    this.ctx!.strokeStyle = color;
    this.ctx!.lineWidth = shouldSnap ? this.pixelSnap(thickness) : thickness;

    const actualWidth = measurement.width;
    let textHeight = measurement.metrics.actualBoundingBoxDescent + measurement.metrics.actualBoundingBoxAscent;

    if (decoration === 'underline' || decoration === 'overline' || decoration === 'line-through') {
      let decorationY: number;

      if (decoration === 'underline') {
        decorationY = y + textHeight * 1.1;
      } else if (decoration === 'line-through') {
        decorationY = y + textHeight * 0.5;
      } else {
        decorationY = y - textHeight * 0.1;
      }

      this.ctx!.beginPath();
      if (shouldSnap) {
        this.ctx!.moveTo(this.pixelSnap(x), this.pixelSnap(decorationY));
        this.ctx!.lineTo(this.pixelSnap(x + actualWidth), this.pixelSnap(decorationY));
      } else {
        this.ctx!.moveTo(x, decorationY);
        this.ctx!.lineTo(x + actualWidth, decorationY);
      }
      this.ctx!.stroke();
    }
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
  private renderLine(element: LineElement, isAnimating: boolean, hasAnimatingAncestor: boolean): void {
    if (!this.ctx || !element.points || element.points.length < 2) return;

    let left = element.__renderX ?? element.left ?? 0;
    let top = element.__renderY ?? element.top ?? 0;

    const { stroke = '#000000', strokeWidth = 1, lineCap = 'butt', lineJoin = 'miter' } = element;

    const shouldSnap = !isAnimating && !hasAnimatingAncestor;

    this.ctx.strokeStyle = stroke;
    this.ctx.lineWidth = shouldSnap ? this.pixelSnap(strokeWidth) : strokeWidth;
    this.ctx.lineCap = lineCap;
    this.ctx.lineJoin = lineJoin;

    this.ctx.beginPath();
    const p = new Path2D();

    const [start, ...rest] = element.points;
    if (shouldSnap) {
      p.moveTo(this.pixelSnap(left + start![0]), this.pixelSnap(top + start![1]));
      for (const point of rest) {
        p.lineTo(this.pixelSnap(left + point[0]), this.pixelSnap(top + point[1]!));
      }
    } else {
      p.moveTo(left + start![0], top + start![1]);
      for (const point of rest) {
        p.lineTo(left + point[0]!, top + point[1]!);
      }
    }

    this.ctx.stroke(p);
  }

  /**
   * Render a path
   */
  private renderPath(element: PathElement, isAnimating: boolean, hasAnimatingAncestor: boolean): void {
    if (!this.ctx) return;

    let left = element.__renderX ?? element.left ?? 0;
    let top = element.__renderY ?? element.top ?? 0;

    const shouldSnap = !isAnimating && !hasAnimatingAncestor;

    if (shouldSnap) {
      left = this.pixelSnap(left);
      top = this.pixelSnap(top);
    }

    const { commands, fill, stroke, strokeWidth = 1, closed = false } = element;

    this.ctx.beginPath();
    this.ctx.translate(left, top);
    const p = new Path2D();

    const snap = (v: number) => shouldSnap ? this.pixelSnap(v) : v;

    for (const cmd of commands) {
      switch (cmd.type) {
        case 'moveTo':
          p.moveTo(snap(cmd.params[0]!), snap(cmd.params[1]!));
          break;
        case 'lineTo':
          p.lineTo(snap(cmd.params[0]!), snap(cmd.params[1]!));
          break;
        case 'quadraticCurveTo':
          p.quadraticCurveTo(snap(cmd.params[0]!), snap(cmd.params[1]!), snap(cmd.params[2]!), snap(cmd.params[3]!));
          break;
        case 'bezierCurveTo':
          p.bezierCurveTo(snap(cmd.params[0]!), snap(cmd.params[1]!), snap(cmd.params[2]!), snap(cmd.params[3]!), snap(cmd.params[4]!), snap(cmd.params[5]!));
          break;
        case 'arc':
          p.arc(snap(cmd.params[0]!), snap(cmd.params[1]!), snap(cmd.params[2]!), snap(cmd.params[3]!), snap(cmd.params[4]!));
          break;
        case 'arcTo':
          p.arcTo(snap(cmd.params[0]!), snap(cmd.params[1]!), snap(cmd.params[2]!), snap(cmd.params[3]!), snap(cmd.params[4]!));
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
      this.ctx.lineWidth = shouldSnap ? this.pixelSnap(strokeWidth) : strokeWidth;
      this.ctx.stroke(p);
    }
  }

  /**
   * Render an image
   */
  private renderImage(element: ImageElement, isAnimating: boolean, hasAnimatingAncestor: boolean): void {
    if (!this.ctx || !element.image) return;

    let left = element.__renderX ?? element.left ?? 0;
    let top = element.__renderY ?? element.top ?? 0;
    let width = element.width ?? element.image.width;
    let height = element.height ?? element.image.height;

    const shouldSnap = !isAnimating && !hasAnimatingAncestor;
    if (shouldSnap) {
      left = this.pixelSnap(left);
      top = this.pixelSnap(top);
      width = this.pixelSnap(width);
      height = this.pixelSnap(height);
    }

    const { slice } = element;
    if (slice) {
      this.renderSlicedImage(element, left, top, width, height, element.image, slice);
    } else {
      this.renderNormalImage(element, left, top, width, height, element.image);
    }
  }

  /**
   * Render an image with object-fit (with caching)
   */
  private renderNormalImage(
    element: ImageElement,
    dx: number,
    dy: number,
    dstW: number,
    dstH: number,
    img: HTMLImageElement,
  ): void {
    if (!this.ctx) return;
    const cacheKey = `${this.dpr}-${element.type}-${element.src}-${Math.round(dstW)}-${Math.round(dstH)}`;

    let cachedCanvas = this.elementCache.get(cacheKey);
    if (!cachedCanvas) {
      const cacheWidth = this.pixelSnap(dstW) * this.dpr;
      const cacheHeight = this.pixelSnap(dstH) * this.dpr;
      const { width = img.width, height = img.height, objectFit = 'fill' } = element;
      console.log('create cached canvas', cacheKey, cacheWidth, cacheHeight);
      cachedCanvas = new OffscreenCanvas(cacheWidth, cacheHeight);
      const cachedCtx = cachedCanvas.getContext('2d')!;
      cachedCtx.scale(this.dpr, this.dpr);
      let sx = 0, sy = 0, sw = img.width, sh = img.height;
      let dx = 0, dy = 0, dw = width, dh = height;

      if (objectFit === 'contain') {
        const imgRatio = img.width / img.height;
        const containerRatio = width / height;
        if (imgRatio > containerRatio) {
          dh = width / imgRatio;
          dy = (height - dh) / 2;
        } else {
          dw = height * imgRatio;
          dx = (width - dw) / 2;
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
          dy = (height - dh) / 2;
        } else {
          dw = height * imgRatio;
          dx = (width - dw) / 2;
        }
      }

      dx = this.pixelSnap(dx);
      dy = this.pixelSnap(dy);
      dw = this.pixelSnap(dw);
      dh = this.pixelSnap(dh);
      sx = this.pixelSnap(sx);
      sy = this.pixelSnap(sy);
      sw = this.pixelSnap(sw);
      sh = this.pixelSnap(sh);

      cachedCtx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      this.elementCache.set(cacheKey, cachedCanvas);
    }

    this.ctx!.drawImage(cachedCanvas, dx, dy, dstW, dstH);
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

    const cacheKey = `${this.dpr}-${element.type}-${element.src}-${left}-${top}-${right}-${bottom}-${Math.round(dw)}-${Math.round(dh)}`;

    let cachedCanvas = this.elementCache.get(cacheKey);
    if (!cachedCanvas) {
      const cacheWidth = this.pixelSnap(dw) * this.dpr;
      const cacheHeight = this.pixelSnap(dh) * this.dpr;
      cachedCanvas = new OffscreenCanvas(cacheWidth, cacheHeight);
      const cachedCtx = cachedCanvas.getContext('2d')!;
      cachedCtx.scale(this.dpr, this.dpr);
      this.drawSlicedImageToCanvas(cachedCtx, img, dw, dh, left, top, right, bottom);
      this.elementCache.set(cacheKey, cachedCanvas);
    }

    this.ctx!.drawImage(cachedCanvas, dx, dy, dw, dh);
  }

  /**
   * Draw 9-slice image to a canvas context
   */
  private drawSlicedImageToCanvas(
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    img: HTMLImageElement,
    dw: number,
    dh: number,
    left: number,
    top: number,
    right: number,
    bottom: number
  ): void {
    left = this.pixelSnap(left);
    top = this.pixelSnap(top);
    right = this.pixelSnap(right);
    bottom = this.pixelSnap(bottom);
    const imgWidth = this.pixelSnap(img.width);
    const imgHeight = this.pixelSnap(img.height);

    const centerX = this.pixelSnap(imgWidth - left - right);
    const centerY = this.pixelSnap(imgHeight - top - bottom);

    const centerWidth = this.pixelSnap(centerX > 0 ? dw - left - right : 0);
    const centerHeight = this.pixelSnap(centerY > 0 ? dh - top - bottom : 0);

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

  /**
   * Clean HTML-like rich text and extract segments
   */
  private cleanRichText(html: string): RichTextSegment[] {
    const segments: RichTextSegment[] = [];
    const stack: RichTextSegment[] = [];
    
    const defaultSegment: RichTextSegment = {
      text: '',
      color: undefined,
      backgroundColor: undefined,
      font: this.defaultFont,
      fontSize: undefined,
      fontFamily: undefined,
      fontWeight: undefined,
      fontStyle: undefined,
      textDecoration: undefined,
      textDecorationColor: undefined,
      textDecorationStyle: undefined,
      lineHeight: undefined
    };

    let currentText = '';
    let i = 0;
    let tagStart = -1;
    let isTag = false;
    let isClosingTag = false;
    let tagName = '';
    let currentStyle = { ...defaultSegment };

    const pushText = (text: string) => {
      if (!text) return;
      if (segments.length > 0 && segments[segments.length - 1]!.color === currentStyle.color &&
          segments[segments.length - 1]!.backgroundColor === currentStyle.backgroundColor &&
          segments[segments.length - 1]!.font === currentStyle.font &&
          segments[segments.length - 1]!.fontSize === currentStyle.fontSize &&
          segments[segments.length - 1]!.fontWeight === currentStyle.fontWeight &&
          segments[segments.length - 1]!.fontStyle === currentStyle.fontStyle &&
          segments[segments.length - 1]!.textDecoration === currentStyle.textDecoration) {
        segments[segments.length - 1]!.text += text;
      } else {
        segments.push({
          ...currentStyle,
          text
        });
      }
    };

    while (i < html.length) {
      const char = html[i];

      if (char === '<' && !isTag) {
        if (currentText) {
          pushText(currentText);
          currentText = '';
        }
        isTag = true;
        tagStart = i + 1;
      } else if (char === '>' && isTag) {
        tagName = html.slice(tagStart, i).trim().toLowerCase();
        
        if (tagName.startsWith('/')) {
          isClosingTag = true;
          tagName = tagName.slice(1);
        } else {
          isClosingTag = false;
        }

        const styleProps: Partial<RichTextSegment> = {};

        if (tagName.startsWith('span') || tagName.startsWith('font')) {
          const styleMatch = tagName.match(/style="([^"]*)"/);
          if (styleMatch) {
            const styles = styleMatch[1]!.split(';');
            for (const style of styles) {
              const [key, value] = style.split(':').map(s => s.trim());
              if (!key || !value) continue;
              
              switch (key) {
                case 'color':
                  styleProps.color = value;
                  break;
                case 'background':
                case 'background-color':
                  styleProps.backgroundColor = value;
                  break;
                case 'font-size':
                  styleProps.fontSize = parseFloat(value);
                  break;
                case 'font-family':
                  styleProps.fontFamily = value.replace(/['"]/g, '');
                  break;
                case 'font-weight':
                  styleProps.fontWeight = isNaN(Number(value)) ? value : Number(value);
                  break;
                case 'font-style':
                  styleProps.fontStyle = value as 'normal' | 'italic';
                  break;
                case 'text-decoration':
                  styleProps.textDecoration = value as 'none' | 'underline' | 'overline' | 'line-through';
                  break;
              }
            }
          }

          const colorMatch = tagName.match(/color="([^"]*)"/);
          if (colorMatch) {
            styleProps.color = colorMatch[1];
          }
        }

        if (!isClosingTag && tagName !== 'br' && tagName !== 'p' && tagName !== 'div') {
          stack.push({ ...currentStyle });
          currentStyle = { ...currentStyle, ...styleProps };
        } else if (isClosingTag && tagName !== 'br' && tagName !== 'p' && tagName !== 'div') {
          if (stack.length > 0) {
            currentStyle = stack.pop()!;
          }
        }

        if (tagName === 'br') {
          pushText('\n');
        }

        isTag = false;
        tagStart = -1;
      } else if (!isTag) {
        currentText += char;
      }

      i++;
    }

    if (currentText) {
      pushText(currentText);
    }

    return segments;
  }

  /**
   * Render rich text with word wrap
   */
  private renderRichText(element: RichTextElement, isAnimating: boolean, hasAnimatingAncestor: boolean): void {
    if (!this.ctx || !element.segments || element.segments.length === 0) return;

    let left = element.__renderX ?? element.left ?? 0;
    let top = element.__renderY ?? element.top ?? 0;
    const width = element.width ?? 200;
    const lineHeight = element.lineHeight ?? 20;
    const textAlign = element.textAlign ?? 'left';
    const defaultFill = element.fill ?? '#000';

    const shouldSnap = !isAnimating && !hasAnimatingAncestor;
    if (shouldSnap) {
      left = this.pixelSnap(left);
      top = this.pixelSnap(top);
    }

    const defaultFontSize = 14;
    const defaultLineHeight = lineHeight || defaultFontSize * 1.5;

    const buildFontString = (style: RichTextSegment): string => {
      const fontStyle = style.fontStyle || 'normal';
      const fontWeight = style.fontWeight || 'normal';
      const fontSize = style.fontSize || defaultFontSize;
      const fontFamily = style.fontFamily || 'system-ui, sans-serif';
      const result = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
      return result;
    };

    let currentX = left;
    let currentY = top;
    let lineStartX = left;
    let lineMaxHeight = defaultLineHeight;

    for (let i = 0; i < element.segments.length; i++) {
      const segment = element.segments[i]!;
      const fontSize = segment.fontSize || defaultFontSize;
      const segLineHeight = segment.lineHeight || lineHeight || fontSize * 1.5;
      lineMaxHeight = Math.max(lineMaxHeight, segLineHeight);

      if (segment.text === '\n') {
        currentX = left;
        currentY += lineMaxHeight;
        lineMaxHeight = defaultLineHeight;
        continue;
      }

      const lines = segment.text.split('\n');
      for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
        const lineText = lines[lineIdx]!;
        
        this.ctx!.font = buildFontString(segment);
        const metrics = this.ctx!.measureText(lineText);

        if (currentX + metrics.width > left + width && currentX > left) {
          currentX = left;
          currentY += lineMaxHeight;
          lineMaxHeight = segLineHeight;
        }

        this.drawRichTextSegment(
          lineText,
          currentX,
          currentY,
          segment,
          textAlign,
          width,
          left,
          defaultFill
        );

        currentX += metrics.width;

        if (lineIdx < lines.length - 1) {
          currentX = left;
          currentY += lineMaxHeight;
          lineMaxHeight = defaultLineHeight;
        }
      }
    }
  }

  /**
   * Draw a single rich text segment
   */
  private drawRichTextSegment(
    text: string,
    x: number,
    y: number,
    style: RichTextSegment,
    textAlign: 'left' | 'center' | 'right',
    maxWidth: number,
    containerX: number,
    defaultFill: string
  ): void {
    if (!this.ctx || !text) return;

    const fontSize = style.fontSize || 14;
    const lineHeight = style.lineHeight || fontSize * 1.5;

    this.ctx.font = `${style.fontStyle || 'normal'} ${style.fontWeight || 'normal'} ${fontSize}px ${style.fontFamily || 'system-ui, sans-serif'}`;

    if (style.backgroundColor) {
      const metrics = this.ctx.measureText(text);
      const bgHeight = fontSize + 4;
      const bgY = y - fontSize - (bgHeight - fontSize) / 2;
      this.ctx.fillStyle = style.backgroundColor;
      this.ctx.fillRect(x, bgY, metrics.width, bgHeight);
    }

    this.ctx.fillStyle = style.color || defaultFill;

    this.ctx.textBaseline = 'bottom';
    this.ctx.fillText(text, x, y);
    this.ctx.textBaseline = 'top';

    if (style.textDecoration && style.textDecoration !== 'none') {
      const metrics = this.ctx.measureText(text);
      this.ctx.strokeStyle = style.textDecorationColor || style.color || defaultFill;
      this.ctx.lineWidth = 1;
      
      let decorY: number;
      if (style.textDecoration === 'underline') {
        decorY = y - 2;
      } else if (style.textDecoration === 'overline') {
        decorY = y - fontSize + 2;
      } else {
        decorY = y - fontSize / 2;
      }
      
      this.ctx.beginPath();
      this.ctx.moveTo(x, decorY);
      this.ctx.lineTo(x + metrics.width, decorY);
      this.ctx.stroke();
    }
  }
}

/**
 * Create a 2D renderer instance
 */
export function createRenderer2D(): Renderer {
  return new Renderer2D();
}
