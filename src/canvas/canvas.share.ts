import { isColorValue, lerpColor } from '../core/color';
import { fontParser } from '../core/font-parser';
import { newShortId } from '../core/id';
import { pathParser } from '../core/path-parser';
import { Cache } from '../core/cache';
import { textMeasurer, type TextMeasureResult } from '../core/text-measurer';
import { getEasing, type EasingName } from './canvas.ease';
import { pixelSnap, round0, type Renderable } from './canvas.render';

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

export type ClipType = 'rect' | 'roundedRect' | 'path' | 'boundary';

export interface ClipRect {
  type: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
  fillRule?: CanvasFillRule;
}

export interface ClipRoundedRect {
  type: 'roundedRect';
  x: number;
  y: number;
  width: number;
  height: number;
  borderRadius: number | number[];
  fillRule?: CanvasFillRule;
}

export interface ClipPath {
  type: 'path';
  data: string;
  fillRule?: CanvasFillRule;
}

export interface ClipBoundary {
  type: 'boundary';
}

export type Clip = ClipRect | ClipRoundedRect | ClipPath;
export const newRectClip = (x: number, y: number, width: number, height: number): ClipRect => ({ type: 'rect', x, y, width, height });
export const newRoundedRectClip = (x: number, y: number, width: number, height: number, borderRadius: number | number[]): ClipRoundedRect => ({ type: 'roundedRect', x, y, width, height, borderRadius });
export const newPathClip = (data: string, elementId?: string): ClipPath => ({ type: 'path', data });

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
  _metrics?: TextMetrics;
  _measuredHeight?: number;
  _measuredWidth?: number;
}

export const measureProps = new Set<string>(['width', 'height', 'fontSize', 'children', 'layout', 'layoutOptions',
  'text', 'font', 'fontFamily', 'fontWeight', 'lineHeight', 'maxLines',
  'src', 'image', 'segments', 'parentId'
]);

export const layoutProps = new Set<string>(['translate', 'scale', 'rotate', 'transformOrigin', 'borderRadius',
  'left', 'top', 'points', 'commands', 'objectFit', 'slice', 'visible']);

export const paintProps = new Set<string>(['opacity', 'fill', 'stroke', 'strokeWidth', 'outlineColor', 'outlineWidth', 'clip', 'textAlign', 'verticalAlign',
  'textDecorationWidth', 'fontStyle', 'textDecoration', 'textDecorationColor', 'textDecorationWidth',
  'lineCap', 'lineJoin', 'closed', 'color', 'backgroundColor', 'clip', 'alwaysSnap'
]);

export interface CanvasRef {
  get dpr(): number;
  get width(): number;
  get height(): number;
  get viewport(): Viewport;
  get defaultFont(): string;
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
  readonly reanderable: Renderable = { elements: [], hitestableElements: [], translate: { x: 0, y: 0 }, scale: { x: 1, y: 1 } }

  get dpr(): number {
    return this._canvasRef.dpr;
  }
  get defaultFont(): string {
    return this._canvasRef.defaultFont;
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
    const tmpKeys = [...this.animations.keys()];
    for (const animId of tmpKeys) {
      const anim = this.animations.get(animId);
      if (!anim) {
        animationsToRemove.push(animId);
        continue
      }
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
    for (let i = roots.length - 1; i >= 0; i--) {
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

    for (let i = renderable.length - 1; i >= 0; i--) {
      const element = renderable[i]!;
      element.measure(element.width ?? this._canvasRef.width, element.height ?? this._canvasRef.height);
    }

    this.renderableElementsCache = renderable;
  }

  private updateLayout(): void {
    const cache = this.renderableElementsCache;
    const viewportElements: Element[] = [];
    const hitestableElements: Element[] = [];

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

      // 在视口内，且可见
      element._isAncestorVisible = element.visible && (parent?._isAncestorVisible ?? true); // 必须所有都可见
      // console.log(element, element._isAncestorVisible);
      if (element._isAncestorVisible) {
        // 如果可见，则需要检查是否在视口内（父元素视口，及画布视口）
        element._isAncestorVisible = parent ? this.isInAABB(element, parent._aabb!) && this.isInViewport(element) : this.isInViewport(element);
        if (element._isAncestorVisible) {
          viewportElements.push(element);
        }
      }

      // 在视口内，且可见，且可点击
      element._isAncestorHitTestable = element.hittest !== 'none' && (parent?._isAncestorHitTestable ?? true); // 必须所有都可点击
      if (element._isAncestorVisible && element._isAncestorHitTestable) {
        hitestableElements.push(element);
      }
      element._isAncestorAnimating = element._isAnimating || parent?._isAncestorAnimating || parent?._isAnimating || false;

      const parentClipStack = parent?._clipStack ?? [];
      const currentClipStack = element.clip
        ? [...parentClipStack, { clip: element.clip, element }]
        : parentClipStack;
      element._clipStack = currentClipStack;
    }
    this.reanderable.elements = viewportElements;
    this.reanderable.hitestableElements = hitestableElements;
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
    element._aabb = {
      x: round0(element._aabb.x),
      y: round0(element._aabb.y),
      right: round0(element._aabb.right),
      bottom: round0(element._aabb.bottom),
      width: round0(element._aabb.width),
      height: round0(element._aabb.height),
    }
  }

  private isInViewport(element: AnyElement): boolean {
    const aabb = element._aabb;
    return !(aabb !== undefined && (
      aabb.x + aabb.width <= 0 ||
      aabb.x >= this._canvasRef.width ||
      aabb.y + aabb.height <= 0 ||
      aabb.y >= this._canvasRef.height
    ));
  }
  private isInAABB(element: AnyElement, parentAABB: AABB): boolean {
    const aabb = element._aabb;
    return !(aabb !== undefined && (
      aabb.x + aabb.width <= parentAABB.x ||
      aabb.x >= parentAABB.right ||
      aabb.y + aabb.height <= parentAABB.y ||
      aabb.y >= parentAABB.bottom
    ));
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

  animate(elementId: string, property: string, from: number | string, to: number | string, duration: number, ease: EasingName = 'linear', reverse: boolean = false, forever: boolean = false): string {
    const valueType: 'number' | 'color' = isColorValue(from) && isColorValue(to) ? 'color' : 'number';
    const animation: Animation = {
      elementId,
      property,
      from,
      to,
      duration,
      startTime: performance.now(),
      ease: ease as EasingName,
      id: `anim_${newShortId()}`,
      valueType,
      reverse,
      forever,
      isReversing: false
    };

    this.animations.set(animation.id, animation);
    return animation.id
  }

  cancelAnimation(...animIds: string[]): void {
    animIds.forEach(id => this.animations.delete(id));
  }

  animateTransform(elementId: string, property: 'translate' | 'scale' | 'rotate', from: { x: number; y: number } | number, to: { x: number; y: number } | number, duration: number, ease: EasingName = 'linear', reverse: boolean = false, forever: boolean = false): void {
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

export type HitTestType = 'all' | 'fill' | 'stroke' | 'none';

export abstract class Element {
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
  hittest?: HitTestType = 'all';
  visible?: boolean = true;
  alwaysSnap?: boolean = true;
  _aabb?: AABB;
  _relativeAABB?: AABB;
  // _isInViewport?: boolean = false;
  _isAncestorVisible?: boolean = true;
  _isAncestorHitTestable?: boolean = true;
  _renderX?: number;
  _renderY?: number;
  _isAnimating?: boolean = false;
  _isAncestorAnimating?: boolean = false;
  _clipStack?: ClipWithRef[];
  _parent?: Element;
  _finalWidth?: number;
  _finalHeight?: number;
  _tree?: ElementTree;
  [key: string]: any;

  get bounds(): AABB {
    return this._aabb ? { ...this._aabb } : { x: 0, y: 0, width: 0, height: 0, right: 0, bottom: 0 };
  }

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

  animate(property: string, from: number | string, to: number | string, duration: number, ease: EasingName = 'linear', reverse: boolean = false, forever: boolean = false): string {
    return this._tree?.animate(this.id, property, from, to, duration, ease, reverse, forever) || '';
  }

  cancelAnimation(...animIds: string[]): void {
    this._tree?.cancelAnimation(this.id, ...animIds);
  }

  animateTransform(property: 'translate' | 'scale' | 'rotate', from: { x: number; y: number } | number, to: { x: number; y: number } | number, duration: number, ease: EasingName = 'linear', reverse: boolean = false, forever: boolean = false): void {
    this._tree?.animateTransform(this.id, property, from, to, duration, ease, reverse, forever);
  }
}

export abstract class ShapeElement extends Element {
  _path2D?: Path2D;
  fillRule?: CanvasFillRule;
  lineDash?: number[];
  lineCap?: 'butt' | 'round' | 'square';
  lineJoin?: 'miter' | 'round' | 'bevel';
  lineDashOffset?: number;
  miterLimit?: number;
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
    fillRule?: CanvasFillRule;
    lineDash?: number[];
    lineCap?: 'butt' | 'round' | 'square';
    lineJoin?: 'miter' | 'round' | 'bevel';
    lineDashOffset?: number;
    miterLimit?: number;
    hittest?: HitTestType;
    visible?: boolean;
    alwaysSnap?: boolean;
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
    this.fillRule = options.fillRule;
    this.lineDash = options.lineDash;
    this.lineCap = options.lineCap;
    this.lineJoin = options.lineJoin;
    this.lineDashOffset = options.lineDashOffset;
    this.miterLimit = options.miterLimit;
    this.hittest = options.hittest ?? 'all';
    this.visible = options.visible ?? true;
    this.alwaysSnap = options.alwaysSnap ?? true;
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
    const snap = (x: number) => pixelSnap(x, this._tree?.dpr ?? 1);
    const width = snap(this._finalWidth);
    const height = snap(this._finalHeight);
    this._path2D = new Path2D();
    if (this.borderRadius) {
      this._path2D.roundRect(0, 0, width, height, this.borderRadius);
    } else {
      this._path2D.rect(0, 0, width, height);
    }
  }
}

export class LineElement extends ShapeElement {
  points: [number, number][];
  closePath?: boolean;

  constructor(options: {
    id?: string;
    left?: number;
    top?: number;
    points: [number, number][];
    stroke?: string;
    strokeWidth?: number;
    opacity?: number;
    lineDash?: number[];
    lineCap?: 'butt' | 'round' | 'square';
    lineJoin?: 'miter' | 'round' | 'bevel';
    closePath?: boolean;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    rotate?: number;
    transformOrigin?: { x: number; y: number };
    clip?: Clip;
    lineDashOffset?: number;
    miterLimit?: number;
    hittest?: HitTestType;
    visible?: boolean;
    alwaysSnap?: boolean;
  }) {
    super(ElementType.LINE, options.id);
    this.left = options.left ?? 0;
    this.top = options.top ?? 0;
    this.points = options.points;
    this.stroke = options.stroke;
    this.strokeWidth = options.strokeWidth;
    this.opacity = options.opacity;
    this.lineDash = options.lineDash;
    this.lineCap = options.lineCap;
    this.lineJoin = options.lineJoin;
    this.lineDashOffset = options.lineDashOffset;
    this.miterLimit = options.miterLimit;
    this.translate = options.translate;
    this.scale = options.scale;
    this.rotate = options.rotate;
    this.transformOrigin = options.transformOrigin;
    this.clip = options.clip;
    this.closePath = options.closePath;
    this.hittest = options.hittest ?? 'all';
    this.visible = options.visible ?? true;
    this.alwaysSnap = options.alwaysSnap ?? true;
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
    const snap = (x: number) => pixelSnap(x, this._tree?.dpr ?? 1);
    const [start, ...rest] = this.points;
    this._path2D = new Path2D();
    this._path2D.moveTo(snap(start![0]), snap(start![1]));
    for (const [x, y] of rest) {
      this._path2D.lineTo(snap(x), snap(y));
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
    fillRule?: CanvasFillRule;
    lineDash?: number[];
    lineCap?: 'butt' | 'round' | 'square';
    lineJoin?: 'miter' | 'round' | 'bevel';
    lineDashOffset?: number;
    miterLimit?: number;
    hittest?: HitTestType;
    visible?: boolean;
    alwaysSnap?: boolean;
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
    this.fillRule = options.fillRule;
    this.lineDash = options.lineDash;
    this.lineCap = options.lineCap;
    this.lineJoin = options.lineJoin;
    this.lineDashOffset = options.lineDashOffset;
    this.miterLimit = options.miterLimit;
    this.hittest = options.hittest ?? 'all';
    this.visible = options.visible ?? true;
    this.alwaysSnap = options.alwaysSnap ?? true;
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
    hittest?: HitTestType;
    visible?: boolean;
    alwaysSnap?: boolean;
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
    this.hittest = options.hittest ?? 'all';
    this.visible = options.visible ?? true;
    this.alwaysSnap = options.alwaysSnap ?? true;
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

export class TextElement extends ShapeElement {
  text: string;
  color?: string;
  outlineColor?: string;
  outlineWidth?: number;
  font?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number | string;
  fontStyle?: 'normal' | 'italic' = 'normal';
  textDecoration?: 'none' | 'underline' | 'overline' | 'line-through';
  textDecorationColor?: string;
  textDecorationWidth?: number;
  textAlign?: 'left' | 'center' | 'right' = 'left';
  textBaseline?: CanvasTextBaseline = 'alphabetic';
  verticalAlign?: 'top' | 'middle' | 'bottom' = 'top';
  lineHeight?: number;
  maxLines?: number;
  borderRadius?: number | number[];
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
    color?: string;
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
    hittest?: HitTestType;
    visible?: boolean;
    borderRadius?: number | number[];
    outlineColor?: string;
    outlineWidth?: number;
    alwaysSnap?: boolean;
  }) {
    super(ElementType.TEXT, options.id);
    this.left = options.left ?? 0;
    this.top = options.top ?? 0;
    this.text = options.text;
    this.font = options.font;
    this.fontSize = options.fontSize;
    this.fontFamily = options.fontFamily;
    this.fontWeight = options.fontWeight;
    this.fontStyle = options.fontStyle;
    this.textDecoration = options.textDecoration;
    this.textDecorationColor = options.textDecorationColor;
    this.textDecorationWidth = options.textDecorationWidth;
    this.color = options.color;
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
    this.hittest = options.hittest ?? 'all';
    this.visible = options.visible ?? true;
    this.borderRadius = options.borderRadius;
    this.outlineColor = options.outlineColor;
    this.outlineWidth = options.outlineWidth;
    this.alwaysSnap = options.alwaysSnap ?? true;
  }

  measure(availableWidth: number, availableHeight: number) {
    this._measureText(availableWidth, availableHeight);
    this._buildPath();
  }
  _measureText(availableWidth: number, availableHeight: number) {
    const {
      text = '',
      font = this._tree?.defaultFont ?? '',
      fontSize,
      fontFamily,
      fontWeight,
      lineHeight,
      maxLines,
    } = this;

    const specifiedWidth = this.width ?? availableWidth
    const specifiedHeight = this.height ?? availableHeight

    const parsedFont = fontParser.parse(font);
    // console.log('parsedFont', parsedFont)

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
      maxLines,
      textBaseline: this.textBaseline,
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

    this._finalWidth = round0(renderWidth);
    this._finalHeight = round0(renderHeight);
    this._relativeAABB = {
      x: 0,
      y: 0,
      width: renderWidth,
      height: renderHeight,
      right: renderWidth,
      bottom: renderHeight,
    };
  }
  _buildPath() {
    if (!this._finalWidth || !this._finalHeight) {
      return;
    }
    const snapedWidth = pixelSnap(this._finalWidth, this._tree?.dpr ?? 1);
    const snapedHeight = pixelSnap(this._finalHeight, this._tree?.dpr ?? 1);
    this._path2D = new Path2D();
    if (this.borderRadius) {
      this._path2D.roundRect(0, 0, snapedWidth, snapedHeight, this.borderRadius);
    } else {
      this._path2D.rect(0, 0, snapedWidth, snapedHeight);
    }
  }
}

export class RichTextElement extends ShapeElement {
  color?: string;
  segments: RichTextSegment[];
  _measuredSegments: RichTextSegment[] = [];
  lineHeight?: number;
  textAlign?: 'left' | 'center' | 'right';
  textBaseline?: CanvasTextBaseline;
  lineGap: number;
  borderRadius?: number | number[] | number[];

  constructor(options: {
    id?: string;
    left: number;
    top: number;
    width?: number;
    segments: RichTextSegment[];
    lineHeight?: number;
    lineGap?: number;
    textAlign?: 'left' | 'center' | 'right';
    textBaseline?: CanvasTextBaseline;
    color?: string;
    opacity?: number;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    rotate?: number;
    transformOrigin?: { x: number; y: number };
    clip?: Clip;
    hittest?: HitTestType;
    visible?: boolean;
    borderRadius?: number | number[];
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    alwaysSnap?: boolean;
  }) {
    super(ElementType.RICH_TEXT, options.id);
    this.left = options.left;
    this.top = options.top;
    this.width = options.width;
    this.segments = options.segments;
    this.lineHeight = options.lineHeight;
    this.lineGap = options.lineGap || 0;
    this.textAlign = options.textAlign;
    this.textBaseline = options.textBaseline;
    this.color = options.color;
    this.fill = options.fill;
    this.stroke = options.stroke;
    this.strokeWidth = options.strokeWidth;
    this.opacity = options.opacity;
    this.translate = options.translate;
    this.scale = options.scale;
    this.rotate = options.rotate;
    this.transformOrigin = options.transformOrigin;
    this.clip = options.clip;
    this.hittest = options.hittest ?? 'all';
    this.visible = options.visible ?? true;
    this.borderRadius = options.borderRadius;
    this.alwaysSnap = options.alwaysSnap ?? true;
  }

  measure(availableWidth: number, availableHeight: number) {
    this._measureText(availableWidth, availableHeight);
    this._buildPath();
  }
  _measureText(availableWidth: number, availableHeight: number) {
    console.log('measure rich text element', this);
    const { segments, width: specifiedWidth, lineHeight: elementLineHeight, textBaseline } = this;
    if (!segments || segments.length === 0) {
      this._finalWidth = this.width ?? 0;
      this._finalHeight = this.height ?? 0;
      return;
    }

    interface MeasuredLine {
      width: number;
      height?: number;
      segments: RichTextSegment[];
    }

    const resolvedLineHeight = elementLineHeight || 16.8;
    const maxWidth = specifiedWidth || availableWidth;

    const measuredLines: MeasuredLine[] = [];

    let currentLine: MeasuredLine = { width: 0, segments: [] };
    measuredLines.push(currentLine);

    for (const segment of segments) {
      const { text, font, fontSize, fontFamily, fontWeight, lineHeight } = segment;
      const parsedFont = fontParser.parse(font);
      const resolvedFontSize = fontSize ?? parsedFont.fontSize;
      const resolvedFontFamily = fontFamily ?? parsedFont.fontFamily;
      const resolvedFontWeight = fontWeight ?? parsedFont.fontWeight;
      const resolvedSegmentLineHeight = lineHeight ?? fontSize ?? resolvedLineHeight;

      if (text === '\n') {
        currentLine = { width: 0, segments: [] };
        measuredLines.push(currentLine);
        continue;
      }

      let remainText = text;
      while (remainText.length > 0) {
        const remainingWidth = maxWidth - currentLine.width;
        const measurement = textMeasurer.measure({
          text: remainText,
          fontSize: resolvedFontSize,
          fontFamily: resolvedFontFamily,
          fontWeight: resolvedFontWeight,
          lineHeight: resolvedSegmentLineHeight,
          maxWidth: remainingWidth > 0 ? remainingWidth : maxWidth,
          textBaseline: textBaseline || 'bottom',
        });
        if (measurement.lines.length === 0) {
          break;
        }
        const [firstLine, ...rest] = measurement.lines;

        const mxw = Math.max(0, firstLine!.metrics!.width);
        const newWidth = currentLine.width + mxw;
        if (newWidth > maxWidth && currentLine.width > 0) {
          currentLine = { width: 0, segments: [] };
          measuredLines.push(currentLine);
          continue;
        }
        currentLine.width = newWidth;
        currentLine.segments.push({
          ...segment,
          text: firstLine!.text,
          _metrics: firstLine!.metrics
        });
        if (rest.length > 0) {
          remainText = rest.map(line => line.text).join('');
          currentLine = { width: 0, segments: [] };
          measuredLines.push(currentLine);
        } else {
          remainText = '';
        }
      }
    }

    const finalSegments: RichTextSegment[] = [];
    let y = 0;
    let measuredWidth = 0;
    let prevlineHeight = 0
    for (const line of measuredLines) {
      let lineHeight = 0
      for (const segment of line.segments) {
        segment._measuredWidth = segment._metrics!.width;
        segment._measuredHeight = 0;
        if (segment._metrics!.actualBoundingBoxDescent) segment._measuredHeight += segment._metrics!.actualBoundingBoxDescent
        if (segment._metrics!.actualBoundingBoxAscent) segment._measuredHeight += segment._metrics!.actualBoundingBoxAscent
        lineHeight = Math.max(lineHeight, segment._measuredHeight);
      }
      if (lineHeight === 0) {
        lineHeight = resolvedLineHeight;
      }
      line.height = lineHeight;

      let x = 0, myY = 0
      if (textBaseline === 'top') {
        myY = y;
      } else if (textBaseline === 'middle') {
        myY = y + lineHeight / 2;
      } else {
        myY = y + lineHeight;
      }
      for (const segment of line.segments) {
        segment._left = x;
        segment._top = myY;
        x += Math.max(0, segment._metrics!.width);
        finalSegments.push(segment);
      }
      y += lineHeight;
      prevlineHeight = lineHeight;
      y += this.lineGap;
      measuredWidth = Math.max(measuredWidth, x);
    }
    // y -= prevlineHeight;
    y -= this.lineGap;

    this._measuredSegments = finalSegments;

    this._finalWidth = this.width ?? measuredWidth;
    this._finalHeight = this.height ?? y;
    this._relativeAABB = {
      x: 0,
      y: 0,
      width: this._finalWidth,
      height: this._finalHeight,
      right: this._finalWidth,
      bottom: this._finalHeight,
    };
    console.log('this.segments', measuredLines, this._measuredSegments);
  }
  _buildPath() {
    if (!this._finalWidth || !this._finalHeight) {
      return;
    }
    const snapedWidth = pixelSnap(this._finalWidth, this._tree?.dpr ?? 1);
    const snapedHeight = pixelSnap(this._finalHeight, this._tree?.dpr ?? 1);
    this._path2D = new Path2D();
    if (this.borderRadius) {
      this._path2D.roundRect(0, 0, snapedWidth, snapedHeight, this.borderRadius);
    } else {
      this._path2D.rect(0, 0, snapedWidth, snapedHeight);
    }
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
    fillRule?: CanvasFillRule;
    lineDash?: number[];
    lineCap?: 'butt' | 'round' | 'square';
    lineJoin?: 'miter' | 'round' | 'bevel';
    lineDashOffset?: number;
    miterLimit?: number;
    hittest?: HitTestType;
    visible?: boolean;
    alwaysSnap?: boolean;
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
    this.fillRule = options.fillRule;
    this.lineDash = options.lineDash;
    this.lineCap = options.lineCap;
    this.lineJoin = options.lineJoin;
    this.lineDashOffset = options.lineDashOffset;
    this.miterLimit = options.miterLimit;
    this.hittest = options.hittest ?? 'all';
    this.visible = options.visible ?? true;
    this.alwaysSnap = options.alwaysSnap ?? true;
    if (options.children) {
      this.children = options.children;
    }
  }

  measure(availableWidth: number, availableHeight: number) {
    super.measure(availableWidth, availableHeight);
    this._applyBoundaryClip();
    this._buildPath();
  }

  _applyBoundaryClip() {
    if (!this.clip) {
      if (this.borderRadius) {
        this.clip = newRoundedRectClip(0, 0, this._finalWidth!, this._finalHeight!, this.borderRadius);
      } else {
        this.clip = newRectClip(0, 0, this._finalWidth!, this._finalHeight!);
      }
    }
  }
  _buildPath() {
    if (!this._finalWidth || !this._finalHeight) {
      return;
    }
    this._path2D = new Path2D();
    const snapedWidth = pixelSnap(this._finalWidth, this._tree?.dpr ?? 1);
    const snapedHeight = pixelSnap(this._finalHeight, this._tree?.dpr ?? 1);
    if (this.borderRadius) {
      this._path2D.roundRect(0, 0, snapedWidth, snapedHeight, this.borderRadius);
    } else {
      this._path2D.rect(0, 0, snapedWidth, snapedHeight);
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
  clearChildren() {
    this.children.forEach(child => this.removeChild(child));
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
