<template>
    <div ref="containerRef" class="split-pane" :class="direction">
        <!-- 左侧/上侧 区域 -->
        <div ref="firstPanelRef" class="pane-content" :class="firstClass" :style="firstStyle">
            <slot name="first"></slot>
        </div>

        <!-- 拖拽条 -->
        <div class="resizer" :class="[direction, { dragging: isDragging }]" @mousedown="startDrag">
            <div class="resizer-line"></div>
        </div>

        <!-- 右侧/下侧 区域 -->
        <div ref="secondPanelRef" class="pane-content" :class="secondClass" :style="secondStyle">
            <slot name="second"></slot>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted, onMounted } from 'vue';

type Direction = 'horizontal' | 'vertical';
type AnchorType = 'first' | 'second';

const props = withDefaults(defineProps<{
    direction?: Direction;
    anchor?: AnchorType; // 要操作尺寸的面板
    anchorInitialSize?: number; // anchor 板块的初始尺寸
    anchorMaxSize?: number;     // anchor 板块的最大尺寸
    minSize?: number;     // 所有板块的最小尺寸
    firstClass?: string; // 内容区域的类名
    secondClass?: string; // 内容区域的类名
}>(), {
    direction: 'horizontal',
    anchorInitialSize: 150,
    minSize: 0,
    anchorMaxSize: -1,
    anchor: 'first',
});

const anchorPanelSize = ref(Math.max(props.minSize, props.anchorInitialSize));
const isDragging = ref(false);
const containerRef = ref<HTMLElement | null>(null);
const firstPanelRef = ref<HTMLElement | null>(null);
const secondPanelRef = ref<HTMLElement | null>(null);

let sizeObserver: ResizeObserver | null = null;

// 用于计算拖拽的临时状态
let startPos = 0;
let startSize = 0;
let containerSize = 0;

const emit = defineEmits<{
    (e: 'size-changed', size: number): void
}>()

// 样式计算
const firstStyle = computed(() => {
    const val = `${anchorPanelSize.value}px`
    if (props.direction === 'vertical') {
        if (props.anchor === 'second') {
            return { flex: 1, minHeight: 0 }
        }
        return { height: val }
    } else {
        if (props.anchor === 'second') {
            return { flex: 1, minWidth: 0 }
        }
        return { width: val }
    }
});

const secondStyle = computed(() => {
    const val = `${anchorPanelSize.value}px`
    if (props.direction === 'vertical') {
        if (props.anchor === 'second') {
            return { height: val }
        }
        return { flex: 1, minHeight: 0 }
    } else {
        if (props.anchor === 'second') {
            return { width: val }
        }
        return { flex: 1, minWidth: 0 }
    }
});

// 开始拖拽
const startDrag = (e: MouseEvent) => {
    isDragging.value = true;
    startPos = props.direction === 'horizontal' ? e.clientX : e.clientY;

    // 获取当前容器的实际像素尺寸
    const rect = containerRef.value!.getBoundingClientRect();
    containerSize = props.direction === 'horizontal' ? rect.width : rect.height;
    console.log('containerSize', props.direction, containerSize, rect);

    // 当前活动面板的像素尺寸
    startSize = anchorPanelSize.value;

    window.addEventListener('mousemove', onDrag);
    window.addEventListener('mouseup', stopDrag);
    document.documentElement.style.cursor = props.direction === 'horizontal' ? 'ew-resize' : 'ns-resize';
    document.documentElement.style.userSelect = 'none';
};

// 拖拽中
const onDrag = (e: MouseEvent) => {
    if (!isDragging.value) return;

    const currentPos = props.direction === 'horizontal' ? e.clientX : e.clientY;
    const delta = currentPos - startPos;
    let newSizePx = startSize + delta;
    if (props.anchor === 'second') {
        newSizePx = startSize - delta;
    }

    // 边界限制
    if (newSizePx < props.minSize) newSizePx = props.minSize;
    const maxSize = Math.max(props.anchorMaxSize, containerSize) - props.minSize;
    console.log('maxSize', maxSize, props.anchorMaxSize, containerSize);
    if (newSizePx > maxSize) newSizePx = maxSize;

    anchorPanelSize.value = newSizePx;
};

// 停止拖拽
const stopDrag = () => {
    console.log('stopDrag');
    isDragging.value = false;
    window.removeEventListener('mousemove', onDrag);
    window.removeEventListener('mouseup', stopDrag);
    document.documentElement.style.cursor = 'auto';
    document.documentElement.style.userSelect = 'auto';
};

onMounted(() => {
    let panel = firstPanelRef.value;
    if (props.anchor === 'second') {
        panel = secondPanelRef.value;
    }
    sizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
            // console.log(entry);
            const size = entry.borderBoxSize[0]!.inlineSize;
            emit('size-changed', size);
        }
    });
    sizeObserver.observe(panel!);

    emit('size-changed', panel!.getBoundingClientRect().width);
})

onUnmounted(() => {
    if (sizeObserver) {
        sizeObserver.disconnect();
        sizeObserver = null;
    }
    window.removeEventListener('mousemove', onDrag);
    window.removeEventListener('mouseup', stopDrag);
});
</script>

<style scoped>
.split-pane {
    display: flex;
    width: 100%;
    height: 100%;
    /* gap: 2px; */
}

.split-pane.horizontal {
    flex-direction: row;
}

.split-pane.vertical {
    flex-direction: column;
}

.pane-content {
    position: relative;
}

/* 拖拽条通用样式 */
.resizer {
    z-index: 10;
    position: relative;
}

.resizer.horizontal {
    width: 4px;
    cursor: ew-resize;
    height: 100%;
    flex-shrink: 0;
}

.resizer.horizontal .resizer-line {
    position: absolute;
    top: 0;
    left: calc(50% - 0.5px);
    bottom: 0;
    width: 0;
    border-left: 1px solid transparent;
    transition: border-color 0.2s;
}

.resizer.vertical {
    height: 4px;
    cursor: ns-resize;
    width: 100%;
    flex-shrink: 0;
}

.resizer.vertical .resizer-line {
    position: absolute;
    top: calc(50% - 0.5px);
    left: 0;
    right: 0;
    height: 0;
    border-top: 1px solid transparent;
    transition: border-color 0.2s;
}

.resizer:hover,
.resizer.dragging {
    .resizer-line {
        border-color: var(--theme-color, currentColor);
    }
}
</style>
