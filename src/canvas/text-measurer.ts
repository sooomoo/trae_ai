import { Cache } from '../core/cache';

export interface TextMeasurement {
  text: string;
  width: number;
  height: number;
  baseline: number;
}

export interface TextMeasureResult {
  width: number;
  height: number;
  lines: TextMeasurement[];
  lineHeight: number;
}

interface TextMeasureCacheKey {
  text: string;
  font: string;
  fontSize: number;
  fontFamily: string;
  fontWeight: string;
  fontStyle: string;
  lineHeight: number;
  maxWidth?: number;
  maxLines?: number;
}

function cacheKeyToString(key: TextMeasureCacheKey): string {
  return JSON.stringify(key);
}

export class TextMeasurer {
  private offscreenCanvas: OffscreenCanvas;
  private ctx: OffscreenCanvasRenderingContext2D | null = null;
  private cache: Cache<TextMeasureResult>;
  private defaultFont: string = '14px system-ui, sans-serif';
  private ellipsis: string = '...';
  private ellipsisWidth: number = 0;

  constructor() {
    this.offscreenCanvas = new OffscreenCanvas(1, 1);
    this.ctx = this.offscreenCanvas.getContext('2d');
    this.cache = new Cache<TextMeasureResult>({ defaultTTL: 60000, cleanupInterval: 30000 });
    
    if (this.ctx) {
      this.ctx.font = this.defaultFont;
      this.ellipsisWidth = this.ctx.measureText(this.ellipsis).width;
    }
  }

  setDefaultFont(font: string): void {
    this.defaultFont = font;
    if (this.ctx) {
      this.ctx.font = font;
      this.ellipsisWidth = this.ctx.measureText(this.ellipsis).width;
    }
  }

  measure(options: {
    text: string;
    fontSize?: number;
    fontFamily?: string;
    fontWeight?: number | string;
    lineHeight?: number;
    maxWidth?: number;
    maxLines?: number;
  }): TextMeasureResult {
    const {
      text,
      fontSize = 14,
      fontFamily = 'sans-serif',
      fontWeight = 'normal',
      lineHeight,
      maxWidth,
      maxLines
    } = options;

    const resolvedLineHeight = lineHeight || fontSize * 1.2;
    
    const fontString = this.buildFontString(fontSize, fontFamily, fontWeight);
    
    const cacheKey: TextMeasureCacheKey = {
      text,
      font: fontString,
      fontSize,
      fontFamily,
      fontWeight: String(fontWeight),
      fontStyle: 'normal',
      lineHeight: resolvedLineHeight,
      maxWidth,
      maxLines
    };

    const cacheKeyStr = cacheKeyToString(cacheKey);
    const cached = this.cache.get(cacheKeyStr);
    if (cached) {
      return cached;
    }

    const result = this.doMeasure({
      text,
      font: fontString,
      lineHeight: resolvedLineHeight,
      maxWidth,
      maxLines
    });

    this.cache.set(cacheKeyStr, result);
    return result;
  }

  private buildFontString(fontSize: number, fontFamily: string, fontWeight: string | number): string {
    const weight = fontWeight && fontWeight !== 'normal' ? `${fontWeight} ` : '';
    return `${weight}${fontSize}px ${fontFamily}`;
  }

  private doMeasure(options: {
    text: string;
    font: string;
    lineHeight: number;
    maxWidth?: number;
    maxLines?: number;
  }): TextMeasureResult {
    const { text, font, lineHeight, maxWidth, maxLines } = options;
    
    if (!this.ctx) {
      return { width: 0, height: 0, lines: [], lineHeight };
    }

    this.ctx.font = font;
    this.ctx.textBaseline = 'top';

    if (!maxWidth) {
      const metrics = this.ctx.measureText(text);
      const width = metrics.width;
      const height = lineHeight;
      return {
        width,
        height,
        lines: [{ text, width, height, baseline: 0 }],
        lineHeight
      };
    }

    const lines: TextMeasurement[] = [];
    let remainingText = text;
    let totalWidth = 0;

    while (remainingText.length > 0) {
      const fullMetrics = this.ctx.measureText(remainingText);
      
      if (fullMetrics.width <= maxWidth) {
        lines.push({
          text: remainingText,
          width: fullMetrics.width,
          height: lineHeight,
          baseline: 0
        });
        totalWidth = Math.max(totalWidth, fullMetrics.width);
        break;
      }

      const splitIndex = this.binarySearchSplit(remainingText, maxWidth);
      const lineText = remainingText.slice(0, splitIndex);
      const lineMetrics = this.ctx.measureText(lineText);
      
      lines.push({
        text: lineText,
        width: lineMetrics.width,
        height: lineHeight,
        baseline: 0
      });
      
      totalWidth = Math.max(totalWidth, lineMetrics.width);

      if (maxLines && lines.length >= maxLines) {
        const lastLine = lines[lines.length - 1];
        if (lastLine) {
          const availableWidth = maxWidth - this.ellipsisWidth;
          if (lastLine.width > availableWidth) {
            for (let j = lastLine.text.length - 1; j >= 0; j--) {
              const clipText = lastLine.text.slice(0, j);
              const clipWidth = this.ctx.measureText(clipText).width;
              if (clipWidth <= availableWidth) {
                lastLine.text = clipText + this.ellipsis;
                lastLine.width = this.ctx.measureText(lastLine.text).width;
                break;
              }
            }
          }
        }
        break;
      }

      remainingText = remainingText.slice(splitIndex);
    }

    const height = lines.length * lineHeight;

    return {
      width: totalWidth,
      height,
      lines,
      lineHeight
    };
  }

  private binarySearchSplit(text: string, maxWidth: number): number {
    if (!this.ctx) return text.length;
    
    let low = 0;
    let high = text.length;
    let mid = 0;

    while (low < high) {
      mid = Math.floor((low + high + 1) / 2);
      const testText = text.slice(0, mid);
      const testWidth = this.ctx.measureText(testText).width;

      if (testWidth <= maxWidth) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }

    return low > 0 ? low : 1;
  }

  clearCache(): void {
    this.cache.clear();
  }

  destroy(): void {
    this.cache.destroy();
    this.offscreenCanvas = null as any;
    this.ctx = null;
  }
}
