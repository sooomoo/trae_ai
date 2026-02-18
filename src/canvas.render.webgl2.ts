import type { Renderer, RendererInitOptions } from './canvas.render';
import type { Element, RectElement, TextElement, LineElement, PathElement } from './canvas.share';
import { ElementType } from './canvas.share';

/**
 * WebGL2 Renderer implementation
 */
export class RendererWebGL2 implements Renderer {
  private gl: WebGL2RenderingContext | null = null;
  private canvas: OffscreenCanvas | null = null;
  private dpr: number = 1;
  private width: number = 0;
  private height: number = 0;
  private defaultFont: string = '16px Arial';
  
  private rectProgram: WebGLProgram | null = null;
  private lineProgram: WebGLProgram | null = null;
  private rectBuffer: WebGLBuffer | null = null;
  private lineBuffer: WebGLBuffer | null = null;
  
  private rectVertices: number[] = [];
  private lineVertices: number[] = [];

  init(canvas: OffscreenCanvas, options: RendererInitOptions): void {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2') as WebGL2RenderingContext;
    this.dpr = options.dpr;
    this.defaultFont = options.font || this.defaultFont;
    this.width = options.width;
    this.height = options.height;

    if (!this.gl) {
      throw new Error('WebGL2 not supported');
    }

    this.resize(options.width, options.height);
    this.initShaders();
    this.initBuffers();
  }

  clear(): void {
    if (!this.gl) return;
    this.gl.clearColor(0, 0, 0, 0);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }

  render(elements: Element[]): void {
    if (!this.gl || !this.canvas) return;

    this.clear();
    this.rectVertices = [];
    this.lineVertices = [];

    for (const element of elements) {
      this.renderElement(element);
    }

    this.drawRects();
    this.drawLines();
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;

    if (this.canvas) {
      this.canvas.width = width * this.dpr;
      this.canvas.height = height * this.dpr;
    }

    if (this.gl) {
      this.gl.viewport(0, 0, width * this.dpr, height * this.dpr);
    }
  }

  destroy(): void {
    if (this.gl) {
      if (this.rectProgram) {
        this.gl.deleteProgram(this.rectProgram);
      }
      if (this.lineProgram) {
        this.gl.deleteProgram(this.lineProgram);
      }
      if (this.rectBuffer) {
        this.gl.deleteBuffer(this.rectBuffer);
      }
      if (this.lineBuffer) {
        this.gl.deleteBuffer(this.lineBuffer);
      }
    }
    this.gl = null;
    this.canvas = null;
  }

  private renderElement(element: Element): void {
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
    const opacity = element.opacity !== undefined ? element.opacity : 1;

    if (borderRadius > 0) {
      this.renderRoundedRect(left, top, element.width, element.height, borderRadius, color, opacity);
    } else {
      this.renderSimpleRect(left, top, element.width, element.height, color, opacity);
    }
  }

  private renderSimpleRect(left: number, top: number, width: number, height: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const x1 = left;
    const y1 = top;
    const x2 = left + width;
    const y2 = top + height;

    // Triangle 1: top-left, top-right, bottom-left
    this.rectVertices.push(
      x1, y1, color.r, color.g, color.b, color.a * opacity,
      x2, y1, color.r, color.g, color.b, color.a * opacity,
      x1, y2, color.r, color.g, color.b, color.a * opacity
    );
    // Triangle 2: top-right, bottom-right, bottom-left
    this.rectVertices.push(
      x2, y1, color.r, color.g, color.b, color.a * opacity,
      x2, y2, color.r, color.g, color.b, color.a * opacity,
      x1, y2, color.r, color.g, color.b, color.a * opacity
    );
  }

  private renderRoundedRect(left: number, top: number, width: number, height: number, radius: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const segments = 8;
    const x1 = left;
    const y1 = top;
    const x2 = left + width;
    const y2 = top + height;
    const r = Math.min(radius, width / 2, height / 2);

    // Generate vertices for rounded rectangle using TRIANGLES
    // Top-left corner
    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments) + Math.PI;
      const angle2 = (Math.PI / 2) * ((i + 1) / segments) + Math.PI;
      const x0 = x1 + r;
      const y0 = y1 + r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.rectVertices.push(
        x0, y0, color.r, color.g, color.b, color.a * opacity,
        x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity,
        x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity
      );
    }

    // Top edge
    this.rectVertices.push(
      x1 + r, y1, color.r, color.g, color.b, color.a * opacity,
      x2 - r, y1, color.r, color.g, color.b, color.a * opacity,
      x1 + r, y1 + r, color.r, color.g, color.b, color.a * opacity
    );
    this.rectVertices.push(
      x2 - r, y1, color.r, color.g, color.b, color.a * opacity,
      x2 - r, y1 + r, color.r, color.g, color.b, color.a * opacity,
      x1 + r, y1 + r, color.r, color.g, color.b, color.a * opacity
    );

    // Top-right corner
    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments) + Math.PI * 1.5;
      const angle2 = (Math.PI / 2) * ((i + 1) / segments) + Math.PI * 1.5;
      const x0 = x2 - r;
      const y0 = y1 + r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.rectVertices.push(
        x0, y0, color.r, color.g, color.b, color.a * opacity,
        x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity,
        x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity
      );
    }

    // Right edge
    this.rectVertices.push(
      x2, y1 + r, color.r, color.g, color.b, color.a * opacity,
      x2, y2 - r, color.r, color.g, color.b, color.a * opacity,
      x2 - r, y1 + r, color.r, color.g, color.b, color.a * opacity
    );
    this.rectVertices.push(
      x2, y2 - r, color.r, color.g, color.b, color.a * opacity,
      x2 - r, y2 - r, color.r, color.g, color.b, color.a * opacity,
      x2 - r, y1 + r, color.r, color.g, color.b, color.a * opacity
    );

    // Bottom-right corner
    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments);
      const angle2 = (Math.PI / 2) * ((i + 1) / segments);
      const x0 = x2 - r;
      const y0 = y2 - r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.rectVertices.push(
        x0, y0, color.r, color.g, color.b, color.a * opacity,
        x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity,
        x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity
      );
    }

    // Bottom edge
    this.rectVertices.push(
      x1 + r, y2, color.r, color.g, color.b, color.a * opacity,
      x2 - r, y2, color.r, color.g, color.b, color.a * opacity,
      x1 + r, y2 - r, color.r, color.g, color.b, color.a * opacity
    );
    this.rectVertices.push(
      x2 - r, y2, color.r, color.g, color.b, color.a * opacity,
      x2 - r, y2 - r, color.r, color.g, color.b, color.a * opacity,
      x1 + r, y2 - r, color.r, color.g, color.b, color.a * opacity
    );

    // Bottom-left corner
    for (let i = 0; i < segments; i++) {
      const angle1 = (Math.PI / 2) * (i / segments) + Math.PI / 2;
      const angle2 = (Math.PI / 2) * ((i + 1) / segments) + Math.PI / 2;
      const x0 = x1 + r;
      const y0 = y2 - r;
      const x1Vertex = x0 + r * Math.cos(angle1);
      const y1Vertex = y0 + r * Math.sin(angle1);
      const x2Vertex = x0 + r * Math.cos(angle2);
      const y2Vertex = y0 + r * Math.sin(angle2);
      this.rectVertices.push(
        x0, y0, color.r, color.g, color.b, color.a * opacity,
        x1Vertex, y1Vertex, color.r, color.g, color.b, color.a * opacity,
        x2Vertex, y2Vertex, color.r, color.g, color.b, color.a * opacity
      );
    }

    // Left edge
    this.rectVertices.push(
      x1, y1 + r, color.r, color.g, color.b, color.a * opacity,
      x1, y2 - r, color.r, color.g, color.b, color.a * opacity,
      x1 + r, y1 + r, color.r, color.g, color.b, color.a * opacity
    );
    this.rectVertices.push(
      x1, y2 - r, color.r, color.g, color.b, color.a * opacity,
      x1 + r, y2 - r, color.r, color.g, color.b, color.a * opacity,
      x1 + r, y1 + r, color.r, color.g, color.b, color.a * opacity
    );
  }

  private renderText(element: TextElement, left: number, top: number): void {
    if (!element.text) return;

    const fontSize = element.fontSize || 16;
    const fontFamily = element.fontFamily || 'Arial';
    const color = this.parseColor(element.fill || 'black');
    const opacity = element.opacity !== undefined ? element.opacity : 1;

    // Simple text rendering using rectangles as placeholders
    // For proper text rendering, we would need to use texture atlases or SDF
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

  private renderThickLine(x1: number, y1: number, x2: number, y2: number, width: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    
    if (len === 0) return;

    const nx = -dy / len * width / 2;
    const ny = dx / len * width / 2;

    // Create a thick line using 4 vertices (2 triangles)
    this.rectVertices.push(
      x1 + nx, y1 + ny, color.r, color.g, color.b, color.a * opacity,
      x2 + nx, y2 + ny, color.r, color.g, color.b, color.a * opacity,
      x1 - nx, y1 - ny, color.r, color.g, color.b, color.a * opacity,
      x2 + nx, y2 + ny, color.r, color.g, color.b, color.a * opacity,
      x2 - nx, y2 - ny, color.r, color.g, color.b, color.a * opacity,
      x1 - nx, y1 - ny, color.r, color.g, color.b, color.a * opacity
    );
  }

  private renderPath(element: PathElement, left: number, top: number): void {
    if (!element.commands || element.commands.length === 0) return;

    const strokeColor = this.parseColor(element.stroke || 'transparent');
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
            
            this.renderThickLine(
              currentX, currentY,
              nextX, nextY,
              strokeWidth,
              strokeColor,
              opacity
            );
            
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

    if (element.closed) {
      this.renderThickLine(
        currentX, currentY,
        left, top,
        strokeWidth,
        strokeColor,
        opacity
      );
    }
  }

  private renderQuadraticCurve(x1: number, y1: number, cpX: number, cpY: number, x2: number, y2: number, width: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const segments = 20;
    let prevX = x1;
    let prevY = y1;

    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const x = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cpX + t * t * x2;
      const y = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cpY + t * t * y2;
      
      this.renderThickLine(prevX, prevY, x, y, width, color, opacity);
      
      prevX = x;
      prevY = y;
    }
  }

  private renderBezierCurve(x1: number, y1: number, cp1X: number, cp1Y: number, cp2X: number, cp2Y: number, x2: number, y2: number, width: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const segments = 20;
    let prevX = x1;
    let prevY = y1;

    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const x = (1 - t) * (1 - t) * (1 - t) * x1 + 3 * (1 - t) * (1 - t) * t * cp1X + 3 * (1 - t) * t * t * cp2X + t * t * t * x2;
      const y = (1 - t) * (1 - t) * (1 - t) * y1 + 3 * (1 - t) * (1 - t) * t * cp1Y + 3 * (1 - t) * t * t * cp2Y + t * t * t * y2;
      
      this.renderThickLine(prevX, prevY, x, y, width, color, opacity);
      
      prevX = x;
      prevY = y;
    }
  }

  private renderArc(centerX: number, centerY: number, radius: number, startAngle: number, endAngle: number, counterClockwise: boolean, width: number, color: { r: number; g: number; b: number; a: number }, opacity: number): void {
    const segments = 30;
    let prevX = centerX + radius * Math.cos(startAngle);
    let prevY = centerY + radius * Math.sin(startAngle);

    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const angle = startAngle + (endAngle - startAngle) * t;
      const x = centerX + radius * Math.cos(angle);
      const y = centerY + radius * Math.sin(angle);
      
      this.renderThickLine(prevX, prevY, x, y, width, color, opacity);
      
      prevX = x;
      prevY = y;
    }
  }

  private drawRects(): void {
    if (!this.gl || !this.rectProgram || this.rectVertices.length === 0) return;

    this.gl.useProgram(this.rectProgram);
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.rectBuffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(this.rectVertices), this.gl.DYNAMIC_DRAW);

    const positionLoc = this.gl.getAttribLocation(this.rectProgram, 'a_position');
    const colorLoc = this.gl.getAttribLocation(this.rectProgram, 'a_color');

    const stride = 6 * 4;
    this.gl.enableVertexAttribArray(positionLoc);
    this.gl.vertexAttribPointer(positionLoc, 2, this.gl.FLOAT, false, stride, 0);
    this.gl.enableVertexAttribArray(colorLoc);
    this.gl.vertexAttribPointer(colorLoc, 4, this.gl.FLOAT, false, stride, 2 * 4);

    const resolutionLoc = this.gl.getUniformLocation(this.rectProgram, 'u_resolution');
    this.gl.uniform2f(resolutionLoc, this.width * this.dpr, this.height * this.dpr);

    const vertexCount = this.rectVertices.length / 6;
    this.gl.drawArrays(this.gl.TRIANGLES, 0, vertexCount);
  }

  private drawLines(): void {
    if (!this.gl || !this.lineProgram || this.lineVertices.length === 0) return;

    this.gl.useProgram(this.lineProgram);
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.lineBuffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(this.lineVertices), this.gl.DYNAMIC_DRAW);

    const positionLoc = this.gl.getAttribLocation(this.lineProgram, 'a_position');
    const colorLoc = this.gl.getAttribLocation(this.lineProgram, 'a_color');

    const stride = 6 * 4;
    this.gl.enableVertexAttribArray(positionLoc);
    this.gl.vertexAttribPointer(positionLoc, 2, this.gl.FLOAT, false, stride, 0);
    this.gl.enableVertexAttribArray(colorLoc);
    this.gl.vertexAttribPointer(colorLoc, 4, this.gl.FLOAT, false, stride, 2 * 4);

    const resolutionLoc = this.gl.getUniformLocation(this.lineProgram, 'u_resolution');
    this.gl.uniform2f(resolutionLoc, this.width * this.dpr, this.height * this.dpr);

    this.gl.drawArrays(this.gl.LINES, 0, this.lineVertices.length / 6);
  }

  private initShaders(): void {
    if (!this.gl) return;

    const rectVS = `
      attribute vec2 a_position;
      attribute vec4 a_color;
      uniform vec2 u_resolution;
      varying vec4 v_color;
      
      void main() {
        vec2 clipSpace = (a_position / u_resolution) * 2.0 - 1.0;
        gl_Position = vec4(clipSpace * vec2(1, -1), 0, 1);
        v_color = a_color;
      }
    `;

    const rectFS = `
      precision mediump float;
      varying vec4 v_color;
      
      void main() {
        gl_FragColor = v_color;
      }
    `;

    this.rectProgram = this.createProgram(rectVS, rectFS);

    const lineVS = `
      attribute vec2 a_position;
      attribute vec4 a_color;
      uniform vec2 u_resolution;
      varying vec4 v_color;
      
      void main() {
        vec2 clipSpace = (a_position / u_resolution) * 2.0 - 1.0;
        gl_Position = vec4(clipSpace * vec2(1, -1), 0, 1);
        v_color = a_color;
      }
    `;

    const lineFS = `
      precision mediump float;
      varying vec4 v_color;
      
      void main() {
        gl_FragColor = v_color;
      }
    `;

    this.lineProgram = this.createProgram(lineVS, lineFS);
  }

  private initBuffers(): void {
    if (!this.gl) return;

    this.rectBuffer = this.gl.createBuffer();
    this.lineBuffer = this.gl.createBuffer();
  }

  private createProgram(vsSource: string, fsSource: string): WebGLProgram | null {
    if (!this.gl) return null;

    const vs = this.compileShader(this.gl.VERTEX_SHADER, vsSource);
    const fs = this.compileShader(this.gl.FRAGMENT_SHADER, fsSource);

    if (!vs || !fs) return null;

    const program = this.gl.createProgram();
    if (!program) return null;

    this.gl.attachShader(program, vs);
    this.gl.attachShader(program, fs);
    this.gl.linkProgram(program);

    if (!this.gl.getProgramParameter(program, this.gl.LINK_STATUS)) {
      console.error('Program link error:', this.gl.getProgramInfoLog(program));
      this.gl.deleteProgram(program);
      return null;
    }

    return program;
  }

  private compileShader(type: number, source: string): WebGLShader | null {
    if (!this.gl) return null;

    const shader = this.gl.createShader(type);
    if (!shader) return null;

    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);

    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', this.gl.getShaderInfoLog(shader));
      this.gl.deleteShader(shader);
      return null;
    }

    return shader;
  }

  private parseColor(color: string): { r: number; g: number; b: number; a: number } {
    if (color === 'transparent') {
      return { r: 0, g: 0, b: 0, a: 0 };
    }

    // Hex color: #RRGGBB or #RRGGBBAA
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

    // RGB/RGBA color: rgb(r, g, b) or rgba(r, g, b, a)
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

    // HSL/HSLA color: hsl(h, s%, l%) or hsla(h, s%, l%, a)
    if (color.startsWith('hsl')) {
      const match = color.match(/hsla?\((\d+),\s*(\d+)%,\s*(\d+)%(?:,\s*([\d.]+))?\)/);
      if (match) {
        const h = parseInt(match[1]) / 360;
        const s = parseInt(match[2]) / 100;
        const l = parseInt(match[3]) / 100;
        const a = match[4] ? parseFloat(match[4]) : 1;

        const { r, g, b } = this.hslToRgb(h, s, l);
        return { r, g, b, a };
      }
    }

    // Named colors (basic set)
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
      'brown': { r: 0.647, g: 0.165, b: 0.165 }
    };

    const namedColor = namedColors[color.toLowerCase()];
    if (namedColor) {
      return { r: namedColor.r, g: namedColor.g, b: namedColor.b, a: 1 };
    }

    return { r: 0, g: 0, b: 0, a: 1 };
  }

  private hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
    let r, g, b;

    if (s === 0) {
      r = g = b = l;
    } else {
      const hue2rgb = (p: number, q: number, t: number): number => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };

      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }

    return { r, g, b };
  }
}

export function createRendererWebGL2(): Renderer {
  return new RendererWebGL2();
}