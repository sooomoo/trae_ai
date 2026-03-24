<script setup lang="ts">
import { ref } from 'vue';
import UISplitPane from './components/UISplitPane.vue';


const leftPanelSize = ref(0);

const handleSizeChanged = (size: number) => {
    leftPanelSize.value = size;
}
</script>

<template>
    <div class="demo2">
        <!-- <Demo/> -->
        <UISplitPane direction="horizontal" :anchorInitialSize="200" :minSize="200" firstClass="panel"
            @size-changed="handleSizeChanged">
            <!-- 左侧面板 -->
            <template #first>
                <!-- 左侧内容 -->

            </template>
            <!-- 右侧面板 -->
            <template #second>
                <UISplitPane direction="vertical" :anchor="'first'" :anchorInitialSize="200" :minSize="200"
                    firstClass="panel" secondClass="panel result-table">
                    <!-- 右侧上方面板 -->
                    <template #first>
                        <!-- 编辑器内容 -->
                        <div contenteditable="true"></div>
                    </template>
                    <!-- 右侧下方面板 -->
                    <template #second>
                        <!-- <UITable :columns="columns" :data="tableData"/> -->
                    </template>
                </UISplitPane>
            </template>
        </UISplitPane>
    </div>
</template>

<style>
.demo2 {
    width: 100%;
    height: 100%;
    color: #333;
}

.panel {
    background: light-dark(#eeea, #3336);
    border-radius: 6px;
    padding: 8px;

    overflow: auto;
}

.result-table {
    padding-top: 0;
    padding-right: 0;
    padding-bottom: 0;
}
</style>
