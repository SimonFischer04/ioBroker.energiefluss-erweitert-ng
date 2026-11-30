![Logo](admin/energiefluss-erweitert-ng.png)

# ioBroker.energiefluss-erweitert-ng

![Number of Installations](https://iobroker.live/badges/energiefluss-erweitert-ng-installed.svg)
![Stable](http://iobroker.live/badges/energiefluss-erweitert-ng-stable.svg)
[![NPM version](https://img.shields.io/npm/v/iobroker.energiefluss-erweitert-ng.svg)](https://www.npmjs.com/package/iobroker.energiefluss-erweitert-ng)
[![Downloads](https://img.shields.io/npm/dm/iobroker.energiefluss-erweitert-ng.svg)](https://www.npmjs.com/package/iobroker.energiefluss-erweitert-ng)

![GitHub](https://img.shields.io/github/license/SimonFischer04/iobroker.energiefluss-erweitert-ng.svg)
![GitHub repo size](https://img.shields.io/github/repo-size/SimonFischer04/iobroker.energiefluss-erweitert-ng?logo=github)
![GitHub commit activity](https://img.shields.io/github/commit-activity/m/SimonFischer04/iobroker.energiefluss-erweitert-ng?logo=github)
![GitHub last commit](https://img.shields.io/github/last-commit/SimonFischer04/iobroker.energiefluss-erweitert-ng?logo=github)
![GitHub issues](https://img.shields.io/github/issues/SimonFischer04/iobroker.energiefluss-erweitert-ng?logo=github)

[![NPM](https://nodei.co/npm/iobroker.energiefluss-erweitert-ng.png?downloads=true)](https://nodei.co/npm/iobroker.energiefluss-erweitert-ng/)

![Test and Release](https://github.com/SimonFischer04/ioBroker.energiefluss-erweitert-ng/workflows/Test%20and%20Release/badge.svg)

## energiefluss-erweitert-ng adapter for ioBroker

> [!NOTE]
> This adapter is a fork of [ioBroker.energiefluss-erweitert](https://github.com/SKB-CGN/ioBroker.energiefluss-erweitert) by SKB with fixes and improvements that are not (yet) available upstream.
> It is installed as its own adapter (`energiefluss-erweitert-ng`) and can run side by side with the original one.
> It aims to stay backwards compatible with the configuration of the original adapter, so you should be able to copy-paste your existing configuration into this adapter. Upstream changes are merged regularly.
>
> Please report issues of this fork [here](https://github.com/SimonFischer04/ioBroker.energiefluss-erweitert-ng/issues) and not in the upstream repository.

### Additional features compared to upstream

- Multiple named energy flow views per instance, with shared data sources and a direct link to each view
- Support for running behind a reverse proxy on a non-root path (e.g. `/web/ioBroker.energiefluss-erweitert-ng`)

This adapter provides a dynamic and animated visualization of energy flows for all connected elements in your smart home. It supports sources like photovoltaics, storage systems (batteries), household consumption, grid import/export, electric vehicle charging, and other energy-consuming or generating devices. Each flow is represented with clear bi-directional lines, animation dots and real-time values, allowing you to easily monitor and analyze energy distribution. You can customize icons, colors, and layout, and even use formulas to calculate derived values, giving you a flexible and fully interactive energy management dashboard.

## Documentation

* :book: [Forum thread (upstream)](https://forum.iobroker.net/topic/64734/test-adapter-energiefluss-erweitert-v0-0-x-github-latest)
* :gb: [English description](./docs/en/README.md)
* :de: [Deutsche Beschreibung](./docs/de/README.md)
* :eyeglasses: [Views Showcase (upstream)](https://forum.iobroker.net/topic/74890/energiefluss-erweitert-ansichten/)
* :grey_question: [Wiki (upstream)](https://www.kreyenborg.koeln/wissensdatenbank/Kategorie/iobroker-energiefluss-erweitert/)

### MCP and agent help

Agents such as pi-agent can discover the adapter through `common.supportedMessages.help` and read its instance-specific help through `adapter_help`. The reply describes the dashboard data and calculation states, including which results depend on the workspace configuration. [pi-agent documentation](https://github.com/sadam6752-tech/ioBroker.pi-agent#commands-to-other-adapters)

From an ioBroker JavaScript script, call `help` with the instance number you want to query.

```javascript
sendTo('energiefluss-erweitert-ng.0', 'help', {}, response => log(response.help));
```

The response contains the `help` text and a `commands` array with `{ command: 'help', write: false }`.

## Changelog
<!--
	Placeholder for the next version (at the beginning of the line):
	### **WORK IN PROGRESS**
-->
### **WORK IN PROGRESS**
- Added read-only MCP help for the instance's dashboard data and calculations.

### 0.8.4 (2026-11-03)
- (SimonFischer04) First release as standalone adapter `energiefluss-erweitert-ng` (fork of `energiefluss-erweitert` 0.8.3)
- (SimonFischer04) Added: Support for running behind a reverse proxy on a non-root path (upstream #502)
- (SimonFischer04) Removed: Donation links and PayPal buttons of the original author

### 0.8.3 (2026-08-07)
- (copilot) Adapter requires node.js >= 22 now
- Added: Animation duration for 'Power-saving'-mode editable. Defaults to 1200ms.
- Added: Rectangels can now be rotated and have 4 more connection points in the corner, which appear when the element is rotated >0°
- Added: Faster and more accurate line-rendering
- FIX: Some small fixes and improvements

### 0.8.2 (2026-03-25)
- FIX: Adapter was appearing on welcome screen overview (should only be used for pro) (#429)
- FIX: Menubar has loading animation, when opening the workspace the first time while tour is displayed
- FIX: When using **Animation dependency** 'Dots' or 'Duration' the animation was to heavy - regulated to smoother blend
- FIX: **Animation dependency** 'Dots' once power is on the line, minimal one dot is displayed. The threshold can be used, to manage the appearance of the first dot.
- FIX: Fading out Context-menu on live view, if touch-move is detected
- Added: Improved 'Power-saving'-mode to not use static times instead of calculating possible animation Frames
- Added: Context-Menu on live view is now disabled by default - to enable it again, change it in settings area

### 0.8.1 (2025-10-21)
- FIX: Dialog for line animation overrides was not opening
- Added: VIS and VIS-2 widget added. Just drag the widget to VIS and set the adapter instance

### 0.8.0 (2025-10-21)
- FIX: Editing a datasource was not accepting the new choosen state (#374)
- FIX: When using **Animation dependency** 'Dots' or 'Duration' the animation could "jump" during recalculation (now the 'jump' is smoothly animated)
- FIX: 'Manual value change' of click actions now better detect the value type of the destination source
- FIX: Line was not hidden when 2 directions *and* display dependency are enabled
- Added: A new property 'Distance between the dot blocks' inside 'animation'-tab is available. This setting can be used, to define the distance between dot-blocks
- Added: Some more error handling for overrides. Now they are checked, if they have the correct format and/or syntax
- Added: 2 new override properties are available: "addClass" and "removeClass" which allow the user, to add or remove own defined CSS classes
- Added: The workspace will be centered itself to the current selected element
- Added: Better support for touch-devices including different modes for moving the workspace and editing elements
- Added: Few language and design corrections, code optimization
- Added: Right Clicking or long press on liveview opens a context menu, to easily switch between instances or display the configuration

[Older changelogs can be found there](CHANGELOG_OLD.md)

## License
MIT License

Copyright (c) 2026 Simon Fischer <simi.fischa@gmail.com>
Copyright (c) 2025-2026 SKB <info@skb-web.de>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
