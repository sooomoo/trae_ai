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
  private defaultFont: string = '16px Arial';

  /**
   * Initialize the renderer
   */
  init(canvas: OffscreenCanvas, options: RendererInitOptions): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
    this.dpr = options.dpr;
    this.defaultFont = options.font || this.defaultFont;
    this.width = options.width;
    this.height = options.height;

    // Set canvas size with dpr and apply scaling
    this.resize(options.width, options.height);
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
    if (!this.ctx) return;

    this.clear();

    // Render each element - dpr scaling is already applied
    // Worker has already calculated absolute coordinates
    for (const element of elements) {
      this.renderElement(element);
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
      this.ctx.setTransform(1, 0, 0, 1, 0, 0); // Reset first
      this.ctx.scale(this.dpr, this.dpr); // Re-apply scaling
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
    this.ctx.save();
    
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

    this.ctx.restore();
  }

  /**
   * Render a rectangle
   */
  private renderRect(element: RectElement, left: number, top: number): void {
    if (!this.ctx || !element.width || !element.height) return;

    const width = element.width;
    const height = element.height;
    const borderRadius = element.borderRadius || 0;

    // Begin path
    this.ctx.beginPath();

    // Handle border radius
    if (typeof borderRadius === 'number') {
      const radius = Math.min(borderRadius, width / 2, height / 2);
      if (typeof this.ctx.roundRect === 'function') {
        this.ctx.roundRect(left, top, width, height, radius);
      } else {
        this.drawRoundRectFallback(left, top, width, height, radius);
      }
    } else if (Array.isArray(borderRadius)) {
      if (typeof this.ctx.roundRect === 'function') {
        this.ctx.roundRect(left, top, width, height, borderRadius);
      } else {
        const radius = Math.min(Number(borderRadius[0] || 0), width / 2, height / 2);
        this.drawRoundRectFallback(left, top, width, height, radius);
      }
    } else {
      this.ctx.rect(left, top, width, height);
    }

    // Fill
    if (element.fill) {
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
   * Fallback for roundRect
   */
  private drawRoundRectFallback(x: number, y: number, width: number, height: number, radius: number): void {
    if (!this.ctx) return;

    // Draw rounded rectangle using arcs
    this.ctx.moveTo(x + radius, y);
    this.ctx.lineTo(x + width - radius, y);
    this.ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    this.ctx.lineTo(x + width, y + height - radius);
    this.ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    this.ctx.lineTo(x + radius, y + height);
    this.ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    this.ctx.lineTo(x, y + radius);
    this.ctx.quadraticCurveTo(x, y, x + radius, y);
    this.ctx.closePath();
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
    if (element.fill) {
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
   * Render a line
   */
  private renderLine(element: LineElement, left: number, top: number): void {
    if (!this.ctx || !element.points || element.points.length < 2) return;

    const points = element.points;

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

    // Begin path
    this.ctx.beginPath();
    this.ctx.moveTo(left + points[0][0], top + points[0][1]);

    // Draw line segments
    for (let i = 1; i < points.length; i++) {
      this.ctx.lineTo(left + points[i][0], top + points[i][1]);
    }

    // Stroke
    this.ctx.stroke();
  }

  /**
   * Render a path
   */
  private renderPath(element: PathElement, left: number, top: number): void {
    if (!this.ctx || !element.commands || element.commands.length === 0) return;

    // Set path properties
    if (element.fill) {
      this.ctx.fillStyle = element.fill;
    }
    if (element.stroke && element.strokeWidth) {
      this.ctx.strokeStyle = element.stroke;
      this.ctx.lineWidth = element.strokeWidth;
    }

    // Begin path
    this.ctx.beginPath();

    // Process path commands
    for (const command of element.commands) {
      switch (command.type) {
        case 'moveTo':
          if (command.params.length >= 2) {
            this.ctx.moveTo(left + command.params[0], top + command.params[1]);
          }
          break;
        case 'lineTo':
          if (command.params.length >= 2) {
            this.ctx.lineTo(left + command.params[0], top + command.params[1]);
          }
          break;
        case 'quadraticCurveTo':
          if (command.params.length >= 4) {
            this.ctx.quadraticCurveTo(
              left + command.params[0], top + command.params[1],
              left + command.params[2], top + command.params[3]
            );
          }
          break;
        case 'bezierCurveTo':
          if (command.params.length >= 6) {
            this.ctx.bezierCurveTo(
              left + command.params[0], top + command.params[1],
              left + command.params[2], top + command.params[3],
              left + command.params[4], top + command.params[5]
            );
          }
          break;
        case 'arc':
          if (command.params.length >= 5) {
            this.ctx.arc(
              left + command.params[0], top + command.params[1],
              command.params[2],
              command.params[3],
              command.params[4],
              command.params[5] || false
            );
          }
          break;
        case 'arcTo':
          if (command.params.length >= 5) {
            this.ctx.arcTo(
              left + command.params[0], top + command.params[1],
              left + command.params[2], top + command.params[3],
              command.params[4]
            );
          }
          break;
      }
    }

    // Close path if needed
    if (element.closed) {
      this.ctx.closePath();
    }

    // Fill
    if (element.fill) {
      this.ctx.fill();
    }

    // Stroke
    if (element.stroke && element.strokeWidth) {
      this.ctx.stroke();
    }
  }

  /**
   * Wrap text to fit maxWidth
   */
  private wrapText(text: string, font: string, maxWidth: number): string[] {
    if (!this.ctx) return [text];

    const originalFont = this.ctx.font;
    this.ctx.font = font;

    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = words[0];

    for (let i = 1; i < words.length; i++) {
      const testLine = `${currentLine} ${words[i]}`;
      const metrics = this.ctx.measureText(testLine);
      const testWidth = metrics.width;

      if (testWidth <= maxWidth) {
        currentLine = testLine;
      } else {
        lines.push(currentLine);
        currentLine = words[i];
      }
    }

    lines.push(currentLine);
    this.ctx.font = originalFont;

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
