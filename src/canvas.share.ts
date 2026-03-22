// Message types for communication between canvas.ts and canvas.worker.ts
export enum MessageType {
  INIT = 'init',
  RENDER = 'render',
  RESIZE = 'resize',
  DESTROY = 'destroy',
  ADD_ELEMENT = 'add_element',
  REMOVE_ELEMENT = 'remove_element',
  UPDATE_ELEMENT = 'update_element',
  ANIMATE = 'animate',
  TEXT_MEASURE = 'text_measure',
  TEXT_MEASURE_RESULT = 'text_measure_result'
}

// Base message interface
export interface Message {
  type: MessageType;
  id?: string;
}

// Init message
export interface InitMessage extends Message {
  type: MessageType.INIT;
  canvas: OffscreenCanvas;
  options: InitOptions;
}

export interface InitOptions {
  dpr: number;
  font?: string;
  width: number;
  height: number;
  rendererType?: '2d' | 'webgpu';
}

// Render message
export interface RenderMessage extends Message {
  type: MessageType.RENDER;
  elements: Element[];
}

// Resize message
export interface ResizeMessage extends Message {
  type: MessageType.RESIZE;
  width: number;
  height: number;
  dpr: number;
}

// Element manipulation messages
export interface AddElementMessage extends Message {
  type: MessageType.ADD_ELEMENT;
  element: Element;
  parentId?: string;
}

export interface RemoveElementMessage extends Message {
  type: MessageType.REMOVE_ELEMENT;
  elementId: string;
}

export interface UpdateElementMessage extends Message {
  type: MessageType.UPDATE_ELEMENT;
  elementId: string;
  properties: Partial<Element>;
}

// Animation message
export interface AnimateMessage extends Message {
  type: MessageType.ANIMATE;
  elementId: string;
  property: string;
  from: number;
  to: number;
  duration: number;
  ease: string;
}

// Text measure message
export interface TextMeasureMessage extends Message {
  type: MessageType.TEXT_MEASURE;
  text: string;
  font: string;
  maxWidth: number;
}

export interface TextMeasureResultMessage extends Message {
  type: MessageType.TEXT_MEASURE_RESULT;
  width: number;
  height: number;
  lines: string[];
}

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
  isAnimating?: boolean;
  // Common style properties
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  __renderX?: number;
  __renderY?: number;
}

// Element types
export enum ElementType {
  RECT = 'rect',
  TEXT = 'text',
  LINE = 'line',
  PATH = 'path',
  IMAGE = 'image'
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
}

// Text element
export interface TextElement extends Element {
  type: ElementType.TEXT;
  text: string;
  font?: string;
  textAlign?: 'left' | 'center' | 'right';
  textBaseline?: 'top' | 'middle' | 'bottom';
  maxWidth?: number;
  lineHeight?: number;
  maxLines?: number;
}

// Line element
export interface LineElement extends Element {
  type: ElementType.LINE;
  points: [number, number][];
  lineCap?: 'butt' | 'round' | 'square';
  lineJoin?: 'miter' | 'round' | 'bevel';
}

// Path element
export interface PathElement extends Element {
  type: ElementType.PATH;
  commands: PathCommand[];
  closed?: boolean;
}

// Path commands
export interface PathCommand {
  type: 'moveTo' | 'lineTo' | 'quadraticCurveTo' | 'bezierCurveTo' | 'arc' | 'arcTo';
  params: number[];
}

// Image element
export interface ImageElement extends Element {
  type: ElementType.IMAGE;
  src: string;
  image?: HTMLImageElement;
  objectFit?: 'fill' | 'contain' | 'cover' | 'none' | 'scale-down';
}

// Union type for all element types
export type AnyElement = RectElement | TextElement | LineElement | PathElement | ImageElement;
