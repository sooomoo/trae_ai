import { isColorValue, lerpColor } from "../core/color";
import { fontParser } from "../core/font-parser";
import { textMeasurer } from "../core/text-measurer";
import { getEasing, type EasingName } from "./canvas.ease";
import { ElementType, type AnyElement, type ImageElement, type RichTextElement, type TextElement } from "./canvas.share";

const layoutProps = new Set<string>(['width', 'height', 'fontSize', 'children', 'layout', 'layoutOptions',
    'text', 'font', 'fontFamily', 'fontWeight', 'maxWidth', 'lineHeight', 'maxLines',
    'src', 'image', 'segments', 'parentId'
]);
const renderProps = new Set<string>(['translate', 'scale', 'rotate', 'transformOrigin', 'borderRadius',
    'left', 'top', 'points', 'commands', 'objectFit', 'slice']);
const paintProps = new Set<string>(['opacity', 'fill', 'stroke', 'strokeWidth', 'clip', 'textAlign', 'verticalAlign',
    'textDecorationWidth', 'fontStyle', 'textDecoration', 'textDecorationColor', 'textDecorationWidth',
    'lineCap', 'lineJoin', 'closed', 'color', 'backgroundColor'
]);
const imageCache: Map<string, HTMLImageElement> = new Map();

interface Animation {
    elementId: string;
    property: string;
    from: number | string;
    to: number | string;
    duration: number;
    startTime: number;
    ease: EasingName;
    id: string;
    valueType: 'number' | 'color';
    reverse: boolean;
    forever: boolean;
    isReversing: boolean;
}

export abstract class ElementTree {
    private needsUpdateLayout: boolean = true;
    private needsUpdateRenders: boolean = true;
    private needsPaint: boolean = true;
    private animations: Map<string, Animation> = new Map();
    private rootElements: string[] = [];
    private renderableElementsCache: AnyElement[] = [];
    private viewportElementsCache: AnyElement[] = [];
    private elements: Map<string, AnyElement> = new Map();

    updateLayouts(availableWidth: number, availableHeight: number): void {
        const renderable: AnyElement[] = [];
        const stack: AnyElement[] = [];
        const roots = this.rootElements.map(id => this.elements.get(id)).filter((el): el is AnyElement => el !== undefined);
        for (let i = roots.length - 1; i >= 0; i--) {
            const root = roots[i]!;
            root.__parent = undefined;
            stack.push(root);
        }

        while (stack.length > 0) {
            const element = stack.pop()!; 
            if (element.type === ElementType.TEXT) {
                this.measureTextElement(element as TextElement);
            } else if (element.type === ElementType.RICH_TEXT) {
                this.measureRichTextElement(element as RichTextElement);
            } else if (element.type === ElementType.GROUP) {
                if (element.layout) {
                    const children = element.children.map(id => this.elements.get(id)).filter((el): el is AnyElement => el !== undefined);
                    const availableSize = {
                        width: element.width || availableWidth,
                        height: element.height || availableHeight
                    }
                    element.layout(element, availableSize, children);
                }
            }

            renderable.push(element);

            if (element.children && element.children.length > 0) {
                for (let j = element.children.length - 1; j >= 0; j--) {
                    const childId = element.children[j]!;
                    const child = this.elements.get(childId);
                    if (child) {
                        child.__parent = element;
                        stack.push(child);
                    }
                }
            }
        }

        this.renderableElementsCache = renderable;
    }

    updateAnimations(timestamp: number) {
        const animationsToRemove: string[] = [];

        let checkProp = ''
        for (const [animId, anim] of this.animations) {
            const element = this.elements.get(anim.elementId);
            if (!element) {
                animationsToRemove.push(animId);
                continue
            }

            const elapsed = timestamp - anim.startTime;
            const progress = Math.min(elapsed / anim.duration, 1);
            const easedProgress = getEasing(anim.ease).getValue(progress);

            let currentValue: number | string;
            if (anim.valueType === 'color') {
                currentValue = lerpColor(anim.from as string, anim.to as string, easedProgress);
            } else {
                currentValue = (anim.from as number) + ((anim.to as number) - (anim.from as number)) * easedProgress;
            }

            checkProp = anim.property
            if (anim.property.includes('.')) {
                const [parentProp, childProp] = anim.property.split('.');
                checkProp = parentProp!
                if (!element[checkProp]) {
                    element[checkProp] = {};
                }
                element[checkProp][childProp!] = currentValue;
            } else {
                element[checkProp] = currentValue;
            }
            element.__isAnimating = true;

            if (!this.needsUpdateLayout && layoutProps.has(checkProp)) {
                this.needsUpdateLayout = true;
            }
            if (!this.needsUpdateRenders && renderProps.has(checkProp)) {
                this.needsUpdateRenders = true;
            }
            if (!this.needsPaint && paintProps.has(checkProp)) {
                this.needsPaint = true;
            }

            if (progress >= 1) {
                if (anim.reverse && anim.forever) {
                    const temp = anim.from;
                    anim.from = anim.to;
                    anim.to = temp;
                    anim.isReversing = !anim.isReversing;
                    anim.startTime = timestamp;
                } else if (anim.reverse && !anim.isReversing) {
                    const temp = anim.from;
                    anim.from = anim.to;
                    anim.to = temp;
                    anim.isReversing = true;
                    anim.startTime = timestamp;
                } else if (anim.forever) {
                    anim.startTime = timestamp;
                } else {
                    animationsToRemove.push(animId);
                    if (element) {
                        element.__isAnimating = false;
                    }
                }
            }
        }

        for (const animId of animationsToRemove) {
            this.animations.delete(animId);
        }
    }

    addElement(element: AnyElement, parentId?: string): void {
        if (element.type === ElementType.IMAGE) {
            const imageElement = element as ImageElement;

            if (imageCache.has(imageElement.src)) {
                const cachedImage = imageCache.get(imageElement.src)!;
                imageElement.image = cachedImage;
                if (!imageElement.width && !imageElement.height) {
                    imageElement.width = cachedImage.width;
                    imageElement.height = cachedImage.height;
                } else if (imageElement.width && !imageElement.height) {
                    imageElement.height = cachedImage.height * (imageElement.width / cachedImage.width);
                } else if (!imageElement.width && imageElement.height) {
                    imageElement.width = cachedImage.width * (imageElement.height / cachedImage.height);
                }
                this.needsUpdateLayout = true;
            } else {
                const img = new Image();
                img.src = imageElement.src;
                img.onload = () => {
                    imageCache.set(imageElement.src, img);
                    imageElement.image = img;
                    if (!imageElement.width && !imageElement.height) {
                        imageElement.width = img.width;
                        imageElement.height = img.height;
                    } else if (imageElement.width && !imageElement.height) {
                        imageElement.height = img.height * (imageElement.width / img.width);
                    } else if (!imageElement.width && imageElement.height) {
                        imageElement.width = img.width * (imageElement.height / img.height);
                    }
                    this.needsUpdateLayout = true;
                };
            }
        }

        if (parentId) {
            element.parentId = parentId;
            const parent = this.elements.get(parentId);
            if (parent) {
                if (!parent.children) {
                    parent.children = [];
                }
                parent.children.push(element.id);
            }
        } else {
            this.rootElements.push(element.id);
        }

        this.elements.set(element.id, element);
        this.needsUpdateLayout = true;
    }

    removeElement(elementId: string): void {
        const element = this.elements.get(elementId);
        if (element && !element.parentId) {
            const index = this.rootElements.indexOf(elementId);
            if (index > -1) {
                this.rootElements.splice(index, 1);
            }
        }

        this.elements.delete(elementId);

        for (const [animId, anim] of this.animations) {
            if (anim.elementId === elementId) {
                this.animations.delete(animId);
            }
        }

        for (const element of this.elements.values()) {
            if (element.children) {
                const index = element.children.indexOf(elementId);
                if (index > -1) {
                    element.children.splice(index, 1);
                }
            }
        }
        this.needsUpdateLayout = true;
    }

    clearAllElements(): void {
        this.elements.clear();
        this.rootElements = [];
        this.animations.clear();
        this.renderableElementsCache = [];
        this.needsUpdateRenders = true;
        this.needsUpdateLayout = true;
        this.needsPaint = true;
    }

    updateElement(elementId: string, properties: Partial<AnyElement>): void {
        const element = this.elements.get(elementId);
        if (!element) return;

        const updatedElement = { ...element, ...properties };
        this.elements.set(elementId, updatedElement as any);

        const keys = Object.keys(properties);
        if (keys.some(key => layoutProps.has(key))) {
            this.needsUpdateLayout = true;
        } else if (keys.some(key => renderProps.has(key))) {
            this.needsUpdateRenders = true;
        } else {
            this.needsPaint = true;
        }
    }

    animate(elementId: string, property: string, from: number | string, to: number | string, duration: number, ease: string = 'linear', reverse: boolean = false, forever: boolean = false): void {
        const valueType: 'number' | 'color' = isColorValue(from) && isColorValue(to) ? 'color' : 'number';

        const animation: Animation = {
            elementId,
            property,
            from,
            to,
            duration,
            startTime: performance.now(),
            ease: ease as EasingName,
            id: `anim_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            valueType,
            reverse,
            forever,
            isReversing: false
        };

        this.animations.set(animation.id, animation);
    }

    animateTransform(elementId: string, property: 'translate' | 'scale' | 'rotate', from: { x: number; y: number } | number, to: { x: number; y: number } | number, duration: number, ease: string = 'linear', reverse: boolean = false, forever: boolean = false): void {
        if (property === 'rotate') {
            const fromValue = from as number;
            const toValue = to as number;
            this.animate(elementId, 'rotate', fromValue, toValue, duration, ease, reverse, forever);
        } else {
            const fromObj = from as { x: number; y: number };
            const toObj = to as { x: number; y: number };

            this.animate(elementId, `${property}.x`, fromObj.x, toObj.x, duration, ease, reverse, forever);
            this.animate(elementId, `${property}.y`, fromObj.y, toObj.y, duration, ease, reverse, forever);
        }
    }

    private measureTextElement(element: TextElement): void {
        const {
            text = '',
            font,
            fontSize,
            fontFamily,
            fontWeight,
            lineHeight,
            maxWidth,
            maxLines,
            width: specifiedWidth,
            height: specifiedHeight
        } = element;

        const parsedFont = fontParser.parse(font);
        const resolvedFontSize = fontSize ?? parsedFont.fontSize;
        const resolvedFontFamily = fontFamily ?? parsedFont.fontFamily;
        const resolvedFontWeight = fontWeight ?? parsedFont.fontWeight;
        const resolvedLineHeight = lineHeight ?? parsedFont.lineHeight;

        const measurement = textMeasurer.measure({
            text,
            fontSize: resolvedFontSize,
            fontFamily: resolvedFontFamily,
            fontWeight: resolvedFontWeight,
            lineHeight: resolvedLineHeight,
            maxWidth,
            maxLines
        });

        element.__measurements = {
            width: measurement.width,
            height: measurement.height,
            lines: measurement.lines,
            lineHeight: measurement.lineHeight
        };

        let renderWidth: number;
        let renderHeight: number;

        if (specifiedWidth !== undefined) {
            renderWidth = specifiedWidth;
        } else if (maxWidth !== undefined) {
            renderWidth = Math.min(measurement.width, maxWidth);
        } else {
            renderWidth = measurement.width;
        }

        if (specifiedHeight !== undefined) {
            renderHeight = specifiedHeight;
        } else if (maxLines !== undefined && lineHeight !== undefined) {
            renderHeight = Math.min(measurement.height, maxLines * lineHeight);
        } else {
            renderHeight = measurement.height;
        }

        element.__renderSize = { width: renderWidth, height: renderHeight };
    }

    private measureRichTextElement(element: RichTextElement): void {
        const { segments, width: specifiedWidth, lineHeight: elementLineHeight } = element;

        if (!segments || segments.length === 0) {
            element.__measurements = { width: 0, height: 0, lineHeight: elementLineHeight || 16.8, segments: [] };
            element.__renderSize = { width: 0, height: 0 };
            return;
        }

        const resolvedLineHeight = elementLineHeight || 16.8;
        const maxWidth = specifiedWidth || Infinity;
        const measuredSegments: { width: number; height: number; metrics: TextMetrics }[] = [];
        let totalWidth = 0;
        let totalHeight = 0;

        for (const segment of segments) {
            const { text, font, fontSize, fontFamily, fontWeight, lineHeight } = segment;
            const parsedFont = fontParser.parse(font);
            const resolvedFontSize = fontSize ?? parsedFont.fontSize;
            const resolvedFontFamily = fontFamily ?? parsedFont.fontFamily;
            const resolvedFontWeight = fontWeight ?? parsedFont.fontWeight;
            const resolvedSegmentLineHeight = lineHeight ?? resolvedLineHeight;

            const measurement = textMeasurer.measure({
                text,
                fontSize: resolvedFontSize,
                fontFamily: resolvedFontFamily,
                fontWeight: resolvedFontWeight,
                lineHeight: resolvedSegmentLineHeight,
                maxWidth: maxWidth
            });

            if (measurement.lines.length > 0) {
                measuredSegments.push({
                    width: measurement.width,
                    height: measurement.height,
                    metrics: measurement.lines[0]!.metrics
                });
                totalWidth = Math.max(totalWidth, measurement.width);
                totalHeight += measurement.height;
            }
        }

        if (measuredSegments.length > 0 && totalHeight === 0) {
            totalHeight = resolvedLineHeight;
        }

        element.__measurements = {
            width: totalWidth,
            height: totalHeight,
            lineHeight: resolvedLineHeight,
            segments: measuredSegments
        };

        const renderWidth = specifiedWidth ?? totalWidth;
        const renderHeight = element.height ?? totalHeight;

        element.__renderSize = { width: renderWidth, height: renderHeight };
    }
}