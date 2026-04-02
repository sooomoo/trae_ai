import { newShortId } from '../core/id';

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
}

export class Element {
  id: string;
  type: ElementType;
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
  aabb?: AABB;
  clip?: Clip;
  isInViewport?: boolean = false;
  __renderX?: number;
  __renderY?: number;
  __isAnimating?: boolean = false;
  __hasAnimatingAncestor?: boolean = false;
  __clipStack?: ClipWithRef[];
  __parent?: Element;
  children?: Element[];
  __finalWidth?: number;
  __finalHeight?: number;

  constructor(type: ElementType, id?: string) {
    this.id = id || `${type}_${newShortId()}`;
    this.type = type;
  }

  measure(availableWidth: number, availableHeight: number): { width: number; height: number } {
    if (this.width !== undefined && this.height !== undefined) {
      this.__finalWidth = this.width;
      this.__finalHeight = this.height;
    } else {
      this.__finalWidth = availableWidth;
      this.__finalHeight = availableHeight;
    }
    return { width: this.__finalWidth, height: this.__finalHeight };
  }
}

export class RectElement extends Element {
  width: number;
  height: number;
  borderRadius?: number | number[];
  __path2D?: Path2D;
  __relativeAABB?: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };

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

  measure(_availableWidth: number, _availableHeight: number): { width: number; height: number } {
    this.__finalWidth = this.width;
    this.__finalHeight = this.height;
    return { width: this.__finalWidth, height: this.__finalHeight };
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
  __measurements?: {
    width: number;
    height: number;
    lines: { text: string; width: number; height: number; baseline: number }[];
    lineHeight: number;
  };
  __renderSize?: { width: number; height: number };

  constructor(options: {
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
    verticalAlign?: 'top' | 'middle' | 'bottom';
    lineHeight?: number;
    maxLines?: number;
    translate?: { x: number; y: number };
    scale?: { x: number; y: number };
    clip?: Clip;
  }) {
    super(ElementType.TEXT, options.id);
    this.left = options.left;
    this.top = options.top;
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

  measure(availableWidth: number, availableHeight: number): { width: number; height: number } {
    if (this.width !== undefined && this.height !== undefined) {
      this.__finalWidth = this.width;
      this.__finalHeight = this.height;
    } else if (this.width !== undefined) {
      this.__finalWidth = this.width;
      this.__finalHeight = availableHeight;
    } else {
      this.__finalWidth = availableWidth;
      this.__finalHeight = availableHeight;
    }
    return { width: this.__finalWidth!, height: this.__finalHeight! };
  }
}

export class LineElement extends Element {
  points: [number, number][];
  lineCap?: 'butt' | 'round' | 'square';
  lineJoin?: 'miter' | 'round' | 'bevel';
  __path2D?: Path2D;
  __relativeAABB?: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };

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
  }

  measure(availableWidth: number, availableHeight: number): { width: number; height: number } {
    if (this.width !== undefined && this.height !== undefined) {
      this.__finalWidth = this.width;
      this.__finalHeight = this.height;
    } else if (this.points && this.points.length > 0) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of this.points) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
      this.__finalWidth = maxX - minX;
      this.__finalHeight = maxY - minY;
    } else {
      this.__finalWidth = availableWidth;
      this.__finalHeight = availableHeight;
    }
    return { width: this.__finalWidth!, height: this.__finalHeight! };
  }
}

export class PathElement extends Element {
  data: string;
  __path2D?: Path2D;
  __relativeAABB?: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };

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

  measure(availableWidth: number, availableHeight: number): { width: number; height: number } {
    if (this.width !== undefined && this.height !== undefined) {
      this.__finalWidth = this.width;
      this.__finalHeight = this.height;
    } else if (this.__relativeAABB) {
      this.__finalWidth = this.__relativeAABB.width;
      this.__finalHeight = this.__relativeAABB.height;
    } else {
      this.__finalWidth = availableWidth;
      this.__finalHeight = availableHeight;
    }
    return { width: this.__finalWidth!, height: this.__finalHeight! };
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

  measure(availableWidth: number, availableHeight: number): { width: number; height: number } {
    if (this.width !== undefined && this.height !== undefined) {
      this.__finalWidth = this.width;
      this.__finalHeight = this.height;
    } else if (this.image) {
      this.__finalWidth = this.image.width;
      this.__finalHeight = this.image.height;
    } else {
      this.__finalWidth = availableWidth;
      this.__finalHeight = availableHeight;
    }
    return { width: this.__finalWidth!, height: this.__finalHeight! };
  }
}

export class RichTextElement extends Element {
  segments: RichTextSegment[];
  lineHeight?: number;
  textAlign?: 'left' | 'center' | 'right';
  __measurements?: {
    width: number;
    height: number;
    lineHeight: number;
    segments: {
      width: number;
      height: number;
      metrics: TextMetrics;
    }[];
  };
  __renderSize?: { width: number; height: number };

  constructor(options: {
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

  measure(_availableWidth: number, availableHeight: number): { width: number; height: number } {
    this.__finalWidth = this.width;
    this.__finalHeight = this.height ?? availableHeight;
    return { width: this.__finalWidth!, height: this.__finalHeight };
  }
}

export class GroupElement extends Element {
  children: Element[] = [];
  layoutOptions?: any;
  layout?: (element: GroupElement, availableSize: { width: number; height: number }, children: Element[]) => void;
  private _canvasRef?: any;

  constructor(options: {
    id?: string;
    left?: number;
    top?: number;
    width?: number;
    height?: number;
    layout?: (element: GroupElement, availableSize: { width: number; height: number }, children: Element[]) => void;
    layoutOptions?: any;
    children?: Element[];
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
    super(ElementType.GROUP, options.id);
    this.left = options.left ?? 0;
    this.top = options.top ?? 0;
    this.width = options.width;
    this.height = options.height;
    this.layout = options.layout;
    this.layoutOptions = options.layoutOptions;
    this.fill = options.fill;
    this.stroke = options.stroke;
    this.strokeWidth = options.strokeWidth;
    this.opacity = options.opacity;
    this.translate = options.translate;
    this.scale = options.scale;
    this.rotate = options.rotate;
    this.transformOrigin = options.transformOrigin;
    this.clip = options.clip;
    if (options.children) {
      this.children = options.children;
    }
  }

  setCanvasRef(canvas: any): void {
    this._canvasRef = canvas;
  }

  addChild(child: Element): void {
    child.parentId = this.id;
    this.children.push(child);
    this._notifyLayoutUpdate();
  }

  removeChild(child: Element): void;
  removeChild(childId: string): void;
  removeChild(childOrId: Element | string): void {
    const childId = typeof childOrId === 'string' ? childOrId : childOrId.id;
    const index = this.children.findIndex(c => c.id === childId);
    if (index !== -1) {
      this.children.splice(index, 1);
      this._notifyLayoutUpdate();
    }
  }

  updateChild(childId: string, properties: Partial<Element>): void {
    const child = this.children.find(c => c.id === childId);
    if (child) {
      Object.assign(child, properties);
      this._notifyLayoutUpdate();
    }
  }

  getChild(childId: string): Element | undefined {
    return this.children.find(c => c.id === childId);
  }

  getChildren(): Element[] {
    return [...this.children];
  }

  private _notifyLayoutUpdate(): void {
    if (this._canvasRef) {
      this._canvasRef.needsUpdateLayout = true;
    }
  }

  measure(availableWidth: number, availableHeight: number): { width: number; height: number } {
    if (this.width !== undefined && this.height !== undefined) {
      this.__finalWidth = this.width;
      this.__finalHeight = this.height;
    } else if (this.width !== undefined) {
      this.__finalWidth = this.width;
      this.__finalHeight = availableHeight;
    } else {
      this.__finalWidth = availableWidth;
      this.__finalHeight = availableHeight;
    }

    if (this.layout && this.children.length > 0) {
      this.layout(this, { width: this.__finalWidth, height: this.__finalHeight }, this.children);
    }

    return { width: this.__finalWidth!, height: this.__finalHeight! };
  }
}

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
