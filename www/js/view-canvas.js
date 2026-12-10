'use strict';

const energyFlowViewCanvas = (() => {
    function render(diagram, drawElement) {
        $('.placeholders').empty();
        const byPosition = (left, right) => (left.position ?? Infinity) - (right.position ?? Infinity);
        for (const element of Object.values(diagram.elements).sort(byPosition)) drawElement(element);
        for (const path of Object.values(diagram.defs)) drawElement(path);
        for (const line of Object.values(diagram.lines).sort(byPosition)) drawElement(line);
        for (const animation of Object.values(diagram.animations)) drawElement(animation);
    }

    function fits(width, height, elements, visibleElements, data, measureElement) {
        let right = 0;
        let bottom = 0;
        let metrics;
        for (const element of elements) {
            const { type, id, pos_x, pos_y, stroke = 0 } = element;
            let { width = 1, height = 1 } = element;
            if (type === 'circle') {
                width = height = element.radius;
            } else if (type === 'text') {
                if (Object.hasOwn(visibleElements, id) && document.getElementById(id)) {
                    const size = measureElement(id);
                    width = size.width / 2;
                    height = size.height / 2;
                } else {
                    // Hidden views have no SVG nodes to measure.
                    metrics ??= document.createElement('canvas').getContext('2d');
                    const fontSize = Number(element.font_size) || 16;
                    metrics.font = `${fontSize}px ${element.font_family || 'sans-serif'}`;
                    const value = element.source_display === 'own_text' ? element.text : data?.values?.[id] ?? element.text;
                    const text = [element.prepend, value, element.append, element.unit].join('');
                    const lines = text.split(/<br>|\n/);
                    width = Math.max(...lines.map(line => metrics.measureText(line).width)) / 2;
                    height = lines.length * fontSize / 2;
                }
            }
            right = Math.max(right, Number(pos_x) + Number(width) + Number(stroke));
            bottom = Math.max(bottom, Number(pos_y) + Number(height) + Number(stroke));
        }
        return { width: width > right, height: height > bottom };
    }

    return { render, fits };
})();
