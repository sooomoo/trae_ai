<template>
  <div
    ref="triggerRef"
    class="tooltip-trigger"
    @mouseenter="handleMouseEnter"
    @mouseleave="handleMouseLeave"
    @focus="handleFocus"
    @blur="handleBlur"
    @click="handleClick"
  >
    <slot></slot>
    <Teleport to="body" :disabled="!usePortal">
      <Transition name="tooltip">
        <div
          v-if="visible"
          ref="tooltipRef"
          class="tooltip"
          :class="[placement, theme]"
          :style="tooltipStyle"
          @mouseenter="handleTooltipMouseEnter"
          @mouseleave="handleTooltipMouseLeave"
        >
          <div class="tooltip-arrow"></div>
          <div class="tooltip-content">
            <slot name="content">{{ text }}</slot>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onUnmounted, nextTick } from 'vue';

interface Props {
  text?: string;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  theme?: 'dark' | 'light';
  trigger?: 'hover' | 'click' | 'focus' | 'manual';
  delay?: number;
  hideDelay?: number;
  offset?: number;
  usePortal?: boolean;
  boundaryPadding?: number;
}

const props = withDefaults(defineProps<Props>(), {
  text: '',
  placement: 'top',
  theme: 'dark',
  trigger: 'hover',
  delay: 200,
  hideDelay: 100,
  offset: 8,
  usePortal: true,
  boundaryPadding: 8
});

const emit = defineEmits<{
  (e: 'show'): void;
  (e: 'hide'): void;
}>();

const triggerRef = ref<HTMLElement | null>(null);
const tooltipRef = ref<HTMLElement | null>(null);
const visible = defineModel<boolean>();
const position = ref({ x: 0, y: 0 });
const transform = ref('');

let showTimer: number | null = null;
let hideTimer: number | null = null;

const tooltipStyle = computed(() => ({
  position: 'fixed' as const,
  left: `${position.value.x}px`,
  top: `${position.value.y}px`,
  transform: transform.value,
  zIndex: 9999
}));

function calculatePosition() {
  if (!triggerRef.value || !tooltipRef.value) return;

  const triggerRect = triggerRef.value.getBoundingClientRect();
  const tooltipRect = tooltipRef.value.getBoundingClientRect();
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const padding = props.boundaryPadding;

  let x = triggerRect.left + triggerRect.width / 2;
  let y = triggerRect.top + triggerRect.height / 2;

  switch (props.placement) {
    case 'top':
      y = triggerRect.top;
      transform.value = 'translate(-50%, -100%)';
      break;
    case 'bottom':
      y = triggerRect.bottom;
      transform.value = 'translate(-50%, 0)';
      break;
    case 'left':
      x = triggerRect.left;
      transform.value = 'translate(-100%, -50%)';
      break;
    case 'right':
      x = triggerRect.right;
      transform.value = 'translate(0, -50%)';
      break;
  }

  if (props.placement === 'top') y -= props.offset;
  else if (props.placement === 'bottom') y += props.offset;
  else if (props.placement === 'left') x -= props.offset;

  let finalX = x;
  let finalY = y;

  const overflowRight = finalX + tooltipRect.width / 2 - padding;
  const overflowLeft = finalX - tooltipRect.width / 2 + padding;
  const overflowBottom = finalY + tooltipRect.height - padding;
  const overflowTop = finalY - tooltipRect.height + padding;

  if (overflowRight > viewportWidth) {
    finalX = viewportWidth - tooltipRect.width / 2 - padding;
  }
  if (overflowLeft < 0) {
    finalX = tooltipRect.width / 2 + padding;
  }
  if (overflowBottom > viewportHeight) {
    finalY = viewportHeight - tooltipRect.height - padding;
  }
  if (overflowTop < 0) {
    finalY = tooltipRect.height + padding;
  }

  position.value = {
    x: finalX,
    y: finalY
  };
}

function show() {
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
  
  showTimer = window.setTimeout(() => {
    visible.value = true;
    emit('show');
    nextTick(() => {
      calculatePosition();
    });
  }, props.delay);
}

function hide() {
  if (showTimer) {
    clearTimeout(showTimer);
    showTimer = null;
  }
  
  hideTimer = window.setTimeout(() => {
    visible.value = false;
    emit('hide');
  }, props.hideDelay);
}

function handleMouseEnter() {
  if (props.trigger === 'hover' || props.trigger === 'focus') {
    show();
  }
}

function handleMouseLeave() {
  if (props.trigger === 'hover' || props.trigger === 'focus') {
    hide();
  }
}

function handleFocus() {
  if (props.trigger === 'focus') {
    show();
  }
}

function handleBlur() {
  if (props.trigger === 'focus') {
    hide();
  }
}

function handleClick() {
  if (props.trigger === 'click') {
    if (visible.value) {
      hide();
    } else {
      show();
    }
  }
}

function handleTooltipMouseEnter() {
  if (props.trigger === 'hover') {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }
}

function handleTooltipMouseLeave() {
  if (props.trigger === 'hover') {
    hide();
  }
}

function updatePosition() {
  if (visible.value) {
    nextTick(() => {
      calculatePosition();
    });
  }
}

let scrollListener: ((e: Event) => void) | null = null;

watch(visible, (val) => {
  if (val) {
    nextTick(() => {
      calculatePosition();
    });
    
    if (typeof window !== 'undefined') {
      scrollListener = (e: Event) => {
        const target = e.target as HTMLElement;
        if (triggerRef.value?.contains(target) || tooltipRef.value?.contains(target)) {
          return;
        }
        updatePosition();
      };
      window.addEventListener('scroll', scrollListener, true);
      window.addEventListener('resize', updatePosition);
    }
  } else {
    if (scrollListener) {
      window.removeEventListener('scroll', scrollListener, true);
      scrollListener = null;
    }
    window.removeEventListener('resize', updatePosition);
  }
});

onUnmounted(() => {
  if (showTimer) clearTimeout(showTimer);
  if (hideTimer) clearTimeout(hideTimer);
  if (scrollListener) {
    window.removeEventListener('scroll', scrollListener, true);
  }
  window.removeEventListener('resize', updatePosition);
});

defineExpose({
  show,
  hide,
  visible
});
</script>

<style scoped>
.tooltip-trigger {
  display: inline-block;
  position: relative;
}

.tooltip {
  background-color: #333;
  color: #fff;
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 14px;
  line-height: 1.5;
  white-space: nowrap;
  max-width: 400px;
  word-wrap: break-word;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  pointer-events: auto;
}

.tooltip.dark {
  background-color: #333;
  color: #fff;
}

.tooltip.light {
  background-color: #fff;
  color: #333;
  border: 1px solid #e0e0e0;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.tooltip-arrow {
  position: absolute;
  width: 0;
  height: 0;
  border: 6px solid transparent;
}

.tooltip.dark .tooltip-arrow {
  border-color: transparent;
}

.tooltip.dark.top .tooltip-arrow {
  bottom: -6px;
  left: 50%;
  transform: translateX(-50%);
  border-top-color: #333;
}

.tooltip.dark.bottom .tooltip-arrow {
  top: -6px;
  left: 50%;
  transform: translateX(-50%);
  border-bottom-color: #333;
}

.tooltip.dark.left .tooltip-arrow {
  right: -6px;
  top: 50%;
  transform: translateY(-50%);
  border-left-color: #333;
}

.tooltip.dark.right .tooltip-arrow {
  left: -6px;
  top: 50%;
  transform: translateY(-50%);
  border-right-color: #333;
}

.tooltip.light .tooltip-arrow {
  border-color: transparent;
}

.tooltip.light.top .tooltip-arrow {
  bottom: -6px;
  left: 50%;
  transform: translateX(-50%);
  border-top-color: #fff;
}

.tooltip.light.bottom .tooltip-arrow {
  top: -6px;
  left: 50%;
  transform: translateX(-50%);
  border-bottom-color: #fff;
}

.tooltip.light.left .tooltip-arrow {
  right: -6px;
  top: 50%;
  transform: translateY(-50%);
  border-left-color: #fff;
}

.tooltip.light.right .tooltip-arrow {
  left: -6px;
  top: 50%;
  transform: translateY(-50%);
  border-right-color: #fff;
}

.tooltip-content {
  position: relative;
}

.tooltip-enter-active,
.tooltip-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.tooltip-enter-from,
.tooltip-leave-to {
  opacity: 0;
}

.tooltip.top .tooltip-enter-from {
  transform: translate(-50%, -100%) translateY(8px);
}

.tooltip.bottom .tooltip-enter-from {
  transform: translate(-50%, 0) translateY(-8px);
}

.tooltip.left .tooltip-enter-from {
  transform: translate(-100%, -50%) translateX(8px);
}

.tooltip.right .tooltip-enter-from {
  transform: translate(0, -50%) translateX(-8px);
}

.tooltip.top .tooltip-leave-to {
  transform: translate(-50%, -100%) translateY(8px);
}

.tooltip.bottom .tooltip-leave-to {
  transform: translate(-50%, 0) translateY(-8px);
}

.tooltip.left .tooltip-leave-to {
  transform: translate(-100%, -50%) translateX(8px);
}

.tooltip.right .tooltip-leave-to {
  transform: translate(0, -50%) translateX(-8px);
}
</style>
