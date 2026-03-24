import { ref } from "vue";

// 创建一个媒体查询监听器
const darkModeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

export const colorScheme = ref<'dark' | 'light'>(darkModeMediaQuery.matches ? 'dark' : 'light');

// 定义处理函数
function handleColorSchemeChange(matches: boolean) {
  if (matches) {
    console.log('当前是深色模式', colorScheme.value);
    // 应用深色主题样式
    colorScheme.value = 'dark';
  } else {
    console.log('当前是浅色模式', colorScheme.value);
    // 应用浅色主题样式
    colorScheme.value = 'light';
  }
}
 
// 监听变化（现代浏览器）
darkModeMediaQuery.addEventListener('change', (event) => handleColorSchemeChange(event.matches));
