<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { Canvas, Elements } from './canvas/canvas';
import { CanvasContainer } from './canvas/canvas.container';

const canvasContainerRef = ref<HTMLDivElement | null>(null);
let canvas: Canvas | null = null;
let canvasContainer: CanvasContainer | null = null;
const demosCreated = ref<Set<string>>(new Set());
const viewportInfo = ref({ left: 0, top: 0, right: 0, bottom: 0, zoomFactor: 1.1, prevScale: 1 });
let viewportUpdateInterval: number | null = null;

onMounted(() => {
  if (!canvasContainerRef.value) return;

  canvasContainer = new CanvasContainer(canvasContainerRef.value);
  canvas = canvasContainer.canvas;

  viewportUpdateInterval = setInterval(() => {
    if (canvas) {
      const vp = canvas.getViewport();
      viewportInfo.value = { ...vp };
    }
  }, 100);
});

onUnmounted(() => {
  if (canvasContainer) {
    canvasContainer.destroy();
  }
  if (viewportUpdateInterval) {
    clearInterval(viewportUpdateInterval);
  }
});

function createTransformDemo() {
  if (!canvas || demosCreated.value.has('transform')) return;

  canvas.addElement(Elements.createText({
    left: 50,
    top: 20,
    text: '变换动画演示',
    fill: '#333',
    font: '20px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 50,
    top: 60,
    text: 'translate 动画',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  const translateRect = Elements.createRect({
    id: 'translateRect',
    left: 50,
    top: 80,
    width: 80,
    height: 80,
    fill: '#3498db',
    stroke: '#2980b9',
    strokeWidth: 2
  });
  canvas.addElement(translateRect);

  canvas.addElement(Elements.createText({
    left: 50,
    top: 180,
    text: 'scale 动画',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  const scaleRect = Elements.createRect({
    id: 'scaleRect',
    left: 50,
    top: 200,
    width: 80,
    height: 80,
    fill: '#2ecc71',
    stroke: '#27ae60',
    strokeWidth: 2
  });
  canvas.addElement(scaleRect);

  canvas.addElement(Elements.createText({
    left: 50,
    top: 320,
    text: 'rotate 动画',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  const rotateRect = Elements.createRect({
    id: 'rotateRect',
    left: 50,
    top: 340,
    width: 80,
    height: 80,
    fill: '#e74c3c',
    stroke: '#c0392b',
    strokeWidth: 2,
    transformOrigin: { x: 40, y: 40 }
  });
  canvas.addElement(rotateRect);

  canvas.addElement(Elements.createText({
    left: 300,
    top: 60,
    text: '组合变换动画',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  const comboRect = Elements.createRect({
    id: 'comboRect',
    left: 300,
    top: 180,
    width: 80,
    height: 80,
    fill: '#0059b6',
    stroke: '#8e44ad',
    strokeWidth: 2,
    // translate: { x: 50, y: 30},
    // scale: { x: 1.5, y: 1.5 },
    // rotate: 50,
    transformOrigin: { x: 40, y: 40 }
  });
  canvas.addElement(comboRect);

  demosCreated.value.add('transform');
}

function animateTranslate() {
  if (!canvas) return;
  canvas.animateTransform('translateRect', 'translate', { x: 0, y: 0 }, { x: 100, y: 50 }, 1000, 'easeInOutCubic', true, true);
}

function animateScale() {
  if (!canvas) return;
  canvas.animateTransform('scaleRect', 'scale', { x: 1, y: 1 }, { x: 2, y: 2 }, 1000, 'easeInOutCubic', true, true);
}

function animateRotate() {
  if (!canvas) return;
  canvas.animateTransform('rotateRect', 'rotate', 0, 360, 2000, 'linear', true, true);
}

function animateCombo() {
  if (!canvas) return;
  canvas.animateTransform('comboRect', 'scale', { x: 1, y: 1 }, { x: 1.5, y: 1.5 }, 1000, 'easeInOutCubic', true, true);
  canvas.animateTransform('comboRect', 'rotate', 0, 180, 1500, 'easeInOutCubic', true, true);
}

function zoomInAtCenter() {
  if (!canvas) return;
  const w = canvas.width;
  const h = canvas.height;
  canvas.zoomIn(w / 2, h / 2);
}

function zoomOutAtCenter() {
  if (!canvas) return;
  const w = canvas.width;
  const h = canvas.height;
  canvas.zoomOut(w / 2, h / 2);
}

function zoomInAtMouse() {
  if (!canvas) return;
  canvas.zoomIn(200, 200);
}

function zoomInAtTopLeft() {
  if (!canvas) return;
  canvas.zoomIn(0, 0);
}
 
function panUp() {
  if (!canvas) return;
  canvas.pan(0, -50);
}

function panDown() {
  if (!canvas) return;
  canvas.pan(0, 50);
}

function panLeft() {
  if (!canvas) return;
  canvas.pan(-50, 0);
}

function panRight() {
  if (!canvas) return;
  canvas.pan(50, 0);
}

function resetViewport() {
  if (!canvas) return;
  canvas.resetViewport();
}
 
</script>

<template>
  <div class="demo-container">
    <div ref="canvasContainerRef" class="canvas-container"></div>
    <div class="toolbar">
      <button class="demo-button" @click="createTransformDemo">创建 Demo</button>
      <button class="demo-button" @click="animateTranslate">Translate 动画</button>
      <button class="demo-button" @click="animateScale">Scale 动画</button>
      <button class="demo-button" @click="animateRotate">Rotate 动画</button>
      <button class="demo-button" @click="animateCombo">组合动画</button>
    </div>
    <div class="viewport-toolbar">
      <div class="toolbar-title">视口缩放/平移</div>
      <button class="demo-button" @click="zoomInAtCenter">中心放大</button>
      <button class="demo-button" @click="zoomOutAtCenter">中心缩小</button>
      <button class="demo-button" @click="zoomInAtMouse">鼠标位置放大</button>
      <button class="demo-button" @click="zoomInAtTopLeft">左上角放大</button>
      <button class="demo-button" @click="panUp">上移</button>
      <button class="demo-button" @click="panDown">下移</button>
      <button class="demo-button" @click="panLeft">左移</button>
      <button class="demo-button" @click="panRight">右移</button>
      <button class="demo-button" @click="resetViewport">重置视口</button> 
    </div>
    <div class="viewport-info">
      <div class="info-title">当前视口状态:</div>
      <div>left: {{ viewportInfo.left.toFixed(0) }}</div>
      <div>top: {{ viewportInfo.top.toFixed(0) }}</div>
      <div>right: {{ viewportInfo.right.toFixed(0) }}</div>
      <div>bottom: {{ viewportInfo.bottom.toFixed(0) }}</div>
      <div>zoomFactor: {{ viewportInfo.zoomFactor }}</div>
      <div>prevScale: {{ viewportInfo.prevScale }}</div>
      <div class="info-hint">提示: 鼠标滚轮可在鼠标位置连续缩放</div>
    </div>
  </div>
</template>

<style scoped>
.demo-container {
  width: 100%;
  height: 100vh;
  position: relative;
}

.canvas-container {
  width: 100%;
  height: 100%;
}

.toolbar {
  position: fixed;
  top: 60px;
  left: 10px;
  display: flex;
  gap: 10px;
  z-index: 100;
}

.demo-button {
  padding: 8px 16px;
  background: #3498db;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.demo-button:hover {
  background: #2980b9;
}

.viewport-toolbar {
  position: fixed;
  top: 120px;
  left: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  z-index: 100;
  max-width: 400px;
}

.toolbar-title {
  width: 100%;
  font-size: 14px;
  font-weight: bold;
  color: #333;
  margin-bottom: 5px;
}

.viewport-info {
  position: fixed;
  bottom: 20px;
  right: 20px;
  background: rgba(0, 0, 0, 0.7);
  color: white;
  padding: 15px;
  border-radius: 8px;
  font-size: 13px;
  font-family: monospace;
  z-index: 100;
}

.info-title {
  font-weight: bold;
  margin-bottom: 8px;
  color: #3498db;
}

.info-hint {
  margin-top: 10px;
  font-size: 12px;
  color: #aaa;
  font-style: italic;
}
</style>
