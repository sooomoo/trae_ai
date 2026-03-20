import type {
  AnyElement,
  FlexLayoutOptions,
  RelativeLayoutOptions
} from './canvas.share';
import {
  ElementType,
  LayoutType
} from './canvas.share';
import { Renderer2D } from './canvas.render.2d';
import type { Renderer } from './canvas.render';
import { getEasing, type EasingName } from './canvas.ease';

interface Animation {
  elementId: string;
  property: string;
  from: number;
  to: number;
  duration: number;
  startTime: number;
  ease: EasingName;
  id: string;
}

export class Canvas {
  private canvas: HTMLCanvasElement;
  private renderer: Renderer | null = null;
  private initialized: boolean = false;
  private elements: Map<string, AnyElement> = new Map();
  private eventListeners: Map<string, ((event: any) => void)[]> = new Map();
  private savedInitOptions: any = null;

  private animations: Map<string, Animation> = new Map();
  private needsLayout: boolean = true;
  private rootElementsCache: AnyElement[] = [];
  private renderableElementsCache: AnyElement[] = [];
  private animationFrameId: number | null = null;
  private dpr: number = 1;
  private hoveredElement: AnyElement | null = null;
  private boundClickHandler: (event: MouseEvent) => void;
  private boundMouseMoveHandler: (event: MouseEvent) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.boundClickHandler = this.handleClick.bind(this);
    this.boundMouseMoveHandler = this.handleMouseMove.bind(this);
  }

  init(options: {
    dpr?: number;
    font?: string;
    width?: number;
    height?: number;
  } = {}): void {
    if (this.initialized) return;

    const dpr = options.dpr || window.devicePixelRatio;
    const width = options.width || this.canvas.width;
    const height = options.height || this.canvas.height;

    let defaultFont = options.font;
    if (!defaultFont && this.canvas.parentElement) {
      const computedStyle = getComputedStyle(this.canvas.parentElement);
      defaultFont = computedStyle.font;
    }
    if (!defaultFont) {
      defaultFont = '16px Arial';
    }

    console.log('Using font:', defaultFont);
    if (!this.savedInitOptions) {
      this.savedInitOptions = {
        dpr,
        font: defaultFont,
        width,
        height,
      };
    }

    this.renderer = new Renderer2D();
    this.dpr = dpr;
    this.renderer.init(this.canvas, {
      dpr,
      font: defaultFont,
      width,
      height
    });

    this.setupEventListeners();

    this.initialized = true;
    this.startRenderLoop();
  }

  private setupEventListeners(): void {
    this.canvas.addEventListener('click', this.boundClickHandler);
    this.canvas.addEventListener('mousemove', this.boundMouseMoveHandler);
  }

  private getMousePosition(event: MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width / this.dpr;
    const scaleY = this.canvas.height / rect.height / this.dpr;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY
    };
  }

  private findElementAtPoint(x: number, y: number): AnyElement | null {
    for (let i = this.renderableElementsCache.length - 1; i >= 0; i--) {
      const element = this.renderableElementsCache[i]!;
      if (this.isPointInElement(x, y, element)) {
        return element;
      }
    }
    return null;
  }

  private isPointInElement(x: number, y: number, element: AnyElement): boolean {
    const left = element.__renderX || element.left || 0;
    const top = element.__renderY || element.top || 0;
    const width = element.width || 0;
    const height = element.height || 0;
    
    return x >= left && x <= left + width && y >= top && y <= top + height;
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
    if (this.eventListeners.has(event)) {
      const listeners = this.eventListeners.get(event)!;
      for (const listener of listeners) {
        listener(data);
      }
    }
  }

  private startRenderLoop(): void {
    const renderLoop = (timestamp: number) => {
      const hasActiveAnimations = this.updateAnimations(timestamp);
      
      if (hasActiveAnimations) {
        this.updateRenderableElements();
      }
      
      this.render();

      this.animationFrameId = requestAnimationFrame(renderLoop);
    };

    this.animationFrameId = requestAnimationFrame(renderLoop);
  }

  private updateAnimations(timestamp: number): boolean {
    const animationsToRemove: string[] = [];
    let hasActiveAnimations = false;

    for (const [animId, anim] of this.animations) {
      const elapsed = timestamp - anim.startTime;
      const progress = Math.min(elapsed / anim.duration, 1);

      const easedProgress = getEasing(anim.ease).getValue(progress);
      const currentValue = anim.from + (anim.to - anim.from) * easedProgress;

      const element = this.elements.get(anim.elementId);
      if (element) {
        (element as any)[anim.property] = currentValue;
        element.isAnimating = true;
        hasActiveAnimations = true;
      }

      if (progress >= 1) {
        animationsToRemove.push(animId);
        if (element) {
          element.isAnimating = false;
        }
      }
    }

    for (const animId of animationsToRemove) {
      this.animations.delete(animId);
    }

    return hasActiveAnimations;
  }

  private render(): void {
    if (!this.renderer) return;

    this.renderer.render(this.renderableElementsCache);
  }

  private updateRootElements(): void {
    const childIds = new Set<string>();

    for (const element of this.elements.values()) {
      if (element.children) {
        for (const childId of element.children) {
          childIds.add(childId);
        }
      }
    }

    this.rootElementsCache = [];
    for (const element of this.elements.values()) {
      if (!childIds.has(element.id)) {
        this.rootElementsCache.push(element);
      }
    }
  }

  private updateRenderableElements(): void {
    const renderable: AnyElement[] = [];

    const dfs = (element: AnyElement, parentLeft: number, parentTop: number): void => {
      let absoluteLeft = parentLeft + (element.left || 0);
      let absoluteTop = parentTop + (element.top || 0);

      if (!element.isAnimating) {
        absoluteLeft = Math.round(absoluteLeft);
        absoluteTop = Math.round(absoluteTop);
      }

      const renderElement = { ...element };
      renderElement.__renderX = absoluteLeft;
      renderElement.__renderY = absoluteTop;
      if (!element.isAnimating) {
        renderElement.__renderX = Math.round(absoluteLeft);
        renderElement.__renderY = Math.round(absoluteTop);
      }
      renderable.push(renderElement);

      if (element.children) {
        for (const childId of element.children) {
          const child = this.elements.get(childId);
          if (child) {
            dfs(child, absoluteLeft, absoluteTop);
          }
        }
      }
    };

    for (const element of this.rootElementsCache) {
      dfs(element, 0, 0);
    }

    this.renderableElementsCache = renderable;
  }

  private performLayouts(): void {
    const dfs = (element: AnyElement): void => {
      if (element.layout === LayoutType.FLEX) {
        this.performFlexLayout(element);
      }

      if (element.children) {
        for (const childId of element.children) {
          const child = this.elements.get(childId);
          if (child) {
            dfs(child);
          }
        }
      }
    };

    for (const element of this.rootElementsCache) {
      dfs(element);
    }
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

    const availableWidth = element.width || this.savedInitOptions.width;
    const availableHeight = element.height || this.savedInitOptions.height;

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

    this.elements.clear();
    this.animations.clear();
    this.eventListeners.clear();
    this.initialized = false;
  }

  fullDestroy(): void {
    this.destroy();
    this.elements.clear();
    this.savedInitOptions = null;
  }

  resize(width: number, height: number): void {
    if (!this.initialized) return;

    if (this.renderer) {
      this.renderer.resize(width, height, window.devicePixelRatio);
    }

    this.needsLayout = true;
    this.updateRootElements();
    this.performLayouts();
    this.updateRenderableElements();
  }

  addElement(element: AnyElement, parentId?: string): void {
    if (!this.initialized) return;

    if (parentId) {
      element.parentId = parentId;
      const parent = this.elements.get(parentId);
      if (parent) {
        if (!parent.children) {
          parent.children = [];
        }
        parent.children.push(element.id);
      }
    }

    this.elements.set(element.id, element);

    this.needsLayout = true;
    this.updateRootElements();
    this.performLayouts();
    this.updateRenderableElements();
  }

  removeElement(elementId: string): void {
    if (!this.initialized) return;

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

    this.needsLayout = true;
    this.updateRootElements();
    this.performLayouts();
    this.updateRenderableElements();
  }

  updateElement(elementId: string, properties: Partial<AnyElement>): void {
    if (!this.initialized) return;

    const element = this.elements.get(elementId);
    if (!element) return;

    const updatedElement = { ...element, ...properties };
    this.elements.set(elementId, updatedElement as any);

    this.needsLayout = true;
    this.updateRootElements();
    this.performLayouts();
    this.updateRenderableElements();
  }

  animate(elementId: string, property: string, from: number, to: number, duration: number, ease: string = 'linear'): void {
    if (!this.initialized) return;

    const animation: Animation = {
      elementId,
      property,
      from,
      to,
      duration,
      startTime: performance.now(),
      ease: ease as EasingName,
      id: `anim_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };

    this.animations.set(animation.id, animation);
  }

  addEventListener(event: string, listener: (event: any) => void): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(listener);
  }

  removeEventListener(event: string, listener: (event: any) => void): void {
    if (this.eventListeners.has(event)) {
      const listeners = this.eventListeners.get(event)!;
      const index = listeners.indexOf(listener);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }
}

export function createCanvas(canvas: HTMLCanvasElement): Canvas {
  return new Canvas(canvas);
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
    layout?: LayoutType;
    layoutOptions?: FlexLayoutOptions | RelativeLayoutOptions;
    children?: string[];
  }): AnyElement {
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
      layout: options.layout,
      layoutOptions: options.layoutOptions,
      children: options.children
    };
  }

  export function createText(options: {
    id?: string;
    left: number;
    top: number;
    text: string;
    font?: string;
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
    textAlign?: 'left' | 'center' | 'right';
    textBaseline?: 'top' | 'middle' | 'bottom';
    maxWidth?: number;
    lineHeight?: number;
    maxLines?: number;
    layout?: LayoutType;
    layoutOptions?: FlexLayoutOptions | RelativeLayoutOptions;
    children?: string[];
  }): AnyElement {
    return {
      id: options.id || `text_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: ElementType.TEXT,
      left: options.left,
      top: options.top,
      text: options.text,
      font: options.font,
      fill: options.fill,
      stroke: options.stroke,
      strokeWidth: options.strokeWidth,
      opacity: options.opacity,
      textAlign: options.textAlign,
      textBaseline: options.textBaseline,
      maxWidth: options.maxWidth,
      lineHeight: options.lineHeight,
      maxLines: options.maxLines,
      layout: options.layout,
      layoutOptions: options.layoutOptions,
      children: options.children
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
    layout?: LayoutType;
    layoutOptions?: FlexLayoutOptions | RelativeLayoutOptions;
    children?: string[];
  }): AnyElement {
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
      layout: options.layout,
      layoutOptions: options.layoutOptions,
      children: options.children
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
    layout?: LayoutType;
    layoutOptions?: FlexLayoutOptions | RelativeLayoutOptions;
    children?: string[];
  }): AnyElement {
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
      layout: options.layout,
      layoutOptions: options.layoutOptions,
      children: options.children
    };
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
