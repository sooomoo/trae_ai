import { Canvas } from './canvas';

export class CanvasContainer {
  private container: HTMLElement;
  private readonly _canvas: Canvas;
  private resizeObserver: ResizeObserver | null = null;

  public get canvas(): Canvas {
    return this._canvas;
  }

  onSizeChange: (width: number, height: number) => void = () => { };

  constructor(container: HTMLElement) {
    this.container = container;
    this.container.style.contain = 'content';

    this.setupResizeObserver();

    const rect = this.container.getBoundingClientRect();
    const canvasElement = document.createElement('canvas');
    this.container.appendChild(canvasElement);

    this._canvas = new Canvas(canvasElement, rect.width, rect.height);
  }


  private setupResizeObserver(): void {
    let resizeRaf = 0
    this.resizeObserver = new ResizeObserver((entries) => {
      if (entries.length === 0) return;
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      const { width, height } = entries[0]!.contentRect;
      resizeRaf = requestAnimationFrame(() => {
        this._canvas.resize(width, height);
        if (this.onSizeChange) this.onSizeChange(width, height);
      })
    });

    this.resizeObserver.observe(this.container);
  }

  destroy(): void {
    if (this._canvas) {
      this._canvas.destroy();
    }

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }
}
