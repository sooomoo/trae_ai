import { ref } from "vue";

export const fps = ref(0);
let rafId: number | null = null;
let lastFpsUpdate = performance.now();
let fpsFrameCount = 0;

const startFpsCounter = () => {
  const loop = (timestamp: number) => {
    fpsFrameCount++;
    const elapsed = timestamp - lastFpsUpdate;

    if (elapsed >= 1000) {
      fps.value = Math.round((fpsFrameCount * 1000) / elapsed);
      fpsFrameCount = 0;
      lastFpsUpdate = timestamp;
    }

    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
};
export const stopFpsCounter = () => {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
};

startFpsCounter();
