'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { afterEach, beforeEach, describe, it } = require('mocha');
const proxyquire = require('proxyquire').noCallThru();

describe('Import from Energiefluss-erweitert', () => {
    const source = 'energiefluss-erweitert.2';
    const target = 'energiefluss-erweitert-ng.5';
    const original = {
        elements: {
            panel: { href: 'panel.png' },
            battery: { href: `http://localhost:8082/${source}/userFiles/battery.png` },
            other: { href: 'https://example.com/external.png' },
        },
        datasources: { 0: { source: `${source}.calculation.consumption` }, 1: { source: 'javascript.0.energy' } },
    };
    const previous = JSON.stringify({ elements: { previous: {} } });

    let dataDir;
    let sourceGallery;
    let targetGallery;
    let targetConfig;
    let adapter;
    let listImportSources;
    let prepareImport;
    let importWorkspace;

    beforeEach(async () => {
        dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'energiefluss-import-'));
        ({ listImportSources, prepareImport, importWorkspace } = proxyquire('../lib/import-original', {
            '@iobroker/adapter-core': { getAbsoluteDefaultDataDir: () => dataDir },
        }));
        sourceGallery = path.join(dataDir, source, 'userFiles');
        targetGallery = path.join(dataDir, target, 'userFiles');
        await fs.mkdir(path.join(sourceGallery, 'thumbnail'), { recursive: true });
        await fs.writeFile(path.join(sourceGallery, 'panel.png'), 'panel');
        await fs.writeFile(path.join(sourceGallery, 'battery.png'), 'battery');
        await fs.writeFile(path.join(sourceGallery, 'thumbnail', 'panel.png'), 'preview');
        targetConfig = previous;
        adapter = {
            namespace: target,
            log: { warn() {} },
            async getForeignObjectAsync(id) {
                if (id === `system.adapter.${source}` || id === `system.adapter.${target}`) {
                    return { type: 'instance', common: { host: 'local' }, native: { webInstance: '*' } };
                }
                return null;
            },
            async getObjectViewAsync() {
                return { rows: [] };
            },
            async getForeignStateAsync(id) {
                assert.equal(id, `${source}.configuration`);
                return { val: JSON.stringify(original) };
            },
            async getStateAsync(id) {
                assert.equal(id, 'configuration');
                return { val: targetConfig };
            },
            async setStateChangedAsync(id, state) {
                assert.equal(id, 'configuration');
                assert.equal(state.ack, true);
                targetConfig = state.val;
            },
        };
    });

    afterEach(async () => {
        await fs.rm(dataDir, { recursive: true, force: true });
    });

    it('previews and imports all images and rewrites references for the selected instance', async () => {
        const preview = await prepareImport(adapter, source);
        assert.equal(preview.images.size, 2);
        assert.equal(targetConfig, previous);
        await assert.rejects(fs.stat(targetGallery), { code: 'ENOENT' });
        await fs.mkdir(targetGallery, { recursive: true });
        await fs.writeFile(path.join(targetGallery, 'ng-only.png'), 'keep');

        assert.deepEqual(await importWorkspace(adapter, source), { added: 2, total: 2 });
        const migrated = JSON.parse(targetConfig);
        assert.equal(migrated.elements.panel.href, 'panel.png');
        assert.equal(migrated.elements.battery.href, `http://localhost:8082/${target}/userFiles/battery.png`);
        assert.equal(migrated.elements.other.href, original.elements.other.href);
        assert.equal(migrated.datasources[0].source, `${target}.calculation.consumption`);
        assert.equal(migrated.datasources[1].source, 'javascript.0.energy');
        assert.equal(await fs.readFile(path.join(targetGallery, 'panel.png'), 'utf8'), 'panel');
        assert.equal(await fs.readFile(path.join(targetGallery, 'battery.png'), 'utf8'), 'battery');
        assert.equal(await fs.readFile(path.join(targetGallery, 'thumbnail', 'panel.png'), 'utf8'), 'preview');
        assert.equal(await fs.readFile(path.join(targetGallery, 'ng-only.png'), 'utf8'), 'keep');
        const backupDir = path.join(dataDir, target, 'backup');
        const [backup] = await fs.readdir(backupDir);
        assert.match(backup, /^BACKUP_\d+\.json$/);
        assert.equal(await fs.readFile(path.join(backupDir, backup), 'utf8'), previous);

        assert.deepEqual(await importWorkspace(adapter, source), { added: 0, total: 2 });
        assert.deepEqual(await fs.readdir(backupDir), [backup]);
    });

    it('keeps the existing layout and gallery if an image name conflicts', async () => {
        await fs.mkdir(targetGallery, { recursive: true });
        await fs.writeFile(path.join(targetGallery, 'panel.png'), 'different');

        await assert.rejects(importWorkspace(adapter, source), { message: 'imageConflict', filename: 'panel.png' });
        assert.equal(targetConfig, previous);
        assert.deepEqual(await fs.readdir(targetGallery), ['panel.png']);
        assert.equal(await fs.readFile(path.join(targetGallery, 'panel.png'), 'utf8'), 'different');
    });

    it('rolls back newly copied files if the new configuration cannot be saved', async () => {
        adapter.setStateChangedAsync = async () => {
            throw new Error('state write failed');
        };

        await assert.rejects(importWorkspace(adapter, source), { message: 'state write failed' });
        assert.equal(targetConfig, previous);
        assert.deepEqual(await fs.readdir(targetGallery), ['thumbnail']);
        assert.deepEqual(await fs.readdir(path.join(targetGallery, 'thumbnail')), []);
        assert.deepEqual(await fs.readdir(path.join(dataDir, target, 'backup')), []);
    });

    it('rejects an invalid source or a gallery served from another host', async () => {
        await assert.rejects(prepareImport(adapter, '../source'), { message: 'selectSource' });
        adapter.getObjectViewAsync = async () => ({
            rows: [
                {
                    id: 'system.adapter.web.1',
                    value: { type: 'instance', common: { enabled: true, host: 'remote' }, native: {} },
                },
            ],
        });
        await assert.rejects(importWorkspace(adapter, source), { message: 'differentHost' });
        await assert.rejects(fs.stat(targetGallery), { code: 'ENOENT' });
    });

    it('rejects invalid configurations before copying images', async () => {
        adapter.getForeignStateAsync = async () => ({ val: '{"elements":null}' });
        await assert.rejects(importWorkspace(adapter, source), { message: 'invalidConfiguration' });
        assert.equal(targetConfig, previous);
        await assert.rejects(fs.stat(targetGallery), { code: 'ENOENT' });
    });

    it('offers Original and NG instances and excludes the destination', async () => {
        const ng = 'energiefluss-erweitert-ng.2';
        adapter.getObjectViewAsync = async () => ({
            rows: [source, ng, target, 'web.0', 'energiefluss-erweitert-test.0'].map(id => ({
                id: `system.adapter.${id}`,
            })),
        });
        assert.deepEqual(await listImportSources(adapter), [source, ng].map(id => ({ value: id, label: id })));
        await assert.rejects(prepareImport(adapter, target), { message: 'selectSource' });
    });

    it('sets the first imported view as the default in an empty workspace', async () => {
        targetConfig = '{}';
        const workspace = {
            basic: { width: 800, height: 600 },
            elements: { 10: { id: 10, source: 0, href: 'panel.png' } },
            datasources: { 0: { source: `${source}.calculation.consumption`, alias: 'Consumption' } },
        };
        adapter.getForeignStateAsync = async () => ({ val: JSON.stringify(workspace) });

        await importWorkspace(adapter, source, { view: 'default', name: 'Overview' });
        const result = JSON.parse(targetConfig);
        assert.deepEqual(result.views, [{ id: 'default', name: 'Overview' }]);
        assert.deepEqual(result.elements, workspace.elements);
        assert.equal(result.datasources[0].source, `${target}.calculation.consumption`);
        assert.deepEqual(result.basic, workspace.basic);
    });

    it('adds a selected NG view with remapped connections and data sources', async () => {
        const ng = 'energiefluss-erweitert-ng.2';
        const saved = {
            basic: { width: 800, height: 600 },
            views: [{ id: 'detail', name: 'Panels' }],
            datasources: {
                0: { source: 'pv.0.power', alias: 'PV' },
                1: { source: `${ng}.calculation.elements.element_1.addition`, alias: 'Sum' },
                2: { source: `${ng}.calculation.remainingBattery`, alias: 'Battery' },
            },
            elements: {
                1: { id: 1, view: 'detail', source: 0, add: [2], url: '?view=detail' },
                2: { id: 2, view: 'detail', source_action: 1, url: '?view=default' },
                3: { id: 3 },
            },
            defs: { path_1_2: { id: 'path_1_2', view: 'detail' } },
            lines: { line_path_1_2: { id: 'line_path_1_2', href: '#path_1_2', view: 'detail' } },
            animations: { anim_path_1_2: { id: 'anim_path_1_2', href: '#path_1_2', source: 0, view: 'detail' } },
        };
        const getObject = adapter.getForeignObjectAsync;
        adapter.getForeignObjectAsync = id => getObject(id === `system.adapter.${ng}` ? `system.adapter.${source}` : id);
        adapter.getForeignStateAsync = async id => {
            assert.equal(id, `${ng}.configuration`);
            return { val: JSON.stringify(saved) };
        };
        const existing = {
            basic: { width: 600, height: 700, styles: '.custom {}' },
            elements: { 1: { id: 1, source: 0 } },
            datasources: { 0: { source: 'other.0.power', alias: 'Other' }, 1: saved.datasources[0] },
            calculation: { consumption: { production: [0] } },
        };
        targetConfig = JSON.stringify(existing);
        await assert.rejects(importWorkspace(adapter, ng, { view: 'missing' }), { message: 'viewMissing' });
        assert.equal(targetConfig, JSON.stringify(existing));

        await importWorkspace(adapter, ng, { view: 'detail', name: ' Roof ' });
        const result = JSON.parse(targetConfig);
        const [defaultView, detail] = result.views;
        assert.equal(defaultView.id, 'default');
        assert.equal(detail.name, 'Roof');
        assert.deepEqual(result.basic, { ...existing.basic, width: 800 });
        assert.deepEqual(result.calculation, existing.calculation);
        assert.deepEqual(result.elements['1'], existing.elements['1']);
        const added = Object.values(result.elements).filter(element => element.view === detail.id);
        assert.equal(added.length, 2);
        const [panel, action] = added;
        assert.equal(panel.source, 1);
        assert.equal(panel.url, `?view=${detail.id}`);
        assert.equal(action.url, '');
        assert.equal(result.datasources[panel.add[0]].source, saved.datasources[2].source);
        assert.equal(result.datasources[action.source_action].source, `${target}.calculation.elements.element_${panel.id}.addition`);
        const pathId = `path_${panel.id}_${action.id}`;
        assert.equal(result.defs[pathId].id, pathId);
        assert.equal(result.lines[`line_${pathId}`].href, `#${pathId}`);
        assert.equal(result.animations[`anim_${pathId}`].source, 1);

        await importWorkspace(adapter, ng, { view: '*' });
        const replaced = JSON.parse(targetConfig);
        assert.deepEqual(replaced.views, saved.views);
        assert.deepEqual(replaced.elements, saved.elements);
        assert.equal(replaced.datasources[1].source, `${target}.calculation.elements.element_1.addition`);
    });
});
