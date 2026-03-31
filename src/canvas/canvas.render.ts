import type { Element } from './canvas.share';

/**
 * 保留2位小数
 */
export function round2(num: number): number {
  return Math.round(num * 100) / 100;
}
/**
 * 保留3位小数
 */
export function round3(num: number): number {
  return Math.round(num * 1000) / 1000;
}

/**
 * Snap a value to physical pixels for crisp rendering
 * @param size The size value to snap
 */
export function pixelSnap(size: number, dpr: number): number {
  return Math.round(size * dpr) / dpr;
}

export function pixelSnapFloor(size: number, dpr: number): number {
  return  Math.floor(size * dpr) / dpr;
}

export function pixelSnapCeil(size: number, dpr: number): number {
  return Math.ceil(size * dpr) / dpr;
}
/**
 * Renderer interface for canvas rendering
 * All renderers must implement these methods
 */
export interface Renderer {
  /**
   * Initialize the renderer
   * @param canvas The canvas element to render to
   * @param options Initialization options
   */
  init(canvas: HTMLCanvasElement | OffscreenCanvas, options: RendererInitOptions): Promise<void>;

  /**
   * Change the default font for the renderer
   * @param font New font to use
   */
  changeDefaultFont(font: string): void;

  /**
   * Translate the canvas context
   * @param x X translation
   * @param y Y translation
   * @returns The renderer instance for chaining chaining
   */
  setTranslate(x: number, y: number): void;

  /**
   * Scale the canvas context
   * @param scaleX X scale factor
   * @param scaleY Y scale factor
   * @returns The renderer instance for chaining chaining
   */
  setScale(scaleX: number, scaleY: number): void;

  /**
   * Clear the canvas
   */
  clear(): void;

  /**
   * Render elements to the canvas
   * @param elements Flat array of elements obtained through DFS traversal of UI tree
   * The first element is the root node, and the last element is the rightmost node of the tallest subtree
   */
  render(elements: Element[]): void;

  /**
   * Resize the canvas
   * @param width New width
   * @param height New height
   * @param dpr Device pixel ratio
   */
  resize(width: number, height: number, dpr: number): void;

  /**
   * Destroy the renderer and clean up resources
   */
  destroy(): void;
}

/**
 * Renderer initialization options
 */
export interface RendererInitOptions {
  /**
   * Device pixel ratio
   */
  dpr: number;
  /**
   * Default font
   */
  font?: string;
  /**
   * Initial width
   */
  width: number;
  /**
   * Initial height
   */
  height: number;
}

/**
 * Renderer factory function type
 */
export type RendererFactory = (type: RendererType) => Renderer;

/**
 * Renderer types
 */
export type RendererType = '2d' | 'webgpu';
