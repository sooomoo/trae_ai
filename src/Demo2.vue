<script setup lang="ts">
import { onMounted, ref } from 'vue';
import UISplitPane from './components/UISplitPane.vue';
import type { UITableColumn } from './components/UITable.vue';
import UITable from './components/UITable.vue';
import UITooltip from './components/UITooltip.vue';
import { dpr } from './core/dpr';
import { fps } from './core/fps';


const leftPanelSize = ref(0);
const tooltipVisible = ref(false);

const handleSizeChanged = (size: number) => {
    leftPanelSize.value = size;
}


const columns = ref<UITableColumn[]>([
  { key: 'id', title: 'ID', width: 80 },
  { key: 'name', title: '姓名', width: 150 },
  { key: 'age', title: '年龄', width: 100 },
  { key: 'email', title: '邮箱', width: 250 },
  { key: 'phone', title: '电话', width: 180 },
  { key: 'department', title: '部门', width: 150 },
  { key: 'position', title: '职位', width: 150 },
  { key: 'salary', title: '薪资', width: 150 }
]);
const tableData = ref<any[]>([])

const generateData = (count: number) => {
  const firstNames = ['张', '李', '王', '刘', '陈', '杨', '赵', '黄', '周', '吴']
  const lastNames = ['浩', '伟', '强', '军', '刚', '勇', '鹏', '杰', '超', '洋']
  const departments = ['技术部', '市场部', '人事部', '财务部', '产品部', '运营部']
  const positions = ['前端工程师', '后端工程师', '产品经理', '设计师', '测试工程师', '项目经理']

  return Array.from({ length: count }, (_, i) => {
    const firstName = firstNames[Math.floor(Math.random() * firstNames.length)] || ''
    const lastName = lastNames[Math.floor(Math.random() * lastNames.length)] || ''
    return {
      id: i + 1,
      name: firstName + lastName,
      age: Math.floor(Math.random() * 40) + 20,
      email: `${firstName}${lastName}${i}@company.com`,
      phone: `13${Math.floor(Math.random() * 100000000).toString().padStart(8, '0')}`,
      department: departments[Math.floor(Math.random() * departments.length)],
      position: positions[Math.floor(Math.random() * positions.length)],
      salary: (Math.floor(Math.random() * 30) + 20) * 1000
    }
  })
}
onMounted(async () => {
  // await new Promise(resolve => setTimeout(resolve, 5000));
  tableData.value = generateData(1000);
})
</script>

<template>
    <div class="demo2">
        <!-- <Demo/> -->
        <UISplitPane direction="horizontal" :anchorInitialSize="200" :minSize="200" firstClass="panel"
            @size-changed="handleSizeChanged">
            <!-- 左侧面板 -->
            <template #first>
                <div class="tooltip-demo">
                    <h3>Tooltip 演示</h3>
                    <div class="demo-section">
                        <h4>基本用法</h4>
                        <UITooltip text="这是一个简单的提示">
                            <button>hover 显示</button>
                        </UITooltip>
                    </div>
                    <div class="demo-section">
                        <h4>不同位置</h4>
                        <div class="position-demo">
                            <UITooltip text="上方提示" placement="top">
                                <button>上</button>
                            </UITooltip>
                            <UITooltip text="下方提示" placement="bottom">
                                <button>下</button>
                            </UITooltip>
                            <UITooltip text="左侧提示" placement="left">
                                <button>左</button>
                            </UITooltip>
                            <UITooltip text="右侧提示" placement="right">
                                <button>右</button>
                            </UITooltip>
                        </div>
                    </div>
                    <div class="demo-section">
                        <h4>不同主题</h4>
                        <UITooltip text="深色主题" theme="dark">
                            <button>深色</button>
                        </UITooltip>
                        <UITooltip text="浅色主题" theme="light">
                            <button>浅色</button>
                        </UITooltip>
                    </div>
                    <div class="demo-section">
                        <h4>自定义内容</h4>
                        <UITooltip>
                            <template #content>
                                <div class="custom-tooltip">
                                    <strong>自定义标题</strong>
                                    <p>这是自定义的提示内容</p>
                                </div>
                            </template>
                            <button>自定义内容</button>
                        </UITooltip>
                    </div>
                    <div class="demo-section">
                        <h4>点击触发</h4>
                        <UITooltip text="点击显示的提示" trigger="click">
                            <button>点击</button>
                        </UITooltip>
                    </div>
                    <div class="demo-section">
                        <h4>手动触发 (v-model)</h4>
                        <UITooltip text="通过v-model控制" trigger="manual" v-model="tooltipVisible">
                            <button @click="tooltipVisible = !tooltipVisible">切换</button>
                        </UITooltip>
                        <span class="tooltip-status">{{ tooltipVisible ? '显示' : '隐藏' }}</span>
                    </div>
                    <div class="demo-section overflow-test">
                        <h4>overflow:hidden 测试</h4>
                        <div class="overflow-box">
                            <UITooltip text="这个提示不会被裁剪，始终可见！">
                                <span>鼠标移入这里测试</span>
                            </UITooltip>
                        </div>
                    </div>
                </div>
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
                        <UITable :columns="columns" :data="tableData"/>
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

.tooltip-demo {
    padding: 16px;
}

.tooltip-demo h3 {
    margin: 0 0 16px 0;
    font-size: 18px;
}

.tooltip-demo h4 {
    margin: 12px 0 8px 0;
    font-size: 14px;
    color: #666;
}

.demo-section {
    margin-bottom: 16px;
}

.demo-section button {
    padding: 8px 16px;
    margin-right: 8px;
    border: 1px solid #ddd;
    border-radius: 4px;
    background: #fff;
    cursor: pointer;
}

.demo-section button:hover {
    background: #f5f5f5;
}

.position-demo {
    display: flex;
    gap: 8px;
}

.custom-tooltip {
    padding: 4px 0;
}

.custom-tooltip strong {
    display: block;
    margin-bottom: 4px;
}

.custom-tooltip p {
    margin: 0;
    font-size: 12px;
    color: #ccc;
}

.overflow-test {
    margin-top: 24px;
    padding-top: 16px;
    border-top: 1px dashed #ccc;
}

.overflow-box {
    overflow: hidden;
    padding: 8px;
    background: #f0f0f0;
    border-radius: 4px;
}
</style>
