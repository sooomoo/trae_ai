import type { Renderer, RendererInitOptions } from './canvas.render';
import type { Element, RectElement, TextElement, LineElement, PathElement } from './canvas.share';
import { ElementType } from './canvas.share';

/**
 * 2D Renderer implementation using OffscreenCanvas 2D context
 */
export class Renderer2D implements Renderer {
  private canvas: OffscreenCanvas | null = null;
  private ctx: OffscreenCanvasRenderingContext2D | null = null;
  private dpr: number = 1;
  private width: number = 0;
  private height: number = 0;
  private defaultFont: string = '16px "Ubuntu Sans Mono", "阿里巴巴普惠体 3.0", "Courier New", monospace';
  private textWrapCache: Map<string, string[]> = new Map();
  private charWidthCache: Map<string, TextMetrics> = new Map();
  private commonChars: string = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789，。！？；："\'（）【】';

  /**
   * Initialize the renderer
   */
  init(canvas: OffscreenCanvas, options: RendererInitOptions): Promise<void> {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D context');
    }
    this.ctx = ctx;
    this.dpr = options.dpr;
    this.defaultFont = options.font || this.defaultFont;
    this.width = options.width;
    this.height = options.height;

    console.log('2D Renderer initialized with dpr:', options);
    
    // Basic optimizations
    this.ctx.textBaseline = 'top';

    // Set canvas size with dpr and apply scaling
    this.resize(options.width, options.height, options.dpr);
    
    // Pre-measure common characters
    this.preMeasureCommonChars();
    
    return Promise.resolve();
  }
  
  /**
   * Pre-measure common characters for faster text wrapping
   */
  private preMeasureCommonChars(): void {
    if (!this.ctx) return;
    
    const originalFont = this.ctx.font;
    this.ctx.font = this.defaultFont;
    
    for (const char of this.commonChars) {
      const cacheKey = `${char}|${this.defaultFont}`;
      const metrics = this.ctx.measureText(char);
      this.charWidthCache.set(cacheKey, metrics);
    }
    console.log('Pre-measured common characters:', this.charWidthCache);
    
    this.ctx.font = originalFont;
  }

  /**
   * Clear the canvas
   */
  clear(): void {
    if (!this.ctx) return;
    this.ctx.save();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0); // Reset transform
    this.ctx.clearRect(0, 0, this.width * this.dpr, this.height * this.dpr);
    this.ctx.restore();
  }

  /**
   * Render elements to the canvas
   */
  render(elements: Element[]): void {
    if (!this.ctx || !this.canvas) return;
 
    const width = this.canvas.width;
    const height = this.canvas.height;

    // Reset transform and clear
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, width, height);

    for (const element of elements) {
      this.renderElement(element );
    }
  }

  /**
   * Resize the canvas
   */
  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.dpr = dpr;

    console.log('Resizing canvas to:', width, height, dpr);

    if (this.canvas) {
      this.canvas.width = width * this.dpr;
      this.canvas.height = height * this.dpr;
    }

    // Re-apply dpr scaling after resize
    if (this.ctx) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); // Reset transform
      // this.ctx.scale(this.dpr, this.dpr); // Re-apply scaling
    }
  }

  /**
   * Destroy the renderer
   */
  destroy(): void {
    this.canvas = null;
    this.ctx = null;
  }

  /**
   * Render a single element
   */
  private renderElement(element: Element): void {
    if (!this.ctx) return;

    // Apply common style properties
    // this.ctx.save();

    if (element.opacity !== undefined) {
      this.ctx.globalAlpha = element.opacity;
    }

    // Render the element with the coordinates provided by worker
    switch (element.type) {
      case ElementType.RECT:
        this.renderRect(element as RectElement, element.left, element.top);
        break;
      case ElementType.TEXT:
        this.renderText(element as TextElement, element.left, element.top);
        break;
      case ElementType.LINE:
        this.renderLine(element as LineElement, element.left, element.top);
        break;
      case ElementType.PATH:
        this.renderPath(element as PathElement, element.left, element.top);
        break;
    }

    // this.ctx.restore();
  }

  /**
   * Render a rectangle
   */
  private renderRect(element: RectElement, left: number, top: number): void {
    if (!this.ctx || !element.width || !element.height) return;

    const width = element.width;
    const height = element.height;
    const borderRadius = element.borderRadius || 0;

    // Begin path - necessary for rect and roundRect
    this.ctx.beginPath();

    // Handle border radius
    if (borderRadius) {
      this.ctx.roundRect(left, top, width, height, borderRadius);
    } else {
      this.ctx.rect(left, top, width, height);
    }

    // Fill
    if (element.fill && element.fill !== 'none') {
      this.ctx.fillStyle = element.fill;
      this.ctx.fill();
    }

    // Stroke
    if (element.stroke && element.strokeWidth) {
      this.ctx.strokeStyle = element.stroke;
      this.ctx.lineWidth = element.strokeWidth;
      this.ctx.stroke();
    }
  }

  /**
   * Render text
   */
  private renderText(element: TextElement, left: number, top: number): void {
    if (!this.ctx || !element.text) return;

    left = element.isAnimating ? left : this.snapToPixel(left);
    const text = element.text;
    const font = element.font || this.defaultFont;
    const textAlign = element.textAlign || 'left';
    const textBaseline = element.textBaseline || 'top';
    const maxWidth = element.maxWidth;
    const lineHeight = element.lineHeight || 1.2;

    // Set text properties
    this.ctx.font = font;
    this.ctx.textAlign = textAlign;
    this.ctx.textBaseline = textBaseline;

    // Handle text fill
    if (element.fill && element.fill !== 'none') {
      this.ctx.fillStyle = element.fill;
    }

    // Handle text stroke
    if (element.stroke && element.strokeWidth) {
      this.ctx.strokeStyle = element.stroke;
      this.ctx.lineWidth = element.strokeWidth;
    }

    // Handle wrapping if maxWidth is provided
    if (maxWidth) {
      const lines = this.wrapText(text, font, maxWidth);
      let y = top;

      for (const line of lines) {
        if (element.fill) {
          this.ctx.fillText(line, left, element.isAnimating ? y : this.snapToPixel(y));
        }
        if (element.stroke && element.strokeWidth) {
          this.ctx.strokeText(line, left, element.isAnimating ? y : this.snapToPixel(y));
        }
        y += parseInt(font) * lineHeight;
      }
    } else {
      // No wrapping
      if (element.fill) {
        this.ctx.fillText(text, left, element.isAnimating ? top : this.snapToPixel(top));
      }
      if (element.stroke && element.strokeWidth) {
        this.ctx.strokeText(text, left, element.isAnimating ? top : this.snapToPixel(top));
      }
    }
  }

  /**
   * Render a line using Path2D
   */
  private renderLine(element: LineElement, left: number, top: number): void {
    if (!this.ctx || !element.points || element.points.length < 2) return;

    const points = element.points
    const path = new Path2D();

    // Build path
    path.moveTo(left + points[0]![0], top + points[0]![1]);
    for (let i = 1; i < points.length; i++) {
      path.lineTo(left + points[i]![0], top + points[i]![1]);
    }

    // Set line properties
    if (element.stroke) {
      this.ctx.strokeStyle = element.stroke;
    }
    if (element.strokeWidth) {
      this.ctx.lineWidth = element.strokeWidth;
    }
    if (element.lineCap) {
      this.ctx.lineCap = element.lineCap;
    }
    if (element.lineJoin) {
      this.ctx.lineJoin = element.lineJoin;
    }

    // Stroke
    this.ctx.stroke(path);
  }

  /**
   * Render a path using Path2D
   */
  private renderPath(element: PathElement, left: number, top: number): void {
    if (!this.ctx || !element.commands || element.commands.length === 0) return;

    const path = new Path2D();

    // Build path
    for (const command of element.commands) {
      switch (command.type) {
        case 'moveTo':
          if (command.params.length >= 2) {
            path.moveTo(left + command.params[0]!, top + command.params[1]!);
          }
          break;
        case 'lineTo':
          if (command.params.length >= 2) {
            path.lineTo(left + command.params[0]!, top + command.params[1]!);
          }
          break;
        case 'quadraticCurveTo':
          if (command.params.length >= 4) {
            path.quadraticCurveTo(
              left + command.params[0]!, top + command.params[1]!,
              left + command.params[2]!, top + command.params[3]!
            );
          }
          break;
        case 'bezierCurveTo':
          if (command.params.length >= 6) {
            path.bezierCurveTo(
              left + command.params[0]!, top + command.params[1]!,
              left + command.params[2]!, top + command.params[3]!,
              left + command.params[4]!, top + command.params[5]!
            );
          }
          break;
        case 'arc':
          if (command.params.length >= 5) {
            path.arc(
              left + command.params[0]!, top + command.params[1]!,
              command.params[2]!,
              command.params[3]!,
              command.params[4]!,
              command.params[5]! > 0 || false
            );
          }
          break;
        case 'arcTo':
          if (command.params.length >= 5) {
            path.arcTo(
              left + command.params[0]!, top + command.params[1]!,
              left + command.params[2]!, top + command.params[3]!,
              command.params[4]!
            );
          }
          break;
      }
    }

    // Close path if needed
    if (element.closed) {
      path.closePath();
    }

    // Set path properties
    if (element.fill && element.fill !== 'none') {
      this.ctx.fillStyle = element.fill;
      this.ctx.fill(path);
    }

    if (element.stroke && element.strokeWidth) {
      this.ctx.strokeStyle = element.stroke;
      this.ctx.lineWidth = element.strokeWidth;
      this.ctx.stroke(path);
    }
  }

  /**
   * Wrap text to fit maxWidth
   */
  private wrapText(text: string, font: string, maxWidth: number): string[] {
    if (!this.ctx) return [text];

    const cacheKey = `${text}|${font}|${maxWidth}`;
    const cachedLines = this.textWrapCache.get(cacheKey);
    
    if (cachedLines) {
      return cachedLines;
    }

    const originalFont = this.ctx.font;
    this.ctx.font = font;

    const lines: string[] = [];
    let currentLine = '';
    let currentWidth = 0;

    for (let i = 0; i < text.length; i++) {
      const char = text[i] || '';
      const charWidth = this.getCharWidth(char, font);
      
      // Handle spaces specially
      if (char === ' ') {
        const testWidth = currentWidth + charWidth;
        if (testWidth <= maxWidth) {
          currentLine += char;
          currentWidth = testWidth;
        } else {
          // If space would exceed maxWidth, start new line
          lines.push(currentLine);
          currentLine = '';
          currentWidth = 0;
        }
      } else {
        // For non-space characters, check if adding them would exceed maxWidth
        const testWidth = currentWidth + charWidth;
        if (testWidth <= maxWidth) {
          currentLine += char;
          currentWidth = testWidth;
        } else {
          // If adding this character would exceed maxWidth, start new line
          lines.push(currentLine);
          currentLine = char;
          currentWidth = charWidth;
        }
      }
    }

    // Add the last line
    if (currentLine) {
      lines.push(currentLine);
    }

    this.ctx.font = originalFont;
    this.textWrapCache.set(cacheKey, lines);

    return lines;
  }
  
  /**
   * Get the width of a character, using cache if available
   */
  private getCharWidth(char: string, font: string): number {
    if (!this.ctx) return 0;
    
    const cacheKey = `${char}|${font}`;
    const cachedMetrics = this.charWidthCache.get(cacheKey);
    
    if (cachedMetrics !== undefined) {
      return cachedMetrics.width;
    }
    
    // Measure the character if not in cache
    const metrics = this.ctx.measureText(char);
    
    // Cache the result
    this.charWidthCache.set(cacheKey, metrics);
    console.log('Pre-measured character:',  this.charWidthCache);
    
    return metrics.width;
  }

  /**
   * Snap value to pixel boundary to prevent blurring
   */
  private snapToPixel(value: number): number {
    return Math.round(value);
  }
}

/**
 * Create a 2D renderer instance
 */
export function createRenderer2D(): Renderer {
  return new Renderer2D();
}
