 
export class ContinuniusAnimate {
  private from: number[];
  private to: number[];
  private duration: number; 
  private startTime: number | null;
  private rafId: number | null;

  callback?: (arr: number[]) => void;

  constructor(callback?: (arr: number[]) => void) {   
    this.from = [];
    this.to = [];
    this.duration = 200;
    this.startTime = null;
    this.rafId = null;
    this.callback = callback;
  }

  setFrom(...args: number[]) {
    this.from = args;
  }

  animateTo(...args: number[]) {
    if (this.from.length !== args.length || args.length < 1) {
      throw new Error('from and to must have the same length and at least one element');
    }
    this.to = args;
    this.startTime = performance.now();
    if (this.rafId === null) {
      // 如果没有动画在运行，启动新动画
      this.rafId = requestAnimationFrame(this.animate.bind(this));
    }
  }
  
  // 缓动函数：easeOutQuad（类似 CSS ease-out，流畅自然）
  private easeOutQuad(t: number) {
    return t * (2 - t);
  }
  private animate(timestamp: number) {
    if (this.startTime === null) {
      this.startTime = timestamp;
    }
    const t = (timestamp - this.startTime) / this.duration;
    const progress = Math.min(t, 1);
    const easedProgress = this.easeOutQuad(progress);

    const newArr :number[] = [];
    for (let i = 0; i < this.from.length; i++) {
      newArr.push(this.from[i]! + (this.to[i]! - this.from[i]!) * easedProgress);
    } 
    if (progress < 1) {
      this.callback?.(newArr);
      this.rafId = requestAnimationFrame(this.animate.bind(this));
    } else {
      this.rafId = null;
      this.callback?.(this.to);
    }
  }
}