// SPDX-License-Identifier: GPL-3.0-or-later

import GLib from 'gi://GLib';

import {
    DAY_CRITICAL_SECONDS,
    DAY_WARNING_SECONDS,
    computeCountdown,
    createCountdownSampler,
    daysInMonth,
    formatCalendarDate,
    formatPanelPreview,
    formatPanelText,
    getDayStage,
    isLeapYear,
    msUntilNextSecond,
    safeLocalDate,
} from '../countdown.js';

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        passed += 1;
    } else {
        failed += 1;
        print(`FAIL: ${message}`);
    }
}

function assertEqual(actual, expected, message) {
    if (actual === expected) {
        passed += 1;
    } else {
        failed += 1;
        print(`FAIL: ${message} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
    }
}

function assertNear(actual, expected, tolerance, message) {
    if (Math.abs(actual - expected) <= tolerance) {
        passed += 1;
    } else {
        failed += 1;
        print(`FAIL: ${message} (expected ~${expected} ± ${tolerance}, got ${actual})`);
    }
}

function local(year, month, day, hour = 0, minute = 0, second = 0) {
    return GLib.DateTime.new_local(year, month, day, hour, minute, second);
}

// Leap year & daysInMonth
assert(isLeapYear(2000), '2000 is a leap year');
assert(isLeapYear(2024), '2024 is a leap year');
assert(!isLeapYear(1900), '1900 is not a leap year');
assert(!isLeapYear(2026), '2026 is not a leap year');
assertEqual(daysInMonth(2024, 2), 29, 'Feb 2024 has 29 days');
assertEqual(daysInMonth(2026, 2), 28, 'Feb 2026 has 28 days');
assertEqual(daysInMonth(2026, 4), 30, 'Apr 2026 has 30 days');
assertEqual(daysInMonth(2026, 12), 31, 'Dec 2026 has 31 days');

// Unconfigured state
{
    const snap = computeCountdown({ birthYear: 0, birthMonth: 5, birthDay: 12, targetAge: 30, startAge: 0 });
    assertEqual(snap.state, 'unconfigured', 'birthYear=0 returns unconfigured');
    const txt = formatPanelText(snap);
    assertEqual(txt.main, 'Set birthdate', 'unconfigured panel text');
    assertEqual(txt.datePart, 'Set birthdate', 'unconfigured datePart');
    assertEqual(txt.timePart, '', 'unconfigured timePart');
    assertEqual(txt.dayStage, 'normal', 'unconfigured dayStage');
    assertEqual(txt.percent, '', 'unconfigured percent hidden');
}

// Exact midpoint (1990-01-01 to 2020-01-01 at 2005-01-01)
{
    const cfg = { birthYear: 1990, birthMonth: 1, birthDay: 1, targetAge: 30, startAge: 0 };
    const snap = computeCountdown(cfg, local(2005, 1, 1, 0, 0, 0));
    assertEqual(snap.state, 'active', 'midpoint state active');
    assertEqual(snap.years, 15, 'midpoint years = 15');
    assertEqual(snap.months, 0, 'midpoint months = 0');
    assertEqual(snap.days, 0, 'midpoint days = 0');
    assertEqual(snap.yearWeeks, 0, 'midpoint yearWeeks = 0');
    assertEqual(snap.yearWeekDays, 0, 'midpoint yearWeekDays = 0');
    assertEqual(snap.hours, 0, 'midpoint hours = 0');
    assertEqual(snap.minutes, 0, 'midpoint minutes = 0');
    assertEqual(snap.seconds, 0, 'midpoint seconds = 0');
    assertEqual(formatPanelText(snap, { displayFormat: 'ywdhms' }).main, '15y 00:00:00', 'midpoint ywdhms omits zero weeks and days');
    assertNear(snap.percentElapsed, 50.0, 0.05, 'midpoint elapsed ~50%');
    assertNear(snap.percentRemaining, 50.0, 0.05, 'midpoint remaining ~50%');
}

// One second before target
{
    const cfg = { birthYear: 2000, birthMonth: 6, birthDay: 15, targetAge: 30, startAge: 0 };
    const snap = computeCountdown(cfg, local(2030, 6, 14, 23, 59, 59));
    assertEqual(snap.state, 'active', '1s before target is active');
    assertEqual(snap.years, 0, '1s before years=0');
    assertEqual(snap.months, 0, '1s before months=0');
    assertEqual(snap.days, 0, '1s before days=0');
    assertEqual(snap.hours, 0, '1s before hours=0');
    assertEqual(snap.minutes, 0, '1s before minutes=0');
    assertEqual(snap.seconds, 1, '1s before seconds=1');
    assertEqual(snap.totalDays, 0, '1s before totalDays=0');
    assertEqual(snap.totalWeeks, 0, '1s before totalWeeks=0');
    assertEqual(snap.totalWeekDays, 0, '1s before totalWeekDays=0');
    assertEqual(snap.yearWeeks, 0, '1s before yearWeeks=0');
    assertEqual(snap.yearWeekDays, 0, '1s before yearWeekDays=0');
    const w1s = formatPanelText(snap, { displayFormat: 'wdhms' });
    assertEqual(w1s.datePart, '', '1s before wdhms datePart empty');
    assertEqual(w1s.timePart, '00:00:01', '1s before wdhms timePart');
    assertEqual(w1s.main, '00:00:01', '1s before wdhms omits zero units');
    const yw1s = formatPanelText(snap, { displayFormat: 'ywdhms' });
    assertEqual(yw1s.datePart, '', '1s before ywdhms datePart empty');
    assertEqual(yw1s.timePart, '00:00:01', '1s before ywdhms timePart');
    assertEqual(yw1s.main, '00:00:01', '1s before ywdhms omits zero units');
    assert(snap.percentRemaining > 0 && snap.percentRemaining < 0.001, '1s before percentRemaining tiny positive');
}

// Exactly at target & 1s after target
{
    const cfg = { birthYear: 2000, birthMonth: 6, birthDay: 15, targetAge: 30, startAge: 0 };
    const atTarget = computeCountdown(cfg, local(2030, 6, 15, 0, 0, 0));
    assertEqual(atTarget.state, 'ended', 'exact target is ended');
    assertEqual(atTarget.percentRemaining, 0, 'exact target remaining=0');
    assertEqual(atTarget.percentElapsed, 100, 'exact target elapsed=100');
    assertEqual(atTarget.seconds, 0, 'exact target seconds=0');
    const atTargetW = formatPanelText(atTarget, { displayFormat: 'wdhms' });
    assertEqual(atTargetW.datePart, 'Ended ·', 'exact target wdhms datePart');
    assertEqual(atTargetW.timePart, '+00:00:00', 'exact target wdhms timePart');
    assertEqual(atTargetW.main, 'Ended · +00:00:00', 'exact target wdhms omits zero units');
    const atTargetYw = formatPanelText(atTarget, { displayFormat: 'ywdhms' });
    assertEqual(atTargetYw.datePart, 'Ended ·', 'exact target ywdhms datePart');
    assertEqual(atTargetYw.timePart, '+00:00:00', 'exact target ywdhms timePart');
    assertEqual(atTargetYw.main, 'Ended · +00:00:00', 'exact target ywdhms omits zero units');

    const after = computeCountdown(cfg, local(2030, 6, 27, 4, 5, 6));
    assertEqual(after.state, 'ended', 'after target is ended');
    assertEqual(after.days, 12, 'after target days past=12');
    assertEqual(after.hours, 4, 'after target hours past=4');
    assertEqual(after.minutes, 5, 'after target minutes past=5');
    assertEqual(after.seconds, 6, 'after target seconds past=6');
    const txt = formatPanelText(after, { displayFormat: 'ymdhms', percentMode: 'remaining', percentDecimals: 1 });
    assertEqual(txt.main, 'Ended · +0y 0m 12d 04:05:06', 'ended panel text');
    assertEqual(txt.percent, '· 0.0%', 'ended remaining pct');
    const txtElapsed = formatPanelText(after, { displayFormat: 'ymdhms', percentMode: 'elapsed', percentDecimals: 1 });
    assertEqual(txtElapsed.percent, '· 100.0%', 'ended elapsed pct');
    assertEqual(formatPanelText(after, { displayFormat: 'wdhms' }).main, 'Ended · +1w 5d 04:05:06', 'ended wdhms text');
    assertEqual(formatPanelText(after, { displayFormat: 'ywdhms' }).main, 'Ended · +1w 5d 04:05:06', 'ended ywdhms omits zero years');
}

// Feb 29 leap-year birthday targeting non-leap year
{
    const target = safeLocalDate(2030, 2, 29);
    assert(target !== null, 'safeLocalDate handles non-leap Feb 29');
    assertEqual(target.get_month(), 2, 'Feb 29 fallback stays in Feb');
    assertEqual(target.get_day_of_month(), 28, 'Feb 29 fallback maps to Feb 28');

    const cfg = { birthYear: 2000, birthMonth: 2, birthDay: 29, targetAge: 30, startAge: 0 };
    const snap = computeCountdown(cfg, local(2030, 2, 27, 12, 0, 0));
    assertEqual(snap.state, 'active', 'leap birthday active');
    assertEqual(snap.days, 0, 'leap birthday 12h left => 0 days');
    assertEqual(snap.hours, 12, 'leap birthday 12h left => 12 hours');
    assertEqual(formatCalendarDate(2000, 2, 29), '29 Feb 2000', 'formatCalendarDate preserves real leap day');
}

// Month-end calendar stepping (Jan 31 -> Mar 1)
{
    const cfg = { birthYear: 1996, birthMonth: 3, birthDay: 1, targetAge: 30, startAge: 0 };
    const snap = computeCountdown(cfg, local(2026, 1, 31, 0, 0, 0));
    assertEqual(snap.state, 'active', 'month-end active');
    assertEqual(snap.years, 0, 'month-end years=0');
    assertEqual(snap.months, 1, 'month-end months=1');
    assertEqual(snap.days, 1, 'month-end days=1 (Feb 28 -> Mar 1)');
    assertEqual(snap.totalDays, 29, 'Jan 31 to Mar 1 in 2026 is 29 days');
    assertEqual(snap.totalWeeks, 4, 'month-end totalWeeks=4');
    assertEqual(snap.totalWeekDays, 1, 'month-end totalWeekDays=1');
    assertEqual(snap.yearWeeks, 4, 'month-end yearWeeks=4');
    assertEqual(snap.yearWeekDays, 1, 'month-end yearWeekDays=1');
    assertEqual(formatPanelText(snap, { displayFormat: 'ywdhms' }).main, '4w 1d 00:00:00', 'month-end ywdhms omits zero years');
}

// Custom startAge including before state clamping
{
    const cfg = { birthYear: 2000, birthMonth: 1, birthDay: 1, targetAge: 30, startAge: 18 };
    const before = computeCountdown(cfg, local(2015, 1, 1, 0, 0, 0));
    assertEqual(before.state, 'before', 'now < startAge is before state');
    assertEqual(before.elapsedRatio, 0, 'before elapsedRatio clamped to 0');
    assertEqual(before.percentElapsed, 0, 'before percentElapsed=0');
    assertEqual(before.percentRemaining, 100, 'before percentRemaining=100');
    assertEqual(before.years, 15, 'before still counts down to endDate');

    const mid = computeCountdown(cfg, local(2024, 1, 1, 0, 0, 0));
    assertEqual(mid.state, 'active', 'custom startAge midpoint active');
    assertNear(mid.percentElapsed, 50.0, 0.2, '18->30 at 24 is ~50% elapsed');
}

// Formatting options across all 5 modes, prefix, and decimals 0..6
{
    const cfg = { birthYear: 2000, birthMonth: 1, birthDay: 1, targetAge: 30, startAge: 0 };
    const snap = computeCountdown(cfg, local(2026, 12, 24, 19, 54, 12));

    const ymd = formatPanelText(snap, {
        displayFormat: 'ymdhms',
        percentMode: 'remaining',
        percentDecimals: 1,
        prefixLabel: 'Youth',
    });
    assertEqual(ymd.prefix, 'Youth', 'prefix trimmed and returned');
    assertEqual(ymd.main, '3y 0m 7d 04:05:48', 'ymdhms format');
    assert(/^\· \d+\.\d%$/.test(ymd.percent), `1-decimal pct format: ${ymd.percent}`);

    const d = formatPanelText(snap, {
        displayFormat: 'dhms',
        percentMode: 'remaining',
        percentDecimals: 2,
    });
    assertEqual(d.main, '1,103d 04:05:48', 'dhms format with comma grouping');
    assert(/^\· \d+\.\d{2}%$/.test(d.percent), `2-decimal pct format: ${d.percent}`);

    const w = formatPanelText(snap, {
        displayFormat: 'wdhms',
        percentMode: 'remaining',
        percentDecimals: 2,
    });
    assertEqual(w.main, '157w 4d 04:05:48', 'wdhms format');
    assert(/^\· \d+\.\d{2}%$/.test(w.percent), `wdhms 2-decimal pct format: ${w.percent}`);

    const yd = formatPanelText(snap, {
        displayFormat: 'ydhms',
        percentMode: 'elapsed',
        percentDecimals: 4,
    });
    assertEqual(yd.main, '3y 7d 04:05:48', 'ydhms format');
    assert(/^\· \d+\.\d{4}%$/.test(yd.percent), `4-decimal pct format: ${yd.percent}`);

    const yw = formatPanelText(snap, {
        displayFormat: 'ywdhms',
        percentMode: 'elapsed',
        percentDecimals: 4,
    });
    assertEqual(yw.main, '3y 1w 04:05:48', 'ywdhms omits zero days');
    assert(/^\· \d+\.\d{4}%$/.test(yw.percent), `ywdhms 4-decimal pct format: ${yw.percent}`);

    const zeroWeeksSnap = computeCountdown(cfg, local(2026, 12, 25, 0, 0, 1));
    assertEqual(formatPanelText(zeroWeeksSnap, { displayFormat: 'ywdhms' }).main, '3y 6d 23:59:59', 'ywdhms omits zero weeks');

    const longCfg = { birthYear: 2000, birthMonth: 1, birthDay: 1, targetAge: 100, startAge: 0 };
    const longSnap = computeCountdown(longCfg, local(2070, 1, 1, 0, 0, 0));
    assertEqual(formatPanelText(longSnap, { displayFormat: 'wdhms' }).main, '1565w 2d 00:00:00', 'wdhms omits comma grouping for >= 1000 weeks');

    for (let dec = 0; dec <= 6; dec += 1) {
        const preview = formatPanelPreview(snap, { percentDecimals: dec });
        assert(preview.includes('%'), `preview works for decimals=${dec}`);
    }
}

// Defensive clamping for invalid hand-edited dconf values
{
    const cfg = { birthYear: 2000, birthMonth: 2, birthDay: 31, targetAge: 25, startAge: 40 };
    const snapBefore = computeCountdown(cfg, local(2020, 1, 1, 0, 0, 0));
    assertEqual(snapBefore.state, 'before', 'clamped config before clamped startAge is before');
    assertEqual(snapBefore.startAge, 24, 'startAge clamped to targetAge - 1');
    assertEqual(snapBefore.birthDay, 29, 'birthDay clamped to Feb 29 in leap year 2000');
    assertEqual(snapBefore.elapsedRatio, 0, 'clamped before elapsedRatio is 0');

    const snapActive = computeCountdown(cfg, local(2024, 6, 1, 0, 0, 0));
    assertEqual(snapActive.state, 'active', 'clamped config between 24 and 25 is active');
}

// msUntilNextSecond bounds
for (const sample of [0, 1, 500_000, 999_000, 1_000_000, 1_766_593_452_123_456]) {
    const ms = msUntilNextSecond(sample);
    assert(ms >= 16 && ms <= 1015, `msUntilNextSecond(${sample})=${ms} within [16, 1015]`);
}
assertEqual(msUntilNextSecond(0), 1015, 'msUntilNextSecond at exact second boundary');
assertEqual(msUntilNextSecond(999_500), 16, 'msUntilNextSecond 1ms before boundary');

// Day-ending stage boundaries
{
    assertEqual(DAY_WARNING_SECONDS, 7200, 'DAY_WARNING_SECONDS is 2 hours');
    assertEqual(DAY_CRITICAL_SECONDS, 1800, 'DAY_CRITICAL_SECONDS is 30 minutes');

    assertEqual(getDayStage(0, 'active'), 'normal', 'exact midnight resets to normal');
    assertEqual(getDayStage(1, 'active'), 'critical', '1s left is critical');
    assertEqual(getDayStage(1800, 'active'), 'critical', '30m left is critical');
    assertEqual(getDayStage(1801, 'active'), 'warning', '30m01s left is warning');
    assertEqual(getDayStage(7200, 'active'), 'warning', '2h left is warning');
    assertEqual(getDayStage(7201, 'active'), 'normal', '2h01s left is normal');
    assertEqual(getDayStage(600, 'ended'), 'normal', 'ended state stays normal');
    assertEqual(getDayStage(600, 'unconfigured'), 'normal', 'unconfigured state stays normal');
    assertEqual(getDayStage(600, 'before'), 'critical', 'before state follows countdown stage');

    const cfg = { birthYear: 2000, birthMonth: 1, birthDay: 1, targetAge: 30, startAge: 0 };
    const stageCases = [
        [local(2026, 12, 24, 21, 59, 59), 'normal', '02:00:01'],
        [local(2026, 12, 24, 22, 0, 0), 'warning', '02:00:00'],
        [local(2026, 12, 24, 23, 29, 59), 'warning', '00:30:01'],
        [local(2026, 12, 24, 23, 30, 0), 'critical', '00:30:00'],
        [local(2026, 12, 24, 23, 59, 59), 'critical', '00:00:01'],
        [local(2026, 12, 25, 0, 0, 0), 'normal', '00:00:00'],
        [local(2026, 12, 25, 0, 0, 1), 'normal', '23:59:59'],
    ];
    for (const [ts, expectedStage, expectedTime] of stageCases) {
        const txt = formatPanelText(computeCountdown(cfg, ts), { displayFormat: 'ymdhms' });
        assertEqual(txt.timePart, expectedTime, `timePart at ${ts.format_iso8601()}`);
        assertEqual(txt.dayStage, expectedStage, `dayStage at ${ts.format_iso8601()}`);
        assertEqual(txt.main, `${txt.datePart} ${txt.timePart}`, `main joins parts at ${ts.format_iso8601()}`);
    }

    const beforeCfg = { birthYear: 2000, birthMonth: 1, birthDay: 1, targetAge: 30, startAge: 28 };
    const beforeTxt = formatPanelText(computeCountdown(beforeCfg, local(2026, 12, 24, 23, 45, 0)));
    assertEqual(beforeTxt.dayStage, 'critical', 'before state uses critical stage in last 30m');

    const endedWarning = formatPanelText(computeCountdown(cfg, local(2030, 1, 2, 23, 45, 0)));
    assertEqual(endedWarning.dayStage, 'normal', 'ended state stays normal in last 30m');
    assertEqual(endedWarning.datePart, 'Ended · +0y 0m 1d', 'ended datePart split cleanly');
    assertEqual(endedWarning.timePart, '23:45:00', 'ended timePart split cleanly');
}

// createCountdownSampler equivalence across midnight, ended, format & percent switches
{
    const unconf = createCountdownSampler({ birthYear: 0 });
    assertEqual(unconf.configured, false, 'sampler unconfigured flag');
    assertEqual(unconf.sample({}).main, 'Set birthdate', 'sampler unconfigured text');
    assertEqual(unconf.sample({}).datePart, 'Set birthdate', 'sampler unconfigured datePart');
    assertEqual(unconf.sample({}).timePart, '', 'sampler unconfigured timePart');
    assertEqual(unconf.sample({}).dayStage, 'normal', 'sampler unconfigured dayStage');

    const cfg = { birthYear: 2000, birthMonth: 1, birthDay: 1, targetAge: 30, startAge: 0 };
    const sampler = createCountdownSampler(cfg);
    assertEqual(sampler.configured, true, 'sampler configured flag');

    const timestamps = [
        local(2026, 12, 24, 21, 59, 59),
        local(2026, 12, 24, 22, 0, 0),
        local(2026, 12, 24, 23, 29, 59),
        local(2026, 12, 24, 23, 30, 0),
        local(2026, 12, 24, 23, 59, 58),
        local(2026, 12, 24, 23, 59, 59),
        local(2026, 12, 25, 0, 0, 0),
        local(2026, 12, 25, 0, 0, 1),
        local(2026, 12, 25, 0, 0, 2),
        local(2026, 12, 24, 12, 0, 0), // backward clock jump
        local(2029, 12, 31, 23, 59, 59),
        local(2030, 1, 1, 0, 0, 0), // exact ended
        local(2030, 1, 1, 0, 0, 1),
        local(2030, 1, 1, 23, 59, 59),
        local(2030, 1, 2, 0, 0, 0),
        local(2030, 1, 2, 0, 0, 5),
        local(2030, 1, 7, 23, 59, 59),
        local(2030, 1, 8, 0, 0, 0),
    ];

    for (const fmt of ['ymdhms', 'dhms', 'wdhms', 'ydhms', 'ywdhms']) {
        for (const mode of ['remaining', 'elapsed']) {
            const opts = { displayFormat: fmt, percentMode: mode, percentDecimals: 2 };
            for (const ts of timestamps) {
                const fast = sampler.sample(opts, ts);
                const full = formatPanelText(computeCountdown(cfg, ts), opts);
                assertEqual(fast.main, full.main, `sampler main matches for ${fmt}/${mode} @ ${ts.format_iso8601()}`);
                assertEqual(fast.datePart, full.datePart, `sampler datePart matches for ${fmt}/${mode} @ ${ts.format_iso8601()}`);
                assertEqual(fast.timePart, full.timePart, `sampler timePart matches for ${fmt}/${mode} @ ${ts.format_iso8601()}`);
                assertEqual(fast.dayStage, full.dayStage, `sampler dayStage matches for ${fmt}/${mode} @ ${ts.format_iso8601()}`);
                assertEqual(fast.percentText, full.percent, `sampler pct matches for ${fmt}/${mode} @ ${ts.format_iso8601()}`);
            }
        }
    }
}

print(`Results: ${passed} passed, ${failed} failed`);
if (failed > 0)
    imports.system.exit(1);
