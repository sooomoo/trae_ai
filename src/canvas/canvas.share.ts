
// Element base interface
export interface Element {
  id: string;
  type: ElementType;
  left: number;
  top: number;
  width?: number;
  height?: number;
  layout?: LayoutType;
  layoutOptions?: FlexLayoutOptions | RelativeLayoutOptions;
  children?: string[];
  parentId?: string;
  // Common style properties
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  // Transform properties
  translate?: { x: number; y: number };
  scale?: { x: number; y: number };
  rotate?: number;
  transformOrigin?: { x: number; y: number };
  // AABB bounding box
  aabb?: AABB;
  isInViewport?: boolean 
  __renderX?: number;
  __renderY?: number;
  __isAnimating?: boolean;
  __hasAnimatingAncestor?: boolean;
  // Clip properties
  clip?: Clip;
  // Inherited clip stack from parent elements (with element reference)
  __clipStack?: ClipWithRef[];
  // Parent element reference for fast lookup
  __parent?: AnyElement;
  [key: string]: any;
}

// Element types
export enum ElementType {
  RECT = 'rect',
  TEXT = 'text',
  LINE = 'line',
  PATH = 'path',
  IMAGE = 'image',
  RICH_TEXT = 'richText'
}

// Layout types
export enum LayoutType {
  FLEX = 'flex',
  RELATIVE = 'relative'
}

// Flex layout options
export interface FlexLayoutOptions {
  flexDirection?: 'row' | 'column';
  justifyContent?: 'flex-start' | 'flex-end' | 'center' | 'space-between' | 'space-around';
  alignItems?: 'flex-start' | 'flex-end' | 'center' | 'stretch';
  flexWrap?: 'nowrap' | 'wrap';
}

// Relative layout options
export interface RelativeLayoutOptions {
  // No specific options for relative layout
}

// Rect element
export interface RectElement extends Element {
  type: ElementType.RECT;
  width: number;
  height: number;
  borderRadius?: number | number[];
  __path2D?: Path2D;
  __relativeAABB?: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
}

// Text element
export interface TextElement extends Element {
  type: ElementType.TEXT;
  text: string;
  font?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number | string;
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline' | 'overline' | 'line-through';
  textDecorationColor?: string;
  textDecorationWidth?: number;
  textAlign?: 'left' | 'center' | 'right';
  // textBaseline?: 'top' | 'middle' | 'bottom';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  maxWidth?: number;
  lineHeight?: number;
  maxLines?: number;
  __measurements?: {
    width: number;
    height: number;
    lines: { text: string; width: number; height: number; baseline: number }[];
    lineHeight: number;
  };
  __renderSize?: { width: number; height: number };
}

// Line element
export interface LineElement extends Element {
  type: ElementType.LINE;
  points: [number, number][];
  lineCap?: 'butt' | 'round' | 'square';
  lineJoin?: 'miter' | 'round' | 'bevel';
  __path2D?: Path2D;
  __relativeAABB?: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
}

// Path element
export interface PathElement extends Element {
  type: ElementType.PATH;
  data: string;
  __path2D?: Path2D;
  __relativeAABB?: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
}

// Image element
export interface ImageElement extends Element {
  type: ElementType.IMAGE;
  src: string;
  image?: HTMLImageElement;
  objectFit?: 'fill' | 'contain' | 'cover' | 'none' | 'scale-down';
  slice?: {
    top?: number;
    right?: number;
    bottom?: number;
    left?: number;
  };
}

// Rich text segment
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

// Rich text element
export interface RichTextElement extends Element {
  type: ElementType.RICH_TEXT;
  segments: RichTextSegment[];
  width: number;
  lineHeight?: number;
  textAlign?: 'left' | 'center' | 'right';
  fill?: string;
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
}

// Clip types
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

// Union type for all element types
export type AnyElement = RectElement | TextElement | LineElement | PathElement | ImageElement | RichTextElement;

// Viewport interface for pan and zoom
export interface Viewport {
  left: number;
  top: number;
  right: number;
  bottom: number;
  zoomFactor: number;
  prevScale: number;
  prevAnchor: { x: number; y: number };
}

export interface AABB {
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export const scaleAABBByViewport = (aabb: AABB, viewport: Viewport) => {
  const x =  viewport.prevAnchor.x + viewport.prevScale * (aabb.x - viewport.prevAnchor.x);
  const y = viewport.prevAnchor.y + viewport.prevScale * (aabb.y - viewport.prevAnchor.y);
  const right = viewport.prevAnchor.x + viewport.prevScale * (aabb.right - viewport.prevAnchor.x);
  const bottom = viewport.prevAnchor.y + viewport.prevScale * (aabb.bottom - viewport.prevAnchor.y);

  return {
    x,
    y,
    right,
    bottom,
    width: right - x,
    height: bottom - y, 
  };
}

export interface ViewportOptions {
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
  zoomFactor?: number;
}
