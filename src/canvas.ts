import type {
  Message,
  InitMessage,
  RenderMessage,
  ResizeMessage,
  AddElementMessage,
  RemoveElementMessage,
  UpdateElementMessage,
  AnimateMessage,
  TextMeasureMessage,
  TextMeasureResultMessage,
  Element,
  AnyElement,
  FlexLayoutOptions,
  RelativeLayoutOptions
} from './canvas.share';
import {
  MessageType,
  ElementType,
  LayoutType
} from './canvas.share';

// Extend Navigator interface to include WebGPU support
declare global {
  interface Navigator {
    gpu?: any;
  }
}

/**
 * Canvas library main class
 * Handles communication with web worker and provides API for creating and managing elements
 */
export class Canvas {
  // Canvas element
  private canvas: HTMLCanvasElement;
  // Offscreen canvas
  private offscreenCanvas: OffscreenCanvas | null = null;
  // Web worker
  private worker: Worker;
  // Worker initialized flag
  private initialized: boolean = false;
  // Elements map
  private elements: Map<string, AnyElement> = new Map();
  // Event listeners
  private eventListeners: Map<string, ((event: any) => void)[]> = new Map();
  // FPS callback
  private fpsCallback: ((fps: number) => void) | null = null;
  // Current renderer type
  private rendererType: '2d' | 'webgpu' = '2d';
  // Saved init options
  private savedInitOptions: any = null;

  /**
   * Create a new Canvas instance
   * @param canvas Canvas element
   */
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    
    // Create worker
    this.worker = new Worker(new URL('./canvas.worker.ts', import.meta.url), {
      type: 'module'
    });
    
    // Set up worker message handler
    this.worker.onmessage = this.handleWorkerMessage.bind(this);
  }

  /**
   * Initialize the canvas library
   * @param options Initialization options
   */
  init(options: {
    dpr?: number;
    font?: string;
    width?: number;
    height?: number;
    rendererType?: '2d' | 'webgpu';
  } = {}): void {
    if (this.initialized) return;

    const dpr = options.dpr || window.devicePixelRatio;
    const width = options.width || this.canvas.width;
    const height = options.height || this.canvas.height;
    this.rendererType = options.rendererType || '2d';
    
    // Get default font from canvas parent element if not provided
    let defaultFont = options.font;
    if (!defaultFont && this.canvas.parentElement) {
      const computedStyle = getComputedStyle(this.canvas.parentElement);
      defaultFont = computedStyle.font;
    }
    // Fallback to a default font if we couldn't get one
    if (!defaultFont) {
      defaultFont = '16px Arial';
    }

    console.log('Using font:', defaultFont);
    // Only save init options if not already saved (initial init)
    if (!this.savedInitOptions) {
      this.savedInitOptions = {
        dpr,
        font: defaultFont,
        width,
        height,
        rendererType: this.rendererType
      };
    }

    // Create offscreen canvas
    this.offscreenCanvas = this.canvas.transferControlToOffscreen();

    // Send init message to worker
    const initMessage: InitMessage = {
      type: MessageType.INIT,
      canvas: this.offscreenCanvas,
      options: {
        dpr,
        font: defaultFont,
        width,
        height,
        rendererType: this.rendererType
      }
    };

    // Transfer control to worker
    this.worker.postMessage(initMessage, [this.offscreenCanvas]);

    this.initialized = true;
  }

  /**
   * Destroy the canvas library and clean up resources
   */
  destroy(): void {
    if (!this.initialized) return;

    try {
      // Send destroy message to worker
      this.worker.postMessage({ type: MessageType.DESTROY });
    } catch (e) {
      // Ignore errors
    }

    try {
      // Terminate worker
      this.worker.terminate();
    } catch (e) {
      // Ignore errors
    }

    // Clear resources except savedInitOptions and elements
    this.eventListeners.clear();
    this.offscreenCanvas = null;
    this.initialized = false;
    // Don't clear this.elements here - we might need them for switchRenderer
  }

  /**
   * Full destroy - clean up everything
   */
  fullDestroy(): void {
    this.destroy();
    this.elements.clear();
    this.savedInitOptions = null;
  }

  /**
   * Resize the canvas
   * @param width New width
   * @param height New height
   */
  resize(width: number, height: number): void {
    if (!this.initialized) return;

    // Update canvas element size
    this.canvas.width = width;
    this.canvas.height = height;

    // Send resize message to worker
    const resizeMessage: ResizeMessage = {
      type: MessageType.RESIZE,
      width,
      height
    };

    this.worker.postMessage(resizeMessage);
  }

  /**
   * Add an element to the canvas
   * @param element Element to add
   * @param parentId Optional parent element ID
   */
  addElement(element: AnyElement, parentId?: string): void {
    if (!this.initialized) return;

    // Set parent ID
    if (parentId) {
      element.parentId = parentId;
    }

    // Add element to map
    this.elements.set(element.id, element);

    // If it has a parent, add to parent's children
    if (parentId) {
      const parent = this.elements.get(parentId);
      if (parent) {
        if (!parent.children) {
          parent.children = [];
        }
        parent.children.push(element.id);
      }
    }

    // Send add element message to worker
    const addElementMessage: AddElementMessage = {
      type: MessageType.ADD_ELEMENT,
      element,
      parentId
    };

    this.worker.postMessage(addElementMessage);
  }

  /**
   * Remove an element from the canvas
   * @param elementId Element ID to remove
   */
  removeElement(elementId: string): void {
    if (!this.initialized) return;

    // Remove element from map
    this.elements.delete(elementId);

    // Send remove element message to worker
    const removeElementMessage: RemoveElementMessage = {
      type: MessageType.REMOVE_ELEMENT,
      elementId
    };

    this.worker.postMessage(removeElementMessage);
  }

  /**
   * Update an element
   * @param elementId Element ID to update
   * @param properties Properties to update
   */
  updateElement(elementId: string, properties: Partial<AnyElement>): void {
    if (!this.initialized) return;

    // Get element
    const element = this.elements.get(elementId);
    if (!element) return;

    // Update element
    const updatedElement = { ...element, ...properties };
    this.elements.set(elementId, updatedElement);

    // Send update element message to worker
    const updateElementMessage: UpdateElementMessage = {
      type: MessageType.UPDATE_ELEMENT,
      elementId,
      properties
    };

    this.worker.postMessage(updateElementMessage);
  }

  /**
   * Animate an element property
   * @param elementId Element ID to animate
   * @param property Property to animate
   * @param from Start value
   * @param to End value
   * @param duration Duration in milliseconds
   * @param ease Easing function name
   */
  animate(elementId: string, property: string, from: number, to: number, duration: number, ease: string = 'linear'): void {
    if (!this.initialized) return;

    // Send animate message to worker
    const animateMessage: AnimateMessage = {
      type: MessageType.ANIMATE,
      elementId,
      property,
      from,
      to,
      duration,
      ease
    };

    this.worker.postMessage(animateMessage);
  }

  /**
   * Measure text
   * @param text Text to measure
   * @param font Font string
   * @param maxWidth Maximum width for wrapping
   * @returns Promise with measurement result
   */
  measureText(text: string, font: string, maxWidth: number): Promise<{ width: number; height: number; lines: string[] }> {
    return new Promise((resolve) => {
      if (!this.initialized) {
        resolve({ width: 0, height: 0, lines: [] });
        return;
      }

      // Set up temporary message handler
      const originalHandler = this.worker.onmessage;
      this.worker.onmessage = (event: MessageEvent) => {
        const message = event.data;
        if (message.type === MessageType.TEXT_MEASURE_RESULT) {
          // Restore original handler
          this.worker.onmessage = originalHandler;
          // Resolve promise
          resolve({
            width: message.width,
            height: message.height,
            lines: message.lines
          });
        } else if (originalHandler) {
          // Call original handler for other messages
          originalHandler.call(this.worker, event);
        }
      };

      // Send text measure message to worker
      const textMeasureMessage: TextMeasureMessage = {
        type: MessageType.TEXT_MEASURE,
        text,
        font,
        maxWidth
      };

      this.worker.postMessage(textMeasureMessage);
    });
  }

  /**
   * Add event listener
   * @param event Event name
   * @param listener Event listener
   */
  addEventListener(event: string, listener: (event: any) => void): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(listener);
  }

  /**
   * Remove event listener
   * @param event Event name
   * @param listener Event listener
   */
  removeEventListener(event: string, listener: (event: any) => void): void {
    if (this.eventListeners.has(event)) {
      const listeners = this.eventListeners.get(event)!;
      const index = listeners.indexOf(listener);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

  /**
   * Set FPS callback
   * @param callback FPS callback function
   */
  onFPS(callback: (fps: number) => void): void {
    this.fpsCallback = callback;
  }

  /**
   * Get current renderer type
   * @returns Current renderer type
   */
  getRendererType(): '2d' | 'webgpu' {
    return this.rendererType;
  }

  /**
   * Switch renderer type
   * @param rendererType New renderer type
   */
  switchRenderer(rendererType: '2d' | 'webgpu'): void {
    if (!this.initialized || rendererType === this.rendererType) return;

    // Save current state
    const elements = Array.from(this.elements.values());
    const width = this.savedInitOptions?.width || this.canvas.width;
    const height = this.savedInitOptions?.height || this.canvas.height;
    const parent = this.canvas.parentElement;
    const nextSibling = this.canvas.nextSibling;
    
    if (!parent) return;

    // Clean up existing resources
    this.destroy();

    // Create new canvas element
    const newCanvas = document.createElement('canvas');
    
    // Copy canvas styles
    const computedStyle = getComputedStyle(this.canvas);
    Array.from(computedStyle).forEach(key => {
      newCanvas.style.setProperty(key, computedStyle.getPropertyValue(key), computedStyle.getPropertyPriority(key));
    });
    
    // Copy canvas attributes
    for (let i = 0; i < this.canvas.attributes.length; i++) {
      const attr = this.canvas.attributes[i];
      if (attr.name !== 'width' && attr.name !== 'height') {
        newCanvas.setAttribute(attr.name, attr.value);
      }
    }

    // Replace old canvas with new canvas
    parent.insertBefore(newCanvas, nextSibling);
    parent.removeChild(this.canvas);
    
    // Update our canvas reference
    this.canvas = newCanvas;
    
    // Clear elements map for fresh start
    this.elements.clear();
    
    // Recreate worker
    this.worker = new Worker(new URL('./canvas.worker.ts', import.meta.url), {
      type: 'module'
    });
    this.worker.onmessage = this.handleWorkerMessage.bind(this);
    
    // Reset state
    this.initialized = false;
    this.rendererType = rendererType;
    
    // Reinitialize with the new renderer type
    const initOptions = {
      dpr: this.savedInitOptions?.dpr || window.devicePixelRatio,
      font: this.savedInitOptions?.font || '16px Arial',
      width,
      height,
      rendererType
    };
    
    this.init(initOptions);
    
    // Re-add all elements
    setTimeout(() => {
      for (const element of elements) {
        this.addElement(element);
      }
    }, 200);
  }

  /**
   * Handle messages from worker
   * @param event Message event
   */
  private handleWorkerMessage(event: MessageEvent): void {
    const message = event.data;

    // Handle FPS update
    if (message.type === 'fps_update' && this.fpsCallback) {
      this.fpsCallback(message.fps);
      return;
    }

    // Handle other messages
    switch (message.type) {
      case MessageType.TEXT_MEASURE_RESULT:
        // Handled in measureText method
        break;
      default:
        // Trigger event listeners
        this.triggerEvent(message.type, message);
    }
  }

  /**
   * Trigger event listeners
   * @param event Event name
   * @param data Event data
   */
  private triggerEvent(event: string, data: any): void {
    if (this.eventListeners.has(event)) {
      const listeners = this.eventListeners.get(event)!;
      for (const listener of listeners) {
        listener(data);
      }
    }
  }
}

/**
 * Create a new Canvas instance
 * @param canvas Canvas element
 */
export function createCanvas(canvas: HTMLCanvasElement): Canvas {
  return new Canvas(canvas);
}

/**
 * Element factory functions
 */
export namespace Elements {
  /**
   * Create a rectangle element
   * @param options Rectangle options
   */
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

  /**
   * Create a text element
   * @param options Text options
   */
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
      layout: options.layout,
      layoutOptions: options.layoutOptions,
      children: options.children
    };
  }

  /**
   * Create a line element
   * @param options Line options
   */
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

  /**
   * Create a path element
   * @param options Path options
   */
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

/**
 * Layout options helpers
 */
export namespace Layout {
  /**
   * Create flex layout options
   */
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

  /**
   * Create relative layout options
   */
  export function relative(): RelativeLayoutOptions {
    return {};
  }
}
