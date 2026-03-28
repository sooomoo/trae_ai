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
import { pixelSnapFloor, round2, type Renderer } from './canvas.render';
import { getEasing, type EasingName } from './canvas.ease';
import { lerpColor, isColorValue } from '../core/color';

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
  private needsPaint: boolean = true;
  private rootElements: string[] = [];
  private renderableElementsCache: AnyElement[] = [];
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

  get width(): number {
    return this._width;
  }

  get height(): number {
    return this._height;
  }

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.canvas = canvas;

    this.listenFontChange();
    this.listenDprChange();

    console.log('Using font:', this.latestFont);
    this.renderer = new Renderer2D();
    this.renderer.init(this.canvas, { dpr: window.devicePixelRatio, font: this.latestFont, width: width, height: height });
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
      const animatingElementIds = this.updateAnimations(timestamp);
      const animatingCount = animatingElementIds.size
      if (animatingCount > 0) {
        if (animatingCount > this.elements.size * 0.4) {
          this.updateLayoutAndRenderables();
        }
        else {
          this.updateAnimatingElements(animatingElementIds);
        }
      }
 
      if (this.needsPaint) {
        this.render();
        this.needsPaint = false
      }
      this.animationFrameId = requestAnimationFrame(renderLoop);
    };

    this.animationFrameId = requestAnimationFrame(renderLoop);
  }

  private updateAnimations(timestamp: number): Set<string> {
    const animationsToRemove: string[] = [];
    const animatingElementIds = new Set<string>();

    for (const [animId, anim] of this.animations) {
      const elapsed = timestamp - anim.startTime;
      const progress = Math.min(elapsed / anim.duration, 1);

      const easedProgress = getEasing(anim.ease).getValue(progress);

      let currentValue: number | string;
      if (anim.valueType === 'color') {
        currentValue = lerpColor(anim.from as string, anim.to as string, easedProgress);
      } else {
        currentValue = (anim.from as number) + ((anim.to as number) - (anim.from as number)) * easedProgress;
      }

      const element = this.elements.get(anim.elementId);
      if (element) {
        if (anim.property.includes('.')) {
          const [parentProp, childProp] = anim.property.split('.');
          if (!(element as any)[parentProp!]) {
            (element as any)[parentProp!] = {};
          }
          (element as any)[parentProp!][childProp!] = currentValue;
        } else {
          (element as any)[anim.property] = currentValue;
        }
        element.__isAnimating = true;
        animatingElementIds.add(anim.elementId);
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

    return animatingElementIds;
  }

  private updateAnimatingElements(animatingElementIds: Set<string>): void {
    const allAffectedIds: string[] = [];

    for (const elementId of animatingElementIds) {
      this.collectDescendants(elementId, allAffectedIds);
    }

    for (const elementId of allAffectedIds) {
      const element = this.elements.get(elementId);
      if (!element) continue;

      const newLeft = element.left ?? 0;
      const newTop = element.top ?? 0;

      if (element.parentId) {
        const parent = this.elements.get(element.parentId);
        if (parent) {
          element.__renderX = (parent.__renderX ?? parent.left ?? 0) + newLeft;
          element.__renderY = (parent.__renderY ?? parent.top ?? 0) + newTop;
        } else {
          element.__renderX = newLeft;
          element.__renderY = newTop;
        }
      } else {
        element.__renderX = newLeft;
        element.__renderY = newTop;
      }

      const oldAABB = { ...element.aabb }
      this.calculateAABB(element, element.__renderX, element.__renderY);
      if (oldAABB.x !== element.aabb!.x || oldAABB.y !== element.aabb?.y || oldAABB.width !== element.aabb?.width || oldAABB.height !== element.aabb?.height) {
        element.isInViewport = !this.isNotInViewport(element)
      }

      const animatingAncestors = this.getAnimatingAncestors(elementId);
      element.__hasAnimatingAncestor = animatingAncestors.size > 0;
    }

    this.needsPaint = true
  }

  private collectDescendants(rootId: string, result: string[]): void {
    const stack: string[] = [rootId];

    while (stack.length > 0) {
      const elementId = stack.pop()!;

      if (result.includes(elementId)) continue;
      result.push(elementId);

      const element = this.elements.get(elementId);
      if (!element || !element.children) continue;

      for (let i = element.children.length - 1; i >= 0; i--) {
        stack.push(element.children[i]!);
      }
    }
  }

  private getAnimatingAncestors(elementId: string): Set<string> {
    const animatingAncestors = new Set<string>();
    const element = this.elements.get(elementId);
    if (!element) return animatingAncestors;

    let current = element;
    while (current.parentId) {
      const parent = this.elements.get(current.parentId);
      if (!parent) break;
      if (parent.__isAnimating) {
        animatingAncestors.add(parent.id);
      }
      current = parent;
    }

    return animatingAncestors;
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

  private render(): void {
    if (!this.renderer) return;

    this.renderer.render(this.renderableElementsCache);
  }

  private updateLayoutAndRenderables(): void {
    const renderable: AnyElement[] = [];
    const stack: Array<{ element: AnyElement; parentLeft: number; parentTop: number; clipStack: ClipWithRef[]; hasAnimatingAncestor: boolean }> = [];

    const roots = this.rootElements.map(id => this.elements.get(id)).filter((el): el is AnyElement => el !== undefined);

    for (let i = roots.length - 1; i >= 0; i--) {
      stack.push({ element: roots[i]!, parentLeft: 0, parentTop: 0, clipStack: [], hasAnimatingAncestor: false });
    }

    while (stack.length > 0) {
      const { element, parentLeft, parentTop, clipStack, hasAnimatingAncestor } = stack.pop()!;

      if (element.layout === LayoutType.FLEX) {
        this.performFlexLayout(element);
      }

      let absoluteLeft = parentLeft + (element.left || 0);
      let absoluteTop = parentTop + (element.top || 0);

      element.__renderX = absoluteLeft;
      element.__renderY = absoluteTop;

      const oldAABB = { ...element.aabb }
      this.calculateAABB(element, absoluteLeft, absoluteTop);
      if (oldAABB.x !== element.aabb!.x || oldAABB.y !== element.aabb?.y || oldAABB.width !== element.aabb?.width || oldAABB.height !== element.aabb?.height) {
        element.isInViewport = !this.isNotInViewport(element)
      }

      element.__hasAnimatingAncestor = hasAnimatingAncestor || element.__isAnimating || false;

      const currentClipStack = element.clip
        ? [...clipStack, { clip: element.clip, element }]
        : clipStack;
      element.__clipStack = currentClipStack;
      renderable.push(element);

      if (element.children && element.children.length > 0) {
        for (let j = element.children.length - 1; j >= 0; j--) {
          const childId = element.children[j]!;
          const child = this.elements.get(childId);
          if (child) {
            stack.push({ element: child, parentLeft: absoluteLeft, parentTop: absoluteTop, clipStack: currentClipStack, hasAnimatingAncestor: element.__hasAnimatingAncestor });
          }
        }
      }
    }

    this.renderableElementsCache = renderable;
    this.needsPaint = true;
  }

  private calculateAABB(element: AnyElement, absoluteLeft: number, absoluteTop: number): void {
    const width = element.width ?? 100;
    const height = element.height ?? 100;

    let minX = 0;
    let minY = 0;
    let maxX = width;
    let maxY = height;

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

    element.aabb ||= { x: 0, y: 0, width: 0, height: 0 };
    element.aabb.x = minX
    element.aabb.y = minY
    element.aabb.width = maxX - minX
    element.aabb.height = maxY - minY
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
        this.updateLayoutAndRenderables();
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
          this.updateLayoutAndRenderables();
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
    this.updateLayoutAndRenderables();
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
    this.updateLayoutAndRenderables();
  }

  clearAllElements(): void {
    if (!this.initialized) return;

    this.elements.clear();
    this.rootElements = [];
    this.animations.clear();
    this.eventListeners.clear();
    this.renderableElementsCache = [];
    this.needsPaint = true;
    this.updateLayoutAndRenderables();
  }

  updateElement(elementId: string, properties: Partial<AnyElement>): void {
    if (!this.initialized) return;

    const element = this.elements.get(elementId);
    if (!element) return;

    const updatedElement = { ...element, ...properties };
    this.elements.set(elementId, updatedElement as any);

    this.updateLayoutAndRenderables();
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
