<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { Canvas, Elements } from './canvas/canvas';
import { CanvasContainer } from './canvas/canvas.container';

const canvasContainerRef = ref<HTMLDivElement | null>(null);
let canvas: Canvas | null = null;
let canvasContainer: CanvasContainer | null = null;
const demosCreated = ref<Set<string>>(new Set());

onMounted(() => {
  if (!canvasContainerRef.value) return;

  canvasContainer = new CanvasContainer(canvasContainerRef.value);
  canvas = canvasContainer.canvas;
});

onUnmounted(() => {
  if (canvasContainer) {
    canvasContainer.destroy();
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
  // canvas.animateTransform('comboRect', 'translate', { x: 0, y: 0 }, { x: 50, y: 30 }, 1000, 'easeInOutCubic', true, true);
  canvas.animateTransform('comboRect', 'scale', { x: 1, y: 1 }, { x: 1.5, y: 1.5 }, 1000, 'easeInOutCubic', true, true);
  canvas.animateTransform('comboRect', 'rotate', 0, 180, 1500, 'easeInOutCubic', true, true);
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
</style>
