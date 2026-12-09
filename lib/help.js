'use strict';

/**
 * Builds the read-only ioBroker help reply for an adapter instance.
 *
 * @param {string} namespace - The full ioBroker instance name.
 * @returns {{ help: string, commands: { command: string, write: boolean }[] }} The help text and public commands.
 */
function getAdapterHelp(namespace) {
    return {
        commands: [{ command: 'help', write: false }],
        help: `ioBroker.energiefluss-erweitert-ng visualizes energy flows using configured ioBroker states, such as solar production, grid power, battery charging and household consumption.

Send the help command to ${namespace} with an empty object ({}). It returns { help, commands } and makes no changes.

Read-only states
- ${namespace}.configuration is the saved workspace JSON. Its datasources entries map workspace sources to ioBroker state IDs in the source field.
- ${namespace}.data is the JSON output used by the dashboard. Its values and unit entries are keyed by workspace element ID and reflect display formatting.
- The following paths are relative to ${namespace}.calculation. Results depend on the data sources and calculations configured in the web workspace.
  - production.production and consumption.consumption are calculated production and consumption (numbers in W).
  - autarky.autarky is the calculated share of consumption covered without grid import (number in %).
  - battery.charging_grid and battery.charging_solar are estimated charging power by source (numbers in W).
  - battery.remaining_energy is estimated usable battery energy (number in Wh).
  - battery.remaining is the estimated time to reach full charge or the configured discharge limit (string in HH:MMh, or --:--h when unavailable).
  - battery.remaining_target is the estimated target time (Unix seconds, or 0 when unavailable). battery.remaining_target_DT is the corresponding local date and time string, or an empty string.
  - elements.element_<elementId>.addition and elements.element_<elementId>.subtract are numeric results in W for configured element formulas.

How to use these states
- Check that the relevant calculation is configured before interpreting a default zero. For a direct measurement, read the mapped source state and check its unit and timestamp.
- Use this instance's web workspace to edit the layout, data sources or calculation settings. The adapter's own states are read-only.
`,
    };
}

module.exports = { getAdapterHelp };
