<script setup lang="ts" generic="T, TC extends UITableColumn">
import { RectElement, TextElement, LineElement, GroupElement } from '../canvas/canvas';
import { CanvasContainer } from '../canvas/canvas.container';
import { pixelSnap, round0 } from '../canvas/canvas.render';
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
    scrollTop.value = Math.round(target.scrollTop)
    scrollLeft.value =  Math.round(target.scrollLeft)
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

    const rowWidth = canvasContainer.canvas.width - orderColumnWidth.value
    const group = new GroupElement({
        left: orderColumnWidth.value,
        top: 0,
        width: rowWidth,
        height: canvasContainer.canvas.height,
    })
    canvasContainer.canvas.addElement(group)

    const rectWidth = Math.min(columnsWidth.value, canvasContainer.canvas.width)
    for (let i = firstVisibleRow; i <= lastVisibleRow; i++) {
        const y = ((i * rowHeight) - scrollTop.value)
        // 更新 rect
        if (i % 2 == 0) {
            const rect = newRowRect(`rect_r${i}`, 0, y, rectWidth)
            group.addChild(rect)
        }
    }
    let x = -scrollLeft.value
    for (let j = 0; j < props.columns.length; j++) {
        const column = props.columns[j]!;
        const cellWidth = column.width || 150
        const cellRight = x + cellWidth
        if (j == 0 || cellRight < -10 || x > rowWidth + 10) {
            x += cellWidth
            continue
        }

        // 纵向线
        const line = newLineElem([[x, 0], [x, canvasContainer.canvas.height]])
        group.addChild(line)
        x += cellWidth
    }
    if (x <= canvasContainer.canvas.width) {
        let line = newLineElem([[x, 0], [x, canvasContainer.canvas.height]])
        group.addChild(line)
    }

    const orderBack = new RectElement({
        left: 0, top: 0,
        width: orderColumnWidth.value, height: canvasContainer.canvas.height,
        hittest: 'none',
        fill: colorScheme.value === 'light' ? '#ccc4' : '#4444',
    })
    canvasContainer.canvas.addElement(orderBack)
    // 纵向线
    const line = newLineElem([[orderColumnWidth.value, 0], [orderColumnWidth.value, canvasContainer.canvas.height]])
    canvasContainer.canvas.addElement(line)
    const lineWidth = Math.min(canvasContainer.canvas.width, columnsWidth.value + orderColumnWidth.value)
    for (let i = firstVisibleRow; i <= lastVisibleRow; i++) {
        const y = (i * rowHeight) - scrollTop.value

        // 横向线
        if (i > firstVisibleRow) {
            const line = newLineElem([[0, y], [lineWidth, y]])
            canvasContainer.canvas.addElement(line)
        }

        // 序号
        const text = newTextElem(`ordernum_r${i}`, 0, y, i + 1 + '')
        text.width = orderColumnWidth.value
        text.color = colorScheme.value === 'light' ? '#666' : '#999'
        canvasContainer.canvas.addElement(text)

        const item = props.data[i]
        if (!item) continue
        // 更新文本（先添加，后渲染，会在底层）
        let x = -scrollLeft.value
        for (let j = 0; j < props.columns.length; j++) {
            const column = props.columns[j]!;
            const cellWidth = column.width || 150
            const cellRight = x + cellWidth
            if (cellRight < -10 || x > rowWidth + 10) {
                x += cellWidth
                continue
            }

            const cellValue = (item as any)[column.key]?.toString() || ''
            const text = newTextElem(`cell_r${i}_c${j}`, x, y, cellValue)
            text.width = cellWidth
            group.addChild(text)

            x += cellWidth
        }
    }

    requestAnimationFrame(updateInputLocation)
    isRendering = false
}

const newRowRect = (id: string, x: number, y: number, width: number) => {
    return new RectElement({
        id: id,
        left: x,
        top: y,
        width: width,
        height: rowHeight,
        hittest: 'none',
        fill: colorScheme.value === 'light' ? '#fff6' : '#4443',
    })
}

const newLineElem = (pts: [number, number][]) => {
    return new LineElement({
        left: 0,
        top: 0,
        points: pts,
        hittest: 'none',
        stroke: colorScheme.value === 'light' ? '#ccc4' : '#4444',
        strokeWidth: 1,
    })
}

const newTextElem = (id: string, x: number, y: number, text: string) => {
    return new TextElement({
        id: id,
        left: x,
        top: y,
        text: text,
        fill: selectedCellId == id ? selectedCellFill.value : undefined,
        stroke: selectedCellId == id ? selectedCellStroke.value : undefined,
        color: selectedCellId == id ? '#fff0' : colorScheme.value === 'light' ? '#101010' : '#f8f8f8',
        textAlign: 'center',
        verticalAlign: 'middle',
        height: rowHeight,
        width: 200,
        maxLines: 1,
        strokeWidth: 1,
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
    orderColumnWidth.value = Math.ceil(orderMaxWidth + 16)
}

watch(() => props.data, () => {
    updateOrderColumnWidth()
    drawVisibleRows()
})

watch(colorScheme, () => drawVisibleRows())

const inputRef = ref<HTMLInputElement>()
let scroller: ScrollDispatcher | null = null 
let selectedCellId = ''
let edittingCellId = ''
const selectedCellFill = computed(() => {
    return colorScheme.value === 'light' ? '#3266eb30' : '#3266eb30'
})
const selectedCellStroke = computed(() => {
    return colorScheme.value === 'light' ? '#3266eb' : '#3266eb'
})
const inactiveCellFill = computed(() => {
    return colorScheme.value === 'light' ? '#3266eb00' : '#3266eb00'
})
const inactiveCellStroke = computed(() => {
    return colorScheme.value === 'light' ? '#3266eb00' : '#3266eb00'
})
const animationDuration = 200
const unselectSelectedCell = () => {
    if (selectedCellId !== '') {
        const elem = canvasContainer!.canvas.getElement(selectedCellId) as TextElement
        if (elem) {
            elem.update({ color: colorScheme.value === 'light' ? '#101010' : '#f8f8f8' })
            elem.animate('fill', elem.fill!, inactiveCellFill.value, animationDuration)
            elem.animate('stroke', elem.stroke!, inactiveCellStroke.value, animationDuration)
        }
    }
    selectedCellId = ''
}
const selectElement = (elem: TextElement) => {
    unselectSelectedCell()
    selectedCellId = elem.id
    if (elem._lastAnimId) elem.cancelAnimation(elem._lastAnimId)
    elem.animate('fill', elem.fill || inactiveCellFill.value, selectedCellFill.value, animationDuration)
    elem.animate('stroke', elem.stroke || inactiveCellStroke.value, selectedCellStroke.value, animationDuration)
}

const hideInput = () => {
    if (inputRef.value) {
        inputRef.value.blur()
        inputRef.value.style.display = 'none'
    }
}
const updateInputLocation = () => {
    if (!inputRef.value) return
    if (!edittingCellId) return
    const elem = canvasContainer.canvas.getElement(edittingCellId) as TextElement
    if (elem) {
        inputRef.value.style.display = 'block'
        inputRef.value.style.left = `${pixelSnap(elem.bounds.x, dpr.value)}px`
        inputRef.value.style.top = `${pixelSnap(elem.bounds.y, dpr.value)}px`
        inputRef.value.style.width = `${pixelSnap(elem.bounds.width, dpr.value)}px`
        inputRef.value.style.height = `${pixelSnap(elem.bounds.height, dpr.value)}px`
        inputRef.value.focus()
    } else {
        hideInput()
    }
}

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
            const elemt = evt.element as TextElement
            if (!elemt) return
            console.log('click', evt)
            selectElement(elemt)
            hideInput()
            edittingCellId = ''
        })
        canvasContainer.canvas.addEventListener('dblclick', (evt) => {
            const elemt = evt.element as TextElement
            if (!elemt) return
            edittingCellId = elemt.id
            if (inputRef.value) {
                elemt.update({ color: colorScheme.value === 'light' ? '#10101000' : '#f8f8f800' })
                inputRef.value.style.display = 'block'
                inputRef.value.style.position = 'absolute'
                inputRef.value.style.left = `${round0(elemt.bounds.x)}px`
                inputRef.value.style.top = `${round0(elemt.bounds.y)}px`
                inputRef.value.style.width = `${round0(elemt.bounds.width)}px`
                inputRef.value.style.height = `${round0(elemt.bounds.height)}px`
                // inputRef.value.style.lineHeight = '18.9px'
                inputRef.value.style.fontSize = `${elemt.fontSize}px`
                //  inputRef.value.style.font = `14px / 18.9px "阿里巴巴普惠体 3.0", system-ui, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif`
                inputRef.value.style.textAlign = elemt.textAlign || 'center'
                inputRef.value.style.verticalAlign = elemt.verticalAlign || 'middle'
                // inputRef.value.style.color = 'red'
                inputRef.value.value = elemt.text
                inputRef.value.focus()
            }

            console.log('dblclick', evt, elemt.bounds)
        })
        canvasContainer.canvas.addEventListener('mouseenter', (evt) => {
            const elemt = evt.element as TextElement
            if (!elemt || selectedCellId === elemt.id) return
            if (evt.element._lastAnimId) elemt.cancelAnimation(evt.element._lastAnimId)
            evt.element._lastAnimId = elemt.animate('stroke', elemt.stroke || inactiveCellStroke.value, selectedCellStroke.value, animationDuration)
            // console.log('mouseenter', evt.element.bounds, evt)
        })
        canvasContainer.canvas.addEventListener('mouseleave', (evt) => {
            const elemt = evt.element as TextElement
            if (!elemt || selectedCellId === elemt.id) return
            if (evt.element._lastAnimId) elemt.cancelAnimation(evt.element._lastAnimId)
            evt.element._lastAnimId = elemt.animate('stroke', elemt.stroke, inactiveCellStroke.value, animationDuration)
            // console.log('mouseleave', elemt.bounds, evt)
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
        <input ref="inputRef" class="ui-table-input" />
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
    /* font-weight: bold; */
    /* font-style: italic; */

}

.ui-table-input {
    position: absolute;
    width: 0;
    height: 0;
    border: none;
    outline: none;
    background: transparent;
    line-height: 1;
    transform: translateY(var(--ui-table-header-height));
    text-rendering: auto;
    font-variant-caps: normal;
    font-kerning: auto;
    /* font-family: inherit;
    font-size: 14px;
    padding: 0; */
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
