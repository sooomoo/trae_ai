import { isColorValue, lerpColor } from '../core/color';
import { fontParser } from '../core/font-parser';
import { newShortId } from '../core/id';
import { pathParser } from '../core/path-parser';
import { Cache } from '../core/cache';
import { textMeasurer, type TextMeasureResult } from '../core/text-measurer';
import { getEasing, type EasingName } from './canvas.ease';
import type { Renderable } from './canvas.render';

export enum ElementType {
  RECT = 'rect',
  TEXT = 'text',
  LINE = 'line',
  PATH = 'path',
  IMAGE = 'image',
  RICH_TEXT = 'richText',
  GROUP = 'group'
}

export interface AABB {
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export interface Viewport {
  left: number;
  top: number;
  right: number;
  bottom: number;
  zoomFactor: number;
  prevScale: number;
  prevAnchor: { x: number; y: number };
}

export type ClipType = 'rect' | 'roundedRect' | 'path';

export interface ClipRect {
  type: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
  elementId?: string;
}

export interface ClipRoundedRect {
  type: 'roundedRect';
  x: number;
  y: number;
  width: number;
  height: number;
  borderRadius: number | number[];
  elementId?: string;
}

export interface ClipPath {
  type: 'path';
  data: string;
  elementId?: string;
}

export type Clip = ClipRect | ClipRoundedRect | ClipPath;

export interface ClipWithRef {
  clip: Clip;
  element: Element;
}

export interface RichTextSegment {
  text: string;
  color?: string;
  backgroundColor?: string;
  font?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number | string;
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline' | 'overline' | 'line-through';
  textDecorationColor?: string;
  textDecorationStyle?: 'solid' | 'double' | 'dashed' | 'dotted';
  lineHeight?: number;
  _left?: number;
  _top?: number;
}

export const measureProps = new Set<string>(['width', 'height', 'fontSize', 'children', 'layout', 'layoutOptions',
  'text', 'font', 'fontFamily', 'fontWeight', 'lineHeight', 'maxLines',
  'src', 'image', 'segments', 'parentId'
]);

export const layoutProps = new Set<string>(['translate', 'scale', 'rotate', 'transformOrigin', 'borderRadius',
  'left', 'top', 'points', 'commands', 'objectFit', 'slice']);

export const paintProps = new Set<string>(['opacity', 'fill', 'stroke', 'strokeWidth', 'clip', 'textAlign', 'verticalAlign',
  'textDecorationWidth', 'fontStyle', 'textDecoration', 'textDecorationColor', 'textDecorationWidth',
  'lineCap', 'lineJoin', 'closed', 'color', 'backgroundColor'
]);

export interface CanvasRef {
  get dpr(): number;
  get width(): number;
  get height(): number;
  get viewport(): Viewport;
}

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

export const imageCache = new Cache<HTMLImageElement>();

export class ElementTree {
  private elements: Map<string, AnyElement> = new Map();
  private animations: Map<string, Animation> = new Map();
  private rootElements: string[] = [];
  private renderableElementsCache: AnyElement[] = [];
  needsUpdateMeasure: boolean = true;
  needsUpdateLayout: boolean = true;
  needsUpdatePaint: boolean = true;
  private readonly _canvasRef: CanvasRef;
  readonly reanderable: Renderable = { elements: [], translate: { x: 0, y: 0 }, scale: { x: 1, y: 1 } }

  get dpr(): number {
    return this._canvasRef.dpr;
  }

  constructor(canvasRef: CanvasRef) {
    this._canvasRef = canvasRef;
  }

  update(timestamp: number) {
    this.updateAnimations(timestamp);

    if (this.needsUpdateMeasure) {
      this.updateMeasure();
      this.updateLayout();
      this.needsUpdateMeasure = false;
      this.needsUpdatePaint = true;
    } else if (this.needsUpdateLayout) {
      this.updateLayout();
      this.needsUpdateLayout = false;
      this.needsUpdatePaint = true;
    }
  }

  resetTransform() {
    this.reanderable.translate = { x: 0, y: 0 };
    this.reanderable.scale = { x: 1, y: 1 };
    this.needsUpdateLayout = true;
  }
  setTranslate(x: number, y: number) {
    this.reanderable.translate = { x, y };
    this.needsUpdateLayout = true;
  }
  setScale(x: number, y: number) {
    this.reanderable.scale = { x, y };
    this.needsUpdateLayout = true;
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
        if (!(element as any)[checkProp]) {
          (element as any)[checkProp] = {};
        }
        (element as any)[checkProp][childProp!] = currentValue;
      } else {
        (element as any)[checkProp] = currentValue;
      }
      element._isAnimating = true;

      if (measureProps.has(checkProp)) {
        this.needsUpdateMeasure = true;
      }
      if (layoutProps.has(checkProp)) {
        this.needsUpdateLayout = true;
      }
      if (paintProps.has(checkProp)) {
        this.needsUpdatePaint = true;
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
            element._isAnimating = false;
          }
        }
      }
    }

    for (const animId of animationsToRemove) {
      this.animations.delete(animId);
    }
  }

  private updateMeasure(): void {
    const renderable: AnyElement[] = [];
    const queue: AnyElement[] = [];
    const roots = this.rootElements.map(id => this.elements.get(id)).filter(el => el !== undefined); 
    for (let i =roots.length - 1; i >= 0; i--) {
      const root = roots[i]!;
      root._parent = undefined;
      queue.push(root);
    }

    while (queue.length > 0) {
      const element = queue.pop()!;
      if (isGroupElement(element) && element.children && element.children.length > 0) {
        for (let j = element.children.length - 1; j >= 0; j--) {
          const child = element.children[j]!;
          child._parent = element;
          queue.push(child);
        }
      }
      renderable.push(element);
    }

    // console.log('renderable', renderable)

    for (let i = renderable.length - 1; i >= 0; i--) {
      const element = renderable[i]!;
      element.measure(element.width ?? this._canvasRef.width, element.height ?? this._canvasRef.height);
    }

    this.renderableElementsCache = renderable;
  }

  private updateLayout(): void {
    const cache = this.renderableElementsCache;
    const viewportElements: Element[] = [];

    for (let i = 0; i < cache.length; i++) {
      const element = cache[i]!;
      const parent = element._parent;

      const parentRenderX = parent?._renderX ?? 0;
      const parentRenderY = parent?._renderY ?? 0;

      let absoluteLeft = parentRenderX + (element.left || 0);
      let absoluteTop = parentRenderY + (element.top || 0);

      element._renderX = absoluteLeft;
      element._renderY = absoluteTop;
      this.calcAABB(element, absoluteLeft, absoluteTop);
      element._isInViewport = !this.isNotInViewport(element);
      if (element._isInViewport) {
        viewportElements.push(element);
      }
      element._hasAnimatingAncestor = element._isAnimating || parent?._hasAnimatingAncestor || parent?._isAnimating || false;

      const parentClipStack = parent?._clipStack ?? [];
      const currentClipStack = element.clip
        ? [...parentClipStack, { clip: element.clip, element }]
        : parentClipStack;
      element._clipStack = currentClipStack;
    }
    this.reanderable.elements = viewportElements;
  }

  calcAABB(element: AnyElement, renderX: number, renderY: number) {
    const width = element._finalWidth ?? 0;
    const height = element._finalHeight ?? 0;
    let minX = renderX + element.left;
    let minY = renderY + element.top;
    let maxX = minX + width;
    let maxY = minY + height;

    if (element._relativeAABB) {
      minX = renderX + element._relativeAABB.x;
      minY = renderY + element._relativeAABB.y;
      maxX = renderX + element._relativeAABB.right;
      maxY = renderY + element._relativeAABB.bottom;
    } else {
      minX = renderX + minX;
      minY = renderY + minY;
      maxX = renderX + maxX;
      maxY = renderY + maxY;
    }

    if (element.translate) {
      minX += element.translate.x;
      minY += element.translate.y;
    }

    const originX = minX + (element.transformOrigin?.x ?? 0);
    const originY = minY + (element.transformOrigin?.y ?? 0);
    if (element.scale) {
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

    element._aabb ||= { x: 0, y: 0, right: 0, bottom: 0, width: 0, height: 0 };
    element._aabb.x = minX
    element._aabb.y = minY
    element._aabb.right = maxX
    element._aabb.bottom = maxY
    element._aabb.width = maxX - minX
    element._aabb.height = maxY - minY
    // 对 AABB 进行视口变换，转换到屏幕坐标系用于鼠标命中检测
    element._aabb = scaleAABBByViewport(element._aabb, this._canvasRef.viewport);
  }

  private isNotInViewport(element: AnyElement): boolean {
    const aabb = element._aabb;
    return aabb !== undefined && (
      aabb.x + aabb.width <= 0 ||
      aabb.x >= this._canvasRef.width ||
      aabb.y + aabb.height <= 0 ||
      aabb.y >= this._canvasRef.height
    );
  }

  getElement(elementId: string): AnyElement | undefined {
    return this.elements.get(elementId);
  }

  addElement(element: AnyElement, parent?: AnyElement): void {
    if (isGroupElement(element)) {
      element._setTreeRef(this);
    } else {
      element._tree = this
    }
    if (element.type === ElementType.IMAGE) {
      const imageElement = element as ImageElement;

      if (imageCache.has(imageElement.src)) {
        const cachedImage = imageCache.get(imageElement.src)!;
        imageElement.image = cachedImage;
        if (!imageElement.width && !imageElement.height) {
          imageElement.width = cachedImage.width;
          imageElement.height = cachedImage.height;
        } else if (imageElement.width && !imageElement.height) {
          imageElement.height = cachedImage.height * (imageElement.width / cachedImage.width);
        } else if (!imageElement.width && imageElement.height) {
          imageElement.width = cachedImage.width * (imageElement.height / cachedImage.height);
        }
        this.needsUpdateMeasure = true;
      } else {
        const img = new Image();
        img.src = imageElement.src;
        img.onload = () => {
          imageCache.set(imageElement.src, img);
          imageElement.image = img;
          if (!imageElement.width && !imageElement.height) {
            imageElement.width = img.width;
            imageElement.height = img.height;
          } else if (imageElement.width && !imageElement.height) {
            imageElement.height = img.height * (imageElement.width / img.width);
          } else if (!imageElement.width && imageElement.height) {
            imageElement.width = img.width * (imageElement.height / img.height);
          }
          this.needsUpdateMeasure = true;
        };
      }
    }

    if (parent) {
      element.parentId = parent.id;
      element._parent = parent;
      if (isGroupElement(parent)) {
        parent.children.push(element);
      }
    } else {
      this.rootElements.push(element.id);
    }

    this.elements.set(element.id, element);
    this.needsUpdateMeasure = true;
  }

  removeElement(elemOrId: string | AnyElement): void {
    const elementId = typeof elemOrId === 'string' ? elemOrId : elemOrId.id;
    const element = this.elements.get(elementId);
    if (!element) return;

    if (!element.parentId) {
      const index = this.rootElements.indexOf(elementId);
      if (index > -1) {
        this.rootElements.splice(index, 1);
      }
    }

    const parent = element._parent;
    if (parent && parent.type === ElementType.GROUP) {
      (parent as GroupElement).removeChild(elementId);
    }

    this.elements.delete(elementId);

    for (const [animId, anim] of this.animations) {
      if (anim.elementId === elementId) {
        this.animations.delete(animId);
      }
    }

    for (const elem of this.elements.values()) {
      if (isGroupElement(elem)) {
        const index = elem.children.findIndex(c => c.id === elementId);
        if (index !== -1) {
          elem.children.splice(index, 1);
        }
      }
    }
    this.needsUpdateMeasure = true;
  }

  clearAllElements(): void {
    this.elements.clear();
    this.rootElements = [];
    this.animations.clear();
    this.renderableElementsCache = [];
    this.reanderable.elements = [];
    this.needsUpdateMeasure = true;
  }

  updateElement(elementId: string, properties: Partial<AnyElement>): void {
    const element = this.elements.get(elementId);
    if (!element) return;

    Object.assign(element, properties);
    this.elements.set(elementId, element);

    const keys = Object.keys(properties);
    if (keys.some(key => measureProps.has(key))) {
      this.needsUpdateMeasure = true;
    } else if (keys.some(key => layoutProps.has(key))) {
      this.needsUpdateLayout = true;
    } else {
      this.needsUpdatePaint = true;
    }
  }

  animate(elementId: string, property: string, from: number | string, to: number | string, duration: number, ease: string = 'linear', reverse: boolean = false, forever: boolean = false): void {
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
}

export class Element {
  readonly id: string;
  readonly type: ElementType;
  left: number = 0;
  top: number = 0;
  width?: number;
  height?: number;
  parentId?: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  translate?: { x: number; y: number };
  scale?: { x: number; y: number };
  rotate?: number;
  transformOrigin?: { x: number; y: number };
  clip?: Clip;
  _aabb?: AABB;
  _relativeAABB?: AABB;
  _isInViewport?: boolean = false;
  _renderX?: number;
  _renderY?: number;
  _isAnimating?: boolean = false;
  _hasAnimatingAncestor?: boolean = false;
  _clipStack?: ClipWithRef[];
  _parent?: Element;
  _finalWidth?: number;
  _finalHeight?: number;
  _tree?: ElementTree;

  constructor(type: ElementType, id?: string) {
    this.id = id || `${type}_${newShortId()}`;
    this.type = type;
  }

  measure(availableWidth: number, availableHeight: number) {
    this._finalWidth = this.width ?? availableWidth;
    this._finalHeight = this.height ?? availableHeight;
    this._buildDefaultRelativeAABB();
  }
  _buildDefaultRelativeAABB() {
    if (!this._finalWidth || !this._finalHeight) {
      return;
    }
    this._relativeAABB = {
      x: 0,
      y: 0,
      width: this._finalWidth,
      height: this._finalHeight,
      right: this._finalWidth,
      bottom: this._finalHeight,
    };
  }

  update(properties: Partial<AnyElement>): void {
    Object.assign(this, properties);
    this._tree?.updateElement(this.id, properties);
  }

  animate(property: string, from: number | string, to: number | string, duration: number, ease: string = 'linear', reverse: boolean = false, forever: boolean = false): void {
    this._tree?.animate(this.id, property, from, to, duration, ease, reverse, forever);
  }

  animateTransform(property: 'translate' | 'scale' | 'rotate', from: { x: number; y: number } | number, to: { x: number; y: number } | number, duration: number, ease: string = 'linear', reverse: boolean = false, forever: boolean = false): void {
    this._tree?.animateTransform(this.id, property, from, to, duration, ease, reverse, forever);
  }
}

export abstract class ShapeElement extends Element {
  _path2D?: Path2D;
}

export class RectElement extends ShapeElement {
  width: number;
  height: number;
  borderRadius?: number | number[];

  constructor(options: {
    id?: string;
    left?: number;
    top?: number;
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
    clip?: Clip;
  }) {
    super(ElementType.RECT, options.id);
    this.left = options.left ?? 0;
    this.top = options.top ?? 0;
    this.width = options.width;
    this.height = options.height;
    this.borderRadius = options.borderRadius;
    this.fill = options.fill;
    this.stroke = options.stroke;
    this.strokeWidth = options.strokeWidth;
    this.opacity = options.opacity;
    this.translate = options.translate;
    this.scale = options.scale;
    this.rotate = options.rotate;
    this.transformOrigin = options.transformOrigin;
    this.clip = options.clip;
  }

  measure(availableWidth: number, availableHeight: number) {
    this._finalWidth = this.width ?? availableWidth;
    this._finalHeight = this.height ?? availableHeight;
    this._relativeAABB = {
      x: 0,
      y: 0,
      width: this._finalWidth,
      height: this._finalHeight,
      right: this._finalWidth,
      bottom: this._finalHeight,
    };
    this._path2D = new Path2D();
    if (this.borderRadius) {
      this._path2D.roundRect(0, 0, this._finalWidth, this._finalHeight, this.borderRadius);
    } else {
      this._path2D.rect(0, 0, this._finalWidth, this._finalHeight);
    }
  }
}

export class LineElement extends ShapeElement {
  points: [number, number][];
  lineCap?: 'butt' | 'round' | 'square';
  lineJoin?: 'miter' | 'round' | 'bevel';
  closePath?: boolean;

  constructor(options: {
    id?: string;
    left: number;
    top: number;
    points: [number, number][];
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
    lineCap?: 'butt' | 'round' | 'square';
    lineJoin?: 'miter' | 'round' | 'bevel';
    closePath?: boolean;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    rotate?: number;
    transformOrigin?: { x: number; y: number };
    clip?: Clip;
  }) {
    super(ElementType.LINE, options.id);
    this.left = options.left;
    this.top = options.top;
    this.points = options.points;
    this.stroke = options.stroke;
    this.strokeWidth = options.strokeWidth;
    this.opacity = options.opacity;
    this.lineCap = options.lineCap;
    this.lineJoin = options.lineJoin;
    this.translate = options.translate;
    this.scale = options.scale;
    this.rotate = options.rotate;
    this.transformOrigin = options.transformOrigin;
    this.clip = options.clip;
    this.closePath = options.closePath;
  }

  measure(availableWidth: number, availableHeight: number) {
    if (!this.points || this.points.length === 0) {
      this._finalWidth = availableWidth;
      this._finalHeight = availableHeight;
      this._relativeAABB = {
        x: this.left,
        y: this.top,
        width: 0,
        height: 0,
        right: 0,
        bottom: 0,
      };
      this._path2D = new Path2D();
      this._path2D.moveTo(0, 0);
      return;
    }
    let maxX = -Infinity, maxY = -Infinity, minX = Infinity, minY = Infinity;
    for (const [x, y] of this.points) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    this._finalWidth = maxX;
    this._finalHeight = maxY;
    this._relativeAABB = {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
      right: maxX,
      bottom: maxY,
    };
    const [start, ...rest] = this.points;
    this._path2D = new Path2D();
    this._path2D.moveTo(start![0], start![1]);
    for (const [x, y] of rest) {
      this._path2D.lineTo(x, y);
    }
    if (this.closePath) {
      this._path2D.closePath();
    }
  }
}

export class PathElement extends ShapeElement {
  data: string;

  constructor(options: {
    id?: string;
    left?: number;
    top?: number;
    data: string;
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    rotate?: number;
    transformOrigin?: { x: number; y: number };
    clip?: Clip;
  }) {
    super(ElementType.PATH, options.id);
    this.left = options.left ?? 0;
    this.top = options.top ?? 0;
    this.data = options.data;
    this.fill = options.fill;
    this.stroke = options.stroke;
    this.strokeWidth = options.strokeWidth;
    this.opacity = options.opacity;
    this.translate = options.translate;
    this.scale = options.scale;
    this.rotate = options.rotate;
    this.transformOrigin = options.transformOrigin;
    this.clip = options.clip;
  }

  measure(availableWidth: number, availableHeight: number) {
    if (this.data) {
      const { path2D, aabb } = pathParser.parse(this.data, this._tree?.dpr ?? 1, true);
      this._path2D = path2D;
      this._finalWidth = aabb?.width ?? availableWidth;
      this._finalHeight = aabb?.height ?? availableHeight;
      this._relativeAABB = {
        x: aabb?.minX ?? 0,
        y: aabb?.minY ?? 0,
        width: aabb?.width ?? 0,
        height: aabb?.height ?? 0,
        right: aabb?.maxX ?? 0,
        bottom: aabb?.maxY ?? 0,
      }
    } else {
      this._finalWidth = this.width ?? availableWidth;
      this._finalHeight = this.height ?? availableHeight;
    }
  }
}

export class ImageElement extends Element {
  src: string;
  image?: HTMLImageElement;
  objectFit?: 'fill' | 'contain' | 'cover' | 'none' | 'scale-down';
  slice?: {
    top?: number;
    right?: number;
    bottom?: number;
    left?: number;
  };

  constructor(options: {
    id?: string;
    left?: number;
    top?: number;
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
    clip?: Clip;
  }) {
    super(ElementType.IMAGE, options.id);
    this.left = options.left ?? 0;
    this.top = options.top ?? 0;
    this.src = options.src;
    this.width = options.width;
    this.height = options.height;
    this.opacity = options.opacity;
    this.objectFit = options.objectFit;
    this.slice = options.slice;
    this.translate = options.translate;
    this.scale = options.scale;
    this.rotate = options.rotate;
    this.transformOrigin = options.transformOrigin;
    this.clip = options.clip;
  }

  measure(availableWidth: number, availableHeight: number) {
    if (!this.image) {
      this._finalWidth = this.width ?? availableWidth;
      this._finalHeight = this.height ?? availableHeight;
    } else {
      this._finalWidth = this.width ?? this.image.width;
      this._finalHeight = this.height ?? this.image.height;
    }
    this._relativeAABB = {
      x: 0,
      y: 0,
      width: this._finalWidth,
      height: this._finalHeight,
      right: this._finalWidth,
      bottom: this._finalHeight,
    }
  }
}

export class TextElement extends Element {
  text: string;
  font?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number | string;
  fontStyle?: 'normal' | 'italic' = 'normal';
  textDecoration?: 'none' | 'underline' | 'overline' | 'line-through';
  textDecorationColor?: string;
  textDecorationWidth?: number;
  textAlign?: 'left' | 'center' | 'right' = 'left';
  textBaseline?: 'top' | 'middle' | 'bottom' | 'alphabetic' | 'ideographic' | 'hanging' = 'top';
  verticalAlign?: 'top' | 'middle' | 'bottom' = 'top';
  lineHeight?: number;
  maxLines?: number;
  _measurements?: TextMeasureResult;

  constructor(options: {
    id?: string;
    left?: number;
    top?: number;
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
    verticalAlign?: 'top' | 'middle' | 'bottom';
    lineHeight?: number;
    maxLines?: number;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    clip?: Clip;
  }) {
    super(ElementType.TEXT, options.id);
    this.left = options.left ?? 0;
    this.top = options.top ?? 0;
    this.text = options.text;
    this.font = options.font;
    this.fontSize = options.fontSize;
    this.fontFamily = options.fontFamily;
    this.fontWeight = options.fontWeight;
    this.fontStyle = options.fontStyle ?? 'normal';
    this.textDecoration = options.textDecoration;
    this.textDecorationColor = options.textDecorationColor;
    this.textDecorationWidth = options.textDecorationWidth;
    this.fill = options.fill;
    this.stroke = options.stroke;
    this.strokeWidth = options.strokeWidth;
    this.opacity = options.opacity;
    this.textAlign = options.textAlign ?? 'left';
    this.verticalAlign = options.verticalAlign ?? 'top';
    this.lineHeight = options.lineHeight;
    this.maxLines = options.maxLines;
    this.width = options.width;
    this.height = options.height;
    this.translate = options.translate;
    this.scale = options.scale;
    this.clip = options.clip;
  }

  measure(availableWidth: number, availableHeight: number) {
    const {
      text = '',
      font,
      fontSize,
      fontFamily,
      fontWeight,
      lineHeight,
      maxLines,
    } = this;

    const specifiedWidth = this.width ?? availableWidth
    const specifiedHeight = this.height ?? availableHeight

    const parsedFont = fontParser.parse(font);
    const resolvedFontSize = fontSize ?? parsedFont.fontSize;
    const resolvedFontFamily = fontFamily ?? parsedFont.fontFamily;
    const resolvedFontWeight = fontWeight ?? parsedFont.fontWeight;
    const resolvedLineHeight = lineHeight ?? parsedFont.lineHeight;

    this._measurements = textMeasurer.measure({
      text,
      fontSize: resolvedFontSize,
      fontFamily: resolvedFontFamily,
      fontWeight: resolvedFontWeight,
      lineHeight: resolvedLineHeight,
      maxWidth: specifiedWidth || Infinity,
      maxLines
    });

    let renderWidth: number;
    let renderHeight: number;

    if (this.width !== undefined) {
      renderWidth = this.width;
    } else {
      renderWidth = this._measurements.width;
    }

    if (this.height !== undefined) {
      renderHeight = this.height;
    } else if (maxLines !== undefined && lineHeight !== undefined) {
      renderHeight = Math.min(this._measurements.height, maxLines * lineHeight);
    } else {
      renderHeight = this._measurements.height;
    }

    this._finalWidth = renderWidth;
    this._finalHeight = renderHeight;
    this._relativeAABB = {
      x: 0,
      y: 0,
      width: renderWidth,
      height: renderHeight,
      right: renderWidth,
      bottom: renderHeight,
    };
  }
}

export class RichTextElement extends Element {
  segments: RichTextSegment[];
  lineHeight?: number;
  textAlign?: 'left' | 'center' | 'right';
  _measurements?: {
    width: number;
    height: number;
    lineHeight: number;
    segments: {
      width: number;
      height: number;
      metrics: TextMetrics;
    }[];
  };

  constructor(options: {
    id?: string;
    left: number;
    top: number;
    width?: number;
    segments: RichTextSegment[];
    lineHeight?: number;
    textAlign?: 'left' | 'center' | 'right';
    fill?: string;
    opacity?: number;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    rotate?: number;
    transformOrigin?: { x: number; y: number };
    clip?: Clip;
  }) {
    super(ElementType.RICH_TEXT, options.id);
    this.left = options.left;
    this.top = options.top;
    this.width = options.width;
    this.segments = options.segments;
    this.lineHeight = options.lineHeight;
    this.textAlign = options.textAlign;
    this.fill = options.fill;
    this.opacity = options.opacity;
    this.translate = options.translate;
    this.scale = options.scale;
    this.rotate = options.rotate;
    this.transformOrigin = options.transformOrigin;
    this.clip = options.clip;
  }

  measure(availableWidth: number, availableHeight: number) {
    console.log('measure rich text element', this);
    const { segments, width: specifiedWidth, lineHeight: elementLineHeight } = this;
    if (!segments || segments.length === 0) {
      this._measurements = { width: 0, height: 0, lineHeight: elementLineHeight || 16.8, segments: [] };
      this._finalWidth = this.width ?? 0;
      this._finalHeight = this.height ?? 0;
      return;
    }

    const resolvedLineHeight = elementLineHeight || 16.8;
    const maxWidth = specifiedWidth || availableWidth;
    const measuredSegments: { width: number; height: number; metrics: TextMetrics }[] = [];
    const laidOutSegments: RichTextSegment[] = [];
    let totalWidth = 0;
    let totalHeight = 0;
    let currentX = 0;
    let currentY = 0;
    let currentLineHeight = resolvedLineHeight;

    interface LineInfo {
      startIndex: number;
      endIndex: number;
      height: number;
      y: number;
    }
    const lines: LineInfo[] = [];
    let lineStartIndex = 0;

    for (const segment of segments) {
      const { text, font, fontSize, fontFamily, fontWeight, lineHeight } = segment;
      const parsedFont = fontParser.parse(font);
      const resolvedFontSize = fontSize ?? parsedFont.fontSize;
      const resolvedFontFamily = fontFamily ?? parsedFont.fontFamily;
      const resolvedFontWeight = fontWeight ?? parsedFont.fontWeight;
      const resolvedSegmentLineHeight = lineHeight ?? fontSize ?? resolvedLineHeight;

      const subTexts = text.split('\n');

      for (let j = 0; j < subTexts.length; j++) {
        const subText = subTexts[j]!;

        if (!subText) {
          if (lineStartIndex < laidOutSegments.length) {
            lines.push({
              startIndex: lineStartIndex,
              endIndex: laidOutSegments.length - 1,
              height: currentLineHeight,
              y: currentY
            });
            lineStartIndex = laidOutSegments.length;
          }
          currentY += resolvedSegmentLineHeight;
          currentX = 0;
          currentLineHeight = Math.max(currentLineHeight, resolvedSegmentLineHeight);
          continue;
        }

        const measurement = textMeasurer.measure({
          text: subText,
          fontSize: resolvedFontSize,
          fontFamily: resolvedFontFamily,
          fontWeight: resolvedFontWeight,
          lineHeight: resolvedSegmentLineHeight,
          maxWidth: maxWidth
        });

        for (let k = 0; k < measurement.lines.length; k++) {
          const line = measurement.lines[k]!;
          const remainingWidth = maxWidth - currentX;

          if (currentX > 0 && line.width > remainingWidth) {
            const availableWidth = maxWidth - currentX;
            const charsFitting = this.binarySearchCharsFitting(subText, availableWidth, resolvedFontSize, resolvedFontFamily, resolvedFontWeight);
            const textFitting = subText.slice(0, charsFitting);
            const textRemaining = subText.slice(charsFitting);

            if (textFitting) {
              const fitMeasurement = textMeasurer.measure({
                text: textFitting,
                fontSize: resolvedFontSize,
                fontFamily: resolvedFontFamily,
                fontWeight: resolvedFontWeight,
                lineHeight: resolvedSegmentLineHeight
              });

              const fitSegment: RichTextSegment = {
                ...segment,
                text: textFitting,
                _left: currentX,
                _top: 0
              };
              laidOutSegments.push(fitSegment);
              measuredSegments.push({
                width: fitMeasurement.width,
                height: fitMeasurement.height,
                metrics: fitMeasurement.lines[0]?.metrics ?? {} as TextMetrics
              });
              totalWidth = Math.max(totalWidth, currentX + fitMeasurement.width);
              currentX += fitMeasurement.width;
              currentLineHeight = Math.max(currentLineHeight, fitMeasurement.height);
            }

            lines.push({
              startIndex: lineStartIndex,
              endIndex: laidOutSegments.length - 1,
              height: currentLineHeight,
              y: currentY
            });
            lineStartIndex = laidOutSegments.length;
            currentY += currentLineHeight;
            currentX = 0;
            currentLineHeight = resolvedSegmentLineHeight;

            if (textRemaining) {
              const remainMeasurement = textMeasurer.measure({
                text: textRemaining,
                fontSize: resolvedFontSize,
                fontFamily: resolvedFontFamily,
                fontWeight: resolvedFontWeight,
                lineHeight: resolvedSegmentLineHeight,
                maxWidth: maxWidth
              });

              for (let m = 0; m < remainMeasurement.lines.length; m++) {
                const remainLine = remainMeasurement.lines[m]!;
                if (currentX + remainLine.width > maxWidth && currentX > 0) {
                  lines.push({
                    startIndex: lineStartIndex,
                    endIndex: laidOutSegments.length - 1,
                    height: currentLineHeight,
                    y: currentY
                  });
                  lineStartIndex = laidOutSegments.length;
                  currentY += currentLineHeight;
                  currentX = 0;
                  currentLineHeight = resolvedSegmentLineHeight;
                }

                const remainSegment: RichTextSegment = {
                  ...segment,
                  text: remainLine.text,
                  _left: currentX,
                  _top: 0
                };
                laidOutSegments.push(remainSegment);
                measuredSegments.push({
                  width: remainLine.width,
                  height: remainLine.height,
                  metrics: remainLine.metrics
                });
                totalWidth = Math.max(totalWidth, currentX + remainLine.width);
                currentX += remainLine.width;
                currentLineHeight = Math.max(currentLineHeight, remainLine.height);
              }
            }
          } else {
            if (currentX + line.width > maxWidth && currentX > 0) {
              lines.push({
                startIndex: lineStartIndex,
                endIndex: laidOutSegments.length - 1,
                height: currentLineHeight,
                y: currentY
              });
              lineStartIndex = laidOutSegments.length;
              currentY += currentLineHeight;
              currentX = 0;
              currentLineHeight = resolvedSegmentLineHeight;
            }

            const lineSegment: RichTextSegment = {
              ...segment,
              text: line.text,
              _left: currentX,
              _top: 0
            };
            laidOutSegments.push(lineSegment);

            measuredSegments.push({
              width: line.width,
              height: line.height,
              metrics: line.metrics
            });

            totalWidth = Math.max(totalWidth, currentX + line.width);
            currentX += line.width;
            currentLineHeight = Math.max(currentLineHeight, line.height);
          }
        }
      }
    }

    if (lineStartIndex <= laidOutSegments.length - 1) {
      lines.push({
        startIndex: lineStartIndex,
        endIndex: laidOutSegments.length - 1,
        height: currentLineHeight,
        y: currentY
      });
    }

    totalHeight = currentY + currentLineHeight;

    for (const line of lines) {
      for (let i = line.startIndex; i <= line.endIndex; i++) {
        laidOutSegments[i]!._top = line.y + line.height;
      }
    }

    this.segments = laidOutSegments;

    if (measuredSegments.length > 0 && totalHeight === 0) {
      totalHeight = resolvedLineHeight;
    }

    this._measurements = {
      width: totalWidth,
      height: totalHeight,
      lineHeight: resolvedLineHeight,
      segments: measuredSegments
    };

    this._finalWidth = this.width ?? totalWidth;
    this._finalHeight = this.height ?? totalHeight;
    this._relativeAABB = {
      x: 0,
      y: 0,
      width: this._finalWidth,
      height: this._finalHeight,
      right: this._finalWidth,
      bottom: this._finalHeight,
    };
  }

  private binarySearchCharsFitting(
    text: string,
    maxWidth: number,
    fontSize: number,
    fontFamily: string,
    fontWeight: string | number
  ): number {
    if (!text || maxWidth <= 0) return 0;

    const ctx = textMeasurer.getContext();
    if (!ctx) return text.length;

    const fontString = `${fontWeight && fontWeight !== 'normal' ? fontWeight + ' ' : ''}${fontSize}px ${fontFamily}`;
    ctx.font = fontString;
    ctx.textBaseline = 'top';

    let low = 0;
    let high = text.length;

    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      const testText = text.slice(0, mid);
      const metrics = ctx.measureText(testText);
      const width = metrics.actualBoundingBoxRight - metrics.actualBoundingBoxLeft;

      if (width <= maxWidth) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }

    return low;
  }
}

export class GroupElement extends ShapeElement {
  children: AnyElement[] = [];
  borderRadius?: number | number[];

  constructor(options: {
    id?: string;
    left?: number;
    top?: number;
    width?: number;
    height?: number;
    children?: AnyElement[];
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    rotate?: number;
    transformOrigin?: { x: number; y: number };
    clip?: Clip;
    borderRadius?: number | number[];
  }) {
    super(ElementType.GROUP, options.id);
    this.left = options.left ?? 0;
    this.top = options.top ?? 0;
    this.width = options.width;
    this.height = options.height;
    this.fill = options.fill;
    this.stroke = options.stroke;
    this.strokeWidth = options.strokeWidth;
    this.opacity = options.opacity;
    this.translate = options.translate;
    this.scale = options.scale;
    this.rotate = options.rotate;
    this.transformOrigin = options.transformOrigin;
    this.clip = options.clip;
    this.borderRadius = options.borderRadius;
    if (options.children) {
      this.children = options.children;
    }
  }

  measure(availableWidth: number, availableHeight: number) {
    super.measure(availableWidth, availableHeight);
    this._applyDefaultClip();
    this._buildPath();
  }

  _applyDefaultClip() {
    if (!this.clip) {
      if (this.borderRadius) {
        this.clip = { elementId: this.id, type: 'roundedRect', x: 0, y: 0, width: this._finalWidth, height: this._finalHeight, borderRadius: this.borderRadius } as ClipRoundedRect;
      } else {
        this.clip = { elementId: this.id, type: 'rect', x: 0, y: 0, width: this._finalWidth, height: this._finalHeight } as ClipRect;
      }
    }
  }
  _buildPath() {
    this._path2D = new Path2D();
    if (!this._finalWidth || !this._finalHeight) {
      return;
    }
    if (this.borderRadius) {
      this._path2D.roundRect(0, 0, this._finalWidth, this._finalHeight, this.borderRadius);
    } else {
      this._path2D.rect(0, 0, this._finalWidth, this._finalHeight);
    }
  }

  addChild(child: AnyElement): void {
    child.parentId = this.id;
    if (this._tree) {
      this._tree?.addElement(child, this);
    } else {
      this.children.push(child);
    }
    child._tree = this._tree;
  }

  removeChild(child: Element): void;
  removeChild(childId: string): void;
  removeChild(childOrId: Element | string): void {
    const childId = typeof childOrId === 'string' ? childOrId : childOrId.id;
    if (this._tree) {
      this._tree?.removeElement(childId);
    } else {
      const index = this.children.findIndex(c => c.id === childId);
      if (index !== -1) {
        this.children.splice(index, 1);
      }
    }
  }

  _setTreeRef(tree: ElementTree): void {
    this._tree = tree;
    for (const child of this.children) {
      if (isGroupElement(child)) {
        child._setTreeRef(tree);
      }
    }
  }
}

export const isGroupElement = (element: Element): element is GroupElement => element.type === ElementType.GROUP;

export type AnyElement = RectElement | TextElement | LineElement | PathElement | ImageElement | RichTextElement | GroupElement;

export const scaleAABBByViewport = (aabb: AABB, viewport: Viewport) => {
  const scale = viewport.prevScale;
  const offsetX = viewport.left;
  const offsetY = viewport.top;
  const width = aabb.width * scale;
  const height = aabb.height * scale;

  const x = offsetX + (aabb.x) * scale;
  const y = offsetY + (aabb.y) * scale;
  const right = width + x;
  const bottom = height + y;

  return {
    x,
    y,
    width: width,
    height: height,
    right,
    bottom,
  };
};

export interface ViewportOptions {
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
  zoomFactor?: number;
}
