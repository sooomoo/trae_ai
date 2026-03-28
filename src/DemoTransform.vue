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

  const rect1 = Elements.createRect({
    left: 100,
    top: 80,
    width: 100,
    height: 100,
    fill: '#3498db',
    stroke: '#2980b9',
    strokeWidth: 2
  });
  canvas.addElement(rect1);

  const rect2 = Elements.createRect({
    left: 250,
    top: 80,
    width: 100,
    height: 100,
    fill: '#e74c3c',
    stroke: '#c0392b',
    strokeWidth: 2,
    translate: { x: 30, y: 0 }
  });
  canvas.addElement(rect2);

  const rect3 = Elements.createRect({
    left: 400,
    top: 80,
    width: 100,
    height: 100,
    fill: '#2ecc71',
    stroke: '#27ae60',
    strokeWidth: 2,
    scale: { x: 1.3, y: 1.3 }
  });
  canvas.addElement(rect3);

  const rect4 = Elements.createRect({
    left: 550,
    top: 80,
    width: 100,
    height: 100,
    fill: '#9b59b6',
    stroke: '#8e44ad',
    strokeWidth: 2,
    translate: { x: 20, y: 20 },
    scale: { x: 1.2, y: 1.2 }
  });
  canvas.addElement(rect4);

  const rect5 = Elements.createRect({
    left: 100,
    top: 230,
    width: 100,
    height: 100,
    fill: '#f39c12',
    stroke: '#d68910',
    strokeWidth: 2,
    rotate: 45
  });
  canvas.addElement(rect5);

  const rect6 = Elements.createRect({
    left: 280,
    top: 230,
    width: 100,
    height: 100,
    fill: '#1abc9c',
    stroke: '#16a085',
    strokeWidth: 2,
    rotate: 30
  });
  canvas.addElement(rect6);

  const rect7 = Elements.createRect({
    left: 460,
    top: 230,
    width: 100,
    height: 100,
    fill: '#e67e22',
    stroke: '#d35400',
    strokeWidth: 2,
    rotate: -30
  });
  canvas.addElement(rect7);

  const rect8 = Elements.createRect({
    left: 640,
    top: 230,
    width: 100,
    height: 100,
    fill: '#34495e',
    stroke: '#2c3e50',
    strokeWidth: 2,
    rotate: 90
  });
  canvas.addElement(rect8);

  const rect9 = Elements.createRect({
    left: 100,
    top: 400,
    width: 100,
    height: 100,
    fill: '#00f',
    stroke: '#922b21',
    strokeWidth: 2,
    rotate: 45,
    transformOrigin: { x: 50, y: 50 }
  });
  canvas.addElement(rect9);

  const rect10 = Elements.createRect({
    left: 280,
    top: 400,
    width: 100,
    height: 100,
    fill: '#7d3c98',
    stroke: '#6c3483',
    strokeWidth: 2,
    rotate: 45,
    transformOrigin: { x: 150, y: 50 }
  });
  canvas.addElement(rect10);

  const rect11 = Elements.createRect({
    left: 460,
    top: 400,
    width: 100,
    height: 100,
    fill: '#2874a6',
    stroke: '#1f618d',
    strokeWidth: 2,
    rotate: 45,
    transformOrigin: { x: 50, y: 150 }
  });
  canvas.addElement(rect11);

  const rect12 = Elements.createRect({
    left: 640,
    top: 400,
    width: 100,
    height: 100,
    fill: '#b9770e',
    stroke: '#9a7d0a',
    strokeWidth: 2,
    scale: { x: 1.5, y: 0.5 },
    rotate: 30,
    transformOrigin: { x: 50, y: 50 }
  });
  canvas.addElement(rect12);

  canvas.addElement(Elements.createText({
    left: 160,
    top: 60,
    text: '原始',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 310,
    top: 60,
    text: 'translate',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 465,
    top: 60,
    text: 'scale',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 615,
    top: 60,
    text: 'translate + scale',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 160,
    top: 210,
    text: 'rotate(45)',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 330,
    top: 210,
    text: 'rotate(30)',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 520,
    top: 210,
    text: 'rotate(-30)',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 700,
    top: 210,
    text: 'rotate(90)',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 160,
    top: 380,
    text: 'rotate + origin',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 340,
    top: 380,
    text: 'rotate + origin',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 520,
    top: 380,
    text: 'rotate + origin',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  canvas.addElement(Elements.createText({
    left: 700,
    top: 380,
    text: 'scale + rotate + origin',
    fill: '#666',
    font: '14px "微软雅黑", sans-serif'
  }));

  demosCreated.value.add('transform');
}
</script>

<template>
  <div class="demo-container">
    <div ref="canvasContainerRef" class="canvas-container"></div>
    <div class="toolbar">
      <button class="demo-button" @click="createTransformDemo">Create Transform Demo</button>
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
