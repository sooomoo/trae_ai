import { ref } from "vue";

export const dpr = ref(window.devicePixelRatio);

console.log("enter dpr");
setInterval(() => {
  const currentDpr = window.devicePixelRatio;
  if (dpr.value != currentDpr) {
    dpr.value = currentDpr;
  }
}, 16);
