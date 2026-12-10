'use strict';

const energyFlowViewRuntime = (() => {
    let model;
    let latestData;
    let drawn = false;
    let generation = 0;

    function url(page, id = model?.activeId) {
        const current = new URL(window.location.href);
        const target = page ? new URL(page, current) : current;
        target.search = current.search;
        if (id && id !== 'default') {
            target.searchParams.set('view', id);
        } else {
            target.searchParams.delete('view');
        }
        return target;
    }

    function notify() {
        document.dispatchEvent(new Event('energyflow-views-changed'));
    }

    function updateAddress() {
        const address = url();
        if (address.href !== window.location.href && address.protocol !== 'file:') {
            history.replaceState(history.state, '', address);
        }
    }

    function clearEditor() {
        // Cancel tools that still refer to a selection or a line in the previous view.
        $('.connect_elements.red').trigger('click');
        $('#align_elements').trigger('click');
        $('#config_bar').removeClass('show skeleton');
        $('.elm_config').off();
        $('#mouse_contextmenu').hide();
        $('#svg_config_div').removeClass('noscroll');
        globalSelection.clear();
        globalClipboard.clear();
        globalUndoStack = [];
        globalRedoStack = [];
        $('#edit_undo, #edit_redo, #duplicate_elements, #stack_action').addClass('not_active');
        document.dispatchEvent(new Event('energyflow-clear-selection'));
    }

    function load(fullConfig) {
        if (model && !displayMode) clearEditor();
        model = new EnergyFlowViews(fullConfig, new URL(window.location.href).searchParams.get('view'));
        drawn = false;
        generation++;
        oldRefreshObj = {};
        updateAddress();
        return model.current;
    }

    function draw() {
        generation++;
        energyFlowViewCanvas.render(model.current, svgElement);
        drawn = true;
        if (latestData) refreshData(latestData, true);
        notify();
    }

    function edit(action, value) {
        if (!model || displayMode) return false;
        const previousId = model.activeId;
        if (!model[action](value)) return false;
        if (action !== 'select') globalConfigChanged = true;
        if (model.activeId !== previousId) {
            clearEditor();
            oldRefreshObj = {};
            updateAddress();
            draw();
        } else {
            notify();
        }
        return true;
    }

    window.energyFlowViewActions = {
        get views() { return model?.views || []; },
        get activeId() { return model?.activeId; },
        select(id) {
            if (!displayMode) return edit('select', id);
            if (id !== model?.activeId && model?.views.some(view => view.id === id)) {
                window.location.assign(url(undefined, id));
            }
        },
        create(name) { return edit('create', name); },
        rename(name) { return edit('rename', name); },
        remove() { return edit('remove'); },
        url
    };

    return {
        load,
        draw,
        url,
        snapshot: () => model.snapshot(),
        nextElementId: () => model.nextElementId(),
        get generation() { return generation; },
        canvasFits(width, height) {
            return energyFlowViewCanvas.fits(width, height, model.elements(), model.current.elements, latestData, getElementCoords);
        },
        filterData(data, preview) {
            // A preview response contains just one element. Keep the latest instance-wide
            // data so switching canvases can immediately populate all its saved elements.
            if (!preview) latestData = data;
            if (!drawn) return;
            const { elements, lines, animations } = model.current;
            const visible = id => Object.hasOwn(elements, id) || Object.hasOwn(lines, id) || Object.hasOwn(animations, id);
            return Object.fromEntries(Object.entries(data).map(([key, entries]) => [
                key, Object.fromEntries(Object.entries(entries).filter(([id]) => visible(id)))
            ]));
        },
        reconnectUrl(hash) {
            const target = url();
            target.searchParams.set('hash', hash);
            return target;
        },
        resolveFrameUrl(value) {
            // Same-instance links are stored without a hostname, instance number or proxy prefix.
            if (typeof value === 'string' && /^\?view=[^&#]+$/.test(value)) {
                return url('index.html', new URLSearchParams(value).get('view')).href;
            }
            return value;
        }
    };
})();
