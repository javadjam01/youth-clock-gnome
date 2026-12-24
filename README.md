# Youth Clock

A minimal GNOME Shell 51 extension that displays a live countdown with ticking seconds and percentage remaining until your chosen target age.

## Features

- **Top bar countdown**: tabular numerals (`font-feature-settings: "tnum"`) prevent horizontal jitter as seconds tick, paired with a crisp Cairo battery capsule showing your exact percentage inside (switchable to a compact battery icon + text or plain text).
- **Minimal menu**: clicking the top bar item opens a single **Settings** action.
- **Flexible formats**: choose `3y 0m 7d 04:05:48`, `1,103d 04:05:48`, `157w 4d 04:05:48`, `3y 7d 04:05:48`, or `3y 1w 04:05:48`, plus optional prefix label, `0`–`6` decimal places, remaining vs. elapsed percentage, and panel position (`left` / `center` / `right`).
- **Lightweight**: caches day buckets and GSettings values, reads `GLib.get_real_time()` on regular ticks (~0.18 µs/tick), uses a coalesced 1-second timer, pauses when unconfigured/unmapped/locked, and skips battery repaints until pixels or text actually change.
- **Native Preferences**: Libadwaita settings window with a birthdate popover (leap-year safe), target/start age controls, display options, and a live preview.

## Install from Source

```bash
bash scripts/install.sh
```

On Wayland, log out and back in so GNOME Shell discovers the new extension, then enable it:

```bash
gnome-extensions enable youth-clock@javadjam01.github.io
gnome-extensions prefs youth-clock@javadjam01.github.io
```

## Development & Tests

```bash
gjs -m tests/test_countdown.js
glib-compile-schemas --strict schemas/
```

## Uninstall

```bash
gnome-extensions uninstall youth-clock@javadjam01.github.io
```

## License

Licensed under the [GNU General Public License v3.0 or later](LICENSE) (`GPL-3.0-or-later`).
