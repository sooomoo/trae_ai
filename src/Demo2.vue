<script setup lang="ts">
import { onMounted, ref } from 'vue';
import UISplitPane from './components/UISplitPane.vue';
import type { UITableColumn } from './components/UITable.vue';
import UITable from './components/UITable.vue';
import { dpr } from './core/dpr';
import { fps } from './core/fps';


const leftPanelSize = ref(0);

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
                <!-- 左侧内容 -->

            </template>
            <!-- 右侧面板 -->
            <template #second>
                <UISplitPane direction="vertical" :anchor="'first'" :anchorInitialSize="200" :minSize="200"
                    firstClass="panel" secondClass="panel result-table">
                    <!-- 右侧上方面板 -->
                    <template #first>
                        dpr:{{ dpr }}<br>
                        fps: {{ fps }}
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
