const assert = require('node:assert/strict');
const path = require('node:path');
const { tests } = require('@iobroker/testing');
const { common } = require('../io-package.json');

tests.integration(path.join(__dirname, '..'), {
    defineAdditionalTests({ suite, it }) {
        suite('Adapter help', getHarness => {
            it('advertises help and replies alongside workspace messages', async () => {
                assert.equal(common.supportedMessages.help, true);

                const harness = getHarness();
                await harness.startAdapterAndWait();
                const namespace = 'energiefluss-erweitert-ng.0';
                const reply = await new Promise(resolve => harness.sendTo(namespace, 'help', {}, resolve));
                assert.ok(reply && typeof reply === 'object' && 'help' in reply && 'commands' in reply);
                assert.deepEqual(reply.commands, [{ command: 'help', write: false }]);
                assert.ok(typeof reply.help === 'string');
                assert.match(reply.help, /energiefluss-erweitert-ng\.0\.configuration/);
                assert.match(reply.help, /energiefluss-erweitert-ng\.0\.calculation/);

                const protection = await new Promise(resolve =>
                    harness.sendTo(namespace, '_checkProtection', {}, resolve),
                );
                assert.deepEqual(protection, { error: null, data: false });
            }).timeout(30_000);
        });
    },
});
