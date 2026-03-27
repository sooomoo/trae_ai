<script setup lang="ts" generic="T, TC extends UITableColumn">
import { Elements, Layout } from '../canvas/canvas';
import { CanvasContainer } from '../canvas/canvas.container';
import { LayoutType } from '../canvas/canvas.share';
import { colorScheme } from '../core/colorscheme';
import { ScrollDispatcher } from '../core/scroll-dispatcher';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';


export interface UITableColumn {
    title: string;
    key: string;
    width: number;
}

const props = defineProps<{
    columns: TC[];
    data: T[];
}>()

const bodyRef = ref<HTMLDivElement | null>(null)
const scrollviewRef = ref<HTMLDivElement | null>(null)
const totalHeight = computed(() => props.data.length * rowHeight) 
const rowHeight = 32
const buffer = 2
const visibleRowCount = ref(0)
const startIndex = ref(0)
let isRendering = false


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
    if (!canvasContainer || props.data.length === 0) return

    isRendering = true
    canvasContainer.canvas.clearAllElements()

    const visibleStartRow = startIndex.value
    const visibleEndRow = startIndex.value + visibleRowCount.value
    const firstVisibleRow = Math.max(0, visibleStartRow - buffer)
    const lastVisibleRow = Math.min(props.data.length - 1, visibleEndRow)

    const group = Elements.createRect({
        left: 0,
        top: 0,
        width: canvasContainer.canvas.width,
        height: canvasContainer.canvas.height,
        layout: LayoutType.RELATIVE,
        layoutOptions: Layout.relative(),
        clip: {
            type: 'rect',
            x: orderColumnWidth.value,
            y: 0,
            width: canvasContainer.canvas.width - orderColumnWidth.value,
            height: canvasContainer.canvas.height
        }
    })
    canvasContainer.canvas.addElement(group)

    for (let i = firstVisibleRow; i <= lastVisibleRow; i++) {
        const item = props.data[i]
        if (!item) continue
        const y = ((i * rowHeight) - scrollTop.value)
        // 更新 rect
        if (i % 2 == 0) {
            const rect = newRowRect(0, y)
            canvasContainer.canvas.addElement(rect, group.id)
        }

        // 更新文本（先添加，后渲染，会在底层）
        let x = -scrollLeft.value + orderColumnWidth.value
        for (let j = 0; j < props.columns.length; j++) {
            const column = props.columns[j]!;
            const cellWidth = column.width || 150
            const cellRight = x + cellWidth
            if (cellRight < -10 || x > canvasContainer.canvas.width + 10) {
                x += cellWidth
                continue
            }

            const cellValue = (item as any)[column.key]?.toString() || ''
            const text = newTextElem(x, y, cellValue)
            text.width = cellWidth
            text.maxWidth = cellWidth
            canvasContainer.canvas.addElement(text, group.id)

            x += cellWidth
        }

    }
    let x = -scrollLeft.value + orderColumnWidth.value
    for (let j = 0; j < props.columns.length; j++) {

        const column = props.columns[j]!;
        const cellWidth = column.width || 150
        const cellRight = x + cellWidth
        if (j == 0 || cellRight < -10 || x > canvasContainer.canvas.width + 10) {
            x += cellWidth
            continue
        }

        // 纵向线
        const line = newLineElem([[x, 0], [x, canvasContainer.canvas.height]])
        canvasContainer.canvas.addElement(line, group.id)

        x += cellWidth
    }

    const orderBack = Elements.createRect({
        left: 0, top: 0,
        width: orderColumnWidth.value, height: canvasContainer.canvas.height,
        fill: colorScheme.value === 'light' ? '#ccc4' : '#4444',
    })
    canvasContainer.canvas.addElement(orderBack)
    // 纵向线
    const line = newLineElem([[orderColumnWidth.value, 0],
    [orderColumnWidth.value, canvasContainer.canvas.height]])
    canvasContainer.canvas.addElement(line)
    for (let i = firstVisibleRow; i <= lastVisibleRow; i++) {
        const y = (i * rowHeight) - scrollTop.value

        // 横向线
        if (i > firstVisibleRow) {
            const line = newLineElem([[0, y], [canvasContainer.canvas.width, y]])
            canvasContainer.canvas.addElement(line)
        }

        // 序号
        const text = newTextElem(0, y, i + 1 + '')
        text.width = orderColumnWidth.value
        text.maxWidth = orderColumnWidth.value
        text.fill = colorScheme.value === 'light' ? '#666' : '#999'
        canvasContainer.canvas.addElement(text)
    }
    isRendering = false
}

const newRowRect = (x: number, y: number) => {
    return Elements.createRect({
        left: x,
        top: y,
        width: canvasContainer!.canvas.width,
        height: rowHeight,
        fill: colorScheme.value === 'light' ? '#ccc4' : '#4444',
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
        textAlign: 'center',
        verticalAlign: 'middle',
        height: rowHeight,
        maxLines: 1,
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

watch(() => props.data, () => {
    updateOrderColumnWidth()
    drawVisibleRows()
})

watch(colorScheme, () => drawVisibleRows())

let scroller: ScrollDispatcher | null = null

onMounted(() => {
    if (!bodyRef.value) return

    scroller = new ScrollDispatcher(bodyRef.value, scrollviewRef.value!)
    if (!canvasContainer) {
        canvasContainer = new CanvasContainer(bodyRef.value!)
        canvasContainer.onSizeChange = (_width, height) => {
            visibleRowCount.value = Math.floor(height / rowHeight) + buffer * 2
            drawVisibleRows()
        }
        canvasContainer.canvas.addEventListener('click', (evt) => {
          console.log('click', evt)
        })
    }
    updateOrderColumnWidth()
    visibleRowCount.value = Math.floor(canvasContainer!.canvas.height / rowHeight) + buffer * 2
    drawVisibleRows()
})

onUnmounted(() => {
    scroller?.stop()
    scroller = null
    canvasContainer?.destroy()
    canvasContainer = null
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
</style>
