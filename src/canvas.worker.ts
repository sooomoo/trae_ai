declare const self: Worker & {
  postMessage: (message: any, transfer?: Transferable[]) => void;
};

import type {
  InitMessage,
  RenderMessage,
  ResizeMessage,
  AddElementMessage,
  RemoveElementMessage,
  UpdateElementMessage,
  AnimateMessage,
  TextMeasureMessage,
  TextMeasureResultMessage,
  AnyElement
} from './canvas.share';
import {
  MessageType,
  LayoutType
} from './canvas.share';
import { Renderer2D } from './canvas.render.2d';
import { RendererWebGPU } from './canvas.render.webgpu';
import type { Renderer } from './canvas.render';
import { getEasing, type EasingName } from './canvas.ease';
import { getTextMeasurer } from './canvas.text.measure';

// Worker state
interface WorkerState {
  renderer: Renderer | null;
  elements: Map<string, AnyElement>;
  animations: Map<string, Animation>;
  width: number;
  height: number;
  dpr: number;
  lastRenderTime: number;
  frameCount: number;
  fps: number;
  canvas: OffscreenCanvas | null;
}

// Animation interface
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

// Worker state
const state: WorkerState & { needsLayout: boolean; rootElementsCache: AnyElement[]; elementStructureChanged: boolean } = {
  renderer: null,
  elements: new Map(),
  animations: new Map(),
  width: 0,
  height: 0,
  dpr: 1,
  lastRenderTime: 0,
  frameCount: 0,
  fps: 0,
  needsLayout: true,
  canvas: null,
  rootElementsCache: [],
  elementStructureChanged: true
};

// Text measurer instance
const textMeasurer = getTextMeasurer();

// Handle messages from main thread
self.onmessage = (event: MessageEvent) => {
  const message = event.data;
  
  switch (message.type) {
    case MessageType.INIT:
      handleInit(message as InitMessage);
      break;
    case MessageType.RENDER:
      handleRender(message as RenderMessage);
      break;
    case MessageType.RESIZE:
      handleResize(message as ResizeMessage);
      break;
    case MessageType.DESTROY:
      handleDestroy();
      break;
    case MessageType.ADD_ELEMENT:
      handleAddElement(message as AddElementMessage);
      break;
    case MessageType.REMOVE_ELEMENT:
      handleRemoveElement(message as RemoveElementMessage);
      break;
    case MessageType.UPDATE_ELEMENT:
      handleUpdateElement(message as UpdateElementMessage);
      break;
    case MessageType.ANIMATE:
      handleAnimate(message as AnimateMessage);
      break;
    case MessageType.TEXT_MEASURE:
      handleTextMeasure(message as TextMeasureMessage);
      break;
    case 'SWITCH_RENDERER':
      handleSwitchRenderer(message as any);
      break;
  }
};

// Handle init message
function handleInit(message: InitMessage): void {
  const { canvas, options } = message;
  
  // Save canvas reference
  state.canvas = canvas;
  console.log('Init message received:', message);
  
  // Create renderer based on type
  const rendererType = options.rendererType || '2d';
  let renderer: Renderer;
  
  if (rendererType === 'webgpu') {
    renderer = new RendererWebGPU();
  } else {
    renderer = new Renderer2D();
  }
  
  renderer.init(canvas, {
    dpr: options.dpr,
    font: options.font,
    width: options.width,
    height: options.height
  }).then(() => {
    // Update state after successful initialization
    state.renderer = renderer;
    state.width = options.width;
    state.height = options.height;
    state.dpr = options.dpr;
    state.lastRenderTime = performance.now();
    
    // Start render loop
    requestAnimationFrame(renderLoop);
  }).catch((error) => {
    console.error('Failed to initialize renderer:', error);
    // Fallback to 2D renderer
    if (rendererType === 'webgpu') {
      console.log('Falling back to 2D renderer');
      renderer = new Renderer2D();
      renderer.init(canvas, {
        dpr: options.dpr,
        font: options.font,
        width: options.width,
        height: options.height
      }).then(() => {
        state.renderer = renderer;
        state.width = options.width;
        state.height = options.height;
        state.dpr = options.dpr;
        state.lastRenderTime = performance.now();
        requestAnimationFrame(renderLoop);
      });
    }
  });
}

// Handle render message
function handleRender(message: RenderMessage): void {
  if (!state.renderer) return;
  
  // Process elements and render
  const elements = message.elements;
  state.renderer.render(elements);
}

// Handle resize message
function handleResize(message: ResizeMessage): void {
  if (!state.renderer) return;
  
  const { width, height } = message;
  state.width = width;
  state.height = height;
  state.renderer.resize(width, height);
  
  // Re-layout and render
  render();
}

// Handle destroy message
function handleDestroy(): void {
  if (state.renderer) {
    state.renderer.destroy();
    state.renderer = null;
  }
  
  state.elements.clear();
  state.animations.clear();
}

// Handle add element message
function handleAddElement(message: AddElementMessage): void {
  const { element, parentId } = message;
  
  // Set parent ID
  if (parentId) {
    (element as any).parentId = parentId;
    
    // Add to parent's children
    const parent = state.elements.get(parentId);
    if (parent) {
      if (!parent.children) {
        parent.children = [];
      }
      parent.children.push(element.id);
    }
  }
  
  state.elements.set(element.id, element);
  state.elementStructureChanged = true;
  state.needsLayout = true;
  render();
}

// Handle remove element message
function handleRemoveElement(message: RemoveElementMessage): void {
  const { elementId } = message;
  state.elements.delete(elementId);
  // Also remove any animations for this element
  for (const [animId, anim] of state.animations) {
    if (anim.elementId === elementId) {
      state.animations.delete(animId);
    }
  }
  state.elementStructureChanged = true;
  state.needsLayout = true;
  render();
}

// Handle update element message
function handleUpdateElement(message: UpdateElementMessage): void {
  const { elementId, properties } = message;
  const element = state.elements.get(elementId);
  
  if (element) {
    const updatedElement = { ...element, ...properties } as AnyElement;
    state.elements.set(elementId, updatedElement);
    render();
  }
}

// Handle animate message
function handleAnimate(message: AnimateMessage): void {
  const animation: Animation = {
    ...message,
    startTime: performance.now(),
    id: `anim_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    ease: message.ease as EasingName
  };
  
  state.animations.set(animation.id, animation);
}

// Handle text measure message
function handleTextMeasure(message: TextMeasureMessage): void {
  const { text, font, maxWidth } = message;
  const measurement = textMeasurer.measureText(text, font, maxWidth);
  
  const response: TextMeasureResultMessage = {
    type: MessageType.TEXT_MEASURE_RESULT,
    width: measurement.width,
    height: measurement.height,
    lines: measurement.lines
  };
  
  self.postMessage(response);
}

// Render loop
function renderLoop(timestamp: number): void {
  // Calculate FPS
  state.frameCount++;
  const elapsed = timestamp - state.lastRenderTime;
  
  if (elapsed >= 1000) {
    state.fps = Math.round((state.frameCount * 1000) / elapsed);
    state.frameCount = 0;
    state.lastRenderTime = timestamp;
    
    // Send FPS update to main thread
    self.postMessage({ type: 'fps_update', fps: state.fps });
  }
  
  // Update animations
  updateAnimations(timestamp);
  
  // Always render - smoothness is more important than efficiency for 240Hz
  render();
  
  // Continue loop
  requestAnimationFrame(renderLoop);
}

// Update animations
function updateAnimations(timestamp: number): void {
  const animationsToRemove: string[] = [];
  const animations = state.animations;
  const elements = state.elements;
  const dpr = state.dpr;
  
  // Fast loop with direct property access
  for (const [animId, anim] of animations) {
    const elapsed = timestamp - anim.startTime;
    const progress = Math.min(elapsed / anim.duration, 1);
    
    // Get easing function and calculate progress
    const easedProgress = getEasing(anim.ease).getValue(progress);
    
    // Calculate current value
    const currentValue = anim.from + (anim.to - anim.from) * easedProgress;
    
    // Update element property
    const element = elements.get(anim.elementId);
    if (element) {
      // Directly update the element
      (element as any)[anim.property] = currentValue;
      element.isAnimating = true;
    }
    
    // Check if animation is complete
    if (progress >= 1) {
      animationsToRemove.push(animId);
      
      // Animation complete, perform final pixel snap
      const element = elements.get(anim.elementId);
      if (element) {
        const props = element as any;
        if (anim.property === 'left' || anim.property === 'top') {
          props[anim.property] = Math.round(props[anim.property] * dpr) / dpr;
        }
        props.isAnimating = false;
      }
    }
  }
  
  // Remove completed animations
  for (let i = 0; i < animationsToRemove.length; i++) {
    animations.delete(animationsToRemove[i]);
  }
}

// Render function
function render(): void {
  if (!state.renderer) return;
  
  // Build UI tree - all elements that are not children of any other are root elements
  let rootElements: AnyElement[];
  
  if (state.elementStructureChanged) {
    const childIds = new Set<string>();
    
    // Collect all child IDs
    for (const element of state.elements.values()) {
      if (element.children) {
        for (const childId of element.children) {
          childIds.add(childId);
        }
      }
    }
    
    // Root elements are elements not in childIds
    rootElements = Array.from(state.elements.values()).filter(el => !childIds.has(el.id));
    state.rootElementsCache = rootElements;
    state.elementStructureChanged = false;
  } else {
    rootElements = state.rootElementsCache;
  }
  
  // Perform layout calculations only if needed
  if (state.needsLayout) {
    performLayouts(rootElements);
    state.needsLayout = false;
  }
  
  // We need to create a copy of elements with absolute coordinates for rendering
  const renderableElements = prepareRenderableElements(rootElements);
  
  // Render elements
  state.renderer.render(renderableElements);
}

// Prepare elements with absolute coordinates for rendering
function prepareRenderableElements(elements: AnyElement[]): AnyElement[] {
  const renderable: AnyElement[] = [];
  const dpr = state.dpr;
  
  // Fast path for flat hierarchy (most common case - 2000 rectangles)
  if (elements.length > 0 && elements.every(el => !el.children || el.children.length === 0)) {
    for (let i = 0; i < elements.length; i++) {
      const element = elements[i];
      // Create shallow copy
      const renderElement = { ...element };
      
      // Calculate absolute coordinates (already absolute for root elements)
      if (!element.isAnimating) {
        renderElement.left = Math.round(element.left * dpr) / dpr;
        renderElement.top = Math.round(element.top * dpr) / dpr;
      }
      
      renderable.push(renderElement);
    }
    return renderable;
  }
  
  // General case with hierarchy
  function dfs(element: AnyElement, parentLeft: number, parentTop: number): void {
    // Calculate absolute coordinates
    let absoluteLeft = parentLeft + element.left;
    let absoluteTop = parentTop + element.top;
    
    // Only perform pixel snap if not animating
    if (!element.isAnimating) {
      absoluteLeft = Math.round(absoluteLeft * dpr) / dpr;
      absoluteTop = Math.round(absoluteTop * dpr) / dpr;
    }
    
    // Create shallow copy
    const renderElement = { ...element };
    renderElement.left = absoluteLeft;
    renderElement.top = absoluteTop;
    
    renderable.push(renderElement);
    
    // Process children
    if (element.children) {
      for (let i = 0; i < element.children.length; i++) {
        const childId = element.children[i];
        const child = state.elements.get(childId);
        if (child) {
          dfs(child, absoluteLeft, absoluteTop);
        }
      }
    }
  }
  
  // Process root elements
  for (let i = 0; i < elements.length; i++) {
    dfs(elements[i], 0, 0);
  }
  
  return renderable;
}

// Perform layouts for all elements recursively
function performLayouts(elements: AnyElement[]): void {
  for (const element of elements) {
    // Perform layout for this element if applicable
    performLayout(element);
    
    // Recursively perform layout for children
    if (element.children) {
      const children = element.children
        .map(id => state.elements.get(id))
        .filter((el): el is AnyElement => el !== undefined);
      performLayouts(children);
    }
  }
}

// Perform layout calculations
function performLayout(element: AnyElement): void {
  if (!element.layout) return;
  
  switch (element.layout) {
    case LayoutType.FLEX:
      performFlexLayout(element);
      break;
    case LayoutType.RELATIVE:
      performRelativeLayout(element);
      break;
  }
}

// Perform flex layout
function performFlexLayout(element: AnyElement): void {
  if (!element.children || element.children.length === 0) return;
  
  const children = element.children.map(id => state.elements.get(id)).filter((el): el is AnyElement => el !== undefined);
  if (children.length === 0) return;
  
  const layoutOptions = element.layoutOptions || {};
  const flexDirection = (layoutOptions as any).flexDirection || 'row';
  const justifyContent = (layoutOptions as any).justifyContent || 'flex-start';
  const alignItems = (layoutOptions as any).alignItems || 'stretch';
  
  // Calculate available space
  const availableWidth = element.width || state.width;
  const availableHeight = element.height || state.height;
  
  // Simple flex layout implementation
  if (flexDirection === 'row') {
    // Calculate total width of children
    let totalChildWidth = 0;
    for (const child of children) {
      if (child.width) {
        totalChildWidth += child.width;
      }
    }
    
    // Calculate spacing
    let spacing = 0;
    if (justifyContent === 'space-between' && children.length > 1) {
      spacing = (availableWidth - totalChildWidth) / (children.length - 1);
    } else if (justifyContent === 'space-around' && children.length > 0) {
      spacing = (availableWidth - totalChildWidth) / (children.length * 2);
    }
    
    // Position children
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
      
      // Handle alignItems
      if (alignItems === 'center') {
        child.top = (availableHeight - (child.height || 0)) / 2;
      } else if (alignItems === 'flex-end') {
        child.top = availableHeight - (child.height || 0);
      }
      
      // Update element in map
      state.elements.set(child.id, child);
      
      // Move to next position
      if (justifyContent === 'space-around') {
        x += (child.width || 0) + spacing * 2;
      } else {
        x += (child.width || 0) + spacing;
      }
    }
  } else {
    // Column direction
    // Calculate total height of children
    let totalChildHeight = 0;
    for (const child of children) {
      if (child.height) {
        totalChildHeight += child.height;
      }
    }
    
    // Calculate spacing
    let spacing = 0;
    if (justifyContent === 'space-between' && children.length > 1) {
      spacing = (availableHeight - totalChildHeight) / (children.length - 1);
    } else if (justifyContent === 'space-around' && children.length > 0) {
      spacing = (availableHeight - totalChildHeight) / (children.length * 2);
    }
    
    // Position children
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
      
      // Handle alignItems
      if (alignItems === 'center') {
        child.left = (availableWidth - (child.width || 0)) / 2;
      } else if (alignItems === 'flex-end') {
        child.left = availableWidth - (child.width || 0);
      }
      
      // Update element in map
      state.elements.set(child.id, child);
      
      // Move to next position
      if (justifyContent === 'space-around') {
        y += (child.height || 0) + spacing * 2;
      } else {
        y += (child.height || 0) + spacing;
      }
    }
  }
}

// Perform relative layout
function performRelativeLayout(element: AnyElement): void {
  if (!element.children || element.children.length === 0) return;
  
  const children = element.children.map(id => state.elements.get(id)).filter((el): el is AnyElement => el !== undefined);
  
  for (const child of children) {
    // Child positions are already relative to parent, just ensure they're properly set
    state.elements.set(child.id, child);
  }
}

// Handle switch renderer message (simple fallback - not fully functional)
function handleSwitchRenderer(message: { rendererType: '2d' | 'webgpu' }): void {
  console.log('Switch renderer request received - full switch requires reinitialization in main thread');
  // Just ignore this message for now - full switch is handled in canvas.ts
}
