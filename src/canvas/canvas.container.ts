import { Canvas } from './canvas';

export class CanvasContainer {
  private container: HTMLElement;
  private canvases: Map<string, Canvas> = new Map();
  private resizeObserver: ResizeObserver | null = null;
  private mutationObserver: MutationObserver | null = null;
  private dpr: number;
  private dprInterval: number | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.container.style.position = 'relative';
    this.dpr = window.devicePixelRatio;

    this.setupResizeObserver();
    this.setupDprObserver();
    this.setupMutationObserver();
  }

  private setupResizeObserver(): void {
    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        this.updateCanvasSize(Math.floor(width), Math.floor(height));
      }
    });

    this.resizeObserver.observe(this.container);
  }

  private setupDprObserver(): void {
    this.dprInterval = setInterval(() => {
      const currentDpr = window.devicePixelRatio;
      if (currentDpr !== this.dpr) {
        this.dpr = currentDpr;
        this.updateCanvasDpr(currentDpr);
      }
    }, 100);
  }

  private setupMutationObserver() {
    this.mutationObserver = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
        const parentStyle = getComputedStyle(this.container);
        this.canvases.forEach((canvas) => { 
          canvas.changeDefaultFont(parentStyle.font);
        });
      }
    });
  });
  this.mutationObserver.observe(this.container, { attributes: true });
  }

  private updateCanvasSize(width: number, height: number): void {
    for (const canvas of this.canvases.values()) {
      canvas.resize(width, height);
    }
  }

  private updateCanvasDpr(dpr: number): void {
    for (const canvas of this.canvases.values()) {
      canvas.changeDpr(dpr);
    }
  }

  createCanvas(id: string, options?: { width?: number; height?: number }): Canvas {
    if (this.canvases.has(id)) {
      console.warn(`Canvas with id "${id}" already exists. Returning existing canvas.`);
      return this.canvases.get(id)!;
    }

    const rect = this.container.getBoundingClientRect();
    const width = options?.width ?? rect.width;
    const height = options?.height ?? rect.height;

    const canvasElement = document.createElement('canvas');
    canvasElement.style.width = `${width}px`;
    canvasElement.style.height = `${height}px`;
    canvasElement.style.position = 'absolute';
    canvasElement.style.top = '0';
    canvasElement.style.left = '0';

    this.container.appendChild(canvasElement);

    const canvas = new Canvas(canvasElement, width, height);
    this.canvases.set(id, canvas);
    return canvas;
  }

  getCanvas(id: string): Canvas | undefined {
    return this.canvases.get(id);
  }

  removeCanvas(id: string): boolean {
    const canvas = this.canvases.get(id);
    if (!canvas) return false;

    canvas.destroy();
    const canvasElement = canvas.getCanvasElement();
    if (canvasElement && canvasElement.parentNode) {
      canvasElement.parentNode.removeChild(canvasElement);
    }

    return this.canvases.delete(id);
  }

  clear(): void {
    for (const id of this.canvases.keys()) {
      this.removeCanvas(id);
    }
  }

  destroy(): void {
    this.clear();

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.dprInterval) {
      clearInterval(this.dprInterval);
      this.dprInterval = null;
    }

    if (this.mutationObserver) {
      this.mutationObserver.disconnect();
      this.mutationObserver = null;
    }
  }

  get size(): number {
    return this.canvases.size;
  }

  get canvasIds(): string[] {
    return Array.from(this.canvases.keys());
  }
}
