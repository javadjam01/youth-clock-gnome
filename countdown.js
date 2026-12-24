// SPDX-License-Identifier: GPL-3.0-or-later

import GLib from 'gi://GLib';

const US_PER_SECOND = 1_000_000;
const SECONDS_PER_DAY = 86_400;
const US_PER_DAY = SECONDS_PER_DAY * US_PER_SECOND;

export const DAY_WARNING_SECONDS = 2 * 3600;
export const DAY_CRITICAL_SECONDS = 30 * 60;

export function getDayStage(remainingSec, state = 'active') {
    if (state === 'ended' || state === 'unconfigured')
        return 'normal';
    if (remainingSec <= 0 || remainingSec > DAY_WARNING_SECONDS)
        return 'normal';
    return remainingSec <= DAY_CRITICAL_SECONDS ? 'critical' : 'warning';
}

export const MONTH_NAMES = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];

const SHORT_MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

const NUMBER_FMT = new Intl.NumberFormat('en-US');
const PAD2 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function clampInt(value, min, max) {
    const n = Number.isFinite(value) ? Math.trunc(value) : min;
    return Math.min(max, Math.max(min, n));
}

function formatHms(hours, minutes, seconds) {
    return `${PAD2[hours] ?? String(hours).padStart(2, '0')}:${PAD2[minutes]}:${PAD2[seconds]}`;
}

export function formatInt(value) {
    return NUMBER_FMT.format(Math.max(0, Math.trunc(value)));
}

export function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year, month) {
    const m = clampInt(month, 1, 12);
    switch (m) {
    case 2:
        return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
        return 30;
    default:
        return 31;
    }
}

export function safeLocalDate(year, month, day) {
    const y = clampInt(year, 1, 9999);
    const m = clampInt(month, 1, 12);
    const d = clampInt(day, 1, daysInMonth(y, m));
    return GLib.DateTime.new_local(y, m, d, 0, 0, 0);
}

export function formatCalendarDate(year, month, day) {
    const y = clampInt(year, 1, 9999);
    const m = clampInt(month, 1, 12);
    const d = clampInt(day, 1, daysInMonth(y, m));
    return `${d} ${SHORT_MONTHS[m - 1]} ${y}`;
}

function diffCalendar(from, to) {
    // Expects from.compare(to) <= 0
    let years = Math.max(0, to.get_year() - from.get_year() - 1);
    while (from.add_years(years + 1).compare(to) <= 0)
        years += 1;
    const afterYears = from.add_years(years);

    let months = 0;
    while (afterYears.add_months(months + 1).compare(to) <= 0)
        months += 1;
    if (months >= 12) {
        years += Math.floor(months / 12);
        months %= 12;
    }
    const afterMonths = from.add_years(years).add_months(months);

    let days = Math.max(0, Math.floor(to.difference(afterMonths) / US_PER_DAY) - 1);
    while (days > 0 && afterMonths.add_days(days).compare(to) > 0)
        days -= 1;
    while (afterMonths.add_days(days + 1).compare(to) <= 0)
        days += 1;
    const afterDays = afterMonths.add_days(days);

    let remSec = Math.max(0, Math.floor(to.difference(afterDays) / US_PER_SECOND));
    if (remSec >= SECONDS_PER_DAY) {
        days += Math.floor(remSec / SECONDS_PER_DAY);
        remSec %= SECONDS_PER_DAY;
    }

    const hours = Math.floor(remSec / 3600);
    const minutes = Math.floor((remSec % 3600) / 60);
    const seconds = remSec % 60;

    // Exact days after whole calendar years (for 'ydhms' format)
    let yearDays = Math.max(0, Math.floor(to.difference(afterYears) / US_PER_DAY) - 1);
    while (yearDays > 0 && afterYears.add_days(yearDays).compare(to) > 0)
        yearDays -= 1;
    while (afterYears.add_days(yearDays + 1).compare(to) <= 0)
        yearDays += 1;
    const afterYearDays = afterYears.add_days(yearDays);
    let yearRemSec = Math.max(0, Math.floor(to.difference(afterYearDays) / US_PER_SECOND));
    if (yearRemSec >= SECONDS_PER_DAY) {
        yearDays += Math.floor(yearRemSec / SECONDS_PER_DAY);
        yearRemSec %= SECONDS_PER_DAY;
    }
    const yearHours = Math.floor(yearRemSec / 3600);
    const yearMinutes = Math.floor((yearRemSec % 3600) / 60);
    const yearSeconds = yearRemSec % 60;
    const yearWeeks = Math.floor(yearDays / 7);
    const yearWeekDays = yearDays % 7;

    // Exact 24-hour totals (for 'dhms' format and summary stats)
    const totalSec = Math.max(0, Math.floor(to.difference(from) / US_PER_SECOND));
    const totalDays = Math.floor(totalSec / SECONDS_PER_DAY);
    const totalWeeks = Math.floor(totalDays / 7);
    const totalWeekDays = totalDays % 7;
    const dayRemSec = totalSec % SECONDS_PER_DAY;
    const totalHoursPart = Math.floor(dayRemSec / 3600);
    const totalMinutesPart = Math.floor((dayRemSec % 3600) / 60);
    const totalSecondsPart = dayRemSec % 60;

    return {
        years,
        months,
        days,
        hours,
        minutes,
        seconds,
        yearDays,
        yearWeeks,
        yearWeekDays,
        yearHours,
        yearMinutes,
        yearSeconds,
        totalDays,
        totalWeeks,
        totalWeekDays,
        totalHoursPart,
        totalMinutesPart,
        totalSecondsPart,
    };
}

export function computeCountdown(config, now = GLib.DateTime.new_now_local()) {
    const birthYear = clampInt(config.birthYear ?? 0, 0, 9999);
    if (birthYear <= 0)
        return { state: 'unconfigured' };

    const birthMonth = clampInt(config.birthMonth ?? 1, 1, 12);
    const birthDay = clampInt(config.birthDay ?? 1, 1, daysInMonth(birthYear, birthMonth));
    const targetAge = clampInt(config.targetAge ?? 30, 1, 150);
    const startAge = clampInt(config.startAge ?? 0, 0, Math.max(0, targetAge - 1));

    const startDate = safeLocalDate(birthYear + startAge, birthMonth, birthDay);
    const endDate = safeLocalDate(birthYear + targetAge, birthMonth, birthDay);
    if (!startDate || !endDate)
        return { state: 'unconfigured' };

    const totalUs = endDate.difference(startDate);
    const elapsedUs = now.difference(startDate);
    const rawRatio = totalUs > 0 ? elapsedUs / totalUs : 1;
    const elapsedRatio = Math.min(1, Math.max(0, rawRatio));
    const percentElapsed = elapsedRatio * 100;
    const percentRemaining = (1 - elapsedRatio) * 100;

    let state = 'active';
    let from = now;
    let to = endDate;

    if (now.compare(endDate) >= 0) {
        state = 'ended';
        from = endDate;
        to = now;
    } else if (now.compare(startDate) < 0) {
        state = 'before';
    }

    const parts = diffCalendar(from, to);

    return {
        state,
        ...parts,
        elapsedRatio,
        percentElapsed,
        percentRemaining,
        startDate,
        endDate,
        targetAge,
        startAge,
        birthYear,
        birthMonth,
        birthDay,
    };
}

export function formatPanelText(snapshot, options = {}) {
    if (!snapshot || snapshot.state === 'unconfigured') {
        return {
            prefix: '',
            main: 'Set birthdate',
            datePart: 'Set birthdate',
            timePart: '',
            percent: '',
            dayStage: 'normal',
        };
    }

    const format = options.displayFormat ?? 'ymdhms';
    const percentMode = options.percentMode === 'elapsed' ? 'elapsed' : 'remaining';
    const decimals = clampInt(options.percentDecimals ?? 1, 0, 6);
    const prefix = (options.prefixLabel ?? '').trim();

    let hours;
    let minutes;
    let seconds;
    switch (format) {
    case 'dhms':
    case 'wdhms':
        hours = snapshot.totalHoursPart;
        minutes = snapshot.totalMinutesPart;
        seconds = snapshot.totalSecondsPart;
        break;
    case 'ydhms':
    case 'ywdhms':
        hours = snapshot.yearHours;
        minutes = snapshot.yearMinutes;
        seconds = snapshot.yearSeconds;
        break;
    case 'ymdhms':
    default:
        hours = snapshot.hours;
        minutes = snapshot.minutes;
        seconds = snapshot.seconds;
        break;
    }

    const datePrefix = buildDatePrefix(snapshot, format);
    const rawTime = formatHms(hours, minutes, seconds);
    const { datePart, timePart, main } = joinCountdownParts(datePrefix, rawTime, snapshot.state);
    const remainingSec = hours * 3600 + minutes * 60 + seconds;
    const dayStage = getDayStage(remainingSec, snapshot.state);
    const pctVal = percentMode === 'elapsed'
        ? snapshot.percentElapsed
        : snapshot.percentRemaining;

    return {
        prefix,
        main,
        datePart,
        timePart,
        percent: `· ${pctVal.toFixed(decimals)}%`,
        dayStage,
    };
}

export function formatPanelPreview(snapshot, options = {}) {
    const parts = formatPanelText(snapshot, options);
    return [parts.prefix, parts.main, parts.percent].filter(Boolean).join(' ');
}

function buildDatePrefix(snapshot, format) {
    switch (format) {
    case 'dhms':
        return `${formatInt(snapshot.totalDays)}d`;
    case 'wdhms': {
        const parts = [];
        if (snapshot.totalWeeks > 0)
            parts.push(`${snapshot.totalWeeks}w`);
        if (snapshot.totalWeekDays > 0)
            parts.push(`${snapshot.totalWeekDays}d`);
        return parts.join(' ');
    }
    case 'ydhms':
        return `${snapshot.years}y ${snapshot.yearDays}d`;
    case 'ywdhms': {
        const parts = [];
        if (snapshot.years > 0)
            parts.push(`${snapshot.years}y`);
        if (snapshot.yearWeeks > 0)
            parts.push(`${snapshot.yearWeeks}w`);
        if (snapshot.yearWeekDays > 0)
            parts.push(`${snapshot.yearWeekDays}d`);
        return parts.join(' ');
    }
    case 'ymdhms':
    default:
        return `${snapshot.years}y ${snapshot.months}m ${snapshot.days}d`;
    }
}

function joinCountdownParts(datePrefix, timePart, state) {
    if (state === 'ended') {
        if (datePrefix) {
            const datePart = `Ended · +${datePrefix}`;
            return { datePart, timePart, main: `${datePart} ${timePart}` };
        }
        const signedTime = `+${timePart}`;
        return { datePart: 'Ended ·', timePart: signedTime, main: `Ended · ${signedTime}` };
    }
    if (datePrefix)
        return { datePart: datePrefix, timePart, main: `${datePrefix} ${timePart}` };
    return { datePart: '', timePart, main: timePart };
}

function getFormatHmsSec(snapshot, format) {
    switch (format) {
    case 'dhms':
    case 'wdhms':
        return snapshot.totalHoursPart * 3600
            + snapshot.totalMinutesPart * 60
            + snapshot.totalSecondsPart;
    case 'ydhms':
    case 'ywdhms':
        return snapshot.yearHours * 3600
            + snapshot.yearMinutes * 60
            + snapshot.yearSeconds;
    case 'ymdhms':
    default:
        return snapshot.hours * 3600
            + snapshot.minutes * 60
            + snapshot.seconds;
    }
}

/**
 * Creates a low-allocation sampler that caches the calendar day bucket and
 * start/end instants so regular 1-second ticks only perform integer arithmetic.
 * Automatically recomputes on midnight, target crossing, DST/TZ change, or
 * clock jumps (suspend/resume, NTP).
 */
export function createCountdownSampler(config) {
    const birthYear = clampInt(config.birthYear ?? 0, 0, 9999);
    if (birthYear <= 0) {
        return {
            configured: false,
            sample() {
                return {
                    configured: false,
                    main: 'Set birthdate',
                    datePart: 'Set birthdate',
                    timePart: '',
                    rawPercent: '',
                    percentText: '',
                    elapsedRatio: 0,
                    dayStage: 'normal',
                };
            },
        };
    }

    const birthMonth = clampInt(config.birthMonth ?? 1, 1, 12);
    const birthDay = clampInt(config.birthDay ?? 1, 1, daysInMonth(birthYear, birthMonth));
    const targetAge = clampInt(config.targetAge ?? 30, 1, 150);
    const startAge = clampInt(config.startAge ?? 0, 0, Math.max(0, targetAge - 1));

    const startDate = safeLocalDate(birthYear + startAge, birthMonth, birthDay);
    const endDate = safeLocalDate(birthYear + targetAge, birthMonth, birthDay);
    if (!startDate || !endDate) {
        return {
            configured: false,
            sample() {
                return {
                    configured: false,
                    main: 'Set birthdate',
                    datePart: 'Set birthdate',
                    timePart: '',
                    rawPercent: '',
                    percentText: '',
                    elapsedRatio: 0,
                    dayStage: 'normal',
                };
            },
        };
    }

    const startSec = startDate.to_unix();
    const endSec = endDate.to_unix();
    const totalSec = endSec - startSec;
    const normalizedConfig = { birthYear, birthMonth, birthDay, targetAge, startAge };

    let bucket = null;
    let lastPercentKey = -1;
    let lastPercentMode = '';
    let lastDecimals = -1;
    let lastRawPercent = '';
    let lastPercentText = '';

    // Reusable output object to avoid allocating every second on the hot path
    const out = {
        configured: true,
        main: '',
        datePart: '',
        timePart: '',
        rawPercent: '',
        percentText: '',
        elapsedRatio: 0,
        dayStage: 'normal',
    };

    return {
        configured: true,
        sample(options, now = null) {
            const format = options.displayFormat ?? 'ymdhms';
            const percentMode = options.percentMode === 'elapsed' ? 'elapsed' : 'remaining';
            const decimals = clampInt(options.percentDecimals ?? 1, 0, 6);
            const nowSec = now !== null
                ? now.to_unix()
                : Math.floor(GLib.get_real_time() / 1_000_000);

            let localNow = now;
            let tzMismatch = false;
            if (localNow !== null) {
                if (bucket && localNow.get_utc_offset() !== bucket.tzOffset)
                    tzMismatch = true;
            } else if (bucket && (nowSec - bucket.tzCheckedSec >= 60 || nowSec < bucket.tzCheckedSec)) {
                // Check live timezone/DST changes once per minute instead of every second
                localNow = GLib.DateTime.new_now_local();
                if (localNow.get_utc_offset() !== bucket.tzOffset)
                    tzMismatch = true;
                else
                    bucket.tzCheckedSec = nowSec;
            }

            if (!bucket
                || tzMismatch
                || bucket.format !== format
                || nowSec < bucket.validFromSec
                || nowSec > bucket.validUntilSec) {
                if (localNow === null)
                    localNow = GLib.DateTime.new_now_local();
                const refSec = localNow.to_unix();
                const snap = computeCountdown(normalizedConfig, localNow);
                const hmsSec = getFormatHmsSec(snap, format);
                const validUntilSec = snap.state === 'ended'
                    ? refSec + (86_399 - hmsSec)
                    : Math.min(endSec - 1, refSec + hmsSec);

                const datePrefix = buildDatePrefix(snap, format);
                const datePart = snap.state === 'ended'
                    ? (datePrefix ? `Ended · +${datePrefix}` : 'Ended ·')
                    : datePrefix;
                bucket = {
                    format,
                    tzOffset: localNow.get_utc_offset(),
                    tzCheckedSec: refSec,
                    state: snap.state,
                    datePart,
                    timePrefix: (snap.state === 'ended' && !datePrefix) ? '+' : '',
                    refSec,
                    refHmsSec: hmsSec,
                    validFromSec: refSec,
                    validUntilSec,
                };
            }

            const delta = Math.max(0, Math.min(nowSec, bucket.validUntilSec) - bucket.refSec);
            const sec = bucket.state === 'ended'
                ? bucket.refHmsSec + delta
                : bucket.refHmsSec - delta;
            const hours = Math.floor(sec / 3600);
            const minutes = Math.floor((sec % 3600) / 60);
            const seconds = sec % 60;
            const timePart = `${PAD2[hours]}:${PAD2[minutes]}:${PAD2[seconds]}`;
            const fullTime = bucket.timePrefix ? `${bucket.timePrefix}${timePart}` : timePart;
            out.datePart = bucket.datePart;
            out.timePart = fullTime;
            out.main = bucket.datePart ? `${bucket.datePart} ${fullTime}` : fullTime;
            out.dayStage = getDayStage(sec, bucket.state);

            // Exact instant ratio (clamped to [0, 1])
            const elapsedRatio = totalSec > 0
                ? Math.min(1, Math.max(0, (nowSec - startSec) / totalSec))
                : 1;
            out.elapsedRatio = elapsedRatio;

            // Only rebuild percent string when its rounded display value changes
            const pctVal = (percentMode === 'elapsed' ? elapsedRatio : 1 - elapsedRatio) * 100;
            const scale = 10 ** decimals;
            const pctKey = Math.round(pctVal * scale);
            if (pctKey !== lastPercentKey
                || percentMode !== lastPercentMode
                || decimals !== lastDecimals) {
                lastPercentKey = pctKey;
                lastPercentMode = percentMode;
                lastDecimals = decimals;
                lastRawPercent = `${pctVal.toFixed(decimals)}%`;
                lastPercentText = `· ${lastRawPercent}`;
            }

            out.rawPercent = lastRawPercent;
            out.percentText = lastPercentText;
            return out;
        },
    };
}

export function msUntilNextSecond(nowUs = GLib.get_real_time()) {
    const msIntoSecond = Math.floor(nowUs / 1000) % 1000;
    const normalized = msIntoSecond < 0 ? msIntoSecond + 1000 : msIntoSecond;
    return 1000 - normalized + 15;
}
