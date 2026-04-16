<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { Canvas, RectElement, TextElement, LineElement, PathElement, ImageElement, RichTextElement, GroupElement, parseRichText, FlexGroupElement } from './canvas/canvas';
import { CanvasContainer } from './canvas/canvas.container';

// Canvas ref
const canvasContainerRef = ref<HTMLDivElement | null>(null);
// FPS display
// Canvas instance
let canvas: Canvas | null = null;
// Canvas container
let canvasContainer: CanvasContainer | null = null;
// Current renderer type
const rendererType = ref<'2d' | 'webgpu'>('2d');
// Track which demos are created
const demosCreated = ref<Set<string>>(new Set());

onMounted(() => {
  if (!canvasContainerRef.value) return;

  // Create canvas container
  canvasContainer = new CanvasContainer(canvasContainerRef.value);

  // Create canvas instance based on container size
  canvas = canvasContainer.canvas;

  canvas.addEventListener('click', (_event) => {
    console.log('click', _event);
  });

  canvas.addEventListener('mouseenter', (_event) => {
  });

  canvas.addEventListener('mouseleave', (_event) => {
  });
  canvas.canvas.addEventListener('wheel', (evt: WheelEvent) => {
    if (evt.ctrlKey) {
      evt.preventDefault();
      canvas?.zoomByMouseWheel(evt);
    }
  });

  // // 网格背景
  // for (let x = 0; x < canvas.width; x += 20) {
  //   const line = new LineElement({
  //     id: `linex-${x}`,
  //     points: [[x, 0], [x, canvas.height]],
  //     stroke: '#f0f0f0',
  //     strokeWidth: 1
  //   })
  //   canvas.addElement(line, 'background');
  // }
  // for (let y = 0; y < canvas.height; y += 20) {
  //   const line = new LineElement({
  //     id: `liney-${y}`,
  //     points: [[0, y], [canvas.width, y]],
  //     stroke: '#f0f0f0',
  //     strokeWidth: 1
  //   })
  //   canvas.addElement(line, 'background');
  // }
});

onUnmounted(() => {
  if (canvasContainer) {
    canvasContainer.destroy();
  }
});


function createBasicDemo() {
  if (!canvas || demosCreated.value.has('basic')) return;

  const groupChildVisibleCheck = new TextElement({
    left: 1100,
    top: 460,
    text: 'Group Child Visible Check',
    color: '#000',
  });

  canvas.addElement(groupChildVisibleCheck);

  const group = new GroupElement({ 
    left: 1100,
    top: 500,
    width: 200,
    height: 200,
    fill: '#f0f0f0',
  });
  console.log(group);
  canvas.addElement(group);
  const child1 = new GroupElement({ 
    id: 'child1',
    left: 100,
    top: 100,
    width: 200,
    height: 200,
    fill: '#00f',
  });
  group.addChild(child1);
  const child2 = new GroupElement({ 
    id: 'child2',
    left: 205,
    top: 10,
    width: 200,
    height: 200,
    fill: '#0f0',
  });
  group.addChild(child2);
// return
  // RichText Demo
  const richTextTitle = new TextElement({
    left: 1100,
    top: 0,
    text: 'RichText Demo',
    color: '#000',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(richTextTitle);

  const richTextHtml = `这是普通文本<b>这是加粗文本</b>，<i>这是斜体</i>，<u>这是下划线</u>，<s>这是删除线</s>，
<span style="color: red">这是红色</span>，<span style="background: pink">这是黄色背景</span>，
<span style="font-size: 40px">大字体</span>，<span style="font-weight: bold;font-size: 20px">粗体</span>，<span style="font-style: italic;">斜体</span>

PostgreSQL 是一个强大的开源对象关系型数据库系统。它使用并扩展了 SQL 语言，并结合了大量功能，能够安全地存储和扩展最复杂的数据工作负载。PostgreSQL 的起源可以追溯到 1986 年，当时它还是加州大学伯克利分校 POSTGRES 项目的一部分；其核心代码库至今已持续活跃开发近 40 年。`;

  const segments = parseRichText(richTextHtml);
  console.log('Parsed segments:', segments);

  const richText = new RichTextElement({
    left: 1100,
    top: 50,
    width: 292,
    segments: segments,
    color: '#000',
    lineGap: 6,
    textBaseline: 'bottom',
  });
  canvas.addElement(richText);
  // return

  // Create a colored rectangle with rounded corners
  const animatedRect = new RectElement({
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
  canvas.addElement(animatedRect);
  animatedRect.animate('left', 100, 500, 2000, 'easeInOutCubic', true, true);

  const rect2 = new RectElement({
    left: 120,
    top: 80,
    width: 200,
    height: 100,
    borderRadius: 10,
    fill: '#f0f0f0',
    stroke: '#0f0',
    strokeWidth: 1,
    lineDash: [5, 5]
  });
  canvas.addElement(rect2);
  // Create text element
  const text = new TextElement({
    left: 120,
    top: 80,
    width: 200,
    text: '更关键的是揭示出多鳃鱼😊😊😂🤣目从半埋藏向表层底栖生活方式演化的重要过渡',
    color: '#000',
    maxLines: 2,
    font: '14px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(text);


  // Create text element
  const text3 = new TextElement({
    left: 60,
    top: 320,
    width: 290,
    text: '研究团队通过对多件保存完好的头甲化石进行详细的形态学研究和系统发育分析，确定了短耳鸮甲鱼的一系列形态特征，展现出其"镶嵌演化"模式：既保留了最原始多鳃鱼类的特征，又具备进步类群和多鳃鱼科的典型特征，同时还具有原始盔甲鱼类大庸鱼科特有的短耳状翼角',
    color: '#000',
    maxLines: 3,
    font: '14px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(text3);

  const text2 = new TextElement({
    left: 126,
    top: 186,
    width: 188,
    text: 'TypeScript 在构建过程中发现并修复了以下问题',
    color: '#000',
    stroke: '#f00',
    strokeWidth: 1,
    font: '24px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(text2);

  // Text with fontWeight, fontStyle and textDecoration demo
  const fontStyleTitle = new TextElement({
    left: 826,
    top: 230,
    text: 'Font Styles Demo',
    color: '#2c3e50',
    fontSize: 18
  });
  canvas.addElement(fontStyleTitle);

  const boldText = new TextElement({
    left: 826,
    top: 260,
    text: 'Bold Text - 粗体文字',
    color: '#000000',
    fontSize: 16,
    fontWeight: 'bold'
  });
  canvas.addElement(boldText);

  const italicText = new TextElement({
    left: 826,
    top: 285,
    text: 'Italic Text - 斜体文字',
    color: '#000000',
    fontSize: 16,
    fontStyle: 'italic'
  });
  canvas.addElement(italicText);

  const boldItalicText = new TextElement({
    left: 826,
    top: 310,
    text: 'Bold Italic Text - 粗斜体',
    color: '#000000',
    fontSize: 16,
    fontWeight: 'bold',
    fontStyle: 'italic'
  });
  canvas.addElement(boldItalicText);

  const underlineText = new TextElement({
    left: 826,
    top: 335,
    text: 'Underline Text - 下划线',
    color: '#000000',
    fontSize: 16,
    textDecoration: 'underline',
    textDecorationColor: '#e74c3c',
    textDecorationWidth: 1
  });
  canvas.addElement(underlineText);

  const lineThroughText = new TextElement({
    left: 826,
    top: 360,
    text: 'Line-through Text - 删除线',
    color: '#000000',
    fontSize: 16,
    textDecoration: 'line-through',
    textDecorationColor: '#e74c3c',
    textDecorationWidth: 1
  });
  canvas.addElement(lineThroughText);

  const overlineText = new TextElement({
    left: 826,
    top: 385,
    text: 'Overline Text - 上划线',
    color: '#000000',
    fontSize: 16,
    textDecoration: 'overline',
    textDecorationColor: '#e74c3c',
    textDecorationWidth: 1
  });
  canvas.addElement(overlineText);

  // Vertical align demo
  const vaTitle = new TextElement({
    left: 100,
    top: 830,
    text: 'Vertical Align Demo',
    color: '#2c3e50',
    fontSize: 18,
    verticalAlign: 'top'
  });
  canvas.addElement(vaTitle);
  const vaTop = new RectElement({
    left: 100,
    top: 850,
    width: 120,
    height: 60,
    fill: '#e74c3c',
    stroke: '#c0392b',
    strokeWidth: 1
  });
  canvas.addElement(vaTop);
  const vaTopText = new TextElement({
    left: 100,
    top: 850,
    text: 'Top',
    color: '#000',
    fontSize: 14,
    lineHeight: 14,
    width: 120,
    height: 60,
    verticalAlign: 'top',
    textAlign: 'center'
  });
  canvas.addElement(vaTopText);


  const vaMiddle = new RectElement({
    left: 250,
    top: 850,
    width: 120,
    height: 60,
    fill: '#3498db',
    stroke: '#2980b9',
    strokeWidth: 1
  });
  canvas.addElement(vaMiddle);
  const vaMiddleText = new TextElement({
    left: 250,
    top: 850,
    text: 'Middle',
    color: '#000',
    fontSize: 14,
    lineHeight: 14,
    width: 120,
    height: 60,
    verticalAlign: 'middle',
    textAlign: 'left'
  });
  canvas.addElement(vaMiddleText);

  const vaBottom = new RectElement({
    left: 450,
    top: 850,
    width: 120,
    height: 60,
    fill: '#2ecc71',
    stroke: '#27ae60',
    strokeWidth: 1
  });
  canvas.addElement(vaBottom);
  const vaBottomText = new TextElement({
    left: 450,
    top: 850,
    text: 'Bottom',
    color: '#000',
    fontSize: 14,
    lineHeight: 14,
    width: 120,
    height: 60,
    verticalAlign: 'bottom',
    textAlign: 'right'
  });
  canvas.addElement(vaBottomText);

  // Create line element
  const line = new LineElement({
    left: 0,
    top: 0,
    points: [[400, 30], [600, 150], [700, 80], [500, 250]],
    stroke: '#e74c3c',
    strokeWidth: 3,
    lineDash: [5, 5],
    // lineCap: 'round',
    // lineJoin: 'round', 
    lineDashOffset: 10,
    miterLimit: 10
  });
  canvas.addElement(line);
  line.animate("lineDashOffset", 0, -10, 500, 'linear', false, true);

  // Create path element
  const path = new PathElement({
    left: 750,
    top: 100,
    data: 'M 0 0 Q 50 -50 100 0 Q 150 50 200 0',
    stroke: '#9b59b6',
    strokeWidth: 2,
    lineDash: [4, 8]
  });
  canvas.addElement(path);
  path.animate("lineDashOffset", 0, -12, 500, 'linear', false, true);

  // Create image element - 使用图片原始尺寸
  const image1 = new ImageElement({
    left: 400,
    top: 280,
    src: '/vite.svg'
  });
  canvas.addElement(image1);

  // Create image element - 指定固定尺寸
  const image2 = new ImageElement({
    left: 520,
    top: 280,
    src: '/vite.svg',
    width: 80,
    height: 80,
    objectFit: 'contain'
  });
  canvas.addElement(image2);

  // Create image element - 只指定宽度，高度自动按比例计算
  const image3 = new ImageElement({
    left: 620,
    top: 280,
    src: '/vite.svg',
    width: 120
  });
  canvas.addElement(image3);

  // 9-Slice Image Demo Section - 使用带边框的图片展示九宫格效果
  const nineSliceSectionTitle = new TextElement({
    left: 400,
    top: 400,
    text: '9-Slice Scaling Demo',
    color: '#2c3e50',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(nineSliceSectionTitle);

  // 普通图片（未使用九宫格）
  const normalImage = new ImageElement({
    left: 400,
    top: 430,
    src: '/round.svg',
    width: 80,
    height: 80
  });
  canvas.addElement(normalImage);

  // 九宫格图片 - 保持角落不变，中间拉伸
  const nineSliceImage = new ImageElement({
    left: 500,
    top: 430,
    src: '/round.svg',
    width: 160,
    height: 160,
    slice: {
      left: 10,
      top: 10,
      right: 10,
      bottom: 10
    }
  });
  canvas.addElement(nineSliceImage);

  // 更大尺寸的九宫格图片
  const nineSliceImageLarge = new ImageElement({
    left: 680,
    top: 430,
    src: '/round.svg',
    width: 300,
    height: 200,
    slice: {
      left: 10,
      top: 10,
      right: 10,
      bottom: 10
    }
  });
  canvas.addElement(nineSliceImageLarge);

  // Color Animation Demo Section
  const colorAnimSectionTitle = new TextElement({
    left: 50,
    top: 450,
    text: 'Color Animation Demo',
    color: '#2c3e50',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(colorAnimSectionTitle);

  const colorAnimRect1 = new RectElement({
    id: 'colorAnimRect1',
    left: 50,
    top: 490,
    width: 100,
    height: 60,
    borderRadius: 8,
    fill: '#3498db'
  });
  canvas.addElement(colorAnimRect1);

  const colorAnimRect2 = new RectElement({
    id: 'colorAnimRect2',
    left: 180,
    top: 490,
    width: 100,
    height: 60,
    borderRadius: 8,
    fill: '#e74c3c'
  });
  canvas.addElement(colorAnimRect2);

  const colorAnimRect3 = new RectElement({
    id: 'colorAnimRect3',
    left: 310,
    top: 490,
    width: 100,
    height: 60,
    borderRadius: 8,
    fill: '#2ecc71'
  });
  canvas.addElement(colorAnimRect3);

  const colorAnimRect4 = new RectElement({
    id: 'colorAnimRect4',
    left: 440,
    top: 490,
    width: 100,
    height: 60,
    borderRadius: 8,
    fill: '#f39c12'
  });
  canvas.addElement(colorAnimRect4);

  const colorAnimText = new TextElement({
    left: 50,
    top: 570,
    text: 'Fill Color Animation',
    color: '#7f8c8d',
    font: '14px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(colorAnimText);

  // canvas.animate('colorAnimRect1', 'fill', '#3498db', '#e74c3c', 1500, 'easeInOutQuad', true, true);
  // canvas.animate('colorAnimRect2', 'fill', '#e74c3c', '#9b59b6', 1500, 'easeInOutQuad', true, true);
  // canvas.animate('colorAnimRect3', 'fill', '#2ecc71', '#3498db', 1500, 'easeInOutQuad', true, true);
  // canvas.animate('colorAnimRect4', 'fill', '#f39c12', '#1abc9c', 1500, 'easeInOutQuad', true, true);

  // Clip Demo Section
  const clipSectionTitle = new TextElement({
    left: 50,
    top: 620,
    text: 'Clip Demo',
    color: '#2c3e50',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clipSectionTitle);

  // Clip with rect - 使用矩形裁剪
  const clipRectBg = new RectElement({
    left: 50,
    top: 660,
    width: 100,
    height: 100,
    fill: '#ecf0f1',
    stroke: '#bdc3c7',
    strokeWidth: 2
  });
  canvas.addElement(clipRectBg);

  const clipRectContent = new RectElement({
    left: 50,
    top: 660,
    width: 120,
    height: 120,
    fill: '#3498db',
    clip: {
      type: 'rect',
      x: 5,
      y: 5,
      width: 80,
      height: 80
    }
  });
  canvas.addElement(clipRectContent);

  const clipRectText = new TextElement({
    left: 50,
    top: 770,
    text: 'Rect Clip',
    color: '#7f8c8d',
    font: '12px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clipRectText);

  // Clip with roundedRect - 使用圆角矩形裁剪
  const clipRoundedRectBg = new RectElement({
    left: 180,
    top: 660,
    width: 100,
    height: 100,
    fill: '#ecf0f1',
    stroke: '#bdc3c7',
    strokeWidth: 2
  });
  canvas.addElement(clipRoundedRectBg);

  const clipRoundedRectContent = new RectElement({
    left: 170,
    top: 650,
    width: 120,
    height: 120,
    fill: '#e74cfc',
    clip: {
      type: 'roundedRect',
      x: 10,
      y: 15,
      width: 80,
      height: 80,
      borderRadius: 10
    }
  });
  canvas.addElement(clipRoundedRectContent);

  const clipRoundedRectText = new TextElement({
    left: 180,
    top: 770,
    text: 'RoundedRect Clip',
    color: '#7f8c8d',
    font: '12px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clipRoundedRectText);

  // Clip with path - 使用路径裁剪
  const clipPathBg = new RectElement({
    left: 310,
    top: 660,
    width: 100,
    height: 100,
    fill: '#ecf0f1',
    stroke: '#bdc3c7',
    strokeWidth: 2
  });
  canvas.addElement(clipPathBg);

  const clipPathContent = new RectElement({
    left: 300,
    top: 650,
    width: 120,
    height: 120,
    fill: '#2ecc71',
    clip: {
      type: 'path',
      data: 'M 60 10 L 110 50 L 90 110 L 30 110 L 10 50 Z',
      fillRule: 'evenodd'
    }
  });
  canvas.addElement(clipPathContent);

  const clipPathText = new TextElement({
    left: 310,
    top: 770,
    text: 'Path Clip',
    color: '#7f8c8d',
    font: '12px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clipPathText);

  // Clip with complex path (circle)
  const clipCircleBg = new RectElement({
    left: 440,
    top: 660,
    width: 100,
    height: 100,
    fill: '#ecf0f1',
    stroke: '#bdc3c7',
    strokeWidth: 2
  });
  canvas.addElement(clipCircleBg);

  const clipCircleContent = new RectElement({
    left: 430,
    top: 650,
    width: 120,
    height: 120,
    fill: '#9b59b6',
    clip: {
      type: 'path',
      data: 'M 20 60 A 40 30 0 1 1 100 60 A 40 30 0 1 1 20 60 Z'
    }
  });
  canvas.addElement(clipCircleContent);

  const clipCircleText = new TextElement({
    left: 440,
    top: 770,
    text: 'Circle Clip',
    color: '#7f8c8d',
    font: '12px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clipCircleText);

  // fillRule comparison demo - 使用蝴蝶结形状展示 nonzero vs evenodd
  const fillRuleTitle = new TextElement({
    left: 560,
    top: 650,
    text: 'fillRule 对比 (蝴蝶结)',
    color: '#7f8c8d',
    font: '12px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(fillRuleTitle);

  // Nonzero fillRule - 蝴蝶结（真正自交）
  const nonzeroBg = new RectElement({
    left: 560,
    top: 670,
    width: 100,
    height: 100,
    fill: '#f00'
  });
  canvas.addElement(nonzeroBg);

  const nonzeroPath = new PathElement({
    left: 560,
    top: 670,
    data: 'M 0 50 L 50 0 L 100 50 L 50 100 Z',
    fill: '#3498db',
    fillRule: 'nonzero'
  });
  canvas.addElement(nonzeroPath);

  const nonzeroText = new TextElement({
    left: 560,
    top: 780,
    text: 'nonzero',
    color: '#7f8c8d',
    font: '12px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(nonzeroText);

  // Evenodd fillRule - 蝴蝶结（真正自交）
  const evenoddBg = new RectElement({
    left: 680,
    top: 670,
    width: 100,
    height: 100,
    fill: '#f00'
  });
  canvas.addElement(evenoddBg);

  const evenoddPath = new PathElement({
    left: 680,
    top: 670,
    data: 'M 0 50 L 50 0 L 100 50 L 50 100 Z',
    fill: '#0f0',
    fillRule: 'evenodd'
  });
  canvas.addElement(evenoddPath);

  const evenoddText = new TextElement({
    left: 680,
    top: 780,
    text: 'evenodd',
    color: '#7f8c8d',
    font: '12px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(evenoddText);


  demosCreated.value.add('basic');
}

function createFlexDemo() {
  if (!canvas || demosCreated.value.has('flex')) return;

  // Flex Layout Demo Section
  const flexSectionTitle = new TextElement({
    left: 100,
    top: 380,
    text: 'Flex Layout Demo',
    color: '#000',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(flexSectionTitle);

  // Create flex layout container - row with space-around
  const flexContainerRow = new FlexGroupElement({
    left: 100,
    top: 410,
    width: 600,
    height: 80,
    fill: '#333',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center'
  });
  canvas.addElement(flexContainerRow);

  // Create flex items - row
  for (let i = 0; i < 4; i++) {
    const flexItem = new RectElement({
      left: 0,
      top: 0,
      width: 60,
      height: 50,
      // fill: `hsl(${i * 90}, 70%, 50%)`,
    fill: '#1abc9c',
      borderRadius: 5
    });
    flexContainerRow.addChild(flexItem);
  }

  // Create flex layout container - column with center
  const flexContainerCol = new FlexGroupElement({
    left: 100,
    top: 510,
    width: 600,
    height: 100,
    fill: '#bdc3c7',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center'
  });
  canvas.addElement(flexContainerCol);

  // Create flex items - column
  const flexColItem1 = new RectElement({
    left: 0,
    top: 0,
    width: 100,
    height: 20,
    fill: '#1abc9c',
    borderRadius: 3
  });
  flexContainerCol.addChild(flexColItem1);

  const flexColItem2 = new RectElement({
    left: 0,
    top: 0,
    width: 150,
    height: 20,
    fill: '#16a085',
    borderRadius: 3
  });
  flexContainerCol.addChild(flexColItem2);

  const flexColItem3 = new RectElement({
    left: 0,
    top: 0,
    width: 120,
    height: 20,
    fill: '#148f77',
    borderRadius: 3
  });
  flexContainerCol.addChild(flexColItem3);

  demosCreated.value.add('flex');
}

function createRelativeDemo() {
  if (!canvas || demosCreated.value.has('relative')) return;

  // Create relative layout container
  const relativeContainer = new GroupElement({
    left: 780,
    top: 130,
    width: 300,
    height: 450,
    fill: '#d5dbdb',
    children: []
  });
  canvas.addElement(relativeContainer);

  // Create relative items
  const relativeItem1 = new RectElement({
    id: 'relativeItem1',
    left: 10,
    top: 10,
    width: 80,
    height: 60,
    fill: '#e67e22',
    borderRadius: 5
  });
  relativeContainer.addChild(relativeItem1);

  relativeItem1.animate('top', 10, 150, 1500, 'easeInOutSine', true, true);

  // const relativeItem2 = new RectElement({
  //   left: 110,
  //   top: 30,
  //   width: 80,
  //   height: 60,
  //   fill: '#d35400',
  //   borderRadius: 5
  // });
  // relativeContainer.addChild(relativeItem2);

  // const relativeItem3 = new RectElement({
  //   left: 210,
  //   top: 50,
  //   width: 80,
  //   height: 60,
  //   fill: '#a84300',
  //   borderRadius: 5
  // });
  // relativeContainer.addChild(relativeItem3);

  // const relativeText1 = new TextElement({
  //   id: 'relativeText1',
  //   left: 30,
  //   top: 80,
  //   text: 'Item 1',
  //   color: '#000',
  //   font: '16px  "阿里巴巴普惠体 3.0", "Courier New", monospace'
  // });
  // relativeContainer.addChild(relativeText1);
  // relativeText1.animate('top', 80, 220, 1500, 'easeInOutSine', true, true);

  // const relativeText2 = new TextElement({
  //   left: 130,
  //   top: 100,
  //   text: 'Item 2',
  //   color: '#000',
  //   font: '16px  "阿里巴巴普惠体 3.0", "Courier New", monospace'
  // });
  // relativeContainer.addChild(relativeText2);

  // const relativeText3 = new TextElement({
  //   left: 230,
  //   top: 120,
  //   text: 'Item 3',
  //   color: '#000',
  //   font: '16px  "阿里巴巴普惠体 3.0", "Courier New", monospace'
  // });
  // relativeContainer.addChild(relativeText3);

  demosCreated.value.add('relative');
}

function createAnimationDemo() {
  if (!canvas || demosCreated.value.has('animation')) return;

  // Layout Animation Demo Section
  const layoutAnimSectionTitle = new TextElement({
    left: 100,
    top: 620,
    text: 'Layout Animation Demo',
    color: '#2c3e50',
    font: '18px  "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(layoutAnimSectionTitle);

  const layoutAnimContainer = new FlexGroupElement({
    id: 'layoutAnimContainer',
    left: 100,
    top: 650,
    width: 400,
    height: 100,
    fill: '#3498db',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'nowrap'
  });
  canvas.addElement(layoutAnimContainer);

  for (let i = 0; i < 5; i++) {
    const layoutAnimItem = new RectElement({
      left: 0,
      top: 0,
      width: 50,
      height: 50,
      fill: `hsl(${i * 72}, 70%, 60%)`,
      borderRadius: 8
    });
    layoutAnimContainer.addChild(layoutAnimItem);

    const layoutAnimText = new TextElement({
      left: 0,
      top: 0,
      text: `${i + 1}`,
      color: '#ffffff',
      font: '20px  "阿里巴巴普惠体 3.0", "Courier New", monospace'
    });
    layoutAnimContainer.addChild(layoutAnimText);
  }

  layoutAnimContainer.animate('left', 100, 600, 3000, 'easeInOutCubic', true, true);
  demosCreated.value.add('animation');
}

function createEventDemo() {
  if (!canvas || demosCreated.value.has('event')) return;

  // const eventSectionTitle = new TextElement({
  //   left: 600,
  //   top: 50,
  //   text: 'Event Demo - Click, Hover',
  //   color: '#2c3e50',
  //   font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  // });
  // canvas.addElement(eventSectionTitle);

  const eventRect = new FlexGroupElement({
    id: 'eventRect',
    left: 600,
    top: 80,
    width: 200,
    height: 100,
    fill: '#3498db',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'nowrap',
    borderRadius: 10
  });
  canvas.addElement(eventRect);

  const eventText = new TextElement({
    text: 'Click Me!',
    color: '#f00',
  });
  eventRect.addChild(eventText);

  canvas.addEventListener('click', (event) => {
    console.log(event);

    if (event.element.id === 'eventRect') {
      eventRect.update({ fill: '#e74c3c' });
      eventText.update({ text: 'Clicked!' });
    }
  });

  canvas.addEventListener('mouseenter', (event) => {
    if (event.element.id === 'eventRect') {
      eventRect.update({ fill: '#2ecc71' });
    }
  });

  canvas.addEventListener('mouseleave', (event) => {
    if (event.element.id === 'eventRect') {
      eventRect.update({ fill: '#3498db' });
    }
  });

  demosCreated.value.add('event');
}

function createClearDemo() {
  if (!canvas || demosCreated.value.has('clear')) return;

  const clearSectionTitle = new TextElement({
    left: 50,
    top: 750,
    text: 'Clear Demo - Click button to clear all elements',
    color: '#2c3e50',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clearSectionTitle);

  const clearButton = new GroupElement({
    id: 'clearButton',
    left: 50,
    top: 790,
    width: 150,
    height: 40,
    borderRadius: 8,
    fill: '#e74c3c'
  });
  canvas.addElement(clearButton);

  const clearButtonText = new TextElement({
    left: 85,
    top: 798,
    text: 'Clear All',
    color: '#ffffff',
    font: '16px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  clearButton.addChild(clearButtonText);

  const addButton = new GroupElement({
    id: 'addButton',
    left: 220,
    top: 790,
    width: 150,
    height: 40,
    borderRadius: 8,
    fill: '#3498db'
  });
  canvas.addElement(addButton);

  const addButtonText = new TextElement({
    left: 255,
    top: 798,
    text: 'Add Elements',
    color: '#ffffff',
    font: '16px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  addButton.addChild(addButtonText);

  canvas.addEventListener('click', (event) => {
    if (event.element.id === 'clearButton') {
      canvas?.clearAllElements();
      demosCreated.value.clear();
      demosCreated.value.add('clear');
    } else if (event.element.id === 'addButton') {
      createBasicDemo();
      createFlexDemo();
    }
  });

  demosCreated.value.add('clear');
}

function startAnimations() {
  if (!canvas) return;
}

function createAllDemos() {
  createBasicDemo();
  createFlexDemo();
  createRelativeDemo();
  createAnimationDemo();
  createEventDemo();
  createClearDemo();
  startAnimations();
}

let stressTestIntervals: number[] = [];
const stressTestElementIds: string[] = [];

function createStressTest() {
  if (!canvas || demosCreated.value.has('stress')) return;

  // const elementCount = 200;

  // for (let i = 0; i < elementCount; i++) {
  //   const id = `stress_${Date.now()}_${i}`;
  //   const size = 20 + Math.random() * 30;
  //   const x = Math.random() * 1000;
  //   const y = Math.random() * 700;

  //   const rect = new RectElement({
  //     id,
  //     left: x,
  //     top: y,
  //     width: size,
  //     height: size,
  //     borderRadius: Math.random() * 5,
  //     fill: `hsl(${Math.random() * 360}, 70%, 50%)`,
  //     stroke: `hsl(${Math.random() * 360}, 70%, 40%)`,
  //     strokeWidth: 1 + Math.random() * 2
  //   });

  //   canvas.addElement(rect);
  //   stressTestElementIds.push(id);

  //   const duration = 1000 + Math.random() * 2000;
  //   const easings = ['linear', 'easeIn', 'easeOut', 'easeInOut', 'easeInQuad', 'easeOutQuad', 'easeInOutQuad', 'easeInCubic', 'easeOutCubic', 'easeInOutCubic'] as const;
  //   const ease = easings[Math.floor(Math.random() * easings.length)];

  //   let currentX = x;
  //   let currentY = y;

  //   const startAnimation = () => {
  //     const nextX = Math.random() * 1000;
  //     const nextY = Math.random() * 700;

  //     canvas.animate(id, 'left', currentX, nextX, duration, ease);
  //     canvas.animate(id, 'top', currentY, nextY, duration, ease);

  //     currentX = nextX;
  //     currentY = nextY;
  //   };

  //   startAnimation();
  //   const intervalId = window.setInterval(startAnimation, duration);
  //   stressTestIntervals.push(intervalId);
  // }

  const stressContainer = new GroupElement({
    id: 'stressContainer',
    left: -1500,
    top: 0,
    width: 1100,
    height: 800,
    fill: 'transparent',
    children: []
  });
  canvas.addElement(stressContainer);

  // Create 2000 rectangles arranged in grid
  const cols = 30;
  const rows = 30;
  const rectWidth = 30;
  const rectHeight = 30;
  const spacingX = 5;
  const spacingY = 5;
  const startX = 10;
  const startY = 10;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const left = startX + col * (rectWidth + spacingX);
      const top = startY + row * (rectHeight + spacingY);
      const hue = (col + row) * 10;

      // 绘制缓存图片的多少，会影响帧率
      // hue % 100，超过100 ，帧率就会下降
      const stressRect = new RectElement({
        id: `stressRect_${row}_${col}`,
        left,
        top,
        width: rectWidth,
        height: rectHeight,
        fill: `rgba(${hue % 100 + 100}, 100, 100)`, //`hsl(${hue % 360}, 80%, 60%)`, 
        borderRadius: 4,
      });

      stressContainer.addChild(stressRect);
      stressTestElementIds.push(stressRect.id);
    }
  }

  const bounceOffset = 20;
  let stressTestDirection = 1;


  function startNineSliceStressAnimation() {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const originalTop = startY + row * (rectHeight + spacingY);
        const fromTop = stressTestDirection === 1 ? originalTop : originalTop + bounceOffset;
        const toTop = stressTestDirection === 1 ? originalTop + bounceOffset : originalTop;
        const delay = (row + col) * 10;

        setTimeout(() => {
          canvas?.animate(`stressRect_${row}_${col}`, 'top', fromTop, toTop, 1500, 'easeOutElastic');
        }, delay);
      }
    }

    stressTestDirection = stressTestDirection === 1 ? -1 : 1;
    setTimeout(startNineSliceStressAnimation, 2500);
  }

  setTimeout(startNineSliceStressAnimation, 500);

  demosCreated.value.add('stress');
}

function stopStressTest() {
  for (const intervalId of stressTestIntervals) {
    clearInterval(intervalId);
  }
  stressTestIntervals.length = 0;

  for (const id of stressTestElementIds) {
    canvas?.removeElement(id);
  }
  stressTestElementIds.length = 0;

  demosCreated.value.delete('stress');
}

let nineSliceStressElementIds: string[] = [];

function createNineSliceStressTest() {
  if (!canvas || demosCreated.value.has('nineSliceStress')) return;

  const cols = 30;
  const rows = 30;
  const rectWidth = 30;
  const rectHeight = 30;
  const spacingX = 5;
  const spacingY = 5;
  const startX = 10;
  const startY = 10;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const left = startX + col * (rectWidth + spacingX);
      const top = startY + row * (rectHeight + spacingY);

      const nineSliceImage = new ImageElement({
        id: `nineSliceStress_${row}_${col}`,
        left,
        top,
        src: '/round_sm.svg',
        width: rectWidth,
        height: rectHeight,
        slice: {
          left: 6,
          top: 6,
          right: 6,
          bottom: 6
        }
      });

      canvas.addElement(nineSliceImage);
      nineSliceStressElementIds.push(nineSliceImage.id);
    }
  }

  const bounceOffset = 20;
  let nineSliceStressDirection = 1;

  function startNineSliceStressAnimation() {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const originalTop = startY + row * (rectHeight + spacingY);
        const fromTop = nineSliceStressDirection === 1 ? originalTop : originalTop + bounceOffset;
        const toTop = nineSliceStressDirection === 1 ? originalTop + bounceOffset : originalTop;
        const delay = (row + col) * 10;

        setTimeout(() => {
          canvas?.animate(`nineSliceStress_${row}_${col}`, 'top', fromTop, toTop, 1500, 'easeOutElastic');
        }, delay);
      }
    }

    nineSliceStressDirection = nineSliceStressDirection === 1 ? -1 : 1;
    setTimeout(startNineSliceStressAnimation, 2500);
  }

  setTimeout(startNineSliceStressAnimation, 500);

  demosCreated.value.add('nineSliceStress');
}

function stopNineSliceStressTest() {
  for (const id of nineSliceStressElementIds) {
    canvas?.removeElement(id);
  }
  nineSliceStressElementIds.length = 0;

  demosCreated.value.delete('nineSliceStress');
}
</script>

<template>
  <div class="demo">
    <h1>Canvas Library Demo</h1>
    <div class="renderer-display">Renderer: {{ rendererType }}</div>

    <div class="demo-buttons">
      <button class="demo-button" @click="createBasicDemo">Create Basic Demo</button>
      <button class="demo-button" @click="createFlexDemo">Create Flex Demo</button>
      <button class="demo-button" @click="createRelativeDemo">Create Relative Demo</button>
      <button class="demo-button" @click="createAnimationDemo">Create Animation Demo</button>
      <button class="demo-button" @click="createEventDemo">Create Event Demo</button>
      <button class="demo-button create-all" @click="createAllDemos">Create All Demos</button>
      <button class="demo-button stress-test" @click="createStressTest">Start Stress Test</button>
      <button class="demo-button stop-stress" @click="stopStressTest">Stop Stress Test</button>
      <button class="demo-button stress-test" @click="createNineSliceStressTest">9-Slice Stress Test</button>
      <button class="demo-button stop-stress" @click="stopNineSliceStressTest">Stop 9-Slice</button>
    </div>

    <div ref="canvasContainerRef" class="canvas-container"></div>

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
.demo {
  position: relative;
}

h1 {
  text-align: center;
  color: #333;
}

.canvas-container {
  width: 100%;
  height: 1000px;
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
  top: 20px;
  right: 20px;
  background-color: light-dark(#ccc, #333);
  color: light-dark(#000, #fff);
  padding: 10px 15px;
  border-radius: 5px;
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

.demo-buttons {
  display: flex;
  gap: 10px;
  justify-content: center;
  flex-wrap: wrap;
  margin: 20px 0;
}

.demo-button {
  background-color: #2ecc71;
  color: white;
  border: none;
  padding: 12px 20px;
  border-radius: 5px;
  cursor: pointer;
  font-weight: bold;
  transition: background-color 0.3s;
  font-size: 14px;
}

.demo-button:hover {
  background-color: #27ae60;
}

.demo-button.create-all {
  background-color: #e67e22;
}

.demo-button.create-all:hover {
  background-color: #d35400;
}

.demo-button.stress-test {
  background-color: #e74c3c;
}

.demo-button.stress-test:hover {
  background-color: #c0392b;
}

.demo-button.stop-stress {
  background-color: #95a5a6;
}

.demo-button.stop-stress:hover {
  background-color: #7f8c8d;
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
