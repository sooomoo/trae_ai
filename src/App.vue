<script setup lang="ts">
import { ref } from 'vue';
import Demo from './Demo.vue';
import Demo2 from './Demo2.vue';
import DemoTransform from './DemoTransform.vue';
import { dpr } from './core/dpr';
import { fps } from './core/fps';

const tab = ref<'demo' | 'demo2' | 'demoTransform'>('demo')

</script>

<template>
  <div class="tabs">
    <div @click="tab = 'demo'" class="button">Demo</div>
    <div @click="tab = 'demo2'" class="button">Demo2</div>
    <div @click="tab = 'demoTransform'" class="button">Transform</div>
    <div class="stats">
      <div>DPR: {{ dpr }}</div>
      <div>FPS: {{ fps }}</div>
    </div>
  </div>
  <Demo v-if="tab === 'demo'" />
  <Demo2 v-else-if="tab === 'demo2'" />
  <DemoTransform v-else-if="tab === 'demoTransform'" />
</template>

<style>
.tabs {
  position: fixed;
  left: 0;
  top: 20px;
  right: 0;
  margin: 0 auto; 
  display: inline-flex;
  justify-content: center;
  align-items: center;
  width: 550px;
  gap: 16px;
  z-index: 1000;

  .button {
    padding: 10px 20px;
    cursor: pointer;
    background-color: light-dark(#ccc, #404040);
    border-radius: 5px;
    box-shadow: 0 0 8px rgba(0, 0, 0, 0.05);
    transition: all 0.3s ease-in-out;
  }

  .button:hover {
    background-color: light-dark(#fff, #555);
  }

  .stats {
    padding: 10px;
    display: flex;
    align-items: center;
    gap: 10px;
    background-color: light-dark(#ccc, #404040);
    border-radius: 5px;
    box-shadow: 0 0 8px rgba(0, 0, 0, 0.05);
  }
}
</style>
