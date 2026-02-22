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
    
    // Basic optimizations
    this.ctx.textBaseline = 'top';

    // Set canvas size with dpr and apply scaling
    this.resize(options.width, options.height);
    return Promise.resolve();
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

    const ctx = this.ctx;
    const width = this.canvas.width;
    const height = this.canvas.height;

    // Reset transform and clear
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Batch rendering for rectangles - most common case
    this.renderRectsBatch(elements, ctx);
    
    // Render other elements
    this.renderOtherElements(elements, ctx);
  }

  /**
   * Batch render rectangles for maximum performance
   */
  private renderRectsBatch(elements: Element[], ctx: CanvasRenderingContext2D): void {
    const rects = elements.filter(el => el.type === 'rect');
    if (rects.length === 0) return;

    // Group rectangles by fill color to minimize state changes
    const fillGroups = new Map<string, any[]>();
    const strokeGroups = new Map<string, any[]>();

    for (const element of rects) {
      const rect = element as any;
      if (!rect.width || !rect.height) continue;

      // Group by fill color
      if (rect.fill && rect.fill !== 'none') {
        const key = rect.fill;
        if (!fillGroups.has(key)) {
          fillGroups.set(key, []);
        }
        fillGroups.get(key)!.push(rect);
      }

      // Group by stroke style
      if (rect.stroke && rect.strokeWidth) {
        const key = `${rect.stroke}|${rect.strokeWidth}`;
        if (!strokeGroups.has(key)) {
          strokeGroups.set(key, []);
        }
        strokeGroups.get(key)!.push(rect);
      }
    }

    // Render fill groups first
    for (const [fillColor, group] of fillGroups) {
      ctx.fillStyle = fillColor;
      
      for (const rect of group) {
        if (rect.borderRadius) {
          ctx.beginPath();
          ctx.roundRect(rect.left, rect.top, rect.width, rect.height, rect.borderRadius);
          ctx.fill();
        } else {
          ctx.fillRect(rect.left, rect.top, rect.width, rect.height);
        }
      }
    }

    // Render stroke groups
    for (const [strokeKey, group] of strokeGroups) {
      const [strokeColor, strokeWidth] = strokeKey.split('|');
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = parseFloat(strokeWidth);
      
      for (const rect of group) {
        if (rect.borderRadius) {
          ctx.beginPath();
          ctx.roundRect(rect.left, rect.top, rect.width, rect.height, rect.borderRadius);
          ctx.stroke();
        } else {
          ctx.strokeRect(rect.left, rect.top, rect.width, rect.height);
        }
      }
    }
  }

  /**
   * Render non-rectangle elements
   */
  private renderOtherElements(elements: Element[], ctx: CanvasRenderingContext2D): void {
    for (const element of elements) {
      switch (element.type) {
        case 'text':
          this.renderText(element as any, element.left, element.top);
          break;
        case 'line':
          this.renderLine(element as any, element.left, element.top);
          break;
        case 'path':
          this.renderPath(element as any, element.left, element.top);
          break;
      }
    }
  }

  /**
   * Resize the canvas
   */
  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;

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
          this.ctx.fillText(line, left, y);
        }
        if (element.stroke && element.strokeWidth) {
          this.ctx.strokeText(line, left, y);
        }
        y += parseInt(font) * lineHeight;
      }
    } else {
      // No wrapping
      if (element.fill) {
        this.ctx.fillText(text, left, top);
      }
      if (element.stroke && element.strokeWidth) {
        this.ctx.strokeText(text, left, top);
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
   * Render multiple rectangles in batch
   */
  private renderRects(elements: Element[]): void {
    if (!this.ctx || elements.length === 0) return;

    this.ctx.save();

    for (const element of elements) {
      if (element.type === 'rect') {
        const rect = element as RectElement;
        if (!rect.width || !rect.height) continue;
        
        if (element.opacity !== undefined) {
          this.ctx.globalAlpha = element.opacity;
        }

        this.renderRect(rect, element.left, element.top);
      }
    }

    this.ctx.restore();
  }

  /**
   * Render multiple texts in batch
   */
  private renderTexts(elements: Element[]): void {
    if (!this.ctx || elements.length === 0) return;

    this.ctx.save();

    for (const element of elements) {
      if (element.type === 'text') {
        const text = element as TextElement;
        
        if (element.opacity !== undefined) {
          this.ctx.globalAlpha = element.opacity;
        }

        this.renderText(text, element.left, element.top);
      }
    }

    this.ctx.restore();
  }

  /**
   * Render multiple lines in batch
   */
  private renderLines(elements: Element[]): void {
    if (!this.ctx || elements.length === 0) return;

    this.ctx.save();

    for (const element of elements) {
      if (element.type === 'line') {
        const line = element as LineElement;
        
        if (element.opacity !== undefined) {
          this.ctx.globalAlpha = element.opacity;
        }

        this.renderLine(line, element.left, element.top);
      }
    }

    this.ctx.restore();
  }

  /**
   * Render multiple paths in batch
   */
  private renderPaths(elements: Element[]): void {
    if (!this.ctx || elements.length === 0) return;

    this.ctx.save();

    for (const element of elements) {
      if (element.type === 'path') {
        const path = element as PathElement;
        
        if (element.opacity !== undefined) {
          this.ctx.globalAlpha = element.opacity;
        }

        this.renderPath(path, element.left, element.top);
      }
    }

    this.ctx.restore();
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

    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = words[0] || '';

    for (let i = 1; i < words.length; i++) {
      const testLine = `${currentLine} ${words[i]}`;
      const metrics = this.ctx.measureText(testLine);
      const testWidth = metrics.width;

      if (testWidth <= maxWidth) {
        currentLine = testLine;
      } else {
        lines.push(currentLine);
        currentLine = words[i] || '';
      }
    }

    lines.push(currentLine);
    this.ctx.font = originalFont;

    this.textWrapCache.set(cacheKey, lines);

    return lines;
  }

  /**
   * Snap value to pixel boundary to prevent blurring
   */
  private snapToPixel(value: number): number {
    return Math.round(value * this.dpr) / this.dpr;
  }
}

/**
 * Create a 2D renderer instance
 */
export function createRenderer2D(): Renderer {
  return new Renderer2D();
}
