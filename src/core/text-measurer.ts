import { Cache } from '../core/cache';

export interface TextMeasurement {
  text: string;
  width: number;
  height: number;
  metrics: TextMetrics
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
  lineHeight?: number;
  maxWidth?: number;
  maxLines?: number;
  textBaseline?: CanvasTextBaseline;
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

  getContext(): OffscreenCanvasRenderingContext2D | null {
    return this.ctx;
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
    textBaseline?: CanvasTextBaseline;
  }): TextMeasureResult {
    const {
      text,
      fontSize = 14,
      fontFamily = 'sans-serif',
      fontWeight = 'normal',
      lineHeight,
      maxWidth,
      maxLines,
      textBaseline
    } = options;


    const fontString = this.buildFontString(fontSize, lineHeight || fontSize, fontFamily, fontWeight);
    // console.log('fontString', fontString)
    const cacheKey: TextMeasureCacheKey = {
      text,
      font: fontString,
      fontSize,
      fontFamily,
      fontWeight: String(fontWeight),
      fontStyle: 'normal',
      lineHeight: lineHeight,
      maxWidth: maxWidth ? Math.round(maxWidth) : undefined,
      maxLines,
      textBaseline
    };

    const cacheKeyStr = cacheKeyToString(cacheKey);
    const cached = this.cache.get(cacheKeyStr);
    if (cached) {
      return cached;
    }

    const result = this.doMeasure({
      text,
      font: fontString,
      fontSize,
      lineHeight,
      maxWidth,
      maxLines,
      textBaseline
    });

    this.cache.set(cacheKeyStr, result);
    return result;
  }

  private buildFontString(fontSize: number, lineHeight: number, fontFamily: string, fontWeight: string | number): string {
    const weight = fontWeight && fontWeight !== 'normal' ? `${fontWeight} ` : '';
    return `${weight}${fontSize}px / ${lineHeight}px ${fontFamily}`;
  }

  private doMeasure(options: {
    text: string;
    font: string;
    fontSize: number;
    lineHeight?: number;
    maxWidth?: number;
    maxLines?: number;
    textBaseline?: CanvasTextBaseline;
  }): TextMeasureResult {
    const { text, font, fontSize, lineHeight, maxWidth, maxLines, textBaseline } = options;

    if (!this.ctx) {
      return { width: 0, height: 0, lines: [], lineHeight: 0 };
    }

    this.ctx.font = font;
    this.ctx.textBaseline = textBaseline || 'alphabetic';

    if (!maxWidth) {
      const metrics = this.ctx.measureText(text);
      const width = metrics.width;
      const height = metrics.fontBoundingBoxDescent + metrics.fontBoundingBoxAscent;
      return {
        width,
        height,
        lines: [{ text, width, height: lineHeight || height, metrics, baseline: 0 }],
        lineHeight: lineHeight || height
      };
    }

    const lines: TextMeasurement[] = [];
    let remainingText = text;
    let totalWidth = 0;

    while (remainingText.length > 0) {
      const fullMetrics = this.ctx.measureText(remainingText);
      const fullWidth = fullMetrics.width;
      const fullHeight = fullMetrics.fontBoundingBoxDescent + fullMetrics.fontBoundingBoxAscent;
      console.log('fullWidth', fullWidth, remainingText, fullMetrics)

      if (fullWidth <= maxWidth) {
        lines.push({
          text: remainingText,
          width: fullWidth,
          height: lineHeight || fullHeight,
          metrics: fullMetrics,
          baseline: 0
        });
        totalWidth = Math.max(totalWidth, fullWidth);
        break;
      }

      const tmpRemain = [...remainingText]
      const splitIndex = this.binarySearchSplit(tmpRemain, maxWidth);
      const lineText = tmpRemain.slice(0, splitIndex).join('');
      const lineMetrics = this.ctx.measureText(lineText);
      const lineMetricsHeight = lineMetrics.fontBoundingBoxDescent + lineMetrics.fontBoundingBoxAscent;
      const lineWidth = lineMetrics.width;
      lines.push({
        text: lineText,
        width: lineWidth,
        height: lineHeight || lineMetricsHeight,// lineMetrics.actualBoundingBoxAscent + lineMetrics.actualBoundingBoxDescent,
        metrics: lineMetrics,
        baseline: 0
      });

      totalWidth = Math.max(totalWidth, lineWidth);

      if (maxLines && lines.length >= maxLines) {
        const lastLine = lines[lines.length - 1];
        if (lastLine) {
          const availableWidth = maxWidth - this.ellipsisWidth;
          if (lastLine.width > availableWidth) {
            for (let j = lastLine.text.length - 1; j >= 0; j--) {
              const clipText = lastLine.text.slice(0, j);
              const clipMetrics = this.ctx.measureText(clipText);
              const clipWidth = clipMetrics.width;
              if (clipWidth <= availableWidth) {
                lastLine.text = clipText + this.ellipsis;
                const ellipsisMetrics = this.ctx.measureText(lastLine.text);
                lastLine.width = ellipsisMetrics.width;
                break;
              }
            }
          }
        }
        break;
      }

      remainingText = tmpRemain.slice(splitIndex).join('');
    }

    const height = lines.reduce((acc, cur) => acc + cur.height, 0);

    return {
      width: totalWidth,
      height,
      lines,
      lineHeight: lineHeight || 0
    };
  }

  private binarySearchSplit(text: string[], maxWidth: number): number {
    if (!this.ctx) return text.length;

    let low = 0;
    let high = text.length;
    let mid = 0;

    while (low < high) {
      mid = Math.floor((low + high + 1) / 2);
      const testText = text.slice(0, mid);
      const testMetrics = this.ctx.measureText(testText.join(''));
      const testWidth = testMetrics.width;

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

  measureWithAvailableWidth(options: {
    text: string;
    fontSize: number;
    fontFamily: string;
    fontWeight: number | string;
    lineHeight: number;
    availableWidth: number;
    maxWidth: number;
  }): { fitting: TextMeasureResult; remaining: TextMeasureResult } {
    const { text, fontSize, fontFamily, fontWeight, lineHeight, availableWidth, maxWidth } = options;

    const fontString = this.buildFontString(fontSize, lineHeight || fontSize, fontFamily, fontWeight);

    if (availableWidth <= 0 || !text) {
      return {
        fitting: { width: 0, height: 0, lines: [], lineHeight },
        remaining: this.measure({ text, fontSize, fontFamily, fontWeight, lineHeight, maxWidth })
      };
    }

    if (!this.ctx) {
      return {
        fitting: { width: 0, height: 0, lines: [], lineHeight },
        remaining: { width: 0, height: 0, lines: [], lineHeight }
      };
    }

    this.ctx.font = fontString;
    this.ctx.textBaseline = 'top';

    const fullMetrics = this.ctx.measureText(text);
    const fullWidth = fullMetrics.actualBoundingBoxRight - fullMetrics.actualBoundingBoxLeft;

    if (fullWidth <= availableWidth) {
      return {
        fitting: { width: fullWidth, height: lineHeight, lines: [{ text, width: fullWidth, height: lineHeight, metrics: fullMetrics, baseline: 0 }], lineHeight },
        remaining: { width: 0, height: 0, lines: [], lineHeight }
      };
    }

    let splitIndex = this.binarySearchSplit([...text], availableWidth);
    let fittingText = text.slice(0, splitIndex);
    let fittingMetrics = this.ctx.measureText(fittingText);
    let fittingWidth = fittingMetrics.actualBoundingBoxRight - fittingMetrics.actualBoundingBoxLeft;

    while (fittingWidth > availableWidth && splitIndex > 0) {
      splitIndex--;
      fittingText = text.slice(0, splitIndex);
      fittingMetrics = this.ctx.measureText(fittingText);
      fittingWidth = fittingMetrics.actualBoundingBoxRight - fittingMetrics.actualBoundingBoxLeft;
    }

    const remainingText = text.slice(splitIndex);

    const fitting: TextMeasureResult = {
      width: fittingWidth,
      height: lineHeight,
      lines: [{ text: fittingText, width: fittingWidth, height: lineHeight, metrics: fittingMetrics, baseline: 0 }],
      lineHeight
    };

    const remaining: TextMeasureResult = remainingText
      ? this.measure({ text: remainingText, fontSize, fontFamily, fontWeight, lineHeight, maxWidth })
      : { width: 0, height: 0, lines: [], lineHeight };

    return { fitting, remaining };
  }

  destroy(): void {
    this.cache.destroy();
    this.offscreenCanvas = null as any;
    this.ctx = null;
  }
}

export const textMeasurer = new TextMeasurer();
