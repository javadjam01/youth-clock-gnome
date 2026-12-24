// SPDX-License-Identifier: GPL-3.0-or-later

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
    MONTH_NAMES,
    computeCountdown,
    daysInMonth,
    formatCalendarDate,
    formatPanelPreview,
    msUntilNextSecond,
} from './countdown.js';

const FORMAT_OPTIONS = [
    { id: 'ymdhms', label: 'Years, months, days, time · %' },
    { id: 'dhms', label: 'Total days, time · %' },
    { id: 'wdhms', label: 'Total weeks, days, time · %' },
    { id: 'ydhms', label: 'Years, days, time · %' },
    { id: 'ywdhms', label: 'Years, weeks, days, time · %' },
];

const PERCENT_MODE_OPTIONS = [
    { id: 'remaining', label: 'Remaining' },
    { id: 'elapsed', label: 'Elapsed' },
];

const PERCENT_STYLE_OPTIONS = [
    { id: 'battery', label: 'Battery (percentage inside)' },
    { id: 'battery-icon', label: 'Battery icon + text' },
    { id: 'text', label: 'Text only' },
];

const POSITION_OPTIONS = [
    { id: 'left', label: 'Left' },
    { id: 'center', label: 'Center' },
    { id: 'right', label: 'Right' },
];

function bindStringCombo(comboRow, settings, key, options) {
    const syncFromSettings = () => {
        const current = settings.get_string(key);
        const idx = Math.max(0, options.findIndex(opt => opt.id === current));
        if (comboRow.selected !== idx)
            comboRow.selected = idx;
    };

    syncFromSettings();

    comboRow.connect('notify::selected', () => {
        const opt = options[comboRow.selected];
        if (opt && settings.get_string(key) !== opt.id)
            settings.set_string(key, opt.id);
    });

    return settings.connect(`changed::${key}`, syncFromSettings);
}

export default class YouthClockPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const signalIds = [];
        let previewTimerId = 0;

        window.set_default_size(480, 620);

        const page = new Adw.PreferencesPage();
        window.add(page);

        // Timeline group
        const timelineGroup = new Adw.PreferencesGroup({
            title: 'Timeline',
            description: 'Configure your birthdate and the age window used for the countdown.',
        });
        page.add(timelineGroup);

        // Birthdate picker row with popover
        const birthdateRow = new Adw.ActionRow({
            title: 'Birthdate',
        });

        const currentYear = GLib.DateTime.new_now_local().get_year();
        const yearSpin = Gtk.SpinButton.new_with_range(1900, currentYear, 1);
        yearSpin.set_numeric(true);
        yearSpin.set_valign(Gtk.Align.CENTER);

        const monthDrop = Gtk.DropDown.new_from_strings(MONTH_NAMES);
        monthDrop.set_valign(Gtk.Align.CENTER);

        const daySpin = Gtk.SpinButton.new_with_range(1, 31, 1);
        daySpin.set_numeric(true);
        daySpin.set_valign(Gtk.Align.CENTER);

        const clampDayRange = () => {
            const y = yearSpin.get_value_as_int();
            const m = monthDrop.get_selected() + 1;
            const maxDay = daysInMonth(y, m);
            daySpin.set_range(1, maxDay);
            if (daySpin.get_value_as_int() > maxDay)
                daySpin.set_value(maxDay);
        };

        yearSpin.connect('value-changed', clampDayRange);
        monthDrop.connect('notify::selected', clampDayRange);

        const popoverBox = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            spacing: 12,
            margin_top: 12,
            margin_bottom: 12,
            margin_start: 12,
            margin_end: 12,
        });

        const fieldsBox = new Gtk.Box({
            orientation: Gtk.Orientation.HORIZONTAL,
            spacing: 8,
        });
        fieldsBox.append(yearSpin);
        fieldsBox.append(monthDrop);
        fieldsBox.append(daySpin);

        const actionsBox = new Gtk.Box({
            orientation: Gtk.Orientation.HORIZONTAL,
            spacing: 8,
            halign: Gtk.Align.END,
        });

        const clearBtn = new Gtk.Button({ label: 'Clear' });
        const applyBtn = new Gtk.Button({ label: 'Apply' });
        applyBtn.add_css_class('suggested-action');

        actionsBox.append(clearBtn);
        actionsBox.append(applyBtn);

        popoverBox.append(fieldsBox);
        popoverBox.append(actionsBox);

        const popover = new Gtk.Popover();
        popover.set_child(popoverBox);

        const dateButton = new Gtk.MenuButton({
            icon_name: 'x-office-calendar-symbolic',
            valign: Gtk.Align.CENTER,
            popover,
            tooltip_text: 'Choose birthdate',
        });
        birthdateRow.add_suffix(dateButton);
        birthdateRow.set_activatable_widget(dateButton);

        const syncBirthdateUI = () => {
            const by = settings.get_int('birth-year');
            const bm = settings.get_int('birth-month');
            const bd = settings.get_int('birth-day');
            if (by <= 0) {
                birthdateRow.set_subtitle('Not set yet');
                yearSpin.set_value(Math.min(2000, currentYear));
                monthDrop.set_selected(0);
                clampDayRange();
                daySpin.set_value(1);
            } else {
                const maxDay = daysInMonth(by, bm);
                const safeDay = Math.min(bd, maxDay);
                birthdateRow.set_subtitle(formatCalendarDate(by, bm, safeDay));
                yearSpin.set_value(by);
                monthDrop.set_selected(bm - 1);
                clampDayRange();
                daySpin.set_value(safeDay);
            }
        };

        popover.connect('show', syncBirthdateUI);

        applyBtn.connect('clicked', () => {
            const y = yearSpin.get_value_as_int();
            const m = monthDrop.get_selected() + 1;
            const d = Math.min(daySpin.get_value_as_int(), daysInMonth(y, m));
            settings.set_int('birth-year', y);
            settings.set_int('birth-month', m);
            settings.set_int('birth-day', d);
            popover.popdown();
        });

        clearBtn.connect('clicked', () => {
            settings.set_int('birth-year', 0);
            popover.popdown();
        });

        syncBirthdateUI();
        signalIds.push(settings.connect('changed::birth-year', syncBirthdateUI));
        signalIds.push(settings.connect('changed::birth-month', syncBirthdateUI));
        signalIds.push(settings.connect('changed::birth-day', syncBirthdateUI));
        timelineGroup.add(birthdateRow);

        // Target age
        const targetAgeRow = new Adw.SpinRow({
            title: 'Youth ends at age',
            subtitle: 'Countdown targets 00:00 on this birthday',
            adjustment: new Gtk.Adjustment({
                lower: 1,
                upper: 150,
                step_increment: 1,
                page_increment: 5,
                value: settings.get_int('target-age'),
            }),
        });
        settings.bind('target-age', targetAgeRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        timelineGroup.add(targetAgeRow);

        // Start age for percentage
        const startAgeAdj = new Gtk.Adjustment({
            lower: 0,
            upper: Math.max(0, settings.get_int('target-age') - 1),
            step_increment: 1,
            page_increment: 5,
            value: Math.min(settings.get_int('start-age'), Math.max(0, settings.get_int('target-age') - 1)),
        });
        const startAgeRow = new Adw.SpinRow({
            title: 'Youth starts at age',
            subtitle: 'Baseline for percentage (0 = from birth)',
            adjustment: startAgeAdj,
        });
        settings.bind('start-age', startAgeRow, 'value', Gio.SettingsBindFlags.DEFAULT);

        signalIds.push(settings.connect('changed::target-age', () => {
            const target = settings.get_int('target-age');
            const maxStart = Math.max(0, target - 1);
            startAgeAdj.set_upper(maxStart);
            if (settings.get_int('start-age') > maxStart)
                settings.set_int('start-age', maxStart);
        }));
        timelineGroup.add(startAgeRow);

        // Display group
        const displayGroup = new Adw.PreferencesGroup({
            title: 'Display',
        });
        page.add(displayGroup);

        const prefixRow = new Adw.EntryRow({
            title: 'Label prefix (optional)',
        });
        prefixRow.set_text(settings.get_string('prefix-label'));
        settings.bind('prefix-label', prefixRow, 'text', Gio.SettingsBindFlags.DEFAULT);
        displayGroup.add(prefixRow);

        const formatRow = new Adw.ComboRow({
            title: 'Top bar format',
            model: Gtk.StringList.new(FORMAT_OPTIONS.map(o => o.label)),
        });
        signalIds.push(bindStringCombo(formatRow, settings, 'display-format', FORMAT_OPTIONS));
        displayGroup.add(formatRow);

        const percentModeRow = new Adw.ComboRow({
            title: 'Percentage mode',
            model: Gtk.StringList.new(PERCENT_MODE_OPTIONS.map(o => o.label)),
        });
        signalIds.push(bindStringCombo(percentModeRow, settings, 'percent-mode', PERCENT_MODE_OPTIONS));
        displayGroup.add(percentModeRow);

        const percentStyleRow = new Adw.ComboRow({
            title: 'Percentage style',
            model: Gtk.StringList.new(PERCENT_STYLE_OPTIONS.map(o => o.label)),
        });
        signalIds.push(bindStringCombo(percentStyleRow, settings, 'percent-style', PERCENT_STYLE_OPTIONS));
        displayGroup.add(percentStyleRow);

        const decimalsRow = new Adw.SpinRow({
            title: 'Percentage decimals',
            adjustment: new Gtk.Adjustment({
                lower: 0,
                upper: 6,
                step_increment: 1,
                page_increment: 1,
                value: settings.get_int('percent-decimals'),
            }),
        });
        settings.bind('percent-decimals', decimalsRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        displayGroup.add(decimalsRow);

        const positionRow = new Adw.ComboRow({
            title: 'Panel position',
            model: Gtk.StringList.new(POSITION_OPTIONS.map(o => o.label)),
        });
        signalIds.push(bindStringCombo(positionRow, settings, 'panel-position', POSITION_OPTIONS));
        displayGroup.add(positionRow);

        const dayEndingColorsRow = new Adw.SwitchRow({
            title: 'Day-ending color cues',
            subtitle: 'Tint time amber in the last 2 hours and coral in the last 30 minutes',
        });
        settings.bind('day-ending-colors', dayEndingColorsRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        displayGroup.add(dayEndingColorsRow);

        // Live preview group
        const previewGroup = new Adw.PreferencesGroup({
            title: 'Preview',
        });
        page.add(previewGroup);

        const previewRow = new Adw.ActionRow({
            title: 'Top bar readout',
            subtitle: 'Set birthdate',
        });
        previewRow.add_css_class('numeric');
        previewGroup.add(previewRow);

        let lastPreview = '';
        const updatePreview = () => {
            const snapshot = computeCountdown({
                birthYear: settings.get_int('birth-year'),
                birthMonth: settings.get_int('birth-month'),
                birthDay: settings.get_int('birth-day'),
                targetAge: settings.get_int('target-age'),
                startAge: settings.get_int('start-age'),
            });
            const text = formatPanelPreview(snapshot, {
                displayFormat: settings.get_string('display-format'),
                percentMode: settings.get_string('percent-mode'),
                percentDecimals: settings.get_int('percent-decimals'),
                prefixLabel: settings.get_string('prefix-label'),
            });
            if (text !== lastPreview) {
                lastPreview = text;
                previewRow.set_subtitle(text);
            }
            return snapshot.state !== 'unconfigured';
        };

        let windowClosed = false;
        const stopPreviewTimer = () => {
            if (previewTimerId) {
                GLib.Source.remove(previewTimerId);
                previewTimerId = 0;
            }
        };

        const schedulePreviewTick = () => {
            if (windowClosed || previewTimerId)
                return;
            previewTimerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, msUntilNextSecond(), () => {
                previewTimerId = 0;
                if (windowClosed || !updatePreview())
                    return GLib.SOURCE_REMOVE;
                previewTimerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
                    if (windowClosed || !updatePreview()) {
                        previewTimerId = 0;
                        return GLib.SOURCE_REMOVE;
                    }
                    return GLib.SOURCE_CONTINUE;
                });
                return GLib.SOURCE_REMOVE;
            });
        };

        signalIds.push(settings.connect('changed', () => {
            if (updatePreview())
                schedulePreviewTick();
            else
                stopPreviewTimer();
        }));
        if (updatePreview())
            schedulePreviewTick();

        window.connect('close-request', () => {
            windowClosed = true;
            stopPreviewTimer();
            for (const id of signalIds)
                settings.disconnect(id);
            signalIds.length = 0;
            return false;
        });
    }
}
