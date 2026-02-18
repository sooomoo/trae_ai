<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { createCanvas, Elements, Layout } from './canvas';
import { LayoutType } from './canvas.share';

// Canvas ref
const canvasRef = ref<HTMLCanvasElement | null>(null);
// FPS display
const fps = ref(0);
// Canvas instance
let canvas: any = null;
// Current renderer type
const rendererType = ref<'2d' | 'webgpu'>('webgpu');

onMounted(() => {
  if (!canvasRef.value) return;

  // Create canvas instance
  canvas = createCanvas(canvasRef.value);

  // Initialize canvas (will auto-detect best renderer)
  canvas.init({
    dpr: window.devicePixelRatio,
    width: 1100,
    height: 800,
    rendererType: 'webgpu'
  });

  // Get current renderer type
  rendererType.value = canvas.getRendererType();

  // Set up FPS callback
  canvas.onFPS((newFps: number) => {
    fps.value = newFps;
  });

  // Create elements
  createElements();

  // Start animation
  startAnimation();
});

onUnmounted(() => {
  if (canvas) {
    canvas.destroy();
  }
});

const stressTestElementIds: string[] = [];

function createElements() {
  if (!canvas) return;

  // Create background rectangle
  const background = Elements.createRect({
    left: 0,
    top: 0,
    width: 1100,
    height: 800,
    fill: '#f0f0f0'
  });
  canvas.addElement(background);

  // Create a colored rectangle with rounded corners
  const rect = Elements.createRect({
    id: 'animatedRect',
    left: 100,
    top: 50,
    width: 200,
    height: 100,
    borderRadius: 10,
    fill: '#3498db',
    stroke: '#2980b9',
    strokeWidth: 2
  });
  canvas.addElement(rect);

  // Create text element
  const text = Elements.createText({
    left: 120,
    top: 80,
    text: '内存管理优化',
    fill: '#000',
    maxWidth: 180,
    font: '24px "Ubuntu Sans Mono", "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(text);

  // Create line element
  const line = Elements.createLine({
    left: 0,
    top: 0,
    points: [[400, 30], [600, 180], [700, 80], [500, 280]],
    stroke: '#e74c3c',
    strokeWidth: 3, 
    lineCap: 'round',
    lineJoin: 'round'
  });
  canvas.addElement(line);

  // Create path element
  const path = Elements.createPath({
    left: 50,
    top: 280,
    commands: [
      { type: 'moveTo', params: [0, 0] },
      { type: 'quadraticCurveTo', params: [50, -50, 100, 0] },
      { type: 'quadraticCurveTo', params: [150, 50, 200, 0] }
    ],
    fill: 'none',
    stroke: '#9b59b6',
    strokeWidth: 2,
    closed: false
  });
  canvas.addElement(path);

  // Flex Layout Demo Section
  const flexSectionTitle = Elements.createText({
    left: 100,
    top: 380,
    text: 'Flex Layout Demo',
    fill: '#000',
    font: '18px "Ubuntu Sans Mono", "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(flexSectionTitle);

  // Create flex layout container - row with space-around
  const flexContainerRow = Elements.createRect({
    left: 100,
    top: 410,
    width: 600,
    height: 80,
    fill: '#ecf0f1',
    layout: LayoutType.FLEX,
    layoutOptions: Layout.flex({
      flexDirection: 'row',
      justifyContent: 'space-around',
      alignItems: 'center'
    }),
    children: []
  });
  canvas.addElement(flexContainerRow);

  // Create flex items - row
  for (let i = 0; i < 4; i++) {
    const flexItem = Elements.createRect({
      left: 0,
      top: 0,
      width: 60,
      height: 50,
      fill: `hsl(${i * 90}, 70%, 50%)`,
      borderRadius: 5
    });
    canvas.addElement(flexItem, flexContainerRow.id);
  }

  // Create flex layout container - column with center
  const flexContainerCol = Elements.createRect({
    left: 100,
    top: 510,
    width: 600,
    height: 100,
    fill: '#bdc3c7',
    layout: LayoutType.FLEX,
    layoutOptions: Layout.flex({
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center'
    }),
    children: []
  });
  canvas.addElement(flexContainerCol);

  // Create flex items - column
  const flexColItem1 = Elements.createRect({
    left: 0,
    top: 0,
    width: 100,
    height: 20,
    fill: '#1abc9c',
    borderRadius: 3
  });
  canvas.addElement(flexColItem1, flexContainerCol.id);

  const flexColItem2 = Elements.createRect({
    left: 0,
    top: 0,
    width: 150,
    height: 20,
    fill: '#16a085',
    borderRadius: 3
  });
  canvas.addElement(flexColItem2, flexContainerCol.id);

  const flexColItem3 = Elements.createRect({
    left: 0,
    top: 0,
    width: 120,
    height: 20,
    fill: '#148f77',
    borderRadius: 3
  });
  canvas.addElement(flexColItem3, flexContainerCol.id);

  // Relative Layout Demo Section
  const relativeSectionTitle = Elements.createText({
    left: 800,
    top: 100,
    text: 'Relative Layout Demo',
    fill: '#2c3e50',
    font: '18px "Ubuntu Sans Mono", "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(relativeSectionTitle);

  // Create relative layout container
  const relativeContainer = Elements.createRect({
    left: 780,
    top: 130,
    width: 300,
    height: 450,
    fill: '#d5dbdb',
    layout: LayoutType.RELATIVE,
    layoutOptions: Layout.relative(),
    children: []
  });
  canvas.addElement(relativeContainer);

  // Create relative items
  const relativeItem1 = Elements.createRect({
    id: 'relativeItem1',
    left: 10,
    top: 10,
    width: 80,
    height: 60,
    fill: '#e67e22',
    borderRadius: 5
  });
  canvas.addElement(relativeItem1, relativeContainer.id);

  const relativeItem2 = Elements.createRect({
    left: 110,
    top: 30,
    width: 80,
    height: 60,
    fill: '#d35400',
    borderRadius: 5
  });
  canvas.addElement(relativeItem2, relativeContainer.id);

  const relativeItem3 = Elements.createRect({
    left: 210,
    top: 50,
    width: 80,
    height: 60,
    fill: '#a84300',
    borderRadius: 5
  });
  canvas.addElement(relativeItem3, relativeContainer.id);

  const relativeText1 = Elements.createText({
    id: 'relativeText1',
    left: 30,
    top: 80,
    text: 'Item 1',
    fill: '#000',
    font: '16px "Ubuntu Sans Mono", "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(relativeText1, relativeContainer.id);

  const relativeText2 = Elements.createText({
    left: 130,
    top: 100,
    text: 'Item 2',
    fill: '#000',
    font: '16px "Ubuntu Sans Mono", "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(relativeText2, relativeContainer.id);

  const relativeText3 = Elements.createText({
    left: 230,
    top: 120,
    text: 'Item 3',
    fill: '#000',
    font: '16px "Ubuntu Sans Mono", "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(relativeText3, relativeContainer.id);

  // ============ Layout Animation Demo Section ============
  const layoutAnimSectionTitle = Elements.createText({
    left: 100,
    top: 620,
    text: 'Layout Animation Demo',
    fill: '#2c3e50',
    font: '18px "Ubuntu Sans Mono", "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(layoutAnimSectionTitle);

  const layoutAnimContainer = Elements.createRect({
    id: 'layoutAnimContainer',
    left: 100,
    top: 650,
    width: 400,
    height: 100,
    fill: '#3498db',
    borderRadius: 10,
    layout: LayoutType.FLEX,
    layoutOptions: Layout.flex({
      flexDirection: 'row',
      justifyContent: 'space-around',
      alignItems: 'center'
    }),
    children: []
  });
  canvas.addElement(layoutAnimContainer);

  for (let i = 0; i < 5; i++) {
    const layoutAnimItem = Elements.createRect({
      left: 0,
      top: 0,
      width: 50,
      height: 50,
      fill: `hsl(${i * 72}, 70%, 60%)`,
      borderRadius: 8
    });
    canvas.addElement(layoutAnimItem, layoutAnimContainer.id);

    const layoutAnimText = Elements.createText({
      left: 0,
      top: 0,
      text: `${i + 1}`,
      fill: '#ffffff',
      font: '20px "Ubuntu Sans Mono", "阿里巴巴普惠体 3.0", "Courier New", monospace'
    });
    canvas.addElement(layoutAnimText, layoutAnimContainer.id);
  }

  // ============ Stress Test Section ============
  // const stressContainer = Elements.createRect({
  //   id: 'stressContainer',
  //   left: 0,
  //   top: 0,
  //   width: 1100,
  //   height: 800,
  //   fill: 'transparent',
  //   layout: LayoutType.RELATIVE,
  //   layoutOptions: Layout.relative(),
  //   children: []
  // });
  // canvas.addElement(stressContainer);

  // // Create 2000 rectangles arranged in grid
  // const cols = 50;
  // const rows = 40;
  // const rectWidth = 16;
  // const rectHeight = 16;
  // const spacingX = 2;
  // const spacingY = 2;
  // const startX = 30;
  // const startY = 30;

  // for (let row = 0; row < rows; row++) {
  //   for (let col = 0; col < cols; col++) {
  //     const left = startX + col * (rectWidth + spacingX);
  //     const top = startY + row * (rectHeight + spacingY);
  //     const hue = (col + row) * 10;
      
  //     const stressRect = Elements.createRect({
  //       id: `stressRect_${row}_${col}`,
  //       left,
  //       top,
  //       width: rectWidth,
  //       height: rectHeight,
  //       fill: `hsl(${hue}, 80%, 60%)`,
  //       // borderRadius: 2
  //     });
      
  //     canvas.addElement(stressRect, stressContainer.id);
  //     stressTestElementIds.push(stressRect.id);
  //   }
  // }
}

function startAnimation() {
  if (!canvas) return;

  // Animate main rectangle position (left)
  let mainRectDirection = 1;
  setInterval(() => {
    canvas.animate('animatedRect', 'left', mainRectDirection === 1 ? 100 : 500, mainRectDirection === 1 ? 500 : 100, 2000, 'easeInOutCubic');
    mainRectDirection = mainRectDirection === 1 ? -1 : 1;
  }, 2000);

  // Animate relative item position (top)
  let relativeItemDirection = 1;
  setInterval(() => {
    canvas.animate('relativeItem1', 'top', relativeItemDirection === 1 ? 10 : 150, relativeItemDirection === 1 ? 150 : 10, 1500, 'easeInOutSine');
    canvas.animate('relativeText1', 'top', relativeItemDirection === 1 ? 80 : 220, relativeItemDirection === 1 ? 220 : 80, 1500, 'easeInOutSine');
    relativeItemDirection = relativeItemDirection === 1 ? -1 : 1;
  }, 1500);

  // ============ Layout Animation Demo ============
  let layoutAnimDirection = 1;
  setInterval(() => {
    canvas.animate('layoutAnimContainer', 'left', layoutAnimDirection === 1 ? 100 : 600, layoutAnimDirection === 1 ? 600 : 100, 3000, 'easeInOutCubic');
    layoutAnimDirection = layoutAnimDirection === 1 ? -1 : 1;
  }, 3000);

  // ============ Stress Test Animation ============
  // const cols = 50;
  // const rows = 40;
  // const rectWidth = 16;
  // const rectHeight = 16;
  // const spacingY = 2;
  // const startY = 30;
  // const bounceOffset = 40;
  // let stressTestDirection = 1;

  // function startStressTestAnimation() {
  //   for (let row = 0; row < rows; row++) {
  //     for (let col = 0; col < cols; col++) {
  //       const index = row * cols + col;
  //       const originalTop = startY + row * (rectHeight + spacingY);
  //       const fromTop = stressTestDirection === 1 ? originalTop : originalTop + bounceOffset;
  //       const toTop = stressTestDirection === 1 ? originalTop + bounceOffset : originalTop;
  //       const delay = (row + col) * 20;

  //       setTimeout(() => {
  //         canvas.animate(`stressRect_${row}_${col}`, 'top', fromTop, toTop, 2000, 'easeOutElastic');
  //       }, delay);
  //     }
  //   }

  //   stressTestDirection = stressTestDirection === 1 ? -1 : 1;
  //   setTimeout(startStressTestAnimation, 3000);
  // }

  // // Start stress test after a short delay
  // setTimeout(startStressTestAnimation, 500);
}

function switchRenderer() {
  if (!canvas) return;
  
  const newRendererType = rendererType.value === '2d' ? 'webgpu' : '2d';
  canvas.switchRenderer(newRendererType);
  rendererType.value = newRendererType;
}
</script>

<template>
  <div class="app">
    <h1>Canvas Library Demo</h1>
    <div class="fps-display">FPS: {{ fps }}</div>
    <div class="renderer-display">Renderer: {{ rendererType }}</div>
    <button class="switch-button" @click="switchRenderer">Switch Renderer</button>
    <canvas ref="canvasRef" width="1100" height="800"></canvas>
    <div class="instructions">
      <h2>Features Demonstrated:</h2>
      <ul>
        <li>Rectangle with rounded corners and stroke</li>
        <li>Text with automatic wrapping</li>
        <li>Multi-segment line with round caps</li>
        <li>Quadratic curve path</li>
        <li>Flex Layout (row and column with different justifications)</li>
        <li>Relative Layout (explicit left/top positioning)</li>
        <li>Layout Animation (container moves, children follow)</li>
        <li>Animation with easing functions</li>
        <li>Real-time FPS display</li>
        <li>WebGPU and Canvas 2D renderer support</li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.app {
  font: 18px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  max-width: 1000px;
  margin: 0 auto;
  padding: 20px;
  position: relative;
}

h1 {
  text-align: center;
  color: #333;
}

canvas {
  border: 1px solid #ddd;
  background-color: #f0f0f0;
  display: block;
  margin: 20px auto;
  width: 1100px;
  height: 800px;
}

.fps-display {
  position: absolute;
  top: 20px;
  right: 20px;
  background-color: rgba(0, 0, 0, 0.7);
  color: white;
  padding: 10px 15px;
  border-radius: 5px;
  font-weight: bold;
}

.renderer-display {
  position: absolute;
  top: 60px;
  right: 20px;
  background-color: rgba(0, 0, 0, 0.7);
  color: white;
  padding: 10px 15px;
  border-radius: 5px;
  font-weight: bold;
}

.switch-button {
  position: absolute;
  top: 100px;
  right: 20px;
  background-color: #3498db;
  color: white;
  border: none;
  padding: 10px 20px;
  border-radius: 5px;
  cursor: pointer;
  font-weight: bold;
  transition: background-color 0.3s;
}

.switch-button:hover {
  background-color: #2980b9;
}

.instructions {
  margin-top: 30px;
  background-color: #f9f9f9;
  padding: 20px;
  border-radius: 5px;
}

h2 {
  color: #555;
  margin-top: 0;
}

ul {
  line-height: 1.6;
  color: #666;
}
</style>
