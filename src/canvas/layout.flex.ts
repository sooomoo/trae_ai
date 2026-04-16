import { GroupElement, type AnyElement, type Clip } from "./canvas.share";

export type FlexDirection = 'row' | 'column';
export type FlexJustifyContent = 'flex-start' | 'flex-end' | 'center' | 'space-between' | 'space-around';
export type FlexAlignItems = 'flex-start' | 'flex-end' | 'center' | 'stretch';
export type FlexFlexWrap = 'nowrap' | 'wrap';

export class FlexGroupElement extends GroupElement {
    flexDirection?: FlexDirection;
    justifyContent?: FlexJustifyContent;
    alignItems?: FlexAlignItems;
    flexWrap?: FlexFlexWrap;
    gap?: number;

    constructor(options: {
        id?: string;
        left?: number;
        top?: number;
        width?: number;
        height?: number;
        flexDirection?: FlexDirection;
        justifyContent?: FlexJustifyContent;
        alignItems?: FlexAlignItems;
        flexWrap?: FlexFlexWrap;
        gap?: number;
        children?: AnyElement[];
        fill?: string;
        stroke?: string;
        strokeWidth?: number;
        opacity?: number;
        translate?: { x: number; y: number };
        scale?: { x: number; y: number };
        rotate?: number;
        transformOrigin?: { x: number; y: number };
        clip?: Clip;
        borderRadius?: number | number[];
        fillRule?: CanvasFillRule;
        lineDash?: number[];
        lineCap?: 'butt' | 'round' | 'square';
        lineJoin?: 'miter' | 'round' | 'bevel';
        lineDashOffset?: number;
        miterLimit?: number;
    }) {
        super({
            id: options.id,
            left: options.left,
            top: options.top,
            width: options.width,
            height: options.height,
            children: options.children,
            fill: options.fill,
            stroke: options.stroke,
            strokeWidth: options.strokeWidth,
            opacity: options.opacity,
            translate: options.translate,
            scale: options.scale,
            rotate: options.rotate,
            transformOrigin: options.transformOrigin,
            clip: options.clip,
            borderRadius: options.borderRadius,
            fillRule: options.fillRule,
            lineDash: options.lineDash,
            lineCap: options.lineCap,
            lineJoin: options.lineJoin,
            lineDashOffset: options.lineDashOffset,
            miterLimit: options.miterLimit,
        });
        this.flexDirection = options.flexDirection || 'row';
        this.justifyContent = options.justifyContent || 'flex-start';
        this.alignItems = options.alignItems || 'center';
        this.flexWrap = options.flexWrap || 'nowrap';
        this.gap = options.gap || 0;
    }

    measure(aw: number, ah: number): void {
        if (!this.children || this.children.length === 0) {
            super.measure(aw, ah);
            return
        }

        const flexDirection = this.flexDirection || 'row';
        const justifyContent = this.justifyContent || 'flex-start';
        const alignItems = this.alignItems || 'center';
        const flexWrap = this.flexWrap || 'nowrap';
        const gap = this.gap || 0;

        const availableWidth = this.width || aw;
        const availableHeight = this.height || ah;

        if (flexDirection === 'row') {
            let totalChildWidth = 0;
            for (const child of this.children) {
                if (child._finalWidth) {
                    totalChildWidth += child._finalWidth;
                }
            }

            let spacing = 0;
            if (justifyContent === 'space-between' && this.children.length > 1) {
                spacing = (availableWidth - totalChildWidth) / (this.children.length - 1);
            } else if (justifyContent === 'space-around' && this.children.length > 0) {
                spacing = (availableWidth - totalChildWidth) / (this.children.length * 2);
            }
            console.log('spacing', totalChildWidth, spacing, availableWidth, justifyContent, totalChildWidth, this.children.length);

            let x = 0;
            if (justifyContent === 'center') {
                x = (availableWidth - totalChildWidth) / 2;
            } else if (justifyContent === 'flex-end') {
                x = availableWidth - totalChildWidth;
            } else if (justifyContent === 'space-around') {
                x = spacing;
            }

            for (const child of this.children) {
                child.left = x;
                child.top = 0;

                if (alignItems === 'center') {
                    child.top = (availableHeight - (child._finalHeight || 0)) / 2;
                } else if (alignItems === 'flex-end') {
                    child.top = availableHeight - (child._finalHeight || 0);
                }

                if (justifyContent === 'space-around') {
                    x += (child._finalWidth || 0) + spacing * 2;
                } else {
                    x += (child._finalWidth || 0) + spacing;
                }
            }
        } else {
            let totalChildHeight = 0;
            for (const child of this.children) {
                if (child._finalHeight) {
                    totalChildHeight += child._finalHeight;
                }
            }

            let spacing = 0;
            if (justifyContent === 'space-between' && this.children.length > 1) {
                spacing = (availableHeight - totalChildHeight) / (this.children.length - 1);
            } else if (justifyContent === 'space-around' && this.children.length > 0) {
                spacing = (availableHeight - totalChildHeight) / (this.children.length * 2);
            }

            let y = 0;
            if (justifyContent === 'center') {
                y = (availableHeight - totalChildHeight) / 2;
            } else if (justifyContent === 'flex-end') {
                y = availableHeight - totalChildHeight;
            } else if (justifyContent === 'space-around') {
                y = spacing;
            }

            for (const child of this.children) {
                child.left = 0;
                child.top = y;

                if (alignItems === 'center') {
                    child.left = (availableWidth - (child._finalWidth || 0)) / 2;
                } else if (alignItems === 'flex-end') {
                    child.left = availableWidth - (child._finalWidth || 0);
                }

                if (justifyContent === 'space-around') {
                    y += (child._finalHeight || 0) + spacing * 2;
                } else {
                    y += (child._finalHeight || 0) + spacing;
                }
            }
        }

        this._finalWidth = availableWidth;
        this._finalHeight = availableHeight;
        this._applyBoundaryClip();
        this._buildPath();
        this._buildDefaultRelativeAABB();
    }
}
