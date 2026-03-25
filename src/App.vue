<script setup lang="ts">
import { ref } from 'vue';
import Demo from './Demo.vue';
import Demo2 from './Demo2.vue';

const tab = ref<'demo' | 'demo2'>('demo')

</script>

<template>
  <Demo v-if="tab === 'demo'" />
  <Demo2 v-else />
  <div class="tabs">
    <div @click="tab = 'demo'">Demo</div>
    <div @click="tab = 'demo2'">Demo2</div>
  </div>
</template>

<style  > 
.tabs {
  position: fixed;
  left: 0;
  top: 20px;
  right: 0;
  margin: 0 auto;
  display: flex;
  justify-content: center;
  align-items: center; 
  gap: 16px;
  div {
    padding: 10px 20px;
    cursor: pointer;
    background-color: #fff;
    border-radius: 5px; 
    box-shadow: 0 0 8px rgba(0, 0, 0, 0.05);
    transition: all 0.3s ease-in-out;
  }
  div:hover {
    background-color: #e0e0e0;
  }
}
</style>
