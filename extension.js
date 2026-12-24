// SPDX-License-Identifier: GPL-3.0-or-later

import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

import { drawBattery, measureBatteryWidget } from './battery.js';
import { createCountdownSampler, msUntilNextSecond } from './countdown.js';

const REPAINT_PIXEL_THRESHOLD = 0.25;

const YouthClockBattery = GObject.registerClass(
class YouthClockBattery extends St.DrawingArea {
    _init() {
        super._init({
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'youth-clock-battery',
            visible: false,
        });

        this._text = '';
        this._templateText = '88.8%';
        this._ratio = -1;
        this._mode = 'battery';
        this._metrics = null;

        this._themeContext = St.ThemeContext.get_for_stage(global.stage);
        this._scaleChangedId = this._themeContext.connect('notify::scale-factor', () => {
            if (this.visible)
                this._remeasureAndRepaint();
            else
                this._metrics = null;
        });
        this._styleChangedId = this.connect('style-changed', () => {
            if (this.visible)
                this._remeasureAndRepaint();
            else
                this._metrics = null;
        });
        this.connect('destroy', () => this._onDestroy());
    }

    updateBattery(text, templateText, ratio, mode) {
        const sizeChanged = text !== this._text
            || templateText !== this._templateText
            || mode !== this._mode
            || !this._metrics;

        this._text = text;
        this._templateText = templateText;
        this._mode = mode;

        if (sizeChanged) {
            this._ratio = ratio;
            this._remeasureAndRepaint();
            return;
        }

        const fillSpan = this._mode === 'battery-icon'
            ? this._metrics.bodyW - 3.6
            : this._metrics.bodyW;
        if (Math.abs(ratio - this._ratio) * fillSpan >= REPAINT_PIXEL_THRESHOLD) {
            this._ratio = ratio;
            this.queue_repaint();
        }
    }

    _remeasureAndRepaint() {
        const baseFontDesc = this.get_stage()
            ? this.get_theme_node().get_font()
            : null;
        const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, 1, 1);
        const cr = new Cairo.Context(surface);
        try {
            this._metrics = measureBatteryWidget(
                cr,
                this._text,
                this._templateText,
                baseFontDesc,
                this._mode
            );
            this._metrics.baseFontDesc = baseFontDesc;
        } finally {
            cr.$dispose();
            surface.finish();
        }

        this.set_size(this._metrics.width, this._metrics.height);
        this.queue_repaint();
    }

    vfunc_repaint() {
        const cr = this.get_context();
        try {
            if (!this._metrics)
                return;

            const [surfW, surfH] = this.get_surface_size();
            if (surfW <= 0 || surfH <= 0)
                return;

            const color = this.get_theme_node().get_foreground_color();
            const fg = {
                r: color.red / 255,
                g: color.green / 255,
                b: color.blue / 255,
            };

            cr.save();
            cr.scale(surfW / this._metrics.width, surfH / this._metrics.height);
            drawBattery(cr, this._metrics, this._text, Math.max(0, this._ratio), fg, this._mode);
            cr.restore();
        } finally {
            cr.$dispose();
        }
    }

    _onDestroy() {
        if (this._themeContext && this._scaleChangedId) {
            this._themeContext.disconnect(this._scaleChangedId);
            this._scaleChangedId = 0;
        }
        if (this._styleChangedId) {
            this.disconnect(this._styleChangedId);
            this._styleChangedId = 0;
        }
        this._themeContext = null;
        this._metrics = null;
    }
});

const YouthClockIndicator = GObject.registerClass(
class YouthClockIndicator extends PanelMenu.Button {
    _init(onOpenPrefs) {
        super._init(0.5, 'Youth Clock');
        this._onOpenPrefs = onOpenPrefs;
        this._lastPrefix = null;
        this._lastConfigured = null;
        this._lastDatePart = null;
        this._lastTimePart = null;
        this._lastDayStage = 'normal';
        this._lastPercent = null;
        this._lastStyleKey = null;

        this.add_style_class_name('youth-clock-button');
        this._buildPanelWidget();
        this.menu.addAction('Settings', () => {
            if (this._onOpenPrefs)
                this._onOpenPrefs();
        });
        this.connect('destroy', () => {
            this._onOpenPrefs = null;
        });
    }

    _buildPanelWidget() {
        const row = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'youth-clock-panel-box',
        });

        this._prefixLabel = new St.Label({
            text: '',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'youth-clock-prefix',
            visible: false,
        });

        const mainBox = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'youth-clock-main-box',
        });

        this._dateLabel = new St.Label({
            text: 'Set birthdate',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'youth-clock-label youth-clock-date',
        });

        this._timeLabel = new St.Label({
            text: '',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'youth-clock-label youth-clock-time',
            visible: false,
        });

        mainBox.add_child(this._dateLabel);
        mainBox.add_child(this._timeLabel);

        this._percentLabel = new St.Label({
            text: '',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'youth-clock-percent',
            visible: false,
        });

        this._battery = new YouthClockBattery();

        row.add_child(this._prefixLabel);
        row.add_child(mainBox);
        row.add_child(this._battery);
        row.add_child(this._percentLabel);
        this.add_child(row);
    }

    updateState(sample, options) {
        const prefix = sample.configured ? options.prefixLabel : '';
        if (prefix !== this._lastPrefix) {
            this._lastPrefix = prefix;
            if (prefix) {
                this._prefixLabel.set_text(prefix);
                this._prefixLabel.visible = true;
            } else {
                this._prefixLabel.visible = false;
            }
        }

        if (sample.datePart !== this._lastDatePart) {
            this._lastDatePart = sample.datePart;
            if (sample.datePart) {
                this._dateLabel.set_text(sample.datePart);
                this._dateLabel.visible = true;
            } else {
                this._dateLabel.set_text('');
                this._dateLabel.visible = false;
            }
        }

        if (sample.configured !== this._lastConfigured) {
            this._lastConfigured = sample.configured;
            if (sample.configured)
                this._dateLabel.add_style_class_name('is-muted');
            else
                this._dateLabel.remove_style_class_name('is-muted');
        }

        if (!sample.configured) {
            this._timeLabel.visible = false;
            this._lastTimePart = null;
        } else {
            this._timeLabel.visible = true;
            if (sample.timePart !== this._lastTimePart) {
                this._lastTimePart = sample.timePart;
                this._timeLabel.set_text(sample.timePart);
            }
        }

        const dayStage = (sample.configured && options.dayEndingColors)
            ? sample.dayStage
            : 'normal';
        if (dayStage !== this._lastDayStage) {
            this._timeLabel.remove_style_class_name('is-day-warning');
            this._timeLabel.remove_style_class_name('is-day-critical');
            if (dayStage === 'warning')
                this._timeLabel.add_style_class_name('is-day-warning');
            else if (dayStage === 'critical')
                this._timeLabel.add_style_class_name('is-day-critical');
            this._lastDayStage = dayStage;
        }

        const percentStyle = options.percentStyle;
        const styleKey = sample.configured ? percentStyle : 'hidden';
        if (styleKey !== this._lastStyleKey) {
            this._lastStyleKey = styleKey;
            this._lastPercent = null;
            if (styleKey === 'hidden') {
                this._battery.visible = false;
                this._percentLabel.visible = false;
            } else if (styleKey === 'battery') {
                this._battery.remove_style_class_name('is-icon-only');
                this._battery.visible = true;
                this._percentLabel.visible = false;
            } else if (styleKey === 'battery-icon') {
                this._battery.add_style_class_name('is-icon-only');
                this._battery.visible = true;
                this._percentLabel.visible = true;
            } else {
                this._battery.visible = false;
                this._percentLabel.visible = true;
            }
        }

        if (styleKey === 'hidden')
            return;

        if (styleKey === 'text') {
            if (sample.percentText !== this._lastPercent) {
                this._lastPercent = sample.percentText;
                this._percentLabel.set_text(sample.percentText);
            }
            return;
        }

        const batteryRatio = options.percentMode === 'elapsed'
            ? sample.elapsedRatio
            : 1 - sample.elapsedRatio;

        if (styleKey === 'battery-icon' && sample.rawPercent !== this._lastPercent) {
            this._lastPercent = sample.rawPercent;
            this._percentLabel.set_text(sample.rawPercent);
        }

        this._battery.updateBattery(
            sample.rawPercent,
            options.templateText,
            batteryRatio,
            styleKey
        );
    }
});

export default class YouthClockExtension extends Extension {
    enable() {
        this._destroyed = false;
        this._alignTimerId = 0;
        this._tickTimerId = 0;
        this._mappedChangedId = 0;
        this._settings = this.getSettings();

        this._loadConfig();
        this._loadDisplayOptions();
        this._rebuildSampler();

        this._settingsChangedId = this._settings.connect('changed', (_settings, key) => {
            if (this._destroyed)
                return;

            if (key === 'panel-position') {
                this._loadDisplayOptions();
                this._rebuildIndicator();
                return;
            }

            if (key === 'birth-year'
                || key === 'birth-month'
                || key === 'birth-day'
                || key === 'target-age'
                || key === 'start-age') {
                this._loadConfig();
                this._rebuildSampler();
            } else {
                this._loadDisplayOptions();
            }

            this._refresh();
            this._syncTimerState();
        });

        this._rebuildIndicator();
    }

    _loadConfig() {
        this._config = {
            birthYear: this._settings.get_int('birth-year'),
            birthMonth: this._settings.get_int('birth-month'),
            birthDay: this._settings.get_int('birth-day'),
            targetAge: this._settings.get_int('target-age'),
            startAge: this._settings.get_int('start-age'),
        };
    }

    _loadDisplayOptions() {
        const decimals = Math.min(6, Math.max(0, this._settings.get_int('percent-decimals')));
        this._options = {
            displayFormat: this._settings.get_string('display-format'),
            percentMode: this._settings.get_string('percent-mode'),
            percentStyle: this._settings.get_string('percent-style'),
            percentDecimals: decimals,
            templateText: decimals > 0 ? `88.${'8'.repeat(decimals)}%` : '88%',
            prefixLabel: this._settings.get_string('prefix-label').trim(),
            panelPosition: this._settings.get_string('panel-position'),
            dayEndingColors: this._settings.get_boolean('day-ending-colors'),
        };
    }

    _rebuildSampler() {
        this._sampler = createCountdownSampler(this._config);
    }

    _destroyIndicator() {
        if (this._indicator) {
            if (this._mappedChangedId) {
                this._indicator.disconnect(this._mappedChangedId);
                this._mappedChangedId = 0;
            }
            this._indicator.destroy();
            this._indicator = null;
        }
    }

    _rebuildIndicator() {
        this._stopTimers();
        this._destroyIndicator();

        const position = this._options.panelPosition;
        const index = position === 'right' ? 0 : 1;

        this._indicator = new YouthClockIndicator(() => {
            if (!this._destroyed)
                this.openPreferences();
        });
        this._mappedChangedId = this._indicator.connect('notify::mapped', () => {
            if (this._destroyed)
                return;
            if (this._indicator.mapped)
                this._refresh();
            this._syncTimerState();
        });

        Main.panel.addToStatusArea(this.uuid, this._indicator, index, position);
        this._refresh();
        this._syncTimerState();
    }

    _refresh() {
        if (this._destroyed || !this._indicator || !this._sampler)
            return;

        const sample = this._sampler.sample(this._options);
        this._indicator.updateState(sample, this._options);
    }

    _stopTimers() {
        if (this._alignTimerId) {
            GLib.Source.remove(this._alignTimerId);
            this._alignTimerId = 0;
        }
        if (this._tickTimerId) {
            GLib.Source.remove(this._tickTimerId);
            this._tickTimerId = 0;
        }
    }

    _syncTimerState() {
        if (this._destroyed
            || !this._sampler || !this._sampler.configured
            || !this._indicator || !this._indicator.mapped) {
            this._stopTimers();
            return;
        }

        if (this._alignTimerId || this._tickTimerId)
            return;

        this._startAlignedTick();
    }

    _startAlignedTick() {
        if (this._destroyed)
            return;

        this._stopTimers();
        const delayMs = msUntilNextSecond();
        this._alignTimerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delayMs, () => {
            this._alignTimerId = 0;
            if (this._destroyed
                || !this._sampler || !this._sampler.configured
                || !this._indicator || !this._indicator.mapped)
                return GLib.SOURCE_REMOVE;

            this._refresh();

            // Coalesced persistent 1-second timer: no per-second GSource churn
            this._tickTimerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
                if (this._destroyed
                    || !this._sampler || !this._sampler.configured
                    || !this._indicator || !this._indicator.mapped) {
                    this._tickTimerId = 0;
                    return GLib.SOURCE_REMOVE;
                }

                this._refresh();
                return GLib.SOURCE_CONTINUE;
            });

            return GLib.SOURCE_REMOVE;
        });
    }

    disable() {
        this._destroyed = true;
        this._stopTimers();

        if (this._settings && this._settingsChangedId) {
            this._settings.disconnect(this._settingsChangedId);
            this._settingsChangedId = 0;
        }

        this._destroyIndicator();
        this._sampler = null;
        this._config = null;
        this._options = null;
        this._settings = null;
    }
}
