import type { Renderer, RendererInitOptions } from './canvas.render';
import type { Element, RectElement, TextElement, LineElement, PathElement } from './canvas.share';
import { ElementType } from './canvas.share';

/**
 * WebGPU Renderer implementation
 */
export class RendererWebGPU implements Renderer {
  private device: GPUDevice | null = null;
  private context: GPUCanvasContext | null = null;
  private canvas: OffscreenCanvas | null = null;
  private dpr: number = 1;
  private width: number = 0;
  private height: number = 0;
  private defaultFont: string = '16px Arial';
  
  private pipeline: GPURenderPipeline | null = null;
  private vertexBuffer: GPUBuffer | null = null;
  private uniformBuffer: GPUBuffer | null = null;
  private bindGroup: GPUBindGroup | null = null;
  
  private rectVertices: Float32Array | null = null;
  private vertexCount: number = 0;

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
    await this.initBuffers();
    await this.createBindGroup();
    this.resize(options.width, options.height);
  }

  clear(): void {
    if (!this.device || !this.context) return;
    
    const commandEncoder = this.device.createCommandEncoder();
    const textureView = this.context.getCurrentTexture().createView();
    
    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: textureView,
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

    for (const element of elements) {
      this.renderElement(element);
    }

    if (this.pipeline && this.vertexBuffer && this.uniformBuffer && this.bindGroup && this.rectVertices) {
      this.drawRects();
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
    const segments = 8;
    const x1 = left;
    const y1 = top;
    const x2 = left + width;
    const y2 = top + height;
    const r = Math.min(radius, width / 2, height / 2);

    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments) + Math.PI;
      const angle2 = (Math.PI / 2) * ((i + 1) / segments) + Math.PI;
      const x0 = x1 + r;
      const y0 = y1 + r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.addRectVertex(x0, y0, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity);
    }

    this.addRectVertex(x1 + r, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + r, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + r, y1 + r, color.r, color.g, color.b, color.a * opacity);

    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments) + Math.PI * 1.5;
      const angle2 = (Math.PI / 2) * ((i + 1) / segments) + Math.PI * 1.5;
      const x0 = x2 - r;
      const y0 = y1 + r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.addRectVertex(x0, y0, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity);
    }

    this.addRectVertex(x2, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y1 + r, color.r, color.g, color.b, color.a * opacity);

    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments);
      const angle2 = (Math.PI / 2) * ((i + 1) / segments);
      const x0 = x2 - r;
      const y0 = y2 - r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.addRectVertex(x0, y0, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity);
    }

    this.addRectVertex(x1 + r, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + r, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + r, y2 - r, color.r, color.g, color.b, color.a * opacity);

    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments) + Math.PI / 2;
      const angle2 = (Math.PI / 2) * ((i + 1) / segments) + Math.PI / 2;
      const x0 = x1 + r;
      const y0 = y2 - r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.addRectVertex(x0, y0, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity);
    }

    this.addRectVertex(x1, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + r, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + r, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + r, y1 + r, color.r, color.g, color.b, color.a * opacity);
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
    const segments = 8;
    const halfStroke = strokeWidth / 2;
    const x1 = left - halfStroke;
    const y1 = top - halfStroke;
    const x2 = left + width + halfStroke;
    const y2 = top + height + halfStroke;
    const r = Math.min(radius, width / 2, height / 2);

    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments) + Math.PI;
      const angle2 = (Math.PI / 2) * ((i + 1) / segments) + Math.PI;
      const x0 = x1 + r;
      const y0 = y1 + r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.addRectVertex(x0, y0, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity);
    }

    this.addRectVertex(x1 + r, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + r, y1 + strokeWidth, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y1, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y1 + strokeWidth, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + r, y1 + strokeWidth, color.r, color.g, color.b, color.a * opacity);

    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments) + Math.PI * 1.5;
      const angle2 = (Math.PI / 2) * ((i + 1) / segments) + Math.PI * 1.5;
      const x0 = x2 - r;
      const y0 = y1 + r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.addRectVertex(x0, y0, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity);
    }

    this.addRectVertex(x2 - strokeWidth, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - strokeWidth, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - strokeWidth, y2 - r, color.r, color.g, color.b, color.a * opacity);

    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments);
      const angle2 = (Math.PI / 2) * ((i + 1) / segments);
      const x0 = x2 - r;
      const y0 = y2 - r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.addRectVertex(x0, y0, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity);
    }

    this.addRectVertex(x1 + r, y2 - strokeWidth, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y2 - strokeWidth, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + r, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y2 - strokeWidth, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x2 - r, y2, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + r, y2, color.r, color.g, color.b, color.a * opacity);

    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments) + Math.PI / 2;
      const angle2 = (Math.PI / 2) * ((i + 1) / segments) + Math.PI / 2;
      const x0 = x1 + r;
      const y0 = y2 - r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.addRectVertex(x0, y0, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity);
      this.addRectVertex(x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity);
    }

    this.addRectVertex(x1, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + strokeWidth, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + strokeWidth, y1 + r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1 + strokeWidth, y2 - r, color.r, color.g, color.b, color.a * opacity);
    this.addRectVertex(x1, y2 - r, color.r, color.g, color.b, color.a * opacity);
  }

  private renderText(element: TextElement, left: number, top: number): void {
    if (!element.text) return;

    const fontSize = element.fontSize || 16;
    const fontFamily = element.fontFamily || 'Arial';
    const color = this.parseColor(element.fill || 'black');
    const opacity = element.opacity !== undefined ? element.opacity : 1;

    const textWidth = element.text.length * fontSize * 0.6;
    const textHeight = fontSize;

    this.renderSimpleRect(left, top, textWidth, textHeight, color, opacity);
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
    if (!this.device || !this.pipeline || !this.vertexBuffer || !this.uniformBuffer || !this.bindGroup || !this.rectVertices) return;

    const vertexData = this.rectVertices.slice(0, this.vertexCount * 6);
    this.device.queue.writeBuffer(this.vertexBuffer, 0, vertexData);

    const commandEncoder = this.device.createCommandEncoder();
    const textureView = this.context!.getCurrentTexture().createView();

    const renderPass = commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: textureView,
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

    this.device.queue.writeBuffer(this.uniformBuffer, 0, new Float32Array([this.width * this.dpr, this.height * this.dpr]));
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
