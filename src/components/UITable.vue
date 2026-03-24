<!-- <script setup lang="ts" generic="T, TC extends UITableColumn">
import { Canvas, Elements } from '../canvas/canvas';
import { CanvasContainer } from '../canvas/canvas.container';
import { colorScheme } from '../core/colorscheme';
import { dpr } from '../core/dpr';
import { ScrollDispatcher } from '../core/scroll-dispatcher';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';


export interface UITableColumn {
    title: string;
    key: string;
    width: number;
}

const props = defineProps<{
    columns: UITableColumn[];
    data: T[];
}>()

const totalHeight = computed(() => {
    return props.data.length * rowHeight
})

const rowHeight = 32
const buffer = 2
const visibleRowCount = ref(0)
const startIndex = ref(0)
let isRendering = false

const bodyRef = ref<HTMLDivElement | null>(null)
const scrollviewRef = ref<HTMLDivElement | null>(null)

let canvasContainer: CanvasContainer | null = null

const scrollTop = ref(0)
const scrollLeft = ref(0)

const handleScroll = (e: Event) => {
    const target = e.target as HTMLElement
    scrollTop.value = target.scrollTop
    scrollLeft.value = target.scrollLeft
    startIndex.value = Math.max(0, Math.floor(scrollTop.value / rowHeight) - buffer)

    if (!isRendering) {
        requestAnimationFrame(drawVisibleRows)
    }
}

const drawVisibleRows = () => {
    if (!canvas || props.data.length === 0) return

    isRendering = true
    canvas.clearAllElements()


    const visibleStartRow = startIndex.value
    const visibleEndRow = startIndex.value + visibleRowCount.value
    const firstVisibleRow = Math.max(0, visibleStartRow - buffer)
    const lastVisibleRow = Math.min(props.data.length - 1, visibleEndRow)

    const group = Elements.l
    group.clip({ x: orderColumnWidth.value, y: 0, width: stage.width() - orderColumnWidth.value, height: stage.height() })
    layer.add(group)

    for (let i = firstVisibleRow; i <= lastVisibleRow; i++) {
        const item = props.data[i]
        if (!item) continue
        const y = (i * rowHeight) - scrollTop.value

        // 更新 rect
        if (i % 2 == 0) {
            const rect = newRowRect(0, y)
            rect.fill(colorScheme.value === 'light' ? '#eee4' : '#4444')
            group.add(rect)
        }

        // 横向线
        if (i !== firstVisibleRow) {
            const line = newLineElem([orderColumnWidth.value, y, stage.width(), y])
            group.add(line)
        }

        // 更新文本
        let x = -scrollLeft.value + orderColumnWidth.value
        for (let j = 0; j < props.columns.length; j++) {
            const column = props.columns[j];
            const cellWidth = Math.floor(column.width || 150)
            const cellRight = x + cellWidth
            if (cellRight < -10 || x > stage.width() + 10) {
                x += cellWidth
                continue
            }

            const cellValue = item[column.key]?.toString() || ''
            const text = newTextElem(x, y, cellValue).width(cellWidth)
            text.on('click', () => {
                console.log('text clicked', i)
            })
            group.add(text)

            x += cellWidth
        }
    }
    let x = -scrollLeft.value + orderColumnWidth.value
    for (let j = 0; j < props.columns.length; j++) {
        const column = props.columns[j];
        const cellWidth = Math.floor(column.width || 150)
        const cellRight = x + cellWidth
        if (cellRight < -10 || x > stage.width() + 10) {
            x += cellWidth
            continue
        }

        // 纵向线
        const line = newLineElem([x, 0, x, stage.height()])
        group.add(line)

        x += cellWidth
    }


    const orderBack = new Konva.Rect({
        x: 0, y: 0,
        width: orderColumnWidth.value, height: stage.height(),
        fill: colorScheme.value === 'light' ? '#ccc4' : '#4444',
        listening: false, perfectDrawEnabled: false,
    })
    layer.add(orderBack)
    for (let i = firstVisibleRow; i <= lastVisibleRow; i++) {
        const y = Math.floor((i * rowHeight) - scrollTop.value)

        // 横向线
        if (i > firstVisibleRow) {
            const line = newLineElem([0, y, orderColumnWidth.value, y])
            layer.add(line)
        }

        // 序号
        const text = newTextElem(0, y, i + 1 + '').width(orderColumnWidth.value).fill(colorScheme.value === 'light' ? '#666' : '#999')
        layer.add(text)
    }
    isRendering = false
}

const newRowRect = (x: number, y: number) => {
    return Elements.createRect({
        left: x,
        top: y,
        width: bodySize.width,
        height: rowHeight,
    })
}

const newLineElem = (pts: [number, number][]) => {
    return Elements.createLine({
        left: 0,
        top: 0,
        points: pts,
        stroke: colorScheme.value === 'light' ? '#ccc4' : '#4444',
        strokeWidth: 1,
    })
}

const newTextElem = (x: number, y: number, text: string) => {
    return Elements.createText({
        left: x,
        top: y,
        text: text,
        fill: colorScheme.value === 'light' ? '#101010' : '#f8f8f8',
        maxLines: 2,
        maxWidth: 200,
    });
}

const columnsWidth = computed(() => props.columns.reduce((acc, column) => acc + column.width, 0))
const orderColumnWidth = ref(0)
const updateOrderColumnWidth = () => {
    const measureCanvas = new OffscreenCanvas(100, 100)
    const ctx = measureCanvas.getContext('2d')!
    ctx.font = getComputedStyle(bodyRef.value!).font
    const orderMaxText = `${props.data.length}`
    const orderMaxWidth = ctx.measureText(orderMaxText).width
    console.log('orderMaxWidth', orderMaxWidth)
    orderColumnWidth.value = orderMaxWidth + 16
}
let bodySize = { width: 0, height: 0 }
let canvas : Canvas | null = null
const resizeCanvas = async () => {
    if (!bodyRef.value) return

    updateOrderColumnWidth()
    const rect = bodyRef.value.getBoundingClientRect()
    bodySize = { width: Math.floor(rect.width), height: Math.floor(rect.height) }
    bodySize.width = Math.min(bodySize.width, orderColumnWidth.value + props.columns.reduce((acc, column) => acc + column.width, 0))

    visibleRowCount.value = Math.floor(bodySize.height / rowHeight) + buffer * 2

    if (!canvasContainer) {
        canvasContainer = new CanvasContainer(bodyRef.value!)
        canvas = canvasContainer.createCanvas("0")
    }

    drawVisibleRows()
}

watch(() => props.data, () => {
    updateOrderColumnWidth()
    resizeCanvas()
})

watch(dpr, () => resizeCanvas())
watch(colorScheme, () => drawVisibleRows())

let scroller: ScrollDispatcher | null = null


onMounted(() => {
    resizeCanvas()
    scroller = new ScrollDispatcher(bodyRef.value!, scrollviewRef.value!)
})

onUnmounted(() => {
    scroller?.stop()
    scroller = null
})
</script>
<template>
    <div class="ui-table">
        <div class="ui-table-header" :style="{ marginLeft: orderColumnWidth + 'px' }">
            <div class="ui-table-header-content"
                :style="{ width: columnsWidth + 'px', transform: `translateX(${-scrollLeft}px)` }">
                <div v-for="column in columns" :key="column.key" :style="{ flex: `0 0 ${column.width}px` }">
                    {{ column.title }}
                </div>
            </div>
        </div>
        <div class="ui-table-scrollview" :style="{ marginLeft: orderColumnWidth + 'px' }" @scroll="handleScroll"
            ref="scrollviewRef">
            <div :style="{ height: totalHeight + 'px', width: columnsWidth + 'px' }"></div>
        </div>
        <div class="ui-table-body" ref="bodyRef"> </div>
        <!-- <div class="table-stats">
      <div class="stat-item">
        <span class="stat-label">总数据量:</span>
        <span class="stat-value">{{ data.length.toLocaleString() }}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">可见行:</span>
        <span class="stat-value">{{ visibleRowCount }}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">起始行:</span>
        <span class="stat-value">{{ startIndex + 1 }}</span>
      </div>
      <div class="stat-item">
        <span class="stat-label">结束行:</span>
        <span class="stat-value">{{ Math.min(startIndex + visibleRowCount, data.length) }}</span>
      </div>
    </div> -->
    </div>
</template>

<style scoped>
.ui-table {
    contain: content;
    width: 100%;
    height: 100%;
    position: relative;
    overflow: hidden;
    transform: translateZ(0);
    display: flex;
    flex-direction: column;
    align-items: stretch;
    --ui-table-header-height: 40px;
}

.ui-table .ui-table-header {
    height: var(--ui-table-header-height);
    overflow: hidden;
    min-width: 0;
    margin-right: 6px;
}

.ui-table-header .ui-table-header-content {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    text-align: center;
    min-width: 0;
    will-change: transform;
}

.ui-table .ui-table-body {
    position: relative;
    overflow: hidden;
    position: fixed;
    left: 0;
    top: var(--ui-table-header-height);
    right: 6px;
    bottom: 6px;
}


.ui-table .ui-table-scrollview {
    flex: 1;
    overflow: auto;
}


.ui-table .table-stats {
    position: absolute;
    top: 48px;
    right: 24px;
    display: flex;
    gap: 16px;
    padding: 6px 10px;
    background: light-dark(#444e, #6663);
    backdrop-filter: blur(4px);
    border-radius: 4px;
    color: #fff;
}

.ui-table .stat-item {
    display: flex;
    gap: 8px;
}
</style> -->
