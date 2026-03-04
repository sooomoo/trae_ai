import type { Renderer, RendererInitOptions } from './canvas.render';
import type { Element, RectElement, TextElement, LineElement, PathElement } from './canvas.share';
import { ElementType } from './canvas.share';

// Custom TinySDF wrapper that works in both main thread and Web Worker
class TinySDF {
  private fontSize: number;
  private buffer: number;
  private radius: number;
  private cutoff: number;
  private fontFamily: string;
  private size: number;
  private canvas: OffscreenCanvas;
  private ctx: OffscreenCanvasRenderingContext2D;
  private middle: number;
  private gridOuter: Float64Array;
  private gridInner: Float64Array;
  private f: Float64Array;
  private d: Float64Array;
  private z: Float64Array;
  private v: Int16Array;

  constructor(fontSize: number, buffer: number, radius: number, cutoff: number, fontFamily: string) {
    this.fontSize = fontSize || 24;
    this.buffer = buffer === undefined ? 3 : buffer;
    this.cutoff = cutoff || 0.25;
    this.fontFamily = fontFamily || 'sans-serif';
    this.radius = radius || 8;
    this.size = this.fontSize + this.buffer * 2;

    this.canvas = new OffscreenCanvas(this.size, this.size);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create OffscreenCanvas context');
    }
    this.ctx = ctx;
    this.ctx.font = fontSize + 'px ' + this.fontFamily;
    this.ctx.textBaseline = 'middle';
    this.ctx.fillStyle = 'black';

    // temporary arrays for the distance transform
    this.gridOuter = new Float64Array(this.size * this.size);
    this.gridInner = new Float64Array(this.size * this.size);
    this.f = new Float64Array(this.size);
    this.d = new Float64Array(this.size);
    this.z = new Float64Array(this.size + 1);
    this.v = new Int16Array(this.size);

    // Set middle to center of canvas
    this.middle = Math.round(this.size / 2);
  }

  draw(char: string): ImageData {
    this.ctx.clearRect(0, 0, this.size, this.size);
    this.ctx.fillText(char, this.buffer, this.middle);

    const imgData = this.ctx.getImageData(0, 0, this.size, this.size);
    const data = imgData.data;

    for (let i = 0; i < this.size * this.size; i++) {
      const a = data[i * 4 + 3] / 255; // alpha value
      this.gridOuter[i] = a === 1 ? 0 : a === 0 ? 1e20 : Math.pow(Math.max(0, 0.5 - a), 2);
      this.gridInner[i] = a === 1 ? 1e20 : a === 0 ? 0 : Math.pow(Math.max(0, a - 0.5), 2);
    }

    this.edt(this.gridOuter, this.size, this.size);
    this.edt(this.gridInner, this.size, this.size);

    for (let i = 0; i < this.size * this.size; i++) {
      const d = this.gridOuter[i] - this.gridInner[i];
      const c = Math.max(0, Math.min(255, Math.round(255 - 255 * (d / this.radius + this.cutoff))));
      data[4 * i + 0] = c;
      data[4 * i + 1] = c;
      data[4 * i + 2] = c;
      data[4 * i + 3] = 255;
    }

    return imgData;
  }

  // 2D Euclidean distance transform by Felzenszwalb & Huttenlocher https://cs.brown.edu/~pff/dt/
  private edt(data: Float64Array, width: number, height: number): void {
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        this.f[y] = data[y * width + x];
      }
      this.edt1d(this.f, this.d, this.v, this.z, height);
      for (let y = 0; y < height; y++) {
        data[y * width + x] = this.d[y];
      }
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        this.f[x] = data[y * width + x];
      }
      this.edt1d(this.f, this.d, this.v, this.z, width);
      for (let x = 0; x < width; x++) {
        data[y * width + x] = Math.sqrt(this.d[x]);
      }
    }
  }

  // 1D squared distance transform
  private edt1d(f: Float64Array, d: Float64Array, v: Int16Array, z: Float64Array, n: number): void {
    v[0] = 0;
    z[0] = -1e20;
    z[1] = 1e20;

    for (let q = 1, k = 0; q < n; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = 1e20;
    }

    for (let q = 0, k = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  }
}

/**
 * WebGPU Renderer implementation
 */
export class RendererWebGPU implements Renderer {
  private canvas: OffscreenCanvas | null = null;
  private device: GPUDevice | null = null;
  private context: GPUCanvasContext | null = null;
  private dpr: number = 1;
  private width: number = 0;
  private height: number = 0;
  private defaultFont: string = '16px "Ubuntu Sans Mono", "阿里巴巴普惠体 3.0", "Courier New", monospace';
  private sampleCount: number = 4;
  
  private pipeline: GPURenderPipeline | null = null;
  private vertexBuffer: GPUBuffer | null = null;
  private uniformBuffer: GPUBuffer | null = null;
  private bindGroup: GPUBindGroup | null = null;
  
  private msaaTexture: GPUTexture | null = null;
  private msaaTextureView: GPUTextureView | null = null;
  
  private rectVertices: Float32Array | null = null;
  private vertexCount: number = 0;
  
  private textPipeline: GPURenderPipeline | null = null;
  private textVertexBuffer: GPUBuffer | null = null;
  private textVertices: Float32Array | null = null;
  private textVertexCount: number = 0;
  private textTextures: Map<string, { texture: GPUTexture, width: number, height: number, lastUsed: number }> = new Map();
  private textBindGroups: Map<string, GPUBindGroup> = new Map();
  private textSampler: GPUSampler | null = null;
  private currentTextBindGroups: { key: string, width: number, height: number }[] = [];
  private textUniformBindGroup: GPUBindGroup | null = null;
  private maxCacheSize = 100;
  private sdfGenerators: Map<string, TinySDF> = new Map();

  async init(canvas: OffscreenCanvas, options: RendererInitOptions): Promise<void> {
    this.canvas = canvas;
    this.dpr = options.dpr;
    this.defaultFont = options.font || this.defaultFont;
    this.width = options.width;
    this.height = options.height;

    if (!navigator.gpu) {
      throw new Error('WebGPU not supported');
    }

    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) {
      throw new Error('Failed to get GPU adapter');
    }

    this.device = await adapter.requestDevice();
    this.context = canvas.getContext('webgpu') as GPUCanvasContext;

    if (!this.context) {
      throw new Error('Failed to get WebGPU context');
    }

    await this.initPipeline();
    await this.initTextPipeline();
    await this.initBuffers();
    await this.createBindGroup();
    this.resize(options.width, options.height);
  }

  clear(): void {
    if (!this.device || !this.context || !this.msaaTextureView) return;
    
    const commandEncoder = this.device.createCommandEncoder();
    const textureView = this.context.getCurrentTexture().createView();
    
    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: this.msaaTextureView,
        resolveTarget: textureView,
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: 'clear',
        storeOp: 'store',
      }],
    });
    
    renderPass.end();
    this.device.queue.submit([commandEncoder.finish()]);
  }

  render(elements: Element[]): void {
    if (!this.device || !this.context) return;

    this.vertexCount = 0;
    this.textVertexCount = 0;
    this.currentTextBindGroups = [];

    for (const element of elements) {
      this.renderElement(element);
    }

    if (this.pipeline && this.vertexBuffer && this.uniformBuffer && this.bindGroup && this.rectVertices) {
      this.drawRects();
      if (this.textPipeline && this.textVertexBuffer && this.textVertices && this.textVertexCount > 0) {
        this.drawTexts();
      }
    } else {
      this.clear();
    }
  }

  getDebugInfo(): { vertexCount: number; hasDevice: boolean; hasContext: boolean; hasPipeline: boolean; hasVertexBuffer: boolean; hasUniformBuffer: boolean; hasBindGroup: boolean } {
    return {
      vertexCount: this.vertexCount,
      hasDevice: !!this.device,
      hasContext: !!this.context,
      hasPipeline: !!this.pipeline,
      hasVertexBuffer: !!this.vertexBuffer,
      hasUniformBuffer: !!this.uniformBuffer,
      hasBindGroup: !!this.bindGroup
    };
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;

    if (this.canvas) {
      this.canvas.width = width * this.dpr;
      this.canvas.height = height * this.dpr;
    }

    if (this.context && this.device) {
      this.context.configure({
        device: this.device,
        format: navigator.gpu.getPreferredCanvasFormat(),
        alphaMode: 'premultiplied',
      });
      
      if (this.msaaTexture) {
        this.msaaTexture.destroy();
      }
      
      this.msaaTexture = this.device.createTexture({
        size: [width * this.dpr, height * this.dpr],
        sampleCount: this.sampleCount,
        format: navigator.gpu.getPreferredCanvasFormat(),
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
      this.msaaTextureView = this.msaaTexture.createView();
      
      if (this.uniformBuffer) {
        this.device.queue.writeBuffer(this.uniformBuffer, 0, new Float32Array([width * this.dpr, height * this.dpr]));
      }
    }
  }

  destroy(): void {
    if (this.vertexBuffer) {
      this.vertexBuffer.destroy();
      this.vertexBuffer = null;
    }
    if (this.uniformBuffer) {
      this.uniformBuffer.destroy();
      this.uniformBuffer = null;
    }
    if (this.textVertexBuffer) {
      this.textVertexBuffer.destroy();
      this.textVertexBuffer = null;
    }
    for (const { texture } of this.textTextures.values()) {
      texture.destroy();
    }
    this.textTextures.clear();
    this.textBindGroups.clear();
    this.textUniformBindGroup = null;
    if (this.msaaTexture) {
      this.msaaTexture.destroy();
      this.msaaTexture = null;
      this.msaaTextureView = null;
    }
    this.device = null;
    this.context = null;
    this.canvas = null;
  }

  private renderElement(element: Element): void {
    if (!this.device) return;

    switch (element.type) {
      case ElementType.RECT:
        this.renderRect(element as RectElement, element.left, element.top);
        break;
      case ElementType.TEXT:
        this.renderText(element as TextElement, element.left, element.top);
        break;
      case ElementType.LINE:
        this.renderLine(element as LineElement, element.left, element.top);
        break;
      case ElementType.PATH:
        this.renderPath(element as PathElement, element.left, element.top);
        break;
    }
  }

  private renderRect(element: RectElement, left: number, top: number): void {
    if (!element.width || !element.height) return;

    const borderRadius = element.borderRadius || 0;
    const color = this.parseColor(element.fill || 'transparent');
    const strokeColor = this.parseColor(element.stroke || 'transparent');
    const strokeWidth = element.strokeWidth || 0;
    const opacity = element.opacity !== undefined ? element.opacity : 1;

    if (color.a > 0) {
      if (borderRadius > 0) {
        this.renderRoundedRect(left, top, element.width, element.height, borderRadius, color, opacity);
      } else {
        this.renderSimpleRect(left, top, element.width, element.height, color, opacity);
      }
    }

    if (strokeWidth > 0 && strokeColor.a > 0) {
      if (borderRadius > 0) {
        this.renderRoundedRectStroke(left, top, element.width, element.height, borderRadius, strokeWidth, strokeColor, opacity);
      } else {
        this.renderSimpleRectStroke(left, top, element.width, element.height, strokeWidth, strokeColor, opacity);
      }
    }
  }

  private renderSimpleRect(left: number, top: number, width: number, height: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const x1 = left;
    const y1 = top;
    const x2 = left + width;
    const y2 = top + height;

    this.addRectVertex(x1, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y2, color.r, color.g, color.b, color.a * opacity);
  }

  private renderRoundedRect(left: number, top: number, width: number, height: number, radius: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const segments = 16;
    const r = Math.min(radius, width / 2, height / 2);
    const x1 = left;
    const y1 = top;
    const x2 = left + width;
    const y2 = top + height;

    this.renderSimpleRect(x1 + r, y1, width - r * 2, height, color, opacity);
    this.renderSimpleRect(x1, y1 + r, width, height - r * 2, color, opacity);

    const cx1 = x1 + r;
    const cy1 = y1 + r;
    const cx2 = x2 - r;
    const cy2 = y2 - r;

    this.renderFan(cx1, cy1, r, Math.PI, Math.PI * 1.5, segments, color, opacity);
    this.renderFan(cx2, cy1, r, Math.PI * 1.5, Math.PI * 2, segments, color, opacity);
    this.renderFan(cx2, cy2, r, 0, Math.PI * 0.5, segments, color, opacity);
    this.renderFan(cx1, cy2, r, Math.PI * 0.5, Math.PI, segments, color, opacity);
  }

  private renderFan(cx: number, cy: number, r: number, startAngle: number, endAngle: number, segments: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    for (let i = 0; i < segments; i++) {
      const t1 = i / segments;
      const t2 = (i + 1) / segments;
      const angle1 = startAngle + (endAngle - startAngle) * t1;
      const angle2 = startAngle + (endAngle - startAngle) * t2;

      const x1 = cx + r * Math.cos(angle1);
      const y1 = cy + r * Math.sin(angle1);
      const x2 = cx + r * Math.cos(angle2);
      const y2 = cy + r * Math.sin(angle2);

      this.addRectVertex(cx, cy, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x1, y1, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2, y2, color.r, color.g, color.b, color.a * opacity);
    }
  }

  private renderSimpleRectStroke(left: number, top: number, width: number, height: number, strokeWidth: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const halfStroke = strokeWidth / 2;
    const x1 = left - halfStroke;
    const y1 = top - halfStroke;
    const x2 = left + width + halfStroke;
    const y2 = top + height + halfStroke;

    this.addRectVertex(x1, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y1 + strokeWidth, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y1 + strokeWidth, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y1 + strokeWidth, color.r, color.g, color.b, color.a * opacity);

    this.addRectVertex(x2 - strokeWidth, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - strokeWidth, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - strokeWidth, y2, color.r, color.g, color.b, color.a * opacity);

    this.addRectVertex(x1, y2 - strokeWidth, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y2 - strokeWidth, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y2 - strokeWidth, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y2, color.r, color.g, color.b, color.a * opacity);

    this.addRectVertex(x1, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + strokeWidth, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + strokeWidth, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + strokeWidth, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y2, color.r, color.g, color.b, color.a * opacity);
  }

  private renderRoundedRectStroke(left: number, top: number, width: number, height: number, radius: number, strokeWidth: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const segments = 16;
    const halfStroke = strokeWidth / 2;
    const r = Math.min(radius, width / 2, height / 2);
    
    const outerPoints: {x: number, y: number}[] = [];
    const innerPoints: {x: number, y: number}[] = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = Math.PI + (Math.PI / 2) * t;
      outerPoints.push({
        x: (left + r) + (r + halfStroke) * Math.cos(angle),
        y: (top + r) + (r + halfStroke) * Math.sin(angle)
      });
      innerPoints.push({
        x: (left + r) + (r - halfStroke) * Math.cos(angle),
        y: (top + r) + (r - halfStroke) * Math.sin(angle)
      });
    }

    outerPoints.push({ x: left + width - r - halfStroke, y: top - halfStroke });
    innerPoints.push({ x: left + width - r + halfStroke, y: top + halfStroke });

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = Math.PI * 1.5 + (Math.PI / 2) * t;
      outerPoints.push({
        x: (left + width - r) + (r + halfStroke) * Math.cos(angle),
        y: (top + r) + (r + halfStroke) * Math.sin(angle)
      });
      innerPoints.push({
        x: (left + width - r) + (r - halfStroke) * Math.cos(angle),
        y: (top + r) + (r - halfStroke) * Math.sin(angle)
      });
    }

    outerPoints.push({ x: left + width + halfStroke, y: top + height - r - halfStroke });
    innerPoints.push({ x: left + width - halfStroke, y: top + height - r + halfStroke });

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = Math.PI * 2 + (Math.PI / 2) * t;
      outerPoints.push({
        x: (left + width - r) + (r + halfStroke) * Math.cos(angle),
        y: (top + height - r) + (r + halfStroke) * Math.sin(angle)
      });
      innerPoints.push({
        x: (left + width - r) + (r - halfStroke) * Math.cos(angle),
        y: (top + height - r) + (r - halfStroke) * Math.sin(angle)
      });
    }

    outerPoints.push({ x: left + r + halfStroke, y: top + height + halfStroke });
    innerPoints.push({ x: left + r - halfStroke, y: top + height - halfStroke });

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = Math.PI * 0.5 + (Math.PI / 2) * t;
      outerPoints.push({
        x: (left + r) + (r + halfStroke) * Math.cos(angle),
        y: (top + height - r) + (r + halfStroke) * Math.sin(angle)
      });
      innerPoints.push({
        x: (left + r) + (r - halfStroke) * Math.cos(angle),
        y: (top + height - r) + (r - halfStroke) * Math.sin(angle)
      });
    }

    outerPoints.push({ x: left - halfStroke, y: top + r + halfStroke });
    innerPoints.push({ x: left + halfStroke, y: top + r - halfStroke });

    for (let i = 0; i < outerPoints.length - 1; i++) {
      const p1o = outerPoints[i];
      const p2o = outerPoints[i + 1];
      const p1i = innerPoints[i];
      const p2i = innerPoints[i + 1];

      this.addRectVertex(p1o.x, p1o.y, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(p2o.x, p2o.y, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(p1i.x, p1i.y, color.r, color.g, color.b, color.a * opacity);

      this.addRectVertex(p2o.x, p2o.y, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(p2i.x, p2i.y, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(p1i.x, p1i.y, color.r, color.g, color.b, color.a * opacity);
    }

    const firstO = outerPoints[0];
    const lastO = outerPoints[outerPoints.length - 1];
    const firstI = innerPoints[0];
    const lastI = innerPoints[innerPoints.length - 1];

    this.addRectVertex(lastO.x, lastO.y, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(firstO.x, firstO.y, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(lastI.x, lastI.y, color.r, color.g, color.b, color.a * opacity);

    this.addRectVertex(firstO.x, firstO.y, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(firstI.x, firstI.y, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(lastI.x, lastI.y, color.r, color.g, color.b, color.a * opacity);
  }

  private renderAnnularWedge(cx: number, cy: number, rInner: number, rOuter: number, startAngle: number, endAngle: number, segments: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    for (let i = 0; i < segments; i++) {
      const t1 = i / segments;
      const t2 = (i + 1) / segments;
      const angle1 = startAngle + (endAngle - startAngle) * t1;
      const angle2 = startAngle + (endAngle - startAngle) * t2;

      const x1o = cx + rOuter * Math.cos(angle1);
      const y1o = cy + rOuter * Math.sin(angle1);
      const x2o = cx + rOuter * Math.cos(angle2);
      const y2o = cy + rOuter * Math.sin(angle2);
      const x1i = cx + rInner * Math.cos(angle1);
      const y1i = cy + rInner * Math.sin(angle1);
      const x2i = cx + rInner * Math.cos(angle2);
      const y2i = cy + rInner * Math.sin(angle2);

      this.addRectVertex(x1o, y1o, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2o, y2o, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x1i, y1i, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2o, y2o, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2i, y2i, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x1i, y1i, color.r, color.g, color.b, color.a * opacity);
    }
  }

  private renderText(element: TextElement, left: number, top: number): void {
    if (!element.text || !this.device) return;

    const text = element.text;
    const font = element.font || this.defaultFont;
    const fill = element.fill || 'black';
    const stroke = element.stroke || 'transparent';
    const strokeWidth = element.strokeWidth || 0;
    const textAlign = element.textAlign || 'left';
    const textBaseline = element.textBaseline || 'top';
    const maxWidth = element.maxWidth;
    const lineHeight = element.lineHeight || 1.2;
    const opacity = element.opacity !== undefined ? element.opacity : 1;

    let lines: string[] = [text];
    if (maxWidth) {
      lines = this.wrapText(text, font, maxWidth);
    }

    let y = top;
    for (const line of lines) {
      const { texture, width, height, key } = this.createTextTexture(line, font, fill, stroke, strokeWidth);
      this.createTextBindGroup(key, texture);
      this.currentTextBindGroups.push({ key, width, height });

      let xOffset = 0;
      if (textAlign === 'center') {
        xOffset = -width / 2;
      } else if (textAlign === 'right') {
        xOffset = -width;
      }

      const x1 = left + xOffset;
      const y1 = y;
      const x2 = x1 + width;
      const y2 = y1 + height;

      const color = this.parseColor(fill);
      this.addTextVertex(x1, y1, 0, 0, color.r, color.g, color.b, color.a * opacity);
      this.addTextVertex(x2, y1, 1, 0, color.r, color.g, color.b, color.a * opacity);
      this.addTextVertex(x1, y2, 0, 1, color.r, color.g, color.b, color.a * opacity);
      this.addTextVertex(x2, y1, 1, 0, color.r, color.g, color.b, color.a * opacity);
      this.addTextVertex(x2, y2, 1, 1, color.r, color.g, color.b, color.a * opacity);
      this.addTextVertex(x1, y2, 0, 1, color.r, color.g, color.b, color.a * opacity);

      y += parseInt(font) * lineHeight;
    }
  }

  private drawTexts(): void {
    if (!this.device || !this.textPipeline || !this.textVertexBuffer || !this.uniformBuffer || !this.textVertices || !this.msaaTextureView) return;

    const vertexData = this.textVertices.slice(0, this.textVertexCount * 8);
    this.device.queue.writeBuffer(this.textVertexBuffer, 0, vertexData);

    const commandEncoder = this.device.createCommandEncoder();
    const textureView = this.context!.getCurrentTexture().createView();

    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: this.msaaTextureView,
        resolveTarget: textureView,
        loadOp: 'load',
        storeOp: 'store',
      }],
    });

    renderPass.setPipeline(this.textPipeline);
    
    if (!this.textUniformBindGroup) {
      this.textUniformBindGroup = this.device.createBindGroup({
        layout: this.textPipeline.getBindGroupLayout(0),
        entries: [{
          binding: 0,
          resource: { buffer: this.uniformBuffer },
        }],
      });
    }
    
    renderPass.setBindGroup(0, this.textUniformBindGroup);
    renderPass.setVertexBuffer(0, this.textVertexBuffer);

    let vertexOffset = 0;
    const linesPerText = 6;
    
    for (const { key } of this.currentTextBindGroups) {
      const bindGroup = this.textBindGroups.get(key);
      if (bindGroup) {
        renderPass.setBindGroup(1, bindGroup);
        renderPass.draw(linesPerText, 1, vertexOffset, 0);
        vertexOffset += linesPerText;
      }
    }
    
    renderPass.end();
    this.device.queue.submit([commandEncoder.finish()]);
  }

  private wrapText(text: string, font: string, maxWidth: number): string[] {
    const fontSize = parseInt(font);
    const charWidth = fontSize * 0.6;
    
    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = words[0] || '';

    for (let i = 1; i < words.length; i++) {
      const testLine = `${currentLine} ${words[i]}`;
      const testWidth = testLine.length * charWidth;

      if (testWidth <= maxWidth) {
        currentLine = testLine;
      } else {
        lines.push(currentLine);
        currentLine = words[i] || '';
      }
    }

    lines.push(currentLine);
    return lines;
  }

  private renderLine(element: LineElement, left: number, top: number): void {
    if (!element.points || element.points.length < 2) return;

    const strokeColor = this.parseColor(element.stroke || 'transparent');
    const strokeWidth = element.strokeWidth || 1;
    const opacity = element.opacity !== undefined ? element.opacity : 1;

    for (let i = 0; i < element.points.length - 1; i++) {
      const p1 = element.points[i];
      const p2 = element.points[i + 1];
      
      this.renderThickLine(
        left + p1[0], top + p1[1],
        left + p2[0], top + p2[1],
        strokeWidth,
        strokeColor,
        opacity
      );
    }
  }

  private renderThickLine(x1: number, y1: number, x2: number, y2: number, strokeWidth: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.sqrt(dx * dx + dy * dy);
    
    if (length === 0) return;

    const nx = -dy / length * strokeWidth / 2;
    const ny = dx / length * strokeWidth / 2;

    this.addRectVertex(x1 + nx, y1 + ny, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 + nx, y2 + ny, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 - nx, y1 - ny, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 + nx, y2 + ny, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - nx, y2 - ny, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 - nx, y1 - ny, color.r, color.g, color.b, color.a * opacity);
  }

  private renderPath(element: PathElement, left: number, top: number): void {
    if (!element.commands || element.commands.length === 0) return;

    const strokeColor = this.parseColor(element.stroke || 'transparent');
    const fillColor = this.parseColor(element.fill || 'transparent');
    const strokeWidth = element.strokeWidth || 1;
    const opacity = element.opacity !== undefined ? element.opacity : 1;

    let currentX = left;
    let currentY = top;

    for (const command of element.commands) {
      switch (command.type) {
        case 'moveTo':
          if (command.params.length >= 2) {
            currentX = left + command.params[0];
            currentY = top + command.params[1];
          }
          break;
        case 'lineTo':
          if (command.params.length >= 2) {
            const nextX = left + command.params[0];
            const nextY = top + command.params[1];
            this.renderThickLine(currentX, currentY, nextX, nextY, strokeWidth, strokeColor, opacity);
            currentX = nextX;
            currentY = nextY;
          }
          break;
        case 'quadraticCurveTo':
          if (command.params.length >= 4) {
            const cpX = left + command.params[0];
            const cpY = top + command.params[1];
            const endX = left + command.params[2];
            const endY = top + command.params[3];
            this.renderQuadraticCurve(currentX, currentY, cpX, cpY, endX, endY, strokeWidth, strokeColor, opacity);
            currentX = endX;
            currentY = endY;
          }
          break;
        case 'bezierCurveTo':
          if (command.params.length >= 6) {
            const cp1X = left + command.params[0];
            const cp1Y = top + command.params[1];
            const cp2X = left + command.params[2];
            const cp2Y = top + command.params[3];
            const endX = left + command.params[4];
            const endY = top + command.params[5];
            this.renderBezierCurve(currentX, currentY, cp1X, cp1Y, cp2X, cp2Y, endX, endY, strokeWidth, strokeColor, opacity);
            currentX = endX;
            currentY = endY;
          }
          break;
        case 'arc':
          if (command.params.length >= 5) {
            const centerX = left + command.params[0];
            const centerY = top + command.params[1];
            const radius = command.params[2];
            const startAngle = command.params[3];
            const endAngle = command.params[4];
            const counterClockwise = command.params[5] || false;
            this.renderArc(centerX, centerY, radius, startAngle, endAngle, counterClockwise, strokeWidth, strokeColor, opacity);
            currentX = centerX + radius * Math.cos(endAngle);
            currentY = centerY + radius * Math.sin(endAngle);
          }
          break;
      }
    }
  }

  private renderQuadraticCurve(x1: number, y1: number, cpX: number, cpY: number, x2: number, y2: number, strokeWidth: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const segments = 20;
    for (let i = 0; i < segments; i++) {
      const t1 = i / segments;
      const t2 = (i + 1) / segments;
      const px1 = (1 - t1) * (1 - t1) * x1 + 2 * (1 - t1) * t1 * cpX + t1 * t1 * x2;
      const py1 = (1 - t1) * (1 - t1) * y1 + 2 * (1 - t1) * t1 * cpY + t1 * t1 * y2;
      const px2 = (1 - t2) * (1 - t2) * x1 + 2 * (1 - t2) * t2 * cpX + t2 * t2 * x2;
      const py2 = (1 - t2) * (1 - t2) * y1 + 2 * (1 - t2) * t2 * cpY + t2 * t2 * y2;
      this.renderThickLine(px1, py1, px2, py2, strokeWidth, color, opacity);
    }
  }

  private renderBezierCurve(x1: number, y1: number, cp1X: number, cp1Y: number, cp2X: number, cp2Y: number, x2: number, y2: number, strokeWidth: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const segments = 30;
    for (let i = 0; i < segments; i++) {
      const t1 = i / segments;
      const t2 = (i + 1) / segments;
      const px1 = Math.pow(1 - t1, 3) * x1 + 3 * Math.pow(1 - t1, 2) * t1 * cp1X + 3 * (1 - t1) * t1 * t1 * cp2X + Math.pow(t1, 3) * x2;
      const py1 = Math.pow(1 - t1, 3) * y1 + 3 * Math.pow(1 - t1, 2) * t1 * cp1Y + 3 * (1 - t1) * t1 * t1 * cp2Y + Math.pow(t1, 3) * y2;
      const px2 = Math.pow(1 - t2, 3) * x1 + 3 * Math.pow(1 - t2, 2) * t2 * cp1X + 3 * (1 - t2) * t2 * t2 * cp2X + Math.pow(t2, 3) * x2;
      const py2 = Math.pow(1 - t2, 3) * y1 + 3 * Math.pow(1 - t2, 2) * t2 * cp1Y + 3 * (1 - t2) * t2 * t2 * cp2Y + Math.pow(t2, 3) * y2;
      this.renderThickLine(px1, py1, px2, py2, strokeWidth, color, opacity);
    }
  }

  private renderArc(centerX: number, centerY: number, radius: number, startAngle: number, endAngle: number, counterClockwise: boolean, strokeWidth: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const segments = 30;
    const direction = counterClockwise ? -1 : 1;
    const totalAngle = counterClockwise ? startAngle - endAngle : endAngle - startAngle;
    const step = totalAngle / segments;

    for (let i = 0; i < segments; i++) {
      const angle1 = startAngle + i * step * direction;
      const angle2 = startAngle + (i + 1) * step * direction;
      const x1 = centerX + radius * Math.cos(angle1);
      const y1 = centerY + radius * Math.sin(angle1);
      const x2 = centerX + radius * Math.cos(angle2);
      const y2 = centerY + radius * Math.sin(angle2);
      this.renderThickLine(x1, y1, x2, y2, strokeWidth, color, opacity);
    }
  }

  private addRectVertex(x: number, y: number, r: number, g: number, b: number, a: number): void {
    if (!this.rectVertices) {
      this.rectVertices = new Float32Array(6 * 10000);
    }
    if (this.vertexCount * 6 >= this.rectVertices.length) {
      const newVertices = new Float32Array(this.rectVertices.length * 2);
      newVertices.set(this.rectVertices);
      this.rectVertices = newVertices;
    }
    const index = this.vertexCount * 6;
    this.rectVertices[index] = x * this.dpr;
    this.rectVertices[index + 1] = y * this.dpr;
    this.rectVertices[index + 2] = r;
    this.rectVertices[index + 3] = g;
    this.rectVertices[index + 4] = b;
    this.rectVertices[index + 5] = a;
    this.vertexCount++;
  }

  private drawRects(): void {
    if (!this.device || !this.pipeline || !this.vertexBuffer || !this.uniformBuffer || !this.bindGroup || !this.rectVertices || !this.msaaTextureView) return;

    const vertexData = this.rectVertices.slice(0, this.vertexCount * 6);
    this.device.queue.writeBuffer(this.vertexBuffer, 0, vertexData);

    const commandEncoder = this.device.createCommandEncoder();
    const textureView = this.context!.getCurrentTexture().createView();

    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: this.msaaTextureView,
        resolveTarget: textureView,
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: 'clear',
        storeOp: 'store',
      }],
    });

    renderPass.setPipeline(this.pipeline);
    renderPass.setBindGroup(0, this.bindGroup);
    renderPass.setVertexBuffer(0, this.vertexBuffer);
    renderPass.draw(this.vertexCount);
    renderPass.end();

    this.device.queue.submit([commandEncoder.finish()]);
  }

  private async initPipeline(): Promise<void> {
    if (!this.device) return;

    const shaderModule = this.device.createShaderModule({
      code: `
        struct Uniforms {
          resolution: vec2f,
        }

        @group(0) @binding(0) var<uniform> uniforms: Uniforms;

        struct VertexOutput {
          @builtin(position) position: vec4f,
          @location(0) color: vec4f,
        }

        @vertex
        fn vertexMain(
          @location(0) position: vec2f,
          @location(1) color: vec4f
        ) -> VertexOutput {
          var output: VertexOutput;
          let clipSpace = vec2f(
            (position.x / uniforms.resolution.x) * 2.0 - 1.0,
            (position.y / uniforms.resolution.y) * -2.0 + 1.0
          );
          output.position = vec4f(clipSpace, 0.0, 1.0);
          output.color = color;
          return output;
        }

        @fragment
        fn fragmentMain(@location(0) color: vec4f) -> @location(0) vec4f {
          return color;
        }
      `
    });

    this.pipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: shaderModule,
        entryPoint: 'vertexMain',
        buffers: [{
          arrayStride: 24,
          attributes: [
            {
              shaderLocation: 0,
              offset: 0,
              format: 'float32x2',
            },
            {
              shaderLocation: 1,
              offset: 8,
              format: 'float32x4',
            },
          ],
        }],
      },
      fragment: {
        module: shaderModule,
        entryPoint: 'fragmentMain',
        targets: [{
          format: navigator.gpu.getPreferredCanvasFormat(),
        }],
      },
      primitive: {
        topology: 'triangle-list',
      },
      multisample: {
        count: this.sampleCount,
      },
    });
  }

  private async initBuffers(): Promise<void> {
    if (!this.device) return;

    this.vertexBuffer = this.device.createBuffer({
      size: 6 * 10000 * 24,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });

    this.uniformBuffer = this.device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    this.textVertexBuffer = this.device.createBuffer({
      size: 6 * 10000 * 24,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });

    this.textSampler = this.device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'nearest',
      addressModeU: 'clamp-to-edge',
      addressModeV: 'clamp-to-edge',
    });

    this.device.queue.writeBuffer(this.uniformBuffer, 0, new Float32Array([this.width * this.dpr, this.height * this.dpr]));
  }

  private async initTextPipeline(): Promise<void> {
    if (!this.device) return;

    const shaderModule = this.device.createShaderModule({
      code: `
        struct Uniforms {
          resolution: vec2f,
        }

        @group(0) @binding(0) var<uniform> uniforms: Uniforms;
        @group(1) @binding(0) var textureSampler: sampler;
        @group(1) @binding(1) var textTexture: texture_2d<f32>;

        struct VertexOutput {
          @builtin(position) position: vec4f,
          @location(0) texCoord: vec2f,
          @location(1) color: vec4f,
        }

        @vertex
        fn vertexMain(
          @location(0) position: vec2f,
          @location(1) texCoord: vec2f,
          @location(2) color: vec4f
        ) -> VertexOutput {
          var output: VertexOutput;
          let clipSpace = vec2f(
            (position.x / uniforms.resolution.x) * 2.0 - 1.0,
            (position.y / uniforms.resolution.y) * -2.0 + 1.0
          );
          output.position = vec4f(clipSpace, 0.0, 1.0);
          output.texCoord = texCoord;
          output.color = color;
          return output;
        }

        @fragment
        fn fragmentMain(@location(0) texCoord: vec2f, @location(1) color: vec4f) -> @location(0) vec4f {
          let texColor = textureSample(textTexture, textureSampler, texCoord);
          let distance = texColor.r;
          let alpha = smoothstep(0.45, 0.55, distance);
          return vec4f(color.rgb, alpha * color.a);
        }
      `
    });

    this.textPipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: shaderModule,
        entryPoint: 'vertexMain',
        buffers: [{
          arrayStride: 32,
          attributes: [
            {
              shaderLocation: 0,
              offset: 0,
              format: 'float32x2',
            },
            {
              shaderLocation: 1,
              offset: 8,
              format: 'float32x2',
            },
            {
              shaderLocation: 2,
              offset: 16,
              format: 'float32x4',
            },
          ],
        }],
      },
      fragment: {
        module: shaderModule,
        entryPoint: 'fragmentMain',
        targets: [{
          format: navigator.gpu.getPreferredCanvasFormat(),
          blend: {
            color: {
              srcFactor: 'src-alpha',
              dstFactor: 'one-minus-src-alpha',
              operation: 'add',
            },
            alpha: {
              srcFactor: 'src-alpha',
              dstFactor: 'one-minus-src-alpha',
              operation: 'add',
            },
          },
        }],
      },
      primitive: {
        topology: 'triangle-list',
      },
      multisample: {
        count: this.sampleCount,
      },
    });
  }

  private createTextTexture(text: string, font: string, fill: string, stroke: string, strokeWidth: number): { texture: GPUTexture, width: number, height: number, key: string } {
    if (!this.device) {
      throw new Error('Device not initialized');
    }

    const key = `${text}|${font}|${fill}|${stroke}|${strokeWidth}|${this.dpr}`;
    const now = Date.now();
    
    let cached = this.textTextures.get(key);
    if (cached) {
      cached.lastUsed = now;
      this.textTextures.set(key, cached);
      return { texture: cached.texture, width: cached.width, height: cached.height, key };
    }

    if (this.textTextures.size >= this.maxCacheSize) {
      this.cleanupOldCache();
    }

    const fontSize = parseInt(font);
    const fontName = font.replace(/^\d+px\s*/, '');
    const sdfKey = `${fontName}|${fontSize}`;
    
    let sdfGenerator = this.sdfGenerators.get(sdfKey);
    if (!sdfGenerator) {
      sdfGenerator = new TinySDF(fontSize, 3, 2, 128, fontName);
      this.sdfGenerators.set(sdfKey, sdfGenerator);
    }

    const charSize = fontSize + 6; // Including buffer
    const baseWidth = Math.ceil(text.length * charSize);
    const baseHeight = Math.ceil(fontSize * 1.5);
    const scaledWidth = Math.max(1, Math.ceil(baseWidth * this.dpr));
    const scaledHeight = Math.max(1, Math.ceil(baseHeight * this.dpr));

    const canvas = new OffscreenCanvas(scaledWidth, scaledHeight);
    const ctx = canvas.getContext('2d');
    
    if (!ctx) {
      throw new Error('Failed to create canvas context');
    }

    ctx.clearRect(0, 0, scaledWidth, scaledHeight);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    let x = 0;
    const baseline = fontSize * 1.2;
    for (const char of text) {
      const glyph = sdfGenerator.draw(char);
      ctx.putImageData(glyph, x, baseline - fontSize - 3);
      x += charSize;
    }

    const texture = this.device.createTexture({
      size: [scaledWidth, scaledHeight, 1],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });

    const imageData = ctx.getImageData(0, 0, scaledWidth, scaledHeight);
    this.device.queue.writeTexture(
      { texture },
      imageData.data,
      { bytesPerRow: scaledWidth * 4 },
      { width: scaledWidth, height: scaledHeight }
    );

    this.textTextures.set(key, { texture, width: baseWidth, height: baseHeight, lastUsed: now });
    
    return { texture, width: baseWidth, height: baseHeight, key };
  }

  private cleanupOldCache(): void {
    if (!this.device) return;

    const entries = Array.from(this.textTextures.entries());
    entries.sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    
    const toRemove = entries.slice(0, Math.ceil(entries.length * 0.3));
    for (const [key] of toRemove) {
      const entry = this.textTextures.get(key);
      if (entry) {
        entry.texture.destroy();
      }
      this.textTextures.delete(key);
      this.textBindGroups.delete(key);
    }
  }

  private createTextBindGroup(key: string, texture: GPUTexture): GPUBindGroup {
    if (!this.device || !this.textPipeline) {
      throw new Error('Device or text pipeline not initialized');
    }

    let cachedBindGroup = this.textBindGroups.get(key);
    if (cachedBindGroup) {
      return cachedBindGroup;
    }

    const bindGroup = this.device.createBindGroup({
      layout: this.textPipeline.getBindGroupLayout(1),
      entries: [
        { binding: 0, resource: this.textSampler! },
        { binding: 1, resource: texture.createView() }
      ]
    });

    this.textBindGroups.set(key, bindGroup);
    return bindGroup;
  }

  private addTextVertex(x: number, y: number, u: number, v: number, r: number, g: number, b: number, a: number): void {
    if (!this.textVertices) {
      this.textVertices = new Float32Array(6 * 10000);
    }
    if (this.textVertexCount * 8 >= this.textVertices.length) {
      const newVertices = new Float32Array(this.textVertices.length * 2);
      newVertices.set(this.textVertices);
      this.textVertices = newVertices;
    }
    const index = this.textVertexCount * 8;
    this.textVertices[index] = x * this.dpr;
    this.textVertices[index + 1] = y * this.dpr;
    this.textVertices[index + 2] = u;
    this.textVertices[index + 3] = v;
    this.textVertices[index + 4] = r;
    this.textVertices[index + 5] = g;
    this.textVertices[index + 6] = b;
    this.textVertices[index + 7] = a;
    this.textVertexCount++;
  }

  private async createBindGroup(): Promise<void> {
    if (!this.device || !this.pipeline || !this.uniformBuffer) return;

    this.bindGroup = this.device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [{
        binding: 0,
        resource: { buffer: this.uniformBuffer },
      }],
    });
  }

  private parseColor(color: string): { r: number; g: number; b: number; a: number } {
    if (color === 'transparent') {
      return { r: 0, g: 0, b: 0, a: 0 };
    }

    if (color.startsWith('#')) {
      const hex = color.slice(1);
      if (hex.length === 6) {
        return {
          r: parseInt(hex.slice(0, 2), 16) / 255,
          g: parseInt(hex.slice(2, 4), 16) / 255,
          b: parseInt(hex.slice(4, 6), 16) / 255,
          a: 1
        };
      } else if (hex.length === 8) {
        return {
          r: parseInt(hex.slice(0, 2), 16) / 255,
          g: parseInt(hex.slice(2, 4), 16) / 255,
          b: parseInt(hex.slice(4, 6), 16) / 255,
          a: parseInt(hex.slice(6, 8), 16) / 255
        };
      } else if (hex.length === 3) {
        return {
          r: parseInt(hex[0] + hex[0], 16) / 255,
          g: parseInt(hex[1] + hex[1], 16) / 255,
          b: parseInt(hex[2] + hex[2], 16) / 255,
          a: 1
        };
      } else if (hex.length === 4) {
        return {
          r: parseInt(hex[0] + hex[0], 16) / 255,
          g: parseInt(hex[1] + hex[1], 16) / 255,
          b: parseInt(hex[2] + hex[2], 16) / 255,
          a: parseInt(hex[3] + hex[3], 16) / 255
        };
      }
    }

    if (color.startsWith('rgb')) {
      const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (match) {
        return {
          r: parseInt(match[1]) / 255,
          g: parseInt(match[2]) / 255,
          b: parseInt(match[3]) / 255,
          a: match[4] ? parseFloat(match[4]) : 1
        };
      }
    }

    if (color.startsWith('hsl')) {
      const match = color.match(/hsla?\((\d+),\s*(\d+)%,\s*(\d+)%(?:,\s*([\d.]+))?\)/);
      if (match) {
        const h = parseInt(match[1]);
        const s = parseInt(match[2]) / 100;
        const l = parseInt(match[3]) / 100;
        const a = match[4] ? parseFloat(match[4]) : 1;

        const c = (1 - Math.abs(2 * l - 1)) * s;
        const x = c * (1 - Math.abs((h / 60) % 2 - 1));
        const m = l - c / 2;

        let r = 0, g = 0, b = 0;

        if (h >= 0 && h < 60) {
          r = c; g = x; b = 0;
        } else if (h >= 60 && h < 120) {
          r = x; g = c; b = 0;
        } else if (h >= 120 && h < 180) {
          r = 0; g = c; b = x;
        } else if (h >= 180 && h < 240) {
          r = 0; g = x; b = c;
        } else if (h >= 240 && h < 300) {
          r = x; g = 0; b = c;
        } else if (h >= 300 && h < 360) {
          r = c; g = 0; b = x;
        }

        r = (r + m);
        g = (g + m);
        b = (b + m);

        return {
          r: r,
          g: g,
          b: b,
          a: a
        };
      }
    }

    const namedColors: Record<string, { r: number; g: number; b: number }> = {
      'black': { r: 0, g: 0, b: 0 },
      'white': { r: 1, g: 1, b: 1 },
      'red': { r: 1, g: 0, b: 0 },
      'green': { r: 0, g: 1, b: 0 },
      'blue': { r: 0, g: 0, b: 1 },
      'yellow': { r: 1, g: 1, b: 0 },
      'cyan': { r: 0, g: 1, b: 1 },
      'magenta': { r: 1, g: 0, b: 1 },
      'gray': { r: 0.5, g: 0.5, b: 0.5 },
      'grey': { r: 0.5, g: 0.5, b: 0.5 },
      'orange': { r: 1, g: 0.647, b: 0 },
      'purple': { r: 0.5, g: 0, b: 0.5 },
      'pink': { r: 1, g: 0.753, b: 0.796 },
    };

    const namedColor = namedColors[color.toLowerCase()];
    if (namedColor) {
      return { r: namedColor.r, g: namedColor.g, b: namedColor.b, a: 1 };
    }

    return { r: 0, g: 0, b: 0, a: 1 };
  }
}

export function createRendererWebGPU(): Renderer {
  return new RendererWebGPU();
}
