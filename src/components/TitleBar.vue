<script setup lang="ts" >
import * as wails from '@wailsio/runtime'
import { ref } from 'vue'
import { dpr } from '@/core/dpr'
import { fps } from '@/core/fps'

const isMaximised = ref(false)
wails.Window.IsMaximised().then((maximised) => {
    isMaximised.value = maximised
})

wails.Events.On('unmaximised', () => {
    isMaximised.value = false
})
wails.Events.On('restored', () => {
    isMaximised.value = false
})
wails.Events.On('maximised', () => {
    isMaximised.value = true
})
</script>

<template>
    <div class="titlebar" @dblclick="wails.Window.ToggleMaximise()">
        <img class="titlebar-icon" src="/favicon.ico" alt="icon">
        <div class="titlebar-title">Mastable-{{dpr  }}-(fps:{{ fps }})</div>
        <div style="flex: 1 0 0;min-width: 0;">
            <slot />
        </div>
        <div class="titlebar-system-controls">
            <button class="titlebar-button titlebar-system-button" @click="wails.Window.Minimise()">
                <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg">
                    <path d="M3 8 H13" stroke="currentColor" stroke-width="1" fill="none" stroke-linecap="round" />
                </svg>
            </button>
            <button class="titlebar-button titlebar-system-button" v-if="isMaximised"
                @click="wails.Window.UnMaximise()">
                <svg viewBox="0 0 1024 1024" style="transform: scale(0.875,0.85) translateY(-0.25px);" width="16"
                    height="16">
                    <path fill="currentColor"
                        d="M704 320v554.496H149.504V320h554.496m0.512-64H148.48c-34.816 0-63.488 28.16-63.488 63.488V875.52c0 34.816 28.16 63.488 63.488 63.488h556.032c34.816 0 63.488-28.16 63.488-63.488V319.488c0-35.328-28.16-63.488-63.488-63.488z m171.52-170.496H318.976c-34.816 0-62.464 28.16-62.976 62.464v65.024h64V149.504h554.496v554.496h-64V768H875.52c34.816 0 62.464-28.16 62.976-62.976V147.968c0-34.304-28.16-62.464-62.464-62.464z"
                        p-id="4791"></path>
                </svg>
            </button>
            <button class="titlebar-button titlebar-system-button" v-else @click="wails.Window.Maximise()">
                <svg width="16" height="16" viewBox="0 0 16 16">
                    <rect x="3" y="3" width="10" height="10" stroke="currentColor" stroke-width="1" fill="none" rx="1"
                        ry="1" />
                </svg>
            </button>
            <button class="titlebar-button titlebar-system-button" @click="wails.Window.Close()">
                <svg width="16" height="16" viewBox="0 0 16 16">
                    <path d="M3.5 3.5 L12.5 12.5 M12.5 3.5 L3.5 12.5" stroke="currentColor" stroke-width="1" fill="none"
                        stroke-linecap="round" />
                </svg>
            </button>
        </div>
    </div>
</template>

<style scoped>
.titlebar {
    height: 40px;
    --wails-draggable: drag;
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
}

.titlebar-system-controls {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 4px;
}

.titlebar-system-button {
    &:svg {
        stroke: currentColor;
        shape-rendering: geometricPrecision;
    }
}

.titlebar-icon {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
}

.titlebar-title {
    flex-shrink: 0;
}
</style>
