import { Element, GroupElement, type Clip } from "./canvas.share";


// Flex layout options
export interface FlexLayoutOptions {
    flexDirection?: 'row' | 'column';
    justifyContent?: 'flex-start' | 'flex-end' | 'center' | 'space-between' | 'space-around';
    alignItems?: 'flex-start' | 'flex-end' | 'center' | 'stretch';
    flexWrap?: 'nowrap' | 'wrap';
}

export function performFlexLayout(element: GroupElement, availableSize: { width: number; height: number }, children: Element[]): void {
    if (!children || children.length === 0) return;
 
    let layoutOptions = element.layoutOptions as FlexLayoutOptions;
    console.log('layoutOptions', layoutOptions);
    if (!layoutOptions) {
        layoutOptions = {};
    }

    const flexDirection = layoutOptions.flexDirection || 'row';
    const justifyContent = layoutOptions.justifyContent || 'flex-start';
    const alignItems = layoutOptions.alignItems || 'center';

    const availableWidth = element.width || availableSize.width;
    const availableHeight = element.height || availableSize.height;

    if (flexDirection === 'row') {
        let totalChildWidth = 0;
        for (const child of children) {
            if (child.width) {
                totalChildWidth += child.width;
            }
        }

        let spacing = 0;
        if (justifyContent === 'space-between' && children.length > 1) {
            spacing = (availableWidth - totalChildWidth) / (children.length - 1);
        } else if (justifyContent === 'space-around' && children.length > 0) {
            spacing = (availableWidth - totalChildWidth) / (children.length * 2);
        }
        console.log('spacing', spacing, availableWidth, justifyContent, totalChildWidth, children.length);

        let x = 0;
        if (justifyContent === 'center') {
            x = (availableWidth - totalChildWidth) / 2;
        } else if (justifyContent === 'flex-end') {
            x = availableWidth - totalChildWidth;
        } else if (justifyContent === 'space-around') {
            x = spacing;
        }

        for (const child of children) {
            child.left = x;
            child.top = 0;

            if (alignItems === 'center') {
                child.top = (availableHeight - (child.height || 0)) / 2;
            } else if (alignItems === 'flex-end') {
                child.top = availableHeight - (child.height || 0);
            }

            if (justifyContent === 'space-around') {
                x += (child.width || 0) + spacing * 2;
            } else {
                x += (child.width || 0) + spacing;
            }
        }
    } else {
        let totalChildHeight = 0;
        for (const child of children) {
            if (child.height) {
                totalChildHeight += child.height;
            }
        }

        let spacing = 0;
        if (justifyContent === 'space-between' && children.length > 1) {
            spacing = (availableHeight - totalChildHeight) / (children.length - 1);
        } else if (justifyContent === 'space-around' && children.length > 0) {
            spacing = (availableHeight - totalChildHeight) / (children.length * 2);
        }

        let y = 0;
        if (justifyContent === 'center') {
            y = (availableHeight - totalChildHeight) / 2;
        } else if (justifyContent === 'flex-end') {
            y = availableHeight - totalChildHeight;
        } else if (justifyContent === 'space-around') {
            y = spacing;
        }

        for (const child of children) {
            child.left = 0;
            child.top = y;

            if (alignItems === 'center') {
                child.left = (availableWidth - (child.width || 0)) / 2;
            } else if (alignItems === 'flex-end') {
                child.left = availableWidth - (child.width || 0);
            }

            if (justifyContent === 'space-around') {
                y += (child.height || 0) + spacing * 2;
            } else {
                y += (child.height || 0) + spacing;
            }
        }
    }
}

export class FlexGroupElement extends GroupElement {
    constructor(options: {
        id?: string;
        left?: number;
        top?: number;
        width?: number;
        height?: number;
        layoutOptions?: FlexLayoutOptions;
        children?: Element[];
        fill?: string;
        stroke?: string;
        strokeWidth?: number;
        opacity?: number;
        translate?: { x: number; y: number };
        scale?: { x: number; y: number };
        rotate?: number;
        transformOrigin?: { x: number; y: number };
        clip?: Clip;
    }) {
        super({
            id: options.id,
            left: options.left,
            top: options.top,
            width: options.width,
            height: options.height,
            layout: performFlexLayout,
            layoutOptions: options.layoutOptions,
            children: options.children,
            fill: options.fill,
            stroke: options.stroke,
            strokeWidth: options.strokeWidth,
            opacity: options.opacity,
            translate: options.translate,
            scale: options.scale,
            rotate: options.rotate,
            transformOrigin: options.transformOrigin,
            clip: options.clip
        });
    }
}
