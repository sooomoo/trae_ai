import {
  type Element,
  type AnyElement,
  ElementType,
  type FlexLayoutOptions,
  type RelativeLayoutOptions,
  type ImageElement,
  LayoutType,
  type Clip,
  type TextElement,
  type LineElement,
  type PathElement,
  type RectElement,
  type ClipWithRef,
  type RichTextElement,
  type RichTextSegment
} from './canvas.share';
import { Renderer2D } from './canvas.render.2d';
import { pixelSnapFloor, pixelSnap, round2, type Renderer } from './canvas.render';
import { getEasing, type EasingName } from './canvas.ease';
import { lerpColor, isColorValue } from '../core/color';
import { TextMeasurer } from './text-measurer';

interface Animation {
  elementId: string;
  property: string;
  from: number | string;
  to: number | string;
  duration: number;
  startTime: number;
  ease: EasingName;
  id: string;
  valueType: 'number' | 'color';
  reverse: boolean;
  forever: boolean;
  isReversing: boolean;
}

export class Canvas {
  private canvas: HTMLCanvasElement;
  private renderer: Renderer | null = null;
  private initialized: boolean = false;
  private elements: Map<string, AnyElement> = new Map();
  private eventListeners: Map<string, ((event: any) => void)[]> = new Map();
  private imageCache: Map<string, HTMLImageElement> = new Map();

  private animations: Map<string, Animation> = new Map();
  private needsUpdateLayout: boolean = true;
  private needsUpdateRenders: boolean = true;
  private needsPaint: boolean = true;
  private rootElements: string[] = [];
  private renderableElementsCache: AnyElement[] = [];
  private viewportElementsCache: AnyElement[] = [];
  private animationFrameId: number | null = null;
  private hoveredElement: AnyElement | null = null;
  private _width: number = 0;
  private _height: number = 0;
  private boundClickHandler: (event: MouseEvent) => void = () => { };
  private boundMouseMoveHandler: (event: MouseEvent) => void = () => { };
  private detectFontTimer: number | null = null;
  private latestFont: string = "";
  private dpr: number = window.devicePixelRatio;
  private dprInterval: number | null = null;
  private textMeasurer: TextMeasurer;

  private layoutProps = new Set<string>(['width', 'height', 'fontSize', 'children', 'layout', 'layoutOptions',
    'text', 'font', 'fontFamily', 'fontWeight', 'maxWidth', 'lineHeight', 'maxLines',
    'src', 'image', 'segments', 'parentId'
  ]);
  private renderProps = new Set<string>(['translate', 'scale', 'rotate', 'transformOrigin', 'borderRadius',
    'left', 'top', 'points', 'commands', 'objectFit', 'slice']);
  private paintProps = new Set<string>(['opacity', 'fill', 'stroke', 'strokeWidth', 'clip', 'textAlign', 'verticalAlign',
    'textDecorationWidth', 'fontStyle', 'textDecoration', 'textDecorationColor', 'textDecorationWidth',
    'lineCap', 'lineJoin', 'closed', 'color', 'backgroundColor'
  ]);


  get width(): number {
    return this._width;
  }

  get height(): number {
    return this._height;
  }

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.canvas = canvas;
    this.textMeasurer = new TextMeasurer();

    this.listenFontChange();
    this.listenDprChange();

    console.log('Using font:', this.latestFont);
    this.renderer = new Renderer2D();
    this.renderer.init(this.canvas, { dpr: window.devicePixelRatio, font: this.latestFont, width: width, height: height });
    this.textMeasurer.setDefaultFont(this.latestFont);
    this.initialized = true;

    this.setupEventListeners();
    this.resize(this._width, this._height);
    this.startRenderLoop();
  }

  private listenFontChange() {
    this.latestFont = getComputedStyle(this.canvas).font;
    const detectFont = () => {
      const font = getComputedStyle(this.canvas).font;
      if (font !== this.latestFont) {
        this.latestFont = font;
        this.renderer?.changeDefaultFont(font);
        this.textMeasurer.setDefaultFont(font);
      }
    }

    document.fonts.ready.then(detectFont);
    if (this.detectFontTimer) clearInterval(this.detectFontTimer);
    this.detectFontTimer = setInterval(detectFont, 16);
  }

  private listenDprChange() {
    this.dprInterval = setInterval(() => {
      const currentDpr = window.devicePixelRatio;
      if (currentDpr !== this.dpr) {
        this.dpr = currentDpr;
        if (!this.initialized) return;
        this.renderer?.resize(this._width, this._height, this.dpr);
      }
    }, 100);
  }

  private setupEventListeners(): void {
    this.boundClickHandler = this.handleClick.bind(this);
    this.boundMouseMoveHandler = this.handleMouseMove.bind(this);
    this.canvas.addEventListener('click', this.boundClickHandler);
    this.canvas.addEventListener('mousemove', this.boundMouseMoveHandler);
  }

  private getMousePosition(event: MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left),
      y: (event.clientY - rect.top)
    };
  }

  private findElementAtPoint(x: number, y: number): AnyElement | null {
    for (let i = this.viewportElementsCache.length - 1; i >= 0; i--) {
      const element = this.viewportElementsCache[i]!;
      if (this.isPointInElement(x, y, element)) {
        return element;
      }
    }
    return null;
  }

  private isPointInElement(x: number, y: number, element: AnyElement): boolean {
    const left = element.aabb?.x || element.left || 0;
    const top = element.aabb?.y || element.top || 0;
    const right = element.aabb?.right || 0;
    const bottom = element.aabb?.bottom || 0;

    return x >= left && x <= right && y >= top && y <= bottom;
  }

  private handleClick(event: MouseEvent): void {
    const pos = this.getMousePosition(event);
    const element = this.findElementAtPoint(pos.x, pos.y);

    if (element) {
      this.triggerEvent('click', { element, x: pos.x, y: pos.y });
    }
  }

  private handleMouseMove(event: MouseEvent): void {
    const pos = this.getMousePosition(event);
    const element = this.findElementAtPoint(pos.x, pos.y);

    if (element !== this.hoveredElement) {
      if (this.hoveredElement) {
        this.triggerEvent('mouseleave', { element: this.hoveredElement, x: pos.x, y: pos.y });
      }

      this.hoveredElement = element;

      if (element) {
        this.triggerEvent('mouseenter', { element, x: pos.x, y: pos.y });
      }
    }
  }

  private triggerEvent(event: string, data: any): void {
    const listeners = this.eventListeners.get(event) || [];
    for (const listener of listeners) {
      listener(data);
    }
  }

  private startRenderLoop(): void {
    const renderLoop = (timestamp: number) => {
      this.updateAnimations(timestamp);

      if (this.needsUpdateLayout) {
        this.updateLayouts();
        this.updateRenders();
        this.needsUpdateLayout = false;
        this.needsPaint = true;
      } else if (this.needsUpdateRenders) {
        this.updateRenders();
        this.needsUpdateRenders = false;
        this.needsPaint = true;
      }

      if (this.needsPaint) {
        this.renderer?.render(this.viewportElementsCache);
        this.needsPaint = false
      }
      this.animationFrameId = requestAnimationFrame(renderLoop);
    };

    this.animationFrameId = requestAnimationFrame(renderLoop);
  }

  private updateAnimations(timestamp: number) {
    const animationsToRemove: string[] = [];

    let checkProp = ''
    for (const [animId, anim] of this.animations) {
      const element = this.elements.get(anim.elementId);
      if (!element) {
        animationsToRemove.push(animId);
        continue
      }

      const elapsed = timestamp - anim.startTime;
      const progress = Math.min(elapsed / anim.duration, 1);
      const easedProgress = getEasing(anim.ease).getValue(progress);

      let currentValue: number | string;
      if (anim.valueType === 'color') {
        currentValue = lerpColor(anim.from as string, anim.to as string, easedProgress);
      } else {
        currentValue = (anim.from as number) + ((anim.to as number) - (anim.from as number)) * easedProgress;
      }

      checkProp = anim.property
      if (anim.property.includes('.')) {
        const [parentProp, childProp] = anim.property.split('.');
        checkProp = parentProp!
        if (!element[checkProp]) {
          element[checkProp] = {};
        }
        element[checkProp][childProp!] = currentValue;
      } else {
        element[checkProp] = currentValue;
      }
      element.__isAnimating = true;

      if (!this.needsUpdateLayout && this.layoutProps.has(checkProp)) {
        this.needsUpdateLayout = true;
      }
      if (!this.needsUpdateRenders && this.renderProps.has(checkProp)) {
        this.needsUpdateRenders = true;
      }
      if (!this.needsPaint && this.paintProps.has(checkProp)) {
        this.needsPaint = true;
      }

      if (progress >= 1) {
        if (anim.reverse && anim.forever) {
          const temp = anim.from;
          anim.from = anim.to;
          anim.to = temp;
          anim.isReversing = !anim.isReversing;
          anim.startTime = timestamp;
        } else if (anim.reverse && !anim.isReversing) {
          const temp = anim.from;
          anim.from = anim.to;
          anim.to = temp;
          anim.isReversing = true;
          anim.startTime = timestamp;
        } else if (anim.forever) {
          anim.startTime = timestamp;
        } else {
          animationsToRemove.push(animId);
          if (element) {
            element.__isAnimating = false;
          }
        }
      }
    }

    for (const animId of animationsToRemove) {
      this.animations.delete(animId);
    }
  }

  private isNotInViewport(element: Element): boolean {
    const aabb = element.aabb;
    return aabb !== undefined && (
      aabb.x + aabb.width <= 0 ||
      aabb.x >= this._width ||
      aabb.y + aabb.height <= 0 ||
      aabb.y >= this._height
    );
  }

  private updateLayouts(): void {
    const renderable: AnyElement[] = [];
    const stack: AnyElement[] = [];

    const roots = this.rootElements.map(id => this.elements.get(id)).filter((el): el is AnyElement => el !== undefined);

    for (let i = roots.length - 1; i >= 0; i--) {
      const root = roots[i]!;
      root.__parent = undefined;
      stack.push(root);
    }

    while (stack.length > 0) {
      const element = stack.pop()!;

      if (element.type === ElementType.TEXT) {
        this.measureTextElement(element as TextElement);
      } else if (element.type === ElementType.RICH_TEXT) {
        this.measureRichTextElement(element as RichTextElement);
      } else if (element.type === ElementType.RECT) {
        this.buildRectPath(element as RectElement);
      } else if (element.type === ElementType.LINE) {
        this.buildLinePath(element as LineElement);
      } else if (element.type === ElementType.PATH) {
        this.buildPathElementPath(element as PathElement);
      }

      if (element.layout === LayoutType.FLEX) {
        this.performFlexLayout(element);
      }

      renderable.push(element);

      if (element.children && element.children.length > 0) {
        for (let j = element.children.length - 1; j >= 0; j--) {
          const childId = element.children[j]!;
          const child = this.elements.get(childId);
          if (child) {
            child.__parent = element;
            stack.push(child);
          }
        }
      }
    }

    this.renderableElementsCache = renderable;
  }

  private measureTextElement(element: TextElement): void {
    const {
      text = '',
      font,
      fontSize,
      fontFamily,
      fontWeight,
      lineHeight,
      maxWidth,
      maxLines,
      width: specifiedWidth,
      height: specifiedHeight
    } = element;

    const parsedFont = this.parseFont(font);
    const resolvedFontSize = fontSize ?? parsedFont.fontSize;
    const resolvedFontFamily = fontFamily ?? parsedFont.fontFamily;
    const resolvedFontWeight = fontWeight ?? parsedFont.fontWeight;
    const resolvedLineHeight = lineHeight ?? parsedFont.lineHeight;

    const measurement = this.textMeasurer.measure({
      text,
      fontSize: resolvedFontSize,
      fontFamily: resolvedFontFamily,
      fontWeight: resolvedFontWeight,
      lineHeight: resolvedLineHeight,
      maxWidth,
      maxLines
    });

    element.__measurements = {
      width: measurement.width,
      height: measurement.height,
      lines: measurement.lines,
      lineHeight: measurement.lineHeight
    };

    let renderWidth: number;
    let renderHeight: number;

    if (specifiedWidth !== undefined) {
      renderWidth = specifiedWidth;
    } else if (maxWidth !== undefined) {
      renderWidth = Math.min(measurement.width, maxWidth);
    } else {
      renderWidth = measurement.width;
    }

    if (specifiedHeight !== undefined) {
      renderHeight = specifiedHeight;
    } else if (maxLines !== undefined && lineHeight !== undefined) {
      renderHeight = Math.min(measurement.height, maxLines * lineHeight);
    } else {
      renderHeight = measurement.height;
    }

    element.__renderSize = { width: renderWidth, height: renderHeight };
  }

  private measureRichTextElement(element: RichTextElement): void {
    const { segments, width: specifiedWidth, lineHeight: elementLineHeight } = element;

    if (!segments || segments.length === 0) {
      element.__measurements = { width: 0, height: 0, lineHeight: elementLineHeight || 16.8, segments: [] };
      element.__renderSize = { width: 0, height: 0 };
      return;
    }

    const resolvedLineHeight = elementLineHeight || 16.8;
    const maxWidth = specifiedWidth || Infinity;
    const measuredSegments: { width: number; height: number; metrics: TextMetrics }[] = [];
    let totalWidth = 0;
    let totalHeight = 0;

    for (const segment of segments) {
      const { text, font, fontSize, fontFamily, fontWeight, lineHeight } = segment;
      const parsedFont = this.parseFont(font);
      const resolvedFontSize = fontSize ?? parsedFont.fontSize;
      const resolvedFontFamily = fontFamily ?? parsedFont.fontFamily;
      const resolvedFontWeight = fontWeight ?? parsedFont.fontWeight;
      const resolvedSegmentLineHeight = lineHeight ?? resolvedLineHeight;

      const measurement = this.textMeasurer.measure({
        text,
        fontSize: resolvedFontSize,
        fontFamily: resolvedFontFamily,
        fontWeight: resolvedFontWeight,
        lineHeight: resolvedSegmentLineHeight,
        maxWidth: maxWidth
      });

      if (measurement.lines.length > 0) {
        measuredSegments.push({
          width: measurement.width,
          height: measurement.height,
          metrics: measurement.lines[0]!.metrics
        });
        totalWidth = Math.max(totalWidth, measurement.width);
        totalHeight += measurement.height;
      }
    }

    if (measuredSegments.length > 0 && totalHeight === 0) {
      totalHeight = resolvedLineHeight;
    }

    element.__measurements = {
      width: totalWidth,
      height: totalHeight,
      lineHeight: resolvedLineHeight,
      segments: measuredSegments
    };

    const renderWidth = specifiedWidth ?? totalWidth;
    const renderHeight = element.height ?? totalHeight;

    element.__renderSize = { width: renderWidth, height: renderHeight };
  }

  private parseFont(font?: string): { fontSize: number; fontFamily: string; fontWeight: string; fontStyle: string; lineHeight: number } {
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
    let sizeAndFamily: string;
    let sizeLineHeightParts: string[] = [];

    if (slashIndex !== -1) {
      sizeAndFamily = font.substring(0, slashIndex).trim();
      const afterSlash = font.substring(slashIndex + 1).trim();
      const remainingParts = afterSlash.split(/\s+/);
      let lineHeightPart = remainingParts[0] || '';
      if (lineHeightPart.endsWith('px')) {
        parsedLineHeight = parseFloat(lineHeightPart);
        parsedFontFamily = remainingParts.slice(1).join(' ');
      } else {
        parsedFontFamily = afterSlash;
      }
      sizeLineHeightParts = sizeAndFamily.split(/\s+/);
    } else {
      sizeLineHeightParts = font.split(/\s+/);
    }

    for (let i = sizeLineHeightParts.length - 1; i >= 0; i--) {
      const part = sizeLineHeightParts[i]!;
      if (part.endsWith('px')) {
        parsedFontSize = parseFloat(part);
        parsedFontFamily = sizeLineHeightParts.slice(i + 1).join(' ');
        if (!parsedFontFamily) {
          parsedFontFamily = defaultResult.fontFamily;
        }

        for (let j = 0; j < i; j++) {
          const bp = sizeLineHeightParts[j]!;
          if (bp === 'italic' || bp === 'oblique') {
            parsedFontStyle = 'italic';
          } else if (!isNaN(Number(bp)) || bp === 'bold' || bp === 'lighter' || bp === 'bolder' || bp === 'normal') {
            parsedFontWeight = bp;
          }
        }
        break;
      }
    }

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

  private calculateLineAABB(element: LineElement): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } {
    const { points } = element;
    if (!points || points.length < 2) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const point of points) {
      const [x, y] = point;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }

    return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
  }

  private calculatePathAABB(element: PathElement): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } {
    const { commands } = element;
    if (!commands || commands.length === 0) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
    }
    let minX = Infinity, minY = Infinity;
    let maxX = -Infinity, maxY = -Infinity;

    function update(x: number, y: number) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }

    let currentX = 0;
    let currentY = 0;
    for (const cmd of commands) {
      switch (cmd.type) {
        case 'moveTo':
        case 'lineTo':
          update(cmd.params[0]!, cmd.params[1]!);
          break;
        case 'quadraticCurveTo':
          // 包含控制点和终点
          update(cmd.params[0]!, cmd.params[1]!);
          update(cmd.params[2]!, cmd.params[3]!);
          currentX = cmd.params[0]!; currentY = cmd.params[1]!;
          break;
        case 'bezierCurveTo':
          // 包含两个控制点和终点
          update(cmd.params[0]!, cmd.params[1]!);
          update(cmd.params[2]!, cmd.params[3]!);
          update(cmd.params[4]!, cmd.params[5]!);
          break;
        case 'arc':
        case 'arcTo':
          update(cmd.params[0]! - cmd.params[2]!, cmd.params[1]! - cmd.params[2]!);
          update(cmd.params[0]! + cmd.params[2]!, cmd.params[1]! + cmd.params[2]!);
          break;
      }
    }

    return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
  }

  private buildRectPath(element: RectElement): void {
    const { width, height, borderRadius } = element;
    if (!width || !height) {
      element.__path2D = undefined;
      element.__relativeAABB = undefined;
      return;
    }

    const x = pixelSnap(0, this.dpr);
    const y = pixelSnap(0, this.dpr);
    const w = pixelSnap(width, this.dpr);
    const h = pixelSnap(height, this.dpr);

    const path = new Path2D();

    if (!borderRadius || borderRadius === 0) {
      path.rect(x, y, w, h);
    } else if (typeof borderRadius === 'number') {
      const r = pixelSnap(borderRadius, this.dpr);
      this.buildRoundedRectPath(path, x, y, w, h, r);
    } else if (Array.isArray(borderRadius)) {
      const radii = borderRadius.map(r => pixelSnap(r, this.dpr));
      if (radii.length === 1) {
        this.buildRoundedRectPath(path, x, y, w, h, radii[0]!);
      } else if (radii.length === 2) {
        this.buildRoundedRectPath(path, x, y, w, h, radii[0]!, radii[1]!);
      } else if (radii.length === 4) {
        this.buildRoundedRectPath(path, x, y, w, h, radii[0]!, radii[1]!, radii[2]!, radii[3]!);
      }
    }

    element.__path2D = path;
    element.__relativeAABB = {
      minX: x,
      minY: y,
      maxX: x + w,
      maxY: y + h,
      width: w,
      height: h
    };
  }

  private buildRoundedRectPath(
    path: Path2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radiusTopLeft?: number,
    radiusTopRight?: number,
    radiusBottomRight?: number,
    radiusBottomLeft?: number
  ): void {
    const rtl = radiusTopLeft ?? 0;
    const rtr = radiusTopRight ?? rtl;
    const rbr = radiusBottomRight ?? rtl;
    const rbl = radiusBottomLeft ?? rtr;

    path.moveTo(x + rtl, y);
    path.lineTo(x + width - rtr, y);
    if (rtr > 0) {
      path.arcTo(x + width, y, x + width, y + rtr, rtr);
    }
    path.lineTo(x + width, y + height - rbr);
    if (rbr > 0) {
      path.arcTo(x + width, y + height, x + width - rbr, y + height, rbr);
    }
    path.lineTo(x + rbl, y + height);
    if (rbl > 0) {
      path.arcTo(x, y + height, x, y + height - rbl, rbl);
    }
    path.lineTo(x, y + rtl);
    if (rtl > 0) {
      path.arcTo(x, y, x + rtl, y, rtl);
    }
    path.closePath();
  }

  private buildLinePath(element: LineElement): void {
    const { points } = element;
    if (!points || points.length < 2) {
      element.__path2D = undefined;
      element.__relativeAABB = undefined;
      return;
    }

    const path = new Path2D();
    const [firstX, firstY] = points[0]!;
    const snappedFirstX = pixelSnap(firstX, this.dpr);
    const snappedFirstY = pixelSnap(firstY, this.dpr);

    let minX = snappedFirstX;
    let minY = snappedFirstY;
    let maxX = snappedFirstX;
    let maxY = snappedFirstY;

    path.moveTo(snappedFirstX, snappedFirstY);

    for (let i = 1; i < points.length; i++) {
      const [px, py] = points[i]!;
      const snappedX = pixelSnap(px, this.dpr);
      const snappedY = pixelSnap(py, this.dpr);
      path.lineTo(snappedX, snappedY);
      minX = Math.min(minX, snappedX);
      minY = Math.min(minY, snappedY);
      maxX = Math.max(maxX, snappedX);
      maxY = Math.max(maxY, snappedY);
    }

    element.__path2D = path;
    element.__relativeAABB = {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY
    };
  }

  private buildPathElementPath(element: PathElement): void {
    const { commands } = element;
    if (!commands || commands.length === 0) {
      element.__path2D = undefined;
      element.__relativeAABB = undefined;
      return;
    }

    const path = new Path2D();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const updateBounds = (x: number, y: number) => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    };

    let currentX = 0;
    let currentY = 0;

    for (const cmd of commands) {
      const params = cmd.params.map(p => pixelSnap(p, this.dpr));

      switch (cmd.type) {
        case 'moveTo':
          currentX = params[0]!;
          currentY = params[1]!;
          path.moveTo(currentX, currentY);
          updateBounds(currentX, currentY);
          break;
        case 'lineTo':
          currentX = params[0]!;
          currentY = params[1]!;
          path.lineTo(currentX, currentY);
          updateBounds(currentX, currentY);
          break;
        case 'quadraticCurveTo':
          path.quadraticCurveTo(params[0]!, params[1]!, params[2]!, params[3]!);
          this.updateQuadraticBounds(currentX, currentY, params[0]!, params[1]!, params[2]!, params[3]!, updateBounds);
          currentX = params[2]!;
          currentY = params[3]!;
          break;
        case 'bezierCurveTo':
          path.bezierCurveTo(params[0]!, params[1]!, params[2]!, params[3]!, params[4]!, params[5]!);
          this.updateCubicBounds(currentX, currentY, params[0]!, params[1]!, params[2]!, params[3]!, params[4]!, params[5]!, updateBounds);
          currentX = params[4]!;
          currentY = params[5]!;
          break;
        case 'arc':
          path.arc(params[0]!, params[1]!, params[2]!, params[3]!, params[4]!, params[5]! > 0);
          this.updateArcBounds(params[0]!, params[1]!, params[2]!, params[3]!, params[4]!, updateBounds);
          currentX = params[0]! + params[2]! * Math.cos(params[4]!);
          currentY = params[1]! + params[2]! * Math.sin(params[4]!);
          break;
        case 'arcTo':
          path.arcTo(params[0]!, params[1]!, params[2]!, params[3]!, params[4]!);
          updateBounds(params[0]!, params[1]!);
          updateBounds(params[2]!, params[3]!);
          currentX = params[2]!;
          currentY = params[3]!;
          break;
      }
    }

    if (element.closed) {
      path.closePath();
    }

    element.__path2D = path;

    if (minX === Infinity || minY === Infinity) {
      element.__relativeAABB = undefined;
    } else {
      element.__relativeAABB = {
        minX,
        minY,
        maxX,
        maxY,
        width: maxX - minX,
        height: maxY - minY
      };
    }
  }

  private updateQuadraticBounds(
    startX: number,
    startY: number,
    cpX: number,
    cpY: number,
    endX: number,
    endY: number,
    updateBounds: (x: number, y: number) => void
  ): void {
    updateBounds(startX, startY);
    updateBounds(endX, endY);

    const denominatorX = startX - 2 * cpX + endX;
    if (denominatorX !== 0) {
      const tX = (startX - cpX) / denominatorX;
      if (tX > 0 && tX < 1) {
        const x = Math.pow(1 - tX, 2) * startX + 2 * (1 - tX) * tX * cpX + Math.pow(tX, 2) * endX;
        const y = Math.pow(1 - tX, 2) * startY + 2 * (1 - tX) * tX * cpY + Math.pow(tX, 2) * endY;
        updateBounds(x, y);
      }
    }

    const denominatorY = startY - 2 * cpY + endY;
    if (denominatorY !== 0) {
      const tY = (startY - cpY) / denominatorY;
      if (tY > 0 && tY < 1) {
        const x = Math.pow(1 - tY, 2) * startX + 2 * (1 - tY) * tY * cpX + Math.pow(tY, 2) * endX;
        const y = Math.pow(1 - tY, 2) * startY + 2 * (1 - tY) * tY * cpY + Math.pow(tY, 2) * endY;
        updateBounds(x, y);
      }
    }
  }

  private updateCubicBounds(
    startX: number,
    startY: number,
    cp1X: number,
    cp1Y: number,
    cp2X: number,
    cp2Y: number,
    endX: number,
    endY: number,
    updateBounds: (x: number, y: number) => void
  ): void {
    updateBounds(startX, startY);
    updateBounds(endX, endY);

    const solveCubic = (a: number, b: number, c: number, d: number): number[] => {
      if (a === 0) return solveQuadratic(b, c, d);
      const p = (3 * b * a - b * b) / (9 * a * a);
      const q = (2 * b * b * b - 9 * a * b * c + 27 * a * a * d) / (27 * a * a * a);
      const discriminant = p * p * p + q * q;
      if (discriminant > 0) {
        const u = Math.cbrt(-q + Math.sqrt(discriminant));
        const v = Math.cbrt(-q - Math.sqrt(discriminant));
        return [u + v - b / (3 * a)];
      } else if (discriminant === 0) {
        if (p === 0 && q === 0) {
          return [-b / (3 * a)];
        }
        return [2 * Math.cbrt(-q) - b / (3 * a), -Math.cbrt(-q) - b / (3 * a)];
      } else {
        const angle = Math.acos(-q / Math.sqrt(-p * p * p));
        const r = 2 * Math.sqrt(-p);
        return [
          r * Math.cos(angle / 3) - b / (3 * a),
          r * Math.cos((angle + 2 * Math.PI) / 3) - b / (3 * a),
          r * Math.cos((angle + 4 * Math.PI) / 3) - b / (3 * a)
        ];
      }
    };

    const solveQuadratic = (a: number, b: number, c: number): number[] => {
      const discriminant = b * b - 4 * a * c;
      if (discriminant < 0) return [];
      if (discriminant === 0) return [-b / (2 * a)];
      return [(-b + Math.sqrt(discriminant)) / (2 * a), (-b - Math.sqrt(discriminant)) / (2 * a)];
    };

    const bezierX = (t: number) => Math.pow(1 - t, 3) * startX + 3 * Math.pow(1 - t, 2) * t * cp1X + 3 * (1 - t) * Math.pow(t, 2) * cp2X + Math.pow(t, 3) * endX;
    const bezierY = (t: number) => Math.pow(1 - t, 3) * startY + 3 * Math.pow(1 - t, 2) * t * cp1Y + 3 * (1 - t) * Math.pow(t, 2) * cp2Y + Math.pow(t, 3) * endY;

    const rootsX = solveCubic(3 * (endX - 3 * cp2X + 3 * cp1X - startX), 6 * (cp2X - 2 * cp1X + startX), 3 * (cp1X - startX), startX - cp1X);
    const rootsY = solveCubic(3 * (endY - 3 * cp2Y + 3 * cp1Y - startY), 6 * (cp2Y - 2 * cp1Y + startY), 3 * (cp1Y - startY), startY - cp1Y);

    for (const t of rootsX) {
      if (t > 0 && t < 1) {
        updateBounds(bezierX(t), bezierY(t));
      }
    }
    for (const t of rootsY) {
      if (t > 0 && t < 1) {
        updateBounds(bezierX(t), bezierY(t));
      }
    }
  }

  private updateArcBounds(
    centerX: number,
    centerY: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    updateBounds: (x: number, y: number) => void
  ): void {
    let start = startAngle;
    let end = endAngle;

    while (start < 0) {
      start += 2 * Math.PI;
      end += 2 * Math.PI;
    }

    if (end - start >= 2 * Math.PI) {
      updateBounds(centerX - radius, centerY - radius);
      updateBounds(centerX + radius, centerY + radius);
      return;
    }

    const checkAngle = (angle: number) => {
      while (angle < 0) angle += 2 * Math.PI;
      while (angle > 2 * Math.PI) angle -= 2 * Math.PI;
      return angle;
    };

    const angles = [start, end];
    for (let i = 0; i < 4; i++) {
      const quadrantAngle = i * Math.PI / 2;
      if (checkAngle(start) <= quadrantAngle && checkAngle(end) > quadrantAngle) {
        angles.push(quadrantAngle);
      }
    }

    for (const angle of angles) {
      const normalizedAngle = checkAngle(angle);
      const x = centerX + radius * Math.cos(normalizedAngle);
      const y = centerY + radius * Math.sin(normalizedAngle);
      updateBounds(x, y);
    }
  }

  private updateRenders(): void {
    const cache = this.renderableElementsCache;
    this.viewportElementsCache = [];

    for (let i = 0; i < cache.length; i++) {
      const element = cache[i]!;
      const parent = element.__parent;

      const parentRenderX = parent?.__renderX ?? parent?.left ?? 0;
      const parentRenderY = parent?.__renderY ?? parent?.top ?? 0;

      let absoluteLeft = parentRenderX + (element.left || 0);
      let absoluteTop = parentRenderY + (element.top || 0);

      element.__renderX = absoluteLeft;
      element.__renderY = absoluteTop;
      this.calculateAABB(element, absoluteLeft, absoluteTop);
      element.isInViewport = !this.isNotInViewport(element);
      if (element.isInViewport) {
        this.viewportElementsCache.push(element);
      }
      element.__hasAnimatingAncestor = element.__isAnimating || parent?.__hasAnimatingAncestor || parent?.__isAnimating || false;

      const parentClipStack = parent?.__clipStack ?? [];
      const currentClipStack = element.clip
        ? [...parentClipStack, { clip: element.clip, element }]
        : parentClipStack;
      element.__clipStack = currentClipStack;
    }
  }

  private calculateAABB(element: AnyElement, absoluteLeft: number, absoluteTop: number): void {
    let width: number;
    let height: number;
    let minX: number;
    let minY: number;
    let maxX: number;
    let maxY: number;

    if (element.type === ElementType.TEXT && element.__renderSize) {
      width = element.__renderSize.width;
      height = element.__renderSize.height;
      minX = element.__renderX ?? 0;
      minY = element.__renderY ?? 0;
      maxX = minX + width;
      maxY = minY + height;
    } else if (element.type === ElementType.RICH_TEXT && element.__renderSize) {
      width = element.__renderSize.width;
      height = element.__renderSize.height;
      minX = element.__renderX ?? 0;
      minY = element.__renderY ?? 0;
      maxX = minX + width;
      maxY = minY + height;
    } else if (element.type === ElementType.RECT && element.__relativeAABB) {
      const rectBounds = element.__relativeAABB;
      const offsetX = element.__renderX ?? 0;
      const offsetY = element.__renderY ?? 0;
      minX = offsetX + rectBounds.minX;
      minY = offsetY + rectBounds.minY;
      maxX = offsetX + rectBounds.maxX;
      maxY = offsetY + rectBounds.maxY;
      width = rectBounds.width;
      height = rectBounds.height;
    } else if (element.type === ElementType.LINE && element.__relativeAABB) {
      const lineBounds = element.__relativeAABB;
      const offsetX = element.__renderX ?? 0;
      const offsetY = element.__renderY ?? 0;
      minX = offsetX + lineBounds.minX;
      minY = offsetY + lineBounds.minY;
      maxX = offsetX + lineBounds.maxX;
      maxY = offsetY + lineBounds.maxY;
      width = lineBounds.width;
      height = lineBounds.height;
    } else if (element.type === ElementType.PATH && element.__relativeAABB) {
      const pathBounds = element.__relativeAABB;
      const offsetX = element.__renderX ?? 0;
      const offsetY = element.__renderY ?? 0;
      minX = offsetX + pathBounds.minX;
      minY = offsetY + pathBounds.minY;
      maxX = offsetX + pathBounds.maxX;
      maxY = offsetY + pathBounds.maxY;
      width = pathBounds.width;
      height = pathBounds.height;
    } else {
      width = element.width ?? 10;
      height = element.height ?? 10;
      minX = element.__renderX ?? 0;
      minY = element.__renderY ?? 0;
      maxX = minX + width;
      maxY = minY + height;
    }

    if (element.translate) {
      minX += element.translate.x;
      minY += element.translate.y;
      maxX += element.translate.x;
      maxY += element.translate.y;
    }

    if (element.scale) {
      const originX = absoluteLeft + (element.transformOrigin?.x ?? 0);
      const originY = absoluteTop + (element.transformOrigin?.y ?? 0);

      const corners = [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: minX, y: maxY },
        { x: maxX, y: maxY }
      ];

      let newMinX = Infinity;
      let newMinY = Infinity;
      let newMaxX = -Infinity;
      let newMaxY = -Infinity;

      for (const corner of corners) {
        const scaledX = originX + (corner.x - originX) * element.scale.x;
        const scaledY = originY + (corner.y - originY) * element.scale.y;
        newMinX = Math.min(newMinX, scaledX);
        newMinY = Math.min(newMinY, scaledY);
        newMaxX = Math.max(newMaxX, scaledX);
        newMaxY = Math.max(newMaxY, scaledY);
      }

      minX = newMinX;
      minY = newMinY;
      maxX = newMaxX;
      maxY = newMaxY;
    }

    if (element.rotate) {
      const originX = absoluteLeft + (element.transformOrigin?.x ?? width / 2);
      const originY = absoluteTop + (element.transformOrigin?.y ?? height / 2);

      const corners = [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: minX, y: maxY },
        { x: maxX, y: maxY }
      ];

      const angle = (element.rotate * Math.PI) / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      let newMinX = Infinity;
      let newMinY = Infinity;
      let newMaxX = -Infinity;
      let newMaxY = -Infinity;

      for (const corner of corners) {
        const dx = corner.x - originX;
        const dy = corner.y - originY;
        const rotatedX = originX + dx * cos - dy * sin;
        const rotatedY = originY + dx * sin + dy * cos;
        newMinX = Math.min(newMinX, rotatedX);
        newMinY = Math.min(newMinY, rotatedY);
        newMaxX = Math.max(newMaxX, rotatedX);
        newMaxY = Math.max(newMaxY, rotatedY);
      }

      minX = newMinX;
      minY = newMinY;
      maxX = newMaxX;
      maxY = newMaxY;
    }

    element.aabb ||= { x: 0, y: 0, right: 0, bottom: 0, width: 0, height: 0 };
    width = maxX - minX;
    height = maxY - minY;
    element.aabb.x = minX
    element.aabb.y = minY
    element.aabb.right = maxX
    element.aabb.bottom = maxY
    element.aabb.width = width
    element.aabb.height = height
  }

  private performFlexLayout(element: AnyElement): void {
    if (!element.children || element.children.length === 0) return;

    const children = element.children
      .map(id => this.elements.get(id))
      .filter((el): el is AnyElement => el !== undefined);
    if (children.length === 0) return;

    const layoutOptions = element.layoutOptions || {};
    const flexDirection = (layoutOptions as any).flexDirection || 'row';
    const justifyContent = (layoutOptions as any).justifyContent || 'flex-start';
    const alignItems = (layoutOptions as any).alignItems || 'stretch';

    const availableWidth = element.width || this._width;
    const availableHeight = element.height || this._height;

    if (flexDirection === 'row') {
      let totalChildWidth = 0;
      for (const child of children) {
        if (child.width) {
          totalChildWidth += child.width;
        }
      }

      let spacing = 0;
      if (justifyContent === 'space-between' && children.length > 1) {
        spacing = (availableWidth - totalChildWidth) / (children.length - 1);
      } else if (justifyContent === 'space-around' && children.length > 0) {
        spacing = (availableWidth - totalChildWidth) / (children.length * 2);
      }

      let x = 0;
      if (justifyContent === 'center') {
        x = (availableWidth - totalChildWidth) / 2;
      } else if (justifyContent === 'flex-end') {
        x = availableWidth - totalChildWidth;
      } else if (justifyContent === 'space-around') {
        x = spacing;
      }

      for (const child of children) {
        child.left = x;
        child.top = 0;

        if (alignItems === 'center') {
          child.top = (availableHeight - (child.height || 0)) / 2;
        } else if (alignItems === 'flex-end') {
          child.top = availableHeight - (child.height || 0);
        }

        this.elements.set(child.id, child);

        if (justifyContent === 'space-around') {
          x += (child.width || 0) + spacing * 2;
        } else {
          x += (child.width || 0) + spacing;
        }
      }
    } else {
      let totalChildHeight = 0;
      for (const child of children) {
        if (child.height) {
          totalChildHeight += child.height;
        }
      }

      let spacing = 0;
      if (justifyContent === 'space-between' && children.length > 1) {
        spacing = (availableHeight - totalChildHeight) / (children.length - 1);
      } else if (justifyContent === 'space-around' && children.length > 0) {
        spacing = (availableHeight - totalChildHeight) / (children.length * 2);
      }

      let y = 0;
      if (justifyContent === 'center') {
        y = (availableHeight - totalChildHeight) / 2;
      } else if (justifyContent === 'flex-end') {
        y = availableHeight - totalChildHeight;
      } else if (justifyContent === 'space-around') {
        y = spacing;
      }

      for (const child of children) {
        child.left = 0;
        child.top = y;

        if (alignItems === 'center') {
          child.left = (availableWidth - (child.width || 0)) / 2;
        } else if (alignItems === 'flex-end') {
          child.left = availableWidth - (child.width || 0);
        }

        this.elements.set(child.id, child);

        if (justifyContent === 'space-around') {
          y += (child.height || 0) + spacing * 2;
        } else {
          y += (child.height || 0) + spacing;
        }
      }
    }
  }

  getCanvasElement(): HTMLCanvasElement {
    return this.canvas;
  }

  destroy(): void {
    if (!this.initialized) return;

    this.canvas.removeEventListener('click', this.handleClick.bind(this));
    this.canvas.removeEventListener('mousemove', this.handleMouseMove.bind(this));

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (this.renderer) {
      this.renderer.destroy();
      this.renderer = null;
    }

    if (this.textMeasurer) {
      this.textMeasurer.destroy();
      this.textMeasurer = null as any;
    }

    if (this.detectFontTimer) clearInterval(this.detectFontTimer);
    if (this.dprInterval) clearInterval(this.dprInterval);
    this.dprInterval = null;
    this.detectFontTimer = null;
    this.dprInterval = null;
    this.elements.clear();
    this.animations.clear();
    this.eventListeners.clear();
    this.initialized = false;
  }

  resize(width: number, height: number): void {
    if (!this.initialized || !this.renderer) return;
    this.dpr = window.devicePixelRatio;
    this._width = pixelSnapFloor(width, this.dpr); // 此处向下取整，确保像素整数
    this._height = pixelSnapFloor(height, this.dpr); // 此处向下取整，确保像素整数
    this._width = round2(this._width); // 保留2位小数, 超过2位小数会导致画布偶尔出现模糊，主要是 style.width 无法支持更多的小数位
    this._height = round2(this._height); // 保留2位小数, 超过2位小数会导致画布偶尔出现模糊，主要是 style.height 无法支持更多的小数位
    console.log('Canvas resized to:', this._width, this._height);
    this.canvas.style.width = `${this._width}px`;
    this.canvas.style.height = `${this._height}px`;
    this.renderer.resize(this._width, this._height, this.dpr);
  }

  addElement(element: AnyElement, parentId?: string): void {
    if (!this.initialized) return;

    if (element.type === ElementType.IMAGE) {
      const imageElement = element as ImageElement;

      if (this.imageCache.has(imageElement.src)) {
        const cachedImage = this.imageCache.get(imageElement.src)!;
        imageElement.image = cachedImage;
        if (!imageElement.width && !imageElement.height) {
          imageElement.width = cachedImage.width;
          imageElement.height = cachedImage.height;
        } else if (imageElement.width && !imageElement.height) {
          imageElement.height = cachedImage.height * (imageElement.width / cachedImage.width);
        } else if (!imageElement.width && imageElement.height) {
          imageElement.width = cachedImage.width * (imageElement.height / cachedImage.height);
        }
        this.needsUpdateLayout = true;
      } else {
        const img = new Image();
        img.src = imageElement.src;
        img.onload = () => {
          this.imageCache.set(imageElement.src, img);
          imageElement.image = img;
          if (!imageElement.width && !imageElement.height) {
            imageElement.width = img.width;
            imageElement.height = img.height;
          } else if (imageElement.width && !imageElement.height) {
            imageElement.height = img.height * (imageElement.width / img.width);
          } else if (!imageElement.width && imageElement.height) {
            imageElement.width = img.width * (imageElement.height / img.height);
          }
          this.needsUpdateLayout = true;
        };
      }
    }

    if (parentId) {
      element.parentId = parentId;
      const parent = this.elements.get(parentId);
      if (parent) {
        if (!parent.children) {
          parent.children = [];
        }
        parent.children.push(element.id);
      }
    } else {
      this.rootElements.push(element.id);
    }

    this.elements.set(element.id, element);
    this.needsUpdateLayout = true;
  }

  removeElement(elementId: string): void {
    if (!this.initialized) return;

    const element = this.elements.get(elementId);
    if (element && !element.parentId) {
      const index = this.rootElements.indexOf(elementId);
      if (index > -1) {
        this.rootElements.splice(index, 1);
      }
    }

    this.elements.delete(elementId);

    for (const [animId, anim] of this.animations) {
      if (anim.elementId === elementId) {
        this.animations.delete(animId);
      }
    }

    for (const element of this.elements.values()) {
      if (element.children) {
        const index = element.children.indexOf(elementId);
        if (index > -1) {
          element.children.splice(index, 1);
        }
      }
    }
    this.needsUpdateLayout = true;
  }

  clearAllElements(): void {
    if (!this.initialized) return;

    this.elements.clear();
    this.rootElements = [];
    this.animations.clear();
    this.renderableElementsCache = [];
    this.needsUpdateRenders = true;
    this.needsUpdateLayout = true;
    this.needsPaint = true;
  }

  updateElement(elementId: string, properties: Partial<AnyElement>): void {
    if (!this.initialized) return;

    const element = this.elements.get(elementId);
    if (!element) return;

    const updatedElement = { ...element, ...properties };
    this.elements.set(elementId, updatedElement as any);

    const keys = Object.keys(properties);
    if (keys.some(key => this.layoutProps.has(key))) {
      this.needsUpdateLayout = true;
    } else if (keys.some(key => this.renderProps.has(key))) {
      this.needsUpdateRenders = true;
    } else {
      this.needsPaint = true;
    }
  }

  animate(elementId: string, property: string, from: number | string, to: number | string, duration: number, ease: string = 'linear', reverse: boolean = false, forever: boolean = false): void {
    if (!this.initialized) return;

    const valueType: 'number' | 'color' = isColorValue(from) && isColorValue(to) ? 'color' : 'number';

    const animation: Animation = {
      elementId,
      property,
      from,
      to,
      duration,
      startTime: performance.now(),
      ease: ease as EasingName,
      id: `anim_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      valueType,
      reverse,
      forever,
      isReversing: false
    };

    this.animations.set(animation.id, animation);
  }

  animateTransform(elementId: string, property: 'translate' | 'scale' | 'rotate', from: { x: number; y: number } | number, to: { x: number; y: number } | number, duration: number, ease: string = 'linear', reverse: boolean = false, forever: boolean = false): void {
    if (!this.initialized) return;

    if (property === 'rotate') {
      const fromValue = from as number;
      const toValue = to as number;
      this.animate(elementId, 'rotate', fromValue, toValue, duration, ease, reverse, forever);
    } else {
      const fromObj = from as { x: number; y: number };
      const toObj = to as { x: number; y: number };

      this.animate(elementId, `${property}.x`, fromObj.x, toObj.x, duration, ease, reverse, forever);
      this.animate(elementId, `${property}.y`, fromObj.y, toObj.y, duration, ease, reverse, forever);
    }
  }

  addEventListener(event: string, listener: (event: any) => void): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(listener);
  }

  removeEventListener(event: string, listener: (event: any) => void): void {
    const listeners = this.eventListeners.get(event) || [];
    const index = listeners.indexOf(listener);
    if (index > -1) {
      listeners.splice(index, 1);
    }
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }
}

export namespace Elements {
  export function createRect(options: {
    id?: string;
    left: number;
    top: number;
    width: number;
    height: number;
    borderRadius?: number | number[];
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    rotate?: number;
    transformOrigin?: { x: number; y: number };
    layout?: LayoutType;
    layoutOptions?: FlexLayoutOptions | RelativeLayoutOptions;
    children?: string[];
    clip?: Clip;
  }): RectElement {
    return {
      id: options.id || `rect_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: ElementType.RECT,
      left: options.left,
      top: options.top,
      width: options.width,
      height: options.height,
      borderRadius: options.borderRadius,
      fill: options.fill,
      stroke: options.stroke,
      strokeWidth: options.strokeWidth,
      opacity: options.opacity,
      translate: options.translate,
      scale: options.scale,
      rotate: options.rotate,
      transformOrigin: options.transformOrigin,
      layout: options.layout,
      layoutOptions: options.layoutOptions,
      children: options.children,
      clip: options.clip
    };
  }

  export function createText(options: {
    id?: string;
    left: number;
    top: number;
    width?: number;
    height?: number;
    text: string;
    font?: string;
    fontSize?: number;
    fontFamily?: string;
    fontWeight?: number | string;
    fontStyle?: 'normal' | 'italic';
    textDecoration?: 'none' | 'underline' | 'overline' | 'line-through';
    textDecorationColor?: string;
    textDecorationWidth?: number;
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
    textAlign?: 'left' | 'center' | 'right';
    textBaseline?: 'top' | 'middle' | 'bottom';
    verticalAlign?: 'top' | 'middle' | 'bottom';
    maxWidth?: number;
    lineHeight?: number;
    maxLines?: number;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    layout?: LayoutType;
    layoutOptions?: FlexLayoutOptions | RelativeLayoutOptions;
    children?: string[];
    clip?: Clip;
  }): TextElement {
    return {
      id: options.id || `text_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: ElementType.TEXT,
      left: options.left,
      top: options.top,
      text: options.text,
      font: options.font,
      fontSize: options.fontSize,
      fontFamily: options.fontFamily,
      fontWeight: options.fontWeight,
      fontStyle: options.fontStyle,
      textDecoration: options.textDecoration,
      textDecorationColor: options.textDecorationColor,
      textDecorationWidth: options.textDecorationWidth,
      fill: options.fill,
      stroke: options.stroke,
      strokeWidth: options.strokeWidth,
      opacity: options.opacity,
      textAlign: options.textAlign,
      textBaseline: options.textBaseline,
      verticalAlign: options.verticalAlign,
      maxWidth: options.maxWidth,
      lineHeight: options.lineHeight,
      maxLines: options.maxLines,
      width: options.width,
      height: options.height,
      translate: options.translate,
      scale: options.scale,
      layout: options.layout,
      layoutOptions: options.layoutOptions,
      children: options.children,
      clip: options.clip
    };
  }

  export function createLine(options: {
    id?: string;
    left: number;
    top: number;
    points: [number, number][];
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
    lineCap?: 'butt' | 'round' | 'square';
    lineJoin?: 'miter' | 'round' | 'bevel';
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    rotate?: number;
    transformOrigin?: { x: number; y: number };
    layout?: LayoutType;
    layoutOptions?: FlexLayoutOptions | RelativeLayoutOptions;
    children?: string[];
    clip?: Clip;
  }): LineElement {
    return {
      id: options.id || `line_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: ElementType.LINE,
      left: options.left,
      top: options.top,
      points: options.points,
      stroke: options.stroke,
      strokeWidth: options.strokeWidth,
      opacity: options.opacity,
      lineCap: options.lineCap,
      lineJoin: options.lineJoin,
      translate: options.translate,
      scale: options.scale,
      rotate: options.rotate,
      transformOrigin: options.transformOrigin,
      layout: options.layout,
      layoutOptions: options.layoutOptions,
      children: options.children,
      clip: options.clip
    };
  }

  export function createPath(options: {
    id?: string;
    left: number;
    top: number;
    commands: { type: 'moveTo' | 'lineTo' | 'quadraticCurveTo' | 'bezierCurveTo' | 'arc' | 'arcTo'; params: number[] }[];
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
    closed?: boolean;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    rotate?: number;
    transformOrigin?: { x: number; y: number };
    layout?: LayoutType;
    layoutOptions?: FlexLayoutOptions | RelativeLayoutOptions;
    children?: string[];
    clip?: Clip;
  }): PathElement {
    return {
      id: options.id || `path_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: ElementType.PATH,
      left: options.left,
      top: options.top,
      commands: options.commands,
      fill: options.fill,
      stroke: options.stroke,
      strokeWidth: options.strokeWidth,
      opacity: options.opacity,
      closed: options.closed,
      translate: options.translate,
      scale: options.scale,
      rotate: options.rotate,
      transformOrigin: options.transformOrigin,
      layout: options.layout,
      layoutOptions: options.layoutOptions,
      children: options.children,
      clip: options.clip
    };
  }

  export function createImage(options: {
    id?: string;
    left: number;
    top: number;
    src: string;
    width?: number;
    height?: number;
    opacity?: number;
    objectFit?: 'fill' | 'contain' | 'cover' | 'none' | 'scale-down';
    slice?: {
      top?: number;
      right?: number;
      bottom?: number;
      left?: number;
    };
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    rotate?: number;
    transformOrigin?: { x: number; y: number };
    layout?: LayoutType;
    layoutOptions?: FlexLayoutOptions | RelativeLayoutOptions;
    children?: string[];
    clip?: Clip;
  }): ImageElement {
    return {
      id: options.id || `image_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: ElementType.IMAGE,
      left: options.left,
      top: options.top,
      src: options.src,
      width: options.width,
      height: options.height,
      opacity: options.opacity,
      objectFit: options.objectFit,
      slice: options.slice,
      translate: options.translate,
      scale: options.scale,
      rotate: options.rotate,
      transformOrigin: options.transformOrigin,
      layout: options.layout,
      layoutOptions: options.layoutOptions,
      children: options.children,
      clip: options.clip
    };
  }

  export function createRichText(options: {
    id?: string;
    left: number;
    top: number;
    width: number;
    segments: RichTextSegment[];
    lineHeight?: number;
    textAlign?: 'left' | 'center' | 'right';
    fill?: string;
    opacity?: number;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    rotate?: number;
    transformOrigin?: { x: number; y: number };
    layout?: LayoutType;
    layoutOptions?: FlexLayoutOptions | RelativeLayoutOptions;
    children?: string[];
    clip?: Clip;
  }): RichTextElement {
    return {
      id: options.id || `richtext_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: ElementType.RICH_TEXT,
      left: options.left,
      top: options.top,
      width: options.width,
      segments: options.segments,
      lineHeight: options.lineHeight,
      textAlign: options.textAlign,
      fill: options.fill,
      opacity: options.opacity,
      translate: options.translate,
      scale: options.scale,
      rotate: options.rotate,
      transformOrigin: options.transformOrigin,
      layout: options.layout,
      layoutOptions: options.layoutOptions,
      children: options.children,
      clip: options.clip
    };
  }

  export function parseRichText(html: string): RichTextSegment[] {
    const segments: RichTextSegment[] = [];
    const stack: RichTextSegment[] = [];

    const defaultSegment: RichTextSegment = {
      text: '',
      color: undefined,
      backgroundColor: undefined,
      font: undefined,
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
    let currentStyle: RichTextSegment = { ...defaultSegment };

    const pushText = (text: string) => {
      if (!text) return;
      const lastSegment = segments[segments.length - 1];
      const fontWeightMatch = (a: number | string | undefined, b: number | string | undefined) => {
        if (a === b) return true;
        if (a === 'bold' && b === 700) return true;
        if (a === 700 && b === 'bold') return true;
        if (a === 'normal' && b === 400) return true;
        if (a === 400 && b === 'normal') return true;
        return false;
      };
      if (lastSegment &&
        lastSegment.color === currentStyle.color &&
        lastSegment.backgroundColor === currentStyle.backgroundColor &&
        lastSegment.fontSize === currentStyle.fontSize &&
        fontWeightMatch(lastSegment.fontWeight, currentStyle.fontWeight) &&
        lastSegment.fontStyle === currentStyle.fontStyle &&
        lastSegment.textDecoration === currentStyle.textDecoration) {
        lastSegment.text += text;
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
        const fullTag = html.slice(tagStart, i).trim();

        const closeMatch = fullTag.match(/^\/(\w+)/);
        if (closeMatch) {
          isClosingTag = true;
          tagName = closeMatch[1]!.toLowerCase();
        } else {
          isClosingTag = false;
          const tagMatch = fullTag.match(/^(\w+)/);
          tagName = tagMatch ? tagMatch[1]!.toLowerCase() : '';
        }

        const styleProps: Partial<RichTextSegment> = {};

        if ((tagName === 'span' || tagName === 'font') && fullTag.includes('style=')) {
          const styleMatch = fullTag.match(/style=["']([^"']*)["']/);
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
                  if (value === 'bold') {
                    styleProps.fontWeight = 700;
                  } else if (value === 'normal') {
                    styleProps.fontWeight = 400;
                  } else {
                    styleProps.fontWeight = isNaN(Number(value)) ? value : Number(value);
                  }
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

          const colorMatch = fullTag.match(/color=["']([^"']*)["']/);
          if (colorMatch) {
            styleProps.color = colorMatch[1];
          }
        }

        if (tagName === 'b' || tagName === 'strong') {
          styleProps.fontWeight = 700;
        } else if (tagName === 'i' || tagName === 'em') {
          styleProps.fontStyle = 'italic';
        } else if (tagName === 'u') {
          styleProps.textDecoration = 'underline';
        } else if (tagName === 's' || tagName === 'strike' || tagName === 'del') {
          styleProps.textDecoration = 'line-through';
        }

        if (!isClosingTag && !['br', 'p', 'div', 'span', 'font', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del'].includes(tagName)) {
          // Keep pushing for unhandled tags but don't change style
        } else if (!isClosingTag && ['span', 'font', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del'].includes(tagName)) {
          stack.push({ ...currentStyle });
          currentStyle = { ...currentStyle, ...styleProps };
        } else if (isClosingTag && ['span', 'font', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del'].includes(tagName)) {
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
}

export namespace Layout {
  export function flex(options: {
    flexDirection?: 'row' | 'column';
    justifyContent?: 'flex-start' | 'flex-end' | 'center' | 'space-between' | 'space-around';
    alignItems?: 'flex-start' | 'flex-end' | 'center' | 'stretch';
    flexWrap?: 'nowrap' | 'wrap';
  }): FlexLayoutOptions {
    return {
      flexDirection: options.flexDirection,
      justifyContent: options.justifyContent,
      alignItems: options.alignItems,
      flexWrap: options.flexWrap
    };
  }

  export function relative(): RelativeLayoutOptions {
    return {};
  }
}
