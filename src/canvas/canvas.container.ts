import { Canvas } from './canvas';

export class CanvasContainer {
  private container: HTMLElement;
  private readonly _canvas: Canvas;
  private resizeObserver: ResizeObserver | null = null;
  private mutationObserver: MutationObserver | null = null;
  private dpr: number;
  private dprInterval: number | null = null;

  private _width: number;
  private _height: number;

  public get canvas(): Canvas {
    return this._canvas;
  }
  public get width(): number {
    return this._width;
  }
  public get height(): number {
    return this._height;
  }

  onSizeChange: (width: number, height: number) => void = () => {};

  constructor(container: HTMLElement) {
    this.container = container;
    this.container.style.contain = 'content';
    this.dpr = window.devicePixelRatio;

    this.setupResizeObserver();
    this.setupDprObserver();
    this.setupMutationObserver();
 
    const rect = this.container.getBoundingClientRect();
    this._width = rect.width;
    this._height = rect.height;

    const canvasElement = document.createElement('canvas');
    canvasElement.style.width = `${this._width}px`;
    canvasElement.style.height = `${this._height}px`;

    this.container.appendChild(canvasElement);

    this._canvas = new Canvas(canvasElement, this._width, this._height);
  }

  private setupResizeObserver(): void {
    let resizeRaf = 0
    this.resizeObserver = new ResizeObserver((entries) => {
      if (entries.length === 0) return;
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      const { width, height } = entries[0]!.contentRect;
      resizeRaf = requestAnimationFrame(() => {
        this._width = width;
        this._height = height;
        this._canvas.resize(Math.round(width), Math.round(height));
        if (this.onSizeChange) this.onSizeChange(Math.round(width), Math.round(height));
      })
    });

    this.resizeObserver.observe(this.container);
  }

  private setupDprObserver(): void {
    this.dprInterval = setInterval(() => {
      const currentDpr = window.devicePixelRatio;
      if (currentDpr !== this.dpr) {
        this.dpr = currentDpr;
        this._canvas.changeDpr(currentDpr);
      }
    }, 100);
  }

  private setupMutationObserver() {
    this.mutationObserver = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
          const parentStyle = getComputedStyle(this.container);
          this._canvas.changeDefaultFont(parentStyle.font);
        }
      });
    });
    this.mutationObserver.observe(this.container, { attributes: true });
  }

  destroy(): void {
    if (this._canvas) {
      this._canvas.destroy();
    }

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
}
