
export class ScrollDispatcher {
  toElement: HTMLElement;
  fromElement: HTMLElement;
  duration: number;
  startTime: number | null;
  startScroll: { top: number; left: number };
  targetScroll: { top: number; left: number };
  rafId: number | null;
  ease: (t: number) => number;
  private scrollListener: (evt: WheelEvent) => void;

  constructor(fromElement: HTMLElement, toElement: HTMLElement, duration = 100) {
    this.fromElement = fromElement;
    this.toElement = toElement;
    this.duration = duration; // 动画总时长（ms）
    this.startTime = null;
    this.startScroll = { top: 0, left: 0 };
    this.targetScroll = { top: 0, left: 0 };
    this.rafId = null;
    this.ease = this.easeOutQuad; // 可换其他缓动函数
    this.scrollListener = this.onStageWheel.bind(this);
    this.fromElement.addEventListener('wheel', this.scrollListener);
  }

  private onStageWheel(evt: WheelEvent){ 
      this.startScroll = { top: this.toElement.scrollTop, left: this.toElement.scrollLeft };
      const delta = evt.deltaY;
      let left = this.startScroll.left,
        top = this.startScroll.top;
      if (evt.shiftKey) {
        left += delta;
      } else {
        top += delta;
      }
      this.scrollTo(top, left);
  }

  // 缓动函数：easeOutQuad（类似 CSS ease-out，流畅自然）
  private easeOutQuad(t: number) {
    return t * (2 - t);
  }

  // 更新目标位置（可被频繁调用）
  private scrollTo(targetTop: number, targetLeft: number) {
    this.targetScroll = { top: Math.max(0, targetTop), left: Math.max(0, targetLeft) };
    this.targetScroll.top = Math.min(
      this.toElement.scrollHeight - this.toElement.clientHeight,
      Math.max(0, targetTop),
    );
    this.targetScroll.left = Math.min(
      this.toElement.scrollWidth - this.toElement.clientWidth,
      Math.max(0, targetLeft),
    );

    if (
      this.startScroll.left === this.targetScroll.left &&
      this.startScroll.top === this.targetScroll.top
    )
      return;

    this.startTime = performance.now();
    if (this.rafId === null) {
      // 如果没有动画在运行，启动新动画
      this.rafId = requestAnimationFrame((now) => this.animate(now));
    }
  }

  private animate(now: number) {
    const elapsed = now - this.startTime!;
    const progress = Math.min(elapsed / this.duration, 1);
    const easedProgress = this.ease(progress);

    // 当前应处的位置：从 startScroll → targetScroll
    const currentScroll = {
      top: this.startScroll.top + (this.targetScroll.top - this.startScroll.top) * easedProgress,
      left:
        this.startScroll.left + (this.targetScroll.left - this.startScroll.left) * easedProgress,
    };

    this.toElement.scrollTo({ top: currentScroll.top, left: currentScroll.left });

    this.rafId = null;
    if (progress < 1) {
      this.rafId = requestAnimationFrame((nextNow) => this.animate(nextNow));
    }
  }

  // 可选：立即停止动画
  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.fromElement.removeEventListener('wheel', this.scrollListener);
  }
}
