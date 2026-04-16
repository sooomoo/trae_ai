import {
  type AnyElement,
  type RichTextSegment,
  type Viewport,
  ElementTree,
  type CanvasRef
} from './canvas.share';

export {
  Element,
  type AnyElement,
  ElementType,
  ImageElement,
  TextElement,
  LineElement,
  PathElement,
  RectElement,
  RichTextElement,
  type RichTextSegment,
  type Viewport,
  GroupElement
} from './canvas.share';
export { FlexGroupElement } from './layout.flex';
import { Renderer2D } from './canvas.render.2d';
import { pixelSnapFloor, round2, type Renderer } from './canvas.render';
import { textMeasurer } from '../core/text-measurer';
import type { EasingName } from './canvas.ease';
import { ContinuniusAnimate } from '../core/continunius-animate';
import { fontParser } from '../core/font-parser';

export type Layer = 'background' | 'content' | 'popover';

export class Canvas implements CanvasRef {
  private _canvas: HTMLCanvasElement;
  private renderer: Renderer | null = null;
  private initialized: boolean = false;
  private eventListeners: Map<string, ((event: any) => void)[]> = new Map();

  private animationFrameId: number | null = null;
  private hoveredElement: AnyElement | null = null;
  private _width: number = 0;
  private _height: number = 0;
  private boundClickHandler: (event: MouseEvent) => void = () => { };
  private boundMouseMoveHandler: (event: MouseEvent) => void = () => { };
  private boundDblClickHandler: (event: MouseEvent) => void = () => { };
  private detectFontTimer: number | null = null;
  private latestFont: string = "";
  private _dpr: number = window.devicePixelRatio;
  private dprInterval: number | null = null;
  private _viewport: Viewport = { left: 0, top: 0, right: 0, bottom: 0, zoomFactor: 1.1, prevScale: 1, prevAnchor: { x: 0, y: 0 } };

  private readonly _backtree: ElementTree;
  private readonly _contentTree: ElementTree;
  private readonly _popoverTree: ElementTree;

  get dpr(): number {
    return this._dpr;
  }
  get viewport(): Viewport {
    return this._viewport;
  }
  get canvas(): HTMLCanvasElement {
    return this._canvas;
  }
  get width(): number {
    return this._width;
  }
  get height(): number {
    return this._height;
  }
  get defaultFont(): string {
    return this.latestFont;
  }

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this._canvas = canvas;

    this.listenFontChange();
    this.listenDprChange();

    console.log('Using font:', this.latestFont);
    textMeasurer.setDefaultFont(this.latestFont);
    this.renderer = new Renderer2D();
    this.renderer.init(this._canvas, { dpr: window.devicePixelRatio, font: this.latestFont, width: width, height: height });

    this._backtree = new ElementTree(this);
    this._contentTree = new ElementTree(this);
    this._popoverTree = new ElementTree(this);
    this.initialized = true;

    this.setupEventListeners();
    this.resize(width, height);
    this.startRenderLoop();
  }

  private listenFontChange() {
    this.latestFont = getComputedStyle(this._canvas.parentElement || document.body).font;
    console.log('Initial font:', this.latestFont, fontParser.parse(this.latestFont));
    const detectFont = () => {
      const font = getComputedStyle(this._canvas.parentElement || document.body).font;
      if (font !== this.latestFont) {
        this.latestFont = font;
        console.log('New font:', font, fontParser.parse(this.latestFont));
        textMeasurer.setDefaultFont(font);
        this.renderer?.changeDefaultFont(font);
        this._backtree.needsUpdateLayout = true;
        this._contentTree.needsUpdateLayout = true;
        this._popoverTree.needsUpdateLayout = true;
      }
    }

    document.fonts.ready.then(detectFont);
    if (this.detectFontTimer) clearInterval(this.detectFontTimer);
    this.detectFontTimer = setInterval(detectFont, 16);
  }

  private listenDprChange() {
    this.dprInterval = setInterval(() => {
      const currentDpr = window.devicePixelRatio;
      if (currentDpr !== this._dpr) {
        this._dpr = currentDpr;
        if (!this.initialized) return;
        this.renderer?.resize(this._width, this._height, this._dpr);
      }
    }, 100);
  }

  private setupEventListeners(): void {
    this.boundClickHandler = this.handleClick.bind(this);
    this.boundMouseMoveHandler = this.handleMouseMove.bind(this);
    this.boundDblClickHandler = this.handleDblClick.bind(this);
    this._canvas.addEventListener('click', this.boundClickHandler);
    this._canvas.addEventListener('mousemove', this.boundMouseMoveHandler);
    this._canvas.addEventListener('mouseleave', this.boundMouseMoveHandler);
    this._canvas.addEventListener('mouseenter', this.boundMouseMoveHandler);
    this._canvas.addEventListener('dblclick', this.boundDblClickHandler);
  }

  zoomByMouseWheel(event: WheelEvent): void {
    event.preventDefault();
    const pos = this.getMousePosition(event);
    const delta = event.deltaY > 0 ? 1 / this._viewport.zoomFactor : this._viewport.zoomFactor;
    this.zoom(delta, pos.x, pos.y);
  }

  enableWheelZoom(): void {
    this._canvas.addEventListener('wheel', this.zoomByMouseWheel.bind(this), { passive: false });
  }

  private getMousePosition(event: MouseEvent): { x: number; y: number } {
    const rect = this._canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left),
      y: (event.clientY - rect.top)
    };
  }

  private findElementAtPoint(x: number, y: number): AnyElement | null {
    const arr = [this._popoverTree.reanderable, this._contentTree.reanderable, this._backtree.reanderable];
    for (const tree of arr) {
      for (let i = tree.hitestableElements.length - 1; i >= 0; i--) {
        const element = tree.hitestableElements[i]!;
        if (element.hittest !== 'none' && this.isPointInElement(x, y, element as AnyElement)) {
          return element as AnyElement;
        }
      }
    }
    return null;
  }

  private isPointInElement(x: number, y: number, element: AnyElement): boolean {
    const left = element._aabb?.x || element.left || 0;
    const top = element._aabb?.y || element.top || 0;
    const right = element._aabb?.right || 0;
    const bottom = element._aabb?.bottom || 0;

    return x >= left && x <= right && y >= top && y <= bottom;
  }

  private handleClick(event: MouseEvent): void {
    const pos = this.getMousePosition(event);
    const element = this.findElementAtPoint(pos.x, pos.y);

    if (element) {
      this.triggerEvent('click', { element, x: pos.x, y: pos.y });
    }
  }

  private handleDblClick(event: MouseEvent): void {
    const pos = this.getMousePosition(event);
    const element = this.findElementAtPoint(pos.x, pos.y);

    if (element) {
      this.triggerEvent('dblclick', { element, x: pos.x, y: pos.y });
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
      this._backtree.update(timestamp);
      this._contentTree.update(timestamp);
      this._popoverTree.update(timestamp);

      if (this._backtree.needsUpdatePaint || this._contentTree.needsUpdatePaint || this._popoverTree.needsUpdatePaint) {
        this.renderer?.render([this._backtree.reanderable, this._contentTree.reanderable, this._popoverTree.reanderable]);
        this._backtree.needsUpdatePaint = false;
        this._contentTree.needsUpdatePaint = false;
        this._popoverTree.needsUpdatePaint = false;
      }
      this.animationFrameId = requestAnimationFrame(renderLoop);
    };

    this.animationFrameId = requestAnimationFrame(renderLoop);
  }

  destroy(): void {
    if (!this.initialized) return;

    this._canvas.removeEventListener('click', this.handleClick.bind(this));
    this._canvas.removeEventListener('mousemove', this.handleMouseMove.bind(this));

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (this.renderer) {
      this.renderer.destroy();
      this.renderer = null;
    }

    if (this.detectFontTimer) clearInterval(this.detectFontTimer);
    if (this.dprInterval) clearInterval(this.dprInterval);
    this.dprInterval = null;
    this.detectFontTimer = null;
    this.dprInterval = null;
    this.eventListeners.clear();
    this.initialized = false;
  }

  resize(width: number, height: number): void {
    if (!this.initialized || !this.renderer) return;
    this._dpr = window.devicePixelRatio;
    this._width = pixelSnapFloor(width, this._dpr); // 此处向下取整，确保像素整数
    this._height = pixelSnapFloor(height, this._dpr); // 此处向下取整，确保像素整数
    this._width = round2(this._width); // 保留2位小数, 超过2位小数会导致画布偶尔出现模糊，主要是 style.width 无法支持更多的小数位
    this._height = round2(this._height); // 保留2位小数, 超过2位小数会导致画布偶尔出现模糊，主要是 style.height 无法支持更多的小数位
    console.log('Canvas resized to:', this._width, this._height);
    this._canvas.style.width = `${this._width}px`;
    this._canvas.style.height = `${this._height}px`;
    this.renderer.resize(this._width, this._height, this._dpr);
    this._viewport.right = this._width;
    this._viewport.bottom = this._height;
  }

  resetViewport(): void {
    this._viewport.left = 0;
    this._viewport.top = 0;
    this._viewport.right = this._width;
    this._viewport.bottom = this._height;
    this._viewport.prevScale = 1;
    this._viewport.zoomFactor = 1.1;

    this._backtree.resetTransform();
    this._contentTree.resetTransform();
    this._popoverTree.resetTransform();
  }

  // readonly continuniusAnimateTranslate = new ContinuniusAnimate((x, y) => {
  //   this._contentTree.setTranslate(x, y);
  // });
  readonly continuniusAnimateScale = new ContinuniusAnimate(([ax, ay, scale]: number[]) => {
    //  const ax = this._viewport.prevAnchor.x ?? 0;
    // const ay = this._viewport.prevAnchor.y ?? 0;
    this._viewport.left = ax! + scale! * (0 - ax!);
    this._viewport.top = ay! + scale! * (0 - ay!);
    this._viewport.right = ax! + scale! * (this._width - ax!);
    this._viewport.right = ax! + scale! * (this._width - ax!);
    this._viewport.bottom = ay! + scale! * (this._height - ay!);
    this._viewport.prevScale = scale!
    // console.log('this._viewport', this._viewport);
    this._contentTree.setTranslate(this._viewport.left, this._viewport.top);
    this._contentTree.setScale(this._viewport.prevScale, this._viewport.prevScale);
  });

  zoom(scale: number, anchorX?: number, anchorY?: number): void {
    const ax = anchorX ?? 0;
    const ay = anchorY ?? 0;

    this._viewport.left = ax + scale * (this._viewport.left - ax);
    this._viewport.top = ay + scale * (this._viewport.top - ay);
    this._viewport.right = ax + scale * (this._viewport.right - ax);
    this._viewport.bottom = ay + scale * (this._viewport.bottom - ay);
    this._viewport.prevAnchor = { x: ax, y: ay };
    this._viewport.prevScale *= scale
    this._contentTree.setTranslate(this._viewport.left, this._viewport.top);
    this._contentTree.setScale(this._viewport.prevScale, this._viewport.prevScale);

    // this.continuniusAnimateScale.setFrom(this._viewport.prevAnchor.x, this._viewport.prevAnchor.y, this._viewport.prevScale );
    // const newScale = this._viewport.prevScale * scale;
    // this.continuniusAnimateScale.animateTo(ax, ay, newScale);
  }

  zoomIn(anchorX?: number, anchorY?: number): void {
    this.zoom(this._viewport.zoomFactor, anchorX, anchorY);
  }

  zoomOut(anchorX?: number, anchorY?: number): void {
    this.zoom(1 / this._viewport.zoomFactor, anchorX, anchorY);
  }

  pan(deltaX: number, deltaY: number): void {
    this._viewport.left += deltaX;
    this._viewport.top += deltaY;
    this._viewport.right += deltaX;
    this._viewport.bottom += deltaY;
    this._contentTree.setTranslate(this._viewport.left, this._viewport.top);
  }

  addElement(element: AnyElement, layer: Layer = 'content'): void {
    if (!this.initialized) return;
    if (layer === 'background') {
      this._backtree.addElement(element);
    } else if (layer === 'content') {
      this._contentTree.addElement(element);
    } else if (layer === 'popover') {
      this._popoverTree.addElement(element);
    }
  }

  removeElement(elemOrId: string | AnyElement): void {
    if (!this.initialized) return;

    this._backtree.removeElement(elemOrId);
    this._contentTree.removeElement(elemOrId);
    this._popoverTree.removeElement(elemOrId);
  }

  clearAllElements(): void {
    if (!this.initialized) return;

    this._backtree.clearAllElements();
    this._contentTree.clearAllElements();
    this._popoverTree.clearAllElements();
  }

  getElement(elementId: string): AnyElement | undefined {
    return this._popoverTree.getElement(elementId) || this._contentTree.getElement(elementId) || this._backtree.getElement(elementId);
  }

  animate(elementId: string, property: string, from: number | string, to: number | string, duration: number, ease: EasingName = 'linear', reverse: boolean = false, forever: boolean = false): void {
    const elem = this.getElement(elementId);
    if (!elem) return;
    elem.animate(property, from, to, duration, ease, reverse, forever);
  }

  animateTransform(elementId: string, property: 'translate' | 'scale' | 'rotate', from: { x: number; y: number } | number, to: { x: number; y: number } | number, duration: number, ease: EasingName = 'linear', reverse: boolean = false, forever: boolean = false): void {
    const elem = this.getElement(elementId);
    if (!elem) return;
    elem.animateTransform(property, from, to, duration, ease, reverse, forever);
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

  const processedSegments: RichTextSegment[] = [];
  for (const segment of segments) {
    if (!segment.text) continue;

    const parts = segment.text.split('\n');
    for (let i = 0; i < parts.length; i++) {
      const text = parts[i]!;
      if (text) {
        processedSegments.push({ ...segment, text });
      }
      if (i < parts.length - 1) {
        processedSegments.push({ ...segment, text: '\n' });
      }
    }
  }

  return processedSegments;
}