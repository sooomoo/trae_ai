<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { Canvas, Elements, Layout } from './canvas/canvas';
import { LayoutType } from './canvas/canvas.share';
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
  
  canvas.addEventListener('click', (event) => {
    console.log('click', event); 
  });

  canvas.addEventListener('mouseenter', (event) => {
    console.log('mouseenter', event);
  });

  canvas.addEventListener('mouseleave', (event) => {
    console.log('mouseleave', event);
  });
});

onUnmounted(() => {
  if (canvasContainer) {
    canvasContainer.destroy();
  }
});


function createBasicDemo() {
  if (!canvas || demosCreated.value.has('basic')) return;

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

  const rect2 = Elements.createRect({
    left: 120,
    top: 80,
    width: 200,
    height: 100,
    borderRadius: 10,
    fill: '#f0f0f0',
    stroke: '#2980b9',
    strokeWidth: 1
  });
  canvas.addElement(rect2);
  // Create text element
  const text = Elements.createText({
    left: 120,
    top: 80,
    text: '更关键的是揭示出多鳃鱼目从半埋藏向表层底栖生活方式演化的重要过渡',
    fill: '#000',
    maxLines: 2,
    maxWidth: 200,
    font: '14px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(text);

  // Create text element
  const text3 = Elements.createText({
    left: 126,
    top: 286,
    text: '研究团队通过对多件保存完好的头甲化石进行详细的形态学研究和系统发育分析，确定了短耳鸮甲鱼的一系列形态特征，展现出其“镶嵌演化”模式：既保留了最原始多鳃鱼类的特征，又具备进步类群和多鳃鱼科的典型特征，同时还具有原始盔甲鱼类大庸鱼科特有的短耳状翼角',
    fill: '#000',
    maxLines: 3,
    maxWidth: 300,
    font: '14px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(text3);

  const text2 = Elements.createText({
    left: 126,
    top: 186,
    text: 'TypeScript 在构建过程中发现并修复了以下问题',
    fill: '#000',
    stroke: '#f00',
    strokeWidth: 1,
    maxWidth: 188,
    font: '24px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(text2);

  // Text with fontWeight, fontStyle and textDecoration demo
  const fontStyleTitle = Elements.createText({
    left: 826,
    top: 230,
    text: 'Font Styles Demo',
    fill: '#2c3e50',
    fontSize: 18
  });
  canvas.addElement(fontStyleTitle);

  const boldText = Elements.createText({
    left: 826,
    top: 260,
    text: 'Bold Text - 粗体文字',
    fill: '#000000',
    fontSize: 16,
    fontWeight: 'bold'
  });
  canvas.addElement(boldText);

  const italicText = Elements.createText({
    left: 826,
    top: 285,
    text: 'Italic Text - 斜体文字',
    fill: '#000000',
    fontSize: 16,
    fontStyle: 'italic'
  });
  canvas.addElement(italicText);

  const boldItalicText = Elements.createText({
    left: 826,
    top: 310,
    text: 'Bold Italic Text - 粗斜体',
    fill: '#000000',
    fontSize: 16,
    fontWeight: 'bold',
    fontStyle: 'italic'
  });
  canvas.addElement(boldItalicText);

  const underlineText = Elements.createText({
    left: 826,
    top: 335,
    text: 'Underline Text - 下划线',
    fill: '#000000',
    fontSize: 16,
    textDecoration: 'underline',
    textDecorationColor: '#e74c3c',
    textDecorationWidth: 1
  });
  canvas.addElement(underlineText);

  const lineThroughText = Elements.createText({
    left: 826,
    top: 360,
    text: 'Line-through Text - 删除线',
    fill: '#000000',
    fontSize: 16,
    textDecoration: 'line-through',
    textDecorationColor: '#e74c3c',
    textDecorationWidth: 1
  });
  canvas.addElement(lineThroughText);

  const overlineText = Elements.createText({
    left: 826,
    top: 385,
    text: 'Overline Text - 上划线',
    fill: '#000000',
    fontSize: 16,
    textDecoration: 'overline',
    textDecorationColor: '#e74c3c',
    textDecorationWidth: 1
  });
  canvas.addElement(overlineText);

  // Vertical align demo
  const vaTitle = Elements.createText({
    left: 900,
    top: 50,
    text: 'Vertical Align Demo',
    fill: '#2c3e50',
    fontSize: 18,
    verticalAlign: 'top'
  });
  canvas.addElement(vaTitle);
  const vaTop = Elements.createRect({
    left: 900,
    top: 80,
    width: 120,
    height: 60,
    fill: '#e74c3c',
    stroke: '#c0392b',
    strokeWidth: 1
  });
  canvas.addElement(vaTop);
  const vaTopText = Elements.createText({
    left: 900,
    top: 80,
    text: 'Top',
    fill: '#000',
    fontSize: 14,
    lineHeight: 14,
    width: 120,
    height: 60,
    verticalAlign: 'top',
    textAlign: 'center'
  });
  canvas.addElement(vaTopText);


  const vaMiddle = Elements.createRect({
    left: 900,
    top: 150,
    width: 120,
    height: 60,
    fill: '#3498db',
    stroke: '#2980b9',
    strokeWidth: 1
  });
  canvas.addElement(vaMiddle);
  const vaMiddleText = Elements.createText({
    left: 900,
    top: 150,
    text: 'Middle',
    fill: '#000',
    fontSize: 14,
    lineHeight: 14,
    width: 120,
    height: 60,
    verticalAlign: 'middle',
    textAlign: 'left'
  });
  canvas.addElement(vaMiddleText);

  const vaBottom = Elements.createRect({
    left: 900,
    top: 220,
    width: 120,
    height: 60,
    fill: '#2ecc71',
    stroke: '#27ae60',
    strokeWidth: 1
  });
  canvas.addElement(vaBottom);
  const vaBottomText = Elements.createText({
    left: 900,
    top: 220,
    text: 'Bottom',
    fill: '#000',
    fontSize: 14,
    lineHeight: 14,
    width: 120,
    height: 60,
    verticalAlign: 'bottom',
    textAlign: 'right'
  });
  canvas.addElement(vaBottomText);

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
    // fill: 'none',
    stroke: '#9b59b6',
    strokeWidth: 2,
    closed: false
  });
  canvas.addElement(path);

  // Create image element - 使用图片原始尺寸
  const image1 = Elements.createImage({
    left: 400,
    top: 280,
    src: '/vite.svg'
  });
  canvas.addElement(image1);

  // Create image element - 指定固定尺寸
  const image2 = Elements.createImage({
    left: 520,
    top: 280,
    src: '/vite.svg',
    width: 80,
    height: 80,
    objectFit: 'contain'
  });
  canvas.addElement(image2);

  // Create image element - 只指定宽度，高度自动按比例计算
  const image3 = Elements.createImage({
    left: 620,
    top: 280,
    src: '/vite.svg',
    width: 120
  });
  canvas.addElement(image3);

  // 9-Slice Image Demo Section - 使用带边框的图片展示九宫格效果
  const nineSliceSectionTitle = Elements.createText({
    left: 400,
    top: 400,
    text: '9-Slice Scaling Demo',
    fill: '#2c3e50',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(nineSliceSectionTitle);

  // 普通图片（未使用九宫格）
  const normalImage = Elements.createImage({
    left: 400,
    top: 430,
    src: '/round.svg',
    width: 80,
    height: 80
  });
  canvas.addElement(normalImage);

  // 九宫格图片 - 保持角落不变，中间拉伸
  const nineSliceImage = Elements.createImage({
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
  const nineSliceImageLarge = Elements.createImage({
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
  const colorAnimSectionTitle = Elements.createText({
    left: 50,
    top: 450,
    text: 'Color Animation Demo',
    fill: '#2c3e50',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(colorAnimSectionTitle);

  const colorAnimRect1 = Elements.createRect({
    id: 'colorAnimRect1',
    left: 50,
    top: 490,
    width: 100,
    height: 60,
    borderRadius: 8,
    fill: '#3498db'
  });
  canvas.addElement(colorAnimRect1);

  const colorAnimRect2 = Elements.createRect({
    id: 'colorAnimRect2',
    left: 180,
    top: 490,
    width: 100,
    height: 60,
    borderRadius: 8,
    fill: '#e74c3c'
  });
  canvas.addElement(colorAnimRect2);

  const colorAnimRect3 = Elements.createRect({
    id: 'colorAnimRect3',
    left: 310,
    top: 490,
    width: 100,
    height: 60,
    borderRadius: 8,
    fill: '#2ecc71'
  });
  canvas.addElement(colorAnimRect3);

  const colorAnimRect4 = Elements.createRect({
    id: 'colorAnimRect4',
    left: 440,
    top: 490,
    width: 100,
    height: 60,
    borderRadius: 8,
    fill: '#f39c12'
  });
  canvas.addElement(colorAnimRect4);

  const colorAnimText = Elements.createText({
    left: 50,
    top: 570,
    text: 'Fill Color Animation',
    fill: '#7f8c8d',
    font: '14px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(colorAnimText);

  // canvas.animate('colorAnimRect1', 'fill', '#3498db', '#e74c3c', 1500, 'easeInOutQuad', true, true);
  // canvas.animate('colorAnimRect2', 'fill', '#e74c3c', '#9b59b6', 1500, 'easeInOutQuad', true, true);
  // canvas.animate('colorAnimRect3', 'fill', '#2ecc71', '#3498db', 1500, 'easeInOutQuad', true, true);
  // canvas.animate('colorAnimRect4', 'fill', '#f39c12', '#1abc9c', 1500, 'easeInOutQuad', true, true);

  // Clip Demo Section
  const clipSectionTitle = Elements.createText({
    left: 50,
    top: 620,
    text: 'Clip Demo',
    fill: '#2c3e50',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clipSectionTitle);

  // Clip with rect - 使用矩形裁剪
  const clipRectBg = Elements.createRect({
    left: 50,
    top: 660,
    width: 100,
    height: 100,
    fill: '#ecf0f1',
    stroke: '#bdc3c7',
    strokeWidth: 2
  });
  canvas.addElement(clipRectBg);

  const clipRectContent = Elements.createRect({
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

  const clipRectText = Elements.createText({
    left: 50,
    top: 770,
    text: 'Rect Clip',
    fill: '#7f8c8d',
    font: '12px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clipRectText);

  // Clip with roundedRect - 使用圆角矩形裁剪
  const clipRoundedRectBg = Elements.createRect({
    left: 180,
    top: 660,
    width: 100,
    height: 100,
    fill: '#ecf0f1',
    stroke: '#bdc3c7',
    strokeWidth: 2
  });
  canvas.addElement(clipRoundedRectBg);

  const clipRoundedRectContent = Elements.createRect({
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

  const clipRoundedRectText = Elements.createText({
    left: 180,
    top: 770,
    text: 'RoundedRect Clip',
    fill: '#7f8c8d',
    font: '12px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clipRoundedRectText);

  // Clip with path - 使用路径裁剪
  const clipPathBg = Elements.createRect({
    left: 310,
    top: 660,
    width: 100,
    height: 100,
    fill: '#ecf0f1',
    stroke: '#bdc3c7',
    strokeWidth: 2
  });
  canvas.addElement(clipPathBg);

  const clipPathContent = Elements.createRect({
    left: 300,
    top: 650,
    width: 120,
    height: 120,
    fill: '#2ecc71',
    clip: {
      type: 'path',
      commands: [
        { type: 'moveTo', params: [60, 10] },
        { type: 'lineTo', params: [110, 50] },
        { type: 'lineTo', params: [90, 110] },
        { type: 'lineTo', params: [30, 110] },
        { type: 'lineTo', params: [10, 50] }
      ],
      closed: true
    }
  });
  canvas.addElement(clipPathContent);

  const clipPathText = Elements.createText({
    left: 310,
    top: 770,
    text: 'Path Clip',
    fill: '#7f8c8d',
    font: '12px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clipPathText);

  // Clip with complex path (circle)
  const clipCircleBg = Elements.createRect({
    left: 440,
    top: 660,
    width: 100,
    height: 100,
    fill: '#ecf0f1',
    stroke: '#bdc3c7',
    strokeWidth: 2
  });
  canvas.addElement(clipCircleBg);

  const clipCircleContent = Elements.createRect({
    left: 430,
    top: 650,
    width: 120,
    height: 120,
    fill: '#9b59b6',
    clip: {
      type: 'path',
      commands: [
        { type: 'arc', params: [60, 60, 45, 0, Math.PI * 2] }
      ],
      closed: true
    }
  });
  canvas.addElement(clipCircleContent);

  const clipCircleText = Elements.createText({
    left: 440,
    top: 770,
    text: 'Circle Clip',
    fill: '#7f8c8d',
    font: '12px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clipCircleText);

  // RichText Demo
  const richTextTitle = Elements.createText({
    left: 100,
    top: 320,
    text: 'RichText Demo',
    fill: '#000',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(richTextTitle);

  const richTextHtml = `这是普通文本<b>这是加粗文本</b>，<i>这是斜体</i>，<u>这是下划线</u>，
<s>这是删除线</s>，
<span style="color: red">这是红色</span>，<span style="background: pink">这是黄色背景</span>，
<span style="font-size: 20px">大字体</span>，<span style="font-weight: bold">粗体</span>，
<span style="font-style: italic">斜体</span>`;

  const segments = Elements.parseRichText(richTextHtml);
  console.log('Parsed segments:', segments);

  const richText = Elements.createRichText({
    left: 1100,
    top: 50,
    width: 400,
    segments: segments,
    lineHeight: 24,
    fill: '#fff'
  });
  canvas.addElement(richText);

  demosCreated.value.add('basic');
}

function createFlexDemo() {
  if (!canvas || demosCreated.value.has('flex')) return;

  // Flex Layout Demo Section
  const flexSectionTitle = Elements.createText({
    left: 100,
    top: 380,
    text: 'Flex Layout Demo',
    fill: '#000',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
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

  demosCreated.value.add('flex');
}

function createRelativeDemo() {
  if (!canvas || demosCreated.value.has('relative')) return;

  // Relative Layout Demo Section
  const relativeSectionTitle = Elements.createText({
    left: 800,
    top: 100,
    text: 'Relative Layout Demo',
    fill: '#2c3e50',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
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
    font: '16px  "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(relativeText1, relativeContainer.id);

  const relativeText2 = Elements.createText({
    left: 130,
    top: 100,
    text: 'Item 2',
    fill: '#000',
    font: '16px  "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(relativeText2, relativeContainer.id);

  const relativeText3 = Elements.createText({
    left: 230,
    top: 120,
    text: 'Item 3',
    fill: '#000',
    font: '16px  "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(relativeText3, relativeContainer.id);

  demosCreated.value.add('relative');
}

function createAnimationDemo() {
  if (!canvas || demosCreated.value.has('animation')) return;

  // Layout Animation Demo Section
  const layoutAnimSectionTitle = Elements.createText({
    left: 100,
    top: 620,
    text: 'Layout Animation Demo',
    fill: '#2c3e50',
    font: '18px  "阿里巴巴普惠体 3.0", "Courier New", monospace'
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
      font: '20px  "阿里巴巴普惠体 3.0", "Courier New", monospace'
    });
    canvas.addElement(layoutAnimText, layoutAnimContainer.id);
  }

  demosCreated.value.add('animation');
}

function createEventDemo() {
  if (!canvas || demosCreated.value.has('event')) return;

  const eventSectionTitle = Elements.createText({
    left: 600,
    top: 50,
    text: 'Event Demo - Click, Hover',
    fill: '#2c3e50',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(eventSectionTitle);

  const eventRect = Elements.createRect({
    id: 'eventRect',
    left: 600,
    top: 100,
    width: 200,
    height: 100,
    fill: '#3498db',
    borderRadius: 10
  });
  canvas.addElement(eventRect);

  const eventText = Elements.createText({
    left: 650,
    top: 140,
    text: 'Click Me!',
    fill: '#ffffff',
    font: '20px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(eventText, 'eventRect');

  canvas.addEventListener('click', (event) => {
    console.log(event);

    if (event.element.id === 'eventRect') {
      canvas?.updateElement('eventRect', { fill: '#e74c3c' });
      canvas?.updateElement(eventText.id, { text: 'Clicked!' });
    }
  });

  canvas.addEventListener('mouseenter', (event) => {
    if (event.element.id === 'eventRect') {
      canvas?.updateElement('eventRect', { fill: '#2ecc71' });
    }
  });

  canvas.addEventListener('mouseleave', (event) => {
    if (event.element.id === 'eventRect') {
      canvas?.updateElement('eventRect', { fill: '#3498db' });
      canvas?.updateElement(eventText.id, { text: 'Click Me!' });
    }
  });

  demosCreated.value.add('event');
}

function createClearDemo() {
  if (!canvas || demosCreated.value.has('clear')) return;

  const clearSectionTitle = Elements.createText({
    left: 50,
    top: 750,
    text: 'Clear Demo - Click button to clear all elements',
    fill: '#2c3e50',
    font: '18px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clearSectionTitle);

  const clearButton = Elements.createRect({
    id: 'clearButton',
    left: 50,
    top: 790,
    width: 150,
    height: 40,
    borderRadius: 8,
    fill: '#e74c3c'
  });
  canvas.addElement(clearButton);

  const clearButtonText = Elements.createText({
    left: 85,
    top: 798,
    text: 'Clear All',
    fill: '#ffffff',
    font: '16px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(clearButtonText, 'clearButton');

  const addButton = Elements.createRect({
    id: 'addButton',
    left: 220,
    top: 790,
    width: 150,
    height: 40,
    borderRadius: 8,
    fill: '#3498db'
  });
  canvas.addElement(addButton);

  const addButtonText = Elements.createText({
    left: 255,
    top: 798,
    text: 'Add Elements',
    fill: '#ffffff',
    font: '16px "阿里巴巴普惠体 3.0", "Courier New", monospace'
  });
  canvas.addElement(addButtonText, 'addButton');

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

  canvas?.animate('animatedRect', 'left', 100, 500, 2000, 'easeInOutCubic', true, true);

  canvas?.animate('relativeItem1', 'top', 10, 150, 1500, 'easeInOutSine', true, true);
  canvas?.animate('relativeText1', 'top', 80, 220, 1500, 'easeInOutSine', true, true);

  canvas?.animate('layoutAnimContainer', 'left', 100, 600, 3000, 'easeInOutCubic', true, true);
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

  //   const rect = Elements.createRect({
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

  const stressContainer = Elements.createRect({
    id: 'stressContainer',
    left: 0,
    top: 0,
    width: 1100,
    height: 800,
    fill: 'transparent',
    layout: LayoutType.RELATIVE,
    layoutOptions: Layout.relative(),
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
  const startX = -1500;
  const startY = 10;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const left = startX + col * (rectWidth + spacingX);
      const top = startY + row * (rectHeight + spacingY);
      const hue = (col + row) * 10;

      // 绘制缓存图片的多少，会影响帧率
      // hue % 100，超过100 ，帧率就会下降
      const stressRect = Elements.createRect({
        id: `stressRect_${row}_${col}`,
        left,
        top,
        width: rectWidth,
        height: rectHeight,
        fill: `rgba(${hue % 100 + 100}, 100, 100)`, //`hsl(${hue % 360}, 80%, 60%)`, 
        borderRadius: 4,
      });

      canvas.addElement(stressRect, stressContainer.id);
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

  // setTimeout(startNineSliceStressAnimation, 500);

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

      const nineSliceImage = Elements.createImage({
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
