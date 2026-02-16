/**
 * Text measurement utility using OffscreenCanvas
 * Provides accurate text width and height measurement with wrapping support
 */

// Text measurement result interface
export interface TextMeasurement {
  // Total width of the text
  width: number;
  // Total height of the text (including multiple lines)
  height: number;
  // Array of text lines after wrapping
  lines: string[];
  // Height of a single line
  lineHeight: number;
}

/**
 * Text measurer class using OffscreenCanvas for accurate measurements
 */
export class TextMeasurer {
  private canvas: OffscreenCanvas;
  private ctx: OffscreenCanvasRenderingContext2D;

  constructor() {
    // Create a small OffscreenCanvas for text measurement
    this.canvas = new OffscreenCanvas(1, 1);
    this.ctx = this.canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
  }

  /**
   * Measure text with optional wrapping
   * @param text Text to measure
   * @param font Font string (e.g., "16px Arial")
   * @param maxWidth Maximum width for wrapping
   * @returns Text measurement result
   */
  measureText(text: string, font: string, maxWidth: number): TextMeasurement {
    if (!text) {
      return {
        width: 0,
        height: 0,
        lines: [],
        lineHeight: 0
      };
    }

    // Set font
    this.ctx.font = font;

    // Get line height from font size
    const lineHeight = this.getLineHeightFromFont(font);

    // If no maxWidth, just measure the entire text
    if (!maxWidth || maxWidth <= 0) {
      const metrics = this.ctx.measureText(text);
      return {
        width: metrics.width,
        height: lineHeight,
        lines: [text],
        lineHeight
      };
    }

    // Handle wrapping
    const lines = this.wrapText(text, font, maxWidth);
    let totalWidth = 0;

    // Measure each line to find the maximum width
    for (const line of lines) {
      const metrics = this.ctx.measureText(line);
      totalWidth = Math.max(totalWidth, metrics.width);
    }

    // Calculate total height
    const totalHeight = lines.length * lineHeight;

    return {
      width: totalWidth,
      height: totalHeight,
      lines,
      lineHeight
    };
  }

  /**
   * Wrap text to fit within maxWidth
   * @param text Text to wrap
   * @param font Font string
   * @param maxWidth Maximum width
   * @returns Array of wrapped lines
   */
  private wrapText(text: string, font: string, maxWidth: number): string[] {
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
        lines.push(currentLine || '');
        currentLine = words[i] || '';
      }
    }

    lines.push(currentLine || '');
    return lines;
  }

  /**
   * Extract line height from font string
   * @param font Font string
   * @returns Estimated line height
   */
  private getLineHeightFromFont(font: string): number {
    // Extract font size from font string
    const fontSizeMatch = font.match(/(\d+)px/);
    if (fontSizeMatch) {
      const fontSize = parseInt(fontSizeMatch[1] || '16');
      // Line height is typically 1.2 times font size
      return fontSize * 1.2;
    }

    // Default line height
    return 16 * 1.2;
  }

  /**
   * Measure a single line of text
   * @param text Single line of text
   * @param font Font string
   * @returns Width of the text
   */
  measureSingleLine(text: string, font: string): number {
    this.ctx.font = font;
    return this.ctx.measureText(text).width;
  }
}

// Create a singleton instance of TextMeasurer
let textMeasurerInstance: TextMeasurer | null = null;

/**
 * Get singleton instance of TextMeasurer
 */
export function getTextMeasurer(): TextMeasurer {
  if (!textMeasurerInstance) {
    textMeasurerInstance = new TextMeasurer();
  }
  return textMeasurerInstance;
}
