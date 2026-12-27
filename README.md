# vehicle-analyzer

Real-time CAN bus analyzer and telemetry cockpit (Web Host & Cross-Platform Desktop) for the [`vehicle-platform`](https://github.com/vehicle-platform) motorcycle SDV diagnostics & telemetry architecture.

Benchmarked against automotive OEM and open-source standards: **Vector CANalyzer**, **SavvyCAN**, **Cabana**, and **Foxglove Studio**.

---

## Features

Every CAN ID, signal, scaling, cycle time, E2E DataID, DID, UDS address and tester rule comes from the pinned [`vehicle-defs`](https://github.com/vehicle-platform/vehicle-defs) copy in `external/vehicle-defs` (Invariant 2). The analyzer has no built-in signal catalog.

- **Trace:** overwrite view per bus and ID (period, frequency, count, changed bytes, E2E status, decoded signals with value-table names) and a chronological log; pause-on-ID trigger; export to Vector ASC, CSV and JSON.
- **Sniffer:** byte heatmap (up, down, direction reversal, static), notch filter, flow view and bit-flip classes by flip rate.
- **Oscilloscope:** any platform signal or vehicle DID, dual cursors with per-channel values, host-side math channels (derivative, difference, product, ratio), CSV and PNG export.
- **UDS observer:** passive decoding of the tester's ISO 14229 conversation on the vehicle bus (ISO-TP reassembly, request/response pairing, DID values with stale state, DTCs with status bits, NRC names), alerts for a request outside `tester_policy` or a functional request (a second tester). The request composer sends only to the simulated ECU.
- **Health:** the D-079 window entry conditions (W1-W5) evaluated on the observed inputs, the E2E supervisor of the platform bus (CRC-8/SAE-J1850, alive counter, timeout) and node heartbeats.
- **Cluster (key F):** instrument cluster (tach, speed, coolant, battery, throttle, lean, telltales, node heartbeats) built only from defs signal names. A missing input shows "no data" and an old one STALE, never a guessed value; the cornering telltale shows UNAVAILABLE without a fresh frame.
- **Sources:** virtual bus (simulated CL250 vehicle bus with the UDS conversation, platform bus with E2E), log replay at recorded timing, recorded vehicle-server sessions (read-only HTTP), the vehicle-server live stream (`/ws/live`, `StreamMessageDto`; the decoded signals of its MQTT source have no CAN frames and are oscilloscope channels, one group per device), and USB SLCAN adapters opened listen-only.
- **Recorded sessions (key E):** pick a stored vehicle-server session (server URL and token fields; the token is sent in the `Authorization` header only), see its report summary and the server's **bring-up gate check** (B0 / V0 / V1, `GET /sessions/{id}/bringup`; shown as returned), then **Open** to replay the series through the replay transport or **Load all** to inspect them in the oscilloscope. DIDs show with defs units; sensor and derived series appear as `session · sensor` / `session · derived` channels.
- **Compare (key A):** choose two recorded sessions and a channel they share (same unit); the overlay and the difference B - A are drawn on a common time axis (seconds since each session start) or, when both sessions have `derived.trip_distance`, a distance axis (km). Interpolation is linear inside each series only; gaps and non-overlap stay blank. Export CSV (`axis,A,B,B_minus_A`) names the session IDs, channel, unit and axis; position channels are never compared or exported.
- **Track (key G):** relative dead-reckoned track from the recorded session selected/opened in **Recorded sessions (E)**. GNSS speed and heading are integrated into metres from the first usable fix (east = +x, north = +y); colour by speed or any series the session offers, with the series name and unit from the server response. One canvas, north up, gap-aware segments, wheel zoom / drag pan / **Fit**, a replay cursor and click-to-seek. It is approximate and **not a map**; the server stores no latitude, longitude or height and the view never shows an absolute position. No third-party requests.
- **Ride summaries:** the D-070 class-B per-ride summaries that vehicle-server stores (one session = one ride). **Recorded sessions (E)** shows a ride summary card for the selected session (scalars with units, time-in-bin charts with their axes, and the signals that could not be computed with the reason); **Compare (A)** adds an A / B / B - A table of the common scalars and a second CSV block; **Ride history (key N)** plots 1-4 scalar columns of `GET /rides` across sessions, with gaps where a ride has no value, and a click opens that ride in Sessions. Names, units, ranges and bin edges come from the server response, never from a list in the analyzer.
- **Signal coverage (key I):** every value of the bundled defs (polled and candidate DIDs, identification DIDs, non-DID sensors, derived signals) in one table with its raw defs facts and what it waits for; sort, filter by group / class / waiting category / session status, search, and export the visible rows as CSV. **Load session** (the session selected in Recorded sessions, or an id) fills a session column from `GET /sessions/{id}/report`; anything the report lacks reads "not in report". Counts follow the defs, no readiness verdict is computed and no position is shown.
- **Live stream:** the client sends a `hello` with the token entered in the header's token field (kept in sessionStorage, never in the URL); a rejected token (close 1008/1011) is not retried. The header shows the server's `source` from its heartbeat; `source mock` (server started with `VEHICLE_LIVE_SOURCE=mock`) is shown in amber so synthetic data is not mistaken for a real bus.

## Opening a conn listen-only capture

The Q-001 listen-only capture is a text file written by `vehicle-connectivity-node` while it runs
the PlatformIO environment `esp32-s3-devkitc-1-listen-only`. The board receives every frame on the
vehicle bus without transmitting and prints text lines on USB serial at **921600 baud**: `F,...`
frame lines, `S,...` per-ID summaries every 10 s and a `FINAL,...` block after 300 s. The capture
starts with a `# vehicle-connectivity-node CAN capture` banner; serial boot noise may precede it.

Save the raw serial output with any serial terminal that can log to a file; the analyzer does not
open a serial port and never starts a capture. Flash the listen-only environment, open the USB
serial port at 921600 baud in the terminal, start logging, and stop after the `FINAL` lines.

Load the saved `.log` or `.txt` file in **Defs & logs (key D)** with the same picker used for
`.asc` and `.csv`. The format is detected from the banner or the first `F,` line. The frames belong
to the vehicle bus, and the **Capture quality** report shows frames, IDs, duration, restarts,
skipped/malformed lines, any warnings, and the per-ID gap table sorted by ID.
The node keeps printing `S` blocks after `FINAL`; the report counts the 300 s window as reached
once a complete `FINAL` block was read. A node restart (a repeated banner, or a frame time more
than 1 s before the previous one) starts a new run: the node's counters start again, so the
warnings cover every run, the per-ID table shows the last run, and later frames are shifted to
follow the previous run (the real reboot gap is not in the file).

A real capture stays on the user's machine and is never committed (D-033). Test data is synthetic.

## Quick start

Requires Node.js 20.19+ (22.13+ on the 22 line); `npm run mutation` needs 22+.

```bash
git submodule update --init      # external/vehicle-defs at the pinned tag
npm install
npm run dev                      # http://localhost:5173
npm test                         # vitest
npm run build
npm run tauri dev                # desktop shell (Tauri 2; rustup + system webkit libs)
```

The desktop shell (`src-tauri/`) runs the same build in a Tauri 2 window with a strict CSP and two native commands, `hal_open` and `hal_close`. They reach the listen-only CAN HAL (`src-tauri/hal`, D-081 item 2): SLCAN adapters, and SocketCAN/candleLight on Linux. The HAL refuses an interface it cannot open listen-only and has no transmit path. The `Desktop bundles` workflow builds unsigned installers for macOS, Linux and Windows on a published release or a manual run.

To move to a newer defs tag: `git -C external/vehicle-defs fetch --tags && git -C external/vehicle-defs checkout vX.Y.Z`, run the tests, commit the submodule pointer and record the combination in `vehicle-workspace/manifest.yaml`.

## Architecture

```
external/vehicle-defs ──► src/defs        (DBC + YAML -> typed Defs, bundled at build time)
sources (virtual bus, log replay, WebSocket, SLCAN)
        │ raw frames + bus role (vehicle | platform)
        ▼
src/services/pipeline.ts   timing per ID, decode with the bus's DBC, E2E check
src/services/udsMonitor.ts passive UDS observer of the vehicle bus
        ▼
src/state/captureStore.ts  frames, 50k-frame log ring, sniffer, Float64Array signal rings;
                           UI notified at most every 66 ms, however fast frames arrive
        ▼
src/components/*           Trace, Sniffer, Oscilloscope, UDS, Health, Defs & Logs, HUD, Cluster
```

- **Throughput:** ingest is O(1) per frame and independent of rendering (`npm test` measures it; about 130k frames/s in CI-class hardware, ~30x a fully loaded 500 kbit/s bus). The scroll log renders only visible rows; the oscilloscope draws on its own animation frames (at most 30 fps for new data) with min-max decimation per pixel column.
- **Invariant 1:** the analyzer never transmits on a vehicle bus. SLCAN adapters open in listen-only mode (`L`), and an adapter that refuses or does not confirm `L` is not used; the UDS composer only reaches the simulated ECU.
- **Invariant 2:** decoding uses only the pinned defs. Loading another DBC is possible for analysis and is shown as "custom DBC" in the header.
- **Safety outputs:** the HUD shows the cornering level the safety partition sent (0x023); without a fresh, E2E-valid status it shows UNAVAILABLE, never GREEN.
- **Not** `vehicle-mcp` (LLM tools) and **not** `vehicle-ml` (training).

---

## License

MIT, see [LICENSE](LICENSE) (D-036). Copyright (c) 2026 The vehicle-platform authors.
