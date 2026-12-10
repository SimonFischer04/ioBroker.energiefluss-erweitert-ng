'use strict';

const EnergyFlowViews = require('../www/js/view-model.js');

/**
 * Copies one scene and its referenced data sources into a separate view.
 *
 * @param source Source workspace
 * @param target Saved destination workspace, if any
 * @param options Selected view and optional destination name
 * @param options.view Source view ID
 * @param options.name Destination view name
 * @param options.sourceNamespace Namespace used as a fallback name
 * @param rewriteReferences Rewrites image paths and instance IDs
 */
function importView(source, target, { view, name, sourceNamespace }, rewriteReferences) {
    const sourceViews = new EnergyFlowViews(source);
    if (!sourceViews.select(view)) {
        throw new Error('viewMissing');
    }

    const { elements, defs, lines, animations, datasources = {}, basic } = sourceViews.current;
    const viewName = name?.trim() || sourceViews.views.find(entry => entry.id === view).name || sourceNamespace;
    const emptyWorkspace = { ...source, ...EnergyFlowViews.emptyDiagram(), views: [], datasources };
    const targetViews = new EnergyFlowViews(target || rewriteReferences(emptyWorkspace));
    if (target) {
        targetViews.create(viewName);
    } else {
        targetViews.rename(viewName);
    }

    const current = targetViews.current;
    current.datasources ??= {};
    const elementIds = new Map();
    const takenIds = new Set(Object.keys(target?.elements ?? {}));
    let nextElementId = targetViews.nextElementId();
    for (const id of Object.keys(elements)) {
        const newId = takenIds.has(id) ? nextElementId++ : Number(id);
        if (!Number.isSafeInteger(newId) || newId < 0) {
            throw new Error('invalidConfiguration');
        }
        elementIds.set(id, newId);
        takenIds.add(String(newId));
        nextElementId = Math.max(nextElementId, newId + 1);
    }

    const datasourceIds = new Map();
    let nextDatasourceId = Math.max(-1, ...Object.keys(current.datasources).map(Number)) + 1;
    function mapDatasource(id) {
        if (Number(id) < 0 || !Object.hasOwn(datasources, id)) {
            return -1;
        }
        const key = String(id);
        if (!datasourceIds.has(key)) {
            const datasource = rewriteReferences(datasources[key], target ? elementIds : undefined);
            const identical = Object.entries(current.datasources).find(
                ([, candidate]) =>
                    candidate.source === datasource.source &&
                    (candidate.factor ?? 1) === (datasource.factor ?? 1) &&
                    candidate.alias === datasource.alias &&
                    !candidate.deleted,
            );
            const newId = identical ? Number(identical[0]) : nextDatasourceId++;
            if (!identical) {
                current.datasources[newId] = datasource;
            }
            datasourceIds.set(key, newId);
        }
        return datasourceIds.get(key);
    }

    const viewId = targetViews.activeId;
    function copyEntry(entry, id) {
        const item = rewriteReferences(entry, target ? elementIds : undefined);
        item.id = id;
        for (const property of ['source', 'source_action']) {
            if (Object.hasOwn(item, property)) {
                item[property] = mapDatasource(item[property]);
            }
        }
        for (const property of ['add', 'subtract']) {
            if (Array.isArray(item[property])) {
                item[property] = item[property].map(mapDatasource);
            }
        }
        if (typeof item.url === 'string' && /^\?view=[^&#]+$/.test(item.url)) {
            const linkedView = new URLSearchParams(item.url).get('view');
            item.url = linkedView === view ? `?view=${encodeURIComponent(viewId)}` : '';
        }
        return item;
    }

    for (const [id, element] of Object.entries(elements)) {
        const newId = elementIds.get(id);
        current.elements[newId] = copyEntry(element, newId);
    }
    for (const [id, definition] of Object.entries(defs)) {
        const [, from, to] = /^path_(\d+)_(\d+)$/.exec(id) || [];
        if (!elementIds.has(from) || !elementIds.has(to)) {
            throw new Error('invalidConfiguration');
        }
        const pathId = `path_${elementIds.get(from)}_${elementIds.get(to)}`;
        current.defs[pathId] = copyEntry(definition, pathId);
        for (const [prefix, sourceMap, targetMap] of [
            ['line', lines, current.lines],
            ['anim', animations, current.animations],
        ]) {
            const entry = sourceMap[`${prefix}_${id}`];
            if (entry) {
                const newId = `${prefix}_${pathId}`;
                targetMap[newId] = { ...copyEntry(entry, newId), href: `#${pathId}` };
            }
        }
    }

    // All views share the canvas dimensions. Keep imported elements in bounds.
    for (const dimension of ['width', 'height']) {
        if (Number(basic?.[dimension]) > Number(current.basic?.[dimension] ?? 0)) {
            current.basic ??= {};
            current.basic[dimension] = basic[dimension];
        }
    }
    return targetViews.snapshot();
}

module.exports = { importView };
