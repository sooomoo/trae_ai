import { Cache } from './cache';

export interface ParsedFont {
  fontSize: number;
  fontFamily: string;
  fontWeight: string;
  fontStyle: string;
  lineHeight: number;
}

export class FontParser {
  private cache: Cache<ParsedFont>;

  constructor() {
    this.cache = new Cache<ParsedFont>({ defaultTTL: 300000 });
  }

  parse(font?: string): ParsedFont {
    const key = font === undefined ? 'undefined' : (font === '' ? 'empty' : font);

    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const result = this.doParse(font);
    this.cache.set(key, result);
    return result;
  }

  private doParse(font?: string): ParsedFont {
    const defaultResult = {
      fontSize: 14,
      fontFamily: 'sans-serif',
      fontWeight: 'normal',
      fontStyle: 'normal',
      lineHeight: 16.8
    };

    if (!font) {
      return defaultResult;
    }

    let parsedFontSize = defaultResult.fontSize;
    let parsedFontFamily = defaultResult.fontFamily;
    let parsedFontWeight = defaultResult.fontWeight;
    let parsedFontStyle = defaultResult.fontStyle;
    let parsedLineHeight = defaultResult.lineHeight;

    const slashIndex = font.indexOf('/');
    let sizeAndFamily: string = '';
    let sizeLineHeightParts: string[] = [];

    if (slashIndex !== -1) {
      sizeAndFamily = font.substring(0, slashIndex).trim();
      const prefixParts = sizeAndFamily.split(/\s+/);
      if (prefixParts.length === 2) {
        parsedFontWeight = prefixParts[0]!;
        parsedFontSize = parseFloat(prefixParts[1]!);
      } else if (prefixParts.length === 3) {
        parsedFontStyle = prefixParts[0]!;
        parsedFontWeight = prefixParts[1]!;
        parsedFontSize = parseFloat(prefixParts[2]!);
      } else if(prefixParts.length === 1){
        parsedFontSize = parseFloat(prefixParts[0]!);
      }
      const afterSlash = font.substring(slashIndex + 1).trim();
      const remainingParts = afterSlash.split(/\s+/);
      let lineHeightPart = remainingParts[0] || '';
      if (lineHeightPart.endsWith('px')) {
        parsedLineHeight = parseFloat(lineHeightPart);
        parsedFontFamily = remainingParts.slice(1).join(' ');
      } else {
        parsedFontFamily = afterSlash;
      }
      // sizeLineHeightParts = parsedFontFamily.split(/\s+/);
    } else {
      const remainingParts = font.split(/\s+/);
      let fontSizePart = remainingParts[0] || '';
      if (fontSizePart.endsWith('px')) {
        parsedFontSize = parseFloat(fontSizePart);
        parsedFontFamily = remainingParts.slice(1).join(' ');
      } else {
        parsedFontFamily = font;
      }
      // sizeLineHeightParts = parsedFontFamily.split(/\s+/);
    }
    console.log('sizeLineHeightParts:', sizeAndFamily, parsedFontFamily, parsedLineHeight, parsedFontSize, sizeLineHeightParts);

    // for (let i = sizeLineHeightParts.length - 1; i >= 0; i--) {
    //   const part = sizeLineHeightParts[i]!;
    //   if (part.endsWith('px')) { 
    //     parsedFontFamily = sizeLineHeightParts.slice(i + 1).join(' ');
    //     if (!parsedFontFamily) {
    //       parsedFontFamily = defaultResult.fontFamily;
    //     }

    //     for (let j = 0; j < i; j++) {
    //       const bp = sizeLineHeightParts[j]!;
    //       if (bp === 'italic' || bp === 'oblique') {
    //         parsedFontStyle = 'italic';
    //       } else if (!isNaN(Number(bp)) || bp === 'bold' || bp === 'lighter' || bp === 'bolder' || bp === 'normal') {
    //         parsedFontWeight = bp;
    //       }
    //     }
    //     break;
    //   }
    // }

    if (parsedLineHeight === defaultResult.lineHeight) {
      parsedLineHeight = parsedFontSize * 1.2;
    }

    if (!parsedFontFamily) {
      parsedFontFamily = defaultResult.fontFamily;
    }

    return {
      fontSize: parsedFontSize,
      fontFamily: parsedFontFamily,
      fontWeight: parsedFontWeight,
      fontStyle: parsedFontStyle,
      lineHeight: parsedLineHeight
    };
  }
}

export const fontParser = new FontParser();
