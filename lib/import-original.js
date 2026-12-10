'use strict';

const { constants, promises: fs } = require('node:fs');
const path = require('node:path');
const { getAbsoluteDefaultDataDir } = require('@iobroker/adapter-core');
const { importView } = require('./import-view.js');
const sourcePattern = /^energiefluss-erweitert(?:-ng)?\.\d+$/;

/**
 * Lists Original and NG source instances for the Admin selector.
 *
 * @param adapter The destination adapter
 */
async function listImportSources(adapter) {
    const prefix = 'system.adapter.';
    const { rows } = await adapter.getObjectViewAsync('system', 'instance', {
        startkey: `${prefix}energiefluss-erweitert`,
        endkey: `${prefix}energiefluss-erweitert\u9999`,
    });
    return rows
        .map(row => row.id.slice(prefix.length))
        .filter(id => id !== adapter.namespace && sourcePattern.test(id))
        .map(id => ({ value: id, label: id }));
}

/**
 * Reads the import source without changing either instance.
 *
 * @param adapter The NG adapter instance
 * @param source Namespace of the source instance
 */
async function prepareImport(adapter, source) {
    if (typeof source !== 'string' || !sourcePattern.test(source) || source === adapter.namespace) {
        throw new Error('selectSource');
    }

    const [sourceInstance, target, webInstances] = await Promise.all([
        adapter.getForeignObjectAsync(`system.adapter.${source}`),
        adapter.getForeignObjectAsync(`system.adapter.${adapter.namespace}`),
        adapter.getObjectViewAsync('system', 'instance', {
            startkey: 'system.adapter.web.',
            endkey: 'system.adapter.web.\u9999',
        }),
    ]);
    if (sourceInstance?.type !== 'instance' || target?.type !== 'instance') {
        throw new Error('sourceMissing');
    }
    const host = target.common.host;
    const webSelection = [sourceInstance.native.webInstance, target.native.webInstance];
    const hasRemoteGallery = webInstances.rows.some(
        ({ id, value }) =>
            value?.type === 'instance' &&
            value.common.host !== host &&
            !value.native.disableExtensions &&
            (webSelection.includes(id.slice('system.adapter.'.length)) ||
                (value.common.enabled && webSelection.includes('*'))),
    );
    if (sourceInstance.common.host !== host || hasRemoteGallery) {
        throw new Error('differentHost');
    }

    const state = await adapter.getForeignStateAsync(`${source}.configuration`);
    if (typeof state?.val !== 'string') {
        throw new Error('invalidConfiguration');
    }
    let originalConfiguration;
    try {
        originalConfiguration = JSON.parse(state.val);
    } catch {
        throw new Error('invalidConfiguration');
    }
    const sections = ['basic', 'elements', 'defs', 'lines', 'animations', 'datasources', 'calculation'];
    const configuration = originalConfiguration;
    if (
        !configuration ||
        typeof configuration !== 'object' ||
        !sections.some(key => Object.hasOwn(configuration, key)) ||
        sections.some(key => {
            const section = configuration[key];
            return Object.hasOwn(configuration, key) && (!section || typeof section !== 'object');
        })
    ) {
        throw new Error('invalidConfiguration');
    }

    const dataDir = getAbsoluteDefaultDataDir();
    const sourceGallery = path.join(dataDir, source, 'userFiles');
    const targetDir = path.join(dataDir, adapter.namespace);
    const [images, thumbnails] = await Promise.all([
        galleryFiles(sourceGallery),
        galleryFiles(path.join(sourceGallery, 'thumbnail')),
    ]);

    /**
     * @param {object} config Configuration data or one diagram entry
     * @param {Map<string, number>} [elementIds] Imported element IDs for a single-view import
     */
    function rewriteReferences(config, elementIds) {
        const sourceImages = `${source}/userFiles/`;
        const targetImages = `${adapter.namespace}/userFiles/`;
        const calculationPrefix = `${source}.calculation.elements.element_`;
        return JSON.parse(
            JSON.stringify(config, (_key, value) => {
                if (typeof value !== 'string') {
                    return value;
                }
                if (value.startsWith(sourceImages)) {
                    return adapter.namespace + value.slice(source.length);
                }
                const braced = value.startsWith(`{${source}.`) && value.endsWith('}');
                const state = braced ? value.slice(1, -1) : value.startsWith(`${source}.`) ? value : '';
                if (state) {
                    let replacement = state;
                    if (!elementIds) {
                        replacement = adapter.namespace + state.slice(source.length);
                    } else if (state.startsWith(calculationPrefix)) {
                        const id = state.slice(calculationPrefix.length).split('.')[0];
                        if (elementIds.has(id)) {
                            const suffix = state.slice(calculationPrefix.length + id.length);
                            replacement = `${adapter.namespace}.calculation.elements.element_${elementIds.get(id)}${suffix}`;
                        }
                    }
                    return braced ? `{${replacement}}` : replacement;
                }
                return value.replaceAll(`/${sourceImages}`, `/${targetImages}`);
            }),
        );
    }

    return { originalConfiguration, rewriteReferences, sourceGallery, targetDir, images, thumbnails };
}

/**
 * Lists direct files in a gallery folder. A gallery is optional.
 *
 * @param directory Gallery or thumbnail folder
 */
async function galleryFiles(directory) {
    try {
        const entries = await fs.readdir(directory, { withFileTypes: true });
        return new Set(entries.filter(entry => entry.isFile()).map(entry => entry.name));
    } catch (error) {
        if (error.code === 'ENOENT') {
            return new Set();
        }
        throw error;
    }
}

/**
 * Copies gallery files before activating the configuration and rolls them back if the import fails.
 *
 * @param adapter The NG adapter instance
 * @param source Namespace of the source instance
 * @param options Selected source view and optional destination name
 */
async function importWorkspace(adapter, source, options = {}) {
    const { originalConfiguration, rewriteReferences, sourceGallery, targetDir, images, thumbnails } =
        await prepareImport(adapter, source);
    const initial = await adapter.getStateAsync('configuration');
    let configuration;
    if (options.view !== undefined && options.view !== '*') {
        if (typeof options.view !== 'string' || !options.view) {
            throw new Error('viewMissing');
        }
        let target = null;
        try {
            const saved = initial?.val ? JSON.parse(initial.val) : {};
            if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
                throw new Error('invalidTargetConfiguration');
            }
            target = Object.keys(saved).length ? saved : null;
        } catch {
            throw new Error('invalidTargetConfiguration');
        }
        configuration = importView(
            originalConfiguration,
            target,
            { ...options, sourceNamespace: source },
            rewriteReferences,
        );
    } else {
        configuration = rewriteReferences(originalConfiguration);
    }
    const serialized = JSON.stringify(configuration);
    const targetGallery = path.join(targetDir, 'userFiles');
    const copied = [];
    let added = 0;
    try {
        await fs.mkdir(targetGallery, { recursive: true });
        for (const image of images) {
            const sourceImage = path.join(sourceGallery, image);
            const targetImage = path.join(targetGallery, image);
            if (await copyGalleryFile(sourceImage, targetImage, copied, true)) {
                added++;
            }
            if (thumbnails.has(image)) {
                const targetThumbnails = path.join(targetGallery, 'thumbnail');
                await fs.mkdir(targetThumbnails, { recursive: true });
                await copyGalleryFile(
                    path.join(sourceGallery, 'thumbnail', image),
                    path.join(targetThumbnails, image),
                    copied,
                    false,
                );
            }
        }

        const current = await adapter.getStateAsync('configuration');
        if (current?.val !== initial?.val) {
            throw new Error('configurationChanged');
        }
        if (current?.val !== serialized) {
            if (typeof current?.val === 'string' && current.val && current.val !== '{}') {
                const backups = path.join(targetDir, 'backup');
                await fs.mkdir(backups, { recursive: true });
                const backup = path.join(backups, `BACKUP_${Date.now()}.json`);
                await fs.writeFile(backup, current.val, { flag: 'wx' });
                copied.push(backup);
            }
            await adapter.setStateChangedAsync('configuration', { val: serialized, ack: true });
        }
    } catch (error) {
        for (const file of copied.reverse()) {
            try {
                await fs.rm(file, { force: true });
            } catch (cleanupError) {
                adapter.log.warn(`Could not roll back ${file}: ${cleanupError.message}`);
            }
        }
        throw error;
    }
    return { added, total: images.size };
}

/**
 * Reuses identical images and protects existing files with the same name.
 *
 * @param source File to copy
 * @param target Destination filename
 * @param copied New files to remove if the import fails
 * @param checkContent Whether an existing file must match the source
 */
async function copyGalleryFile(source, target, copied, checkContent) {
    try {
        await fs.copyFile(source, target, constants.COPYFILE_EXCL);
        copied.push(target);
        return true;
    } catch (error) {
        if (error.code !== 'EEXIST') {
            throw error;
        }
        if (checkContent) {
            const existing = await fs.lstat(target);
            if (!existing.isFile() || !(await fs.readFile(source)).equals(await fs.readFile(target))) {
                throw Object.assign(new Error('imageConflict'), { filename: path.basename(target) });
            }
        }
        return false;
    }
}

module.exports = { listImportSources, prepareImport, importWorkspace };
