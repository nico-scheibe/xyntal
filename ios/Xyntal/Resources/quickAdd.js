// Quick add in everyday language (German and English) and the date math of
// repeating tasks. One plain ES module without dependencies, shared as is:
//   server   tasks/recurrence.ts (next occurrence), tests (test/quickAdd.test.mjs)
//   desktop  qml/components/quickAdd.mjs (a byte-identical copy; the test checks it)
//   iOS      evaluated in JavaScriptCore (the `export` keywords are stripped)
//
// parseQuickAdd("Bericht morgen 9 Uhr #Arbeit !hoch jeden Montag @Lisa", { now })
//   -> { title: "Bericht", dueDate, dueTime: "09:00", labels: ["Arbeit"],
//        priority: "High", recurrence: { freq: "weekly", ... }, assignee, tokens }
// `tokens` are the recognised spans ({ start, end, kind }) so an input field can
// mark them while the user types. Every day is a local calendar day
// ("YYYY-MM-DD") of `now`; times are "HH:MM".
//
// Written for the QML JavaScript engine too: no lookbehind, no \p{…} classes,
// no named groups.

const W = "A-Za-z0-9ÄÖÜäöüßÀ-ÖØ-öø-ÿ_";

const WEEKDAYS = {
    montag: 1, monday: 1, dienstag: 2, tuesday: 2, mittwoch: 3, wednesday: 3,
    donnerstag: 4, thursday: 4, freitag: 5, friday: 5, samstag: 6, sonnabend: 6, saturday: 6,
    sonntag: 7, sunday: 7,
    mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6, so: 7,
    mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6, sun: 7,
};
// Full names only where a weekday stands alone (abbreviations like "do" or
// "so" are ordinary words); the abbreviations count after "jeden"/"every" and
// in lists.
const WD_FULL = "montags?|dienstags?|mittwochs?|donnerstags?|freitags?|samstags?|sonnabends?|sonntags?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?";
const WD_ANY = `${WD_FULL}|mo|di|mi|do|fr|sa|so|mon|tues?|wed|thu(?:rs?)?|fri|sat|sun`;

const MONTHS = {
    januar: 1, jan: 1, january: 1, jänner: 1,
    februar: 2, feb: 2, february: 2,
    märz: 3, maerz: 3, mär: 3, mrz: 3, march: 3, mar: 3,
    april: 4, apr: 4,
    mai: 5, may: 5,
    juni: 6, jun: 6, june: 6,
    juli: 7, jul: 7, july: 7,
    august: 8, aug: 8,
    september: 9, sep: 9, sept: 9,
    oktober: 10, okt: 10, october: 10, oct: 10,
    november: 11, nov: 11,
    dezember: 12, dez: 12, december: 12, dec: 12,
};
const MONTH_RX = "januar|jänner|january|jan|februar|february|feb|märz|maerz|march|mär|mrz|mar|april|apr|mai|may|juni|june|jun|juli|july|jul|august|aug|september|sept|sep|oktober|october|okt|oct|november|nov|dezember|december|dez|dec";

const NUMBER_WORDS = {
    ein: 1, eine: 1, einer: 1, einem: 1, einen: 1, a: 1, an: 1, one: 1,
    zwei: 2, two: 2, drei: 3, three: 3, vier: 4, four: 4, fünf: 5, fuenf: 5, five: 5,
    sechs: 6, six: 6, sieben: 7, seven: 7, acht: 8, eight: 8, neun: 9, nine: 9, zehn: 10, ten: 10,
    other: 2, zweite: 2, zweiten: 2, dritte: 3, dritten: 3, vierte: 4, vierten: 4,
};
const NUM_RX = "\\d{1,3}|einer|einem|einen|eine|ein|an|a|one|zwei|two|drei|three|vier|four|fünf|fuenf|five|sechs|six|sieben|seven|acht|eight|neun|nine|zehn|ten";

const PERIODS = {
    früh: "09:00", frueh: "09:00", morgens: "09:00", morning: "09:00",
    vormittag: "10:00", vormittags: "10:00",
    mittag: "12:00", mittags: "12:00", noon: "12:00", midday: "12:00",
    nachmittag: "15:00", nachmittags: "15:00", afternoon: "15:00",
    abend: "18:00", abends: "18:00", evening: "18:00",
    nacht: "20:00", nachts: "20:00", night: "20:00", tonight: "20:00",
};
const PERIOD_RX = "früh|frueh|morgens|vormittags|vormittag|mittags|mittag|nachmittags|nachmittag|abends|abend|nachts|nacht|morning|noon|midday|afternoon|evening|night";

const PRIORITIES = {
    hoch: "High", high: "High", h: "High", "1": "High", dringend: "High", urgent: "High",
    mittel: "Medium", medium: "Medium", m: "Medium", "2": "Medium", normal: "Medium",
    niedrig: "Low", low: "Low", l: "Low", "3": "Low",
};

// ---- Calendar days -----------------------------------------------------------

function pad(n) {
    return String(n).padStart(2, "0");
}

/** "YYYY-MM-DD" of a Date's local calendar day. */
function dayOf(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Days are handled as UTC midnights internally, so daylight saving never
// shifts a day.
function toUtc(day) {
    const [y, m, d] = day.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
}

function fromUtc(ms) {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function addDays(day, n) {
    return fromUtc(toUtc(day) + n * 86400000);
}

/** ISO weekday of a day: 1 = Monday … 7 = Sunday. */
function weekdayOf(day) {
    const w = new Date(toUtc(day)).getUTCDay();
    return w === 0 ? 7 : w;
}

function daysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function makeDay(year, month, day) {
    const d = Math.min(day, daysInMonth(year, month));
    return `${year}-${pad(month)}-${pad(d)}`;
}

function addMonths(day, n, monthDay) {
    const [y, m, d] = day.split("-").map(Number);
    const total = y * 12 + (m - 1) + n;
    return makeDay(Math.floor(total / 12), (total % 12) + 1, monthDay || d);
}

function validDay(year, month, day) {
    return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

// The next day on `weekday`: today counts unless `strict`.
function nextWeekday(today, weekday, strict) {
    let diff = (weekday - weekdayOf(today) + 7) % 7;
    if (strict && diff === 0) diff = 7;
    return addDays(today, diff);
}

// ---- Repeating tasks ---------------------------------------------------------

const FREQS = ["daily", "weekdays", "weekly", "monthly", "yearly"];

/**
 * A repeat rule in its canonical form, or null when `value` is not one:
 *   { freq, interval (>= 1), days ([1..7], weekly only), monthDay (1..31,
 *     monthly only, optional), from: "due" | "completed" }
 */
function normalizeRecurrence(value) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
    const freq = typeof value.freq === "string" ? value.freq : "";
    if (FREQS.indexOf(freq) < 0) return null;
    const rawInterval = Number(value.interval === undefined ? 1 : value.interval);
    if (!Number.isInteger(rawInterval) || rawInterval < 1 || rawInterval > 365) return null;
    const rule = { freq, interval: rawInterval, from: value.from === "completed" ? "completed" : "due" };
    if (freq === "weekly") {
        const days = Array.isArray(value.days) ? value.days.map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7) : [];
        rule.days = days.filter((d, i) => days.indexOf(d) === i).sort((a, b) => a - b);
    }
    if (freq === "monthly" && value.monthDay !== undefined) {
        const md = Number(value.monthDay);
        if (Number.isInteger(md) && md >= 1 && md <= 31) rule.monthDay = md;
    }
    return rule;
}

// Monday-based week number since the epoch (for "every N weeks").
function weekIndex(day) {
    return Math.floor((toUtc(day) / 86400000 + 3) / 7);
}

// The occurrence after `base` by the rule, without the "after today" rule.
function stepOnce(rule, base) {
    switch (rule.freq) {
        case "daily":
            return addDays(base, rule.interval);
        case "weekdays": {
            let day = addDays(base, 1);
            while (weekdayOf(day) > 5) day = addDays(day, 1);
            return day;
        }
        case "weekly": {
            const days = rule.days && rule.days.length > 0 ? rule.days : [weekdayOf(base)];
            if (rule.interval === 1 || days.length > 1) {
                const baseWeek = weekIndex(base);
                for (let i = 1; i <= 7 * rule.interval + 7; i++) {
                    const day = addDays(base, i);
                    if (days.indexOf(weekdayOf(day)) < 0) continue;
                    if ((weekIndex(day) - baseWeek) % rule.interval === 0) return day;
                }
            }
            // One weekday every N weeks: N weeks on, then onto that weekday.
            const target = addDays(base, 7 * rule.interval);
            return addDays(target, days[0] - weekdayOf(target));
        }
        case "monthly":
            return addMonths(base, rule.interval, rule.monthDay);
        case "yearly":
            return addMonths(base, 12 * rule.interval);
        default:
            return addDays(base, 1);
    }
}

/**
 * The due day of the next occurrence. `dueDay` is the completed occurrence's
 * due day ("" when it had none), `completedDay` the day it was completed. A
 * rule counting from the due day keeps its rhythm, but the next occurrence
 * always lies after the day of completion: a daily task done three days late
 * comes back tomorrow, not three times overdue.
 */
function nextDueDate(rawRule, dueDay, completedDay) {
    const rule = normalizeRecurrence(rawRule);
    if (rule === null) return "";
    let day = rule.from === "completed" || !dueDay ? completedDay : dueDay;
    for (let guard = 0; guard < 2000; guard++) {
        day = stepOnce(rule, day);
        if (day > completedDay) return day;
    }
    return day;
}

/** The first due day of a rule given without a date ("jeden Montag" -> next Monday). */
function firstOccurrence(rawRule, today) {
    const rule = normalizeRecurrence(rawRule);
    if (rule === null) return today;
    if (rule.freq === "weekdays") {
        let day = today;
        while (weekdayOf(day) > 5) day = addDays(day, 1);
        return day;
    }
    if (rule.freq === "weekly" && rule.days && rule.days.length > 0) {
        let best = "";
        for (const d of rule.days) {
            const day = nextWeekday(today, d, false);
            if (best === "" || day < best) best = day;
        }
        return best;
    }
    return today;
}

const WD_NAMES = {
    de: ["", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"],
    en: ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
};

/** A short label for a rule ("Jeden Mo, Mi", "Every 3 days"), "" for none. */
function describeRecurrence(rawRule, lang) {
    const rule = normalizeRecurrence(rawRule);
    if (rule === null) return "";
    const de = lang !== "en";
    const n = rule.interval;
    let text;
    switch (rule.freq) {
        case "daily":
            text = n === 1 ? (de ? "Täglich" : "Daily") : de ? `Alle ${n} Tage` : `Every ${n} days`;
            break;
        case "weekdays":
            text = de ? "Werktags" : "Every weekday";
            break;
        case "weekly": {
            const names = (rule.days || []).map((d) => WD_NAMES[de ? "de" : "en"][d]).join(", ");
            if (n === 1) text = names ? (de ? `Jeden ${names}` : `Every ${names}`) : de ? "Wöchentlich" : "Weekly";
            else text = (de ? `Alle ${n} Wochen` : `Every ${n} weeks`) + (names ? ` (${names})` : "");
            break;
        }
        case "monthly":
            text = n === 1 ? (de ? "Monatlich" : "Monthly") : de ? `Alle ${n} Monate` : `Every ${n} months`;
            break;
        case "yearly":
            text = n === 1 ? (de ? "Jährlich" : "Yearly") : de ? `Alle ${n} Jahre` : `Every ${n} years`;
            break;
        default:
            text = "";
    }
    if (rule.from === "completed") text += de ? " ab Erledigung" : " after completion";
    return text;
}

// ---- Parsing -----------------------------------------------------------------

function rx(body) {
    return new RegExp(`(^|[^${W}])(${body})(?=$|[^${W}])`, "gi");
}

function overlaps(state, start, end) {
    for (const t of state.tokens) {
        if (start < t.end && end > t.start) return true;
    }
    return false;
}

// Runs one pattern over the text; `handle(groups, text)` returns the token
// kind (and sets state) or false to leave the match alone.
function scan(state, body, handle) {
    const re = rx(body);
    let m;
    while ((m = re.exec(state.text)) !== null) {
        const start = m.index + m[1].length;
        const end = start + m[2].length;
        if (m[2].length === 0 || overlaps(state, start, end)) {
            re.lastIndex = start + 1;
            continue;
        }
        const kind = handle(m.slice(3), m[2]);
        if (kind === false) {
            re.lastIndex = start + 1;
            continue;
        }
        state.tokens.push({ start, end, kind });
    }
}

function lower(s) {
    return String(s || "").toLowerCase();
}

function numberOf(word) {
    const w = lower(word);
    if (/^\d+$/.test(w)) return Number(w);
    return NUMBER_WORDS[w] || 0;
}

function weekdayFromWord(word) {
    let w = lower(word).replace(/\.$/, "");
    if (WEEKDAYS[w] !== undefined) return WEEKDAYS[w];
    if (w.endsWith("s") && WEEKDAYS[w.slice(0, -1)] !== undefined) return WEEKDAYS[w.slice(0, -1)];
    return 0;
}

function weekdaysIn(text) {
    const out = [];
    const re = new RegExp(`(^|[^${W}])(${WD_ANY})(?=$|[^${W}])`, "gi");
    let m;
    while ((m = re.exec(text)) !== null) {
        const d = weekdayFromWord(m[2]);
        if (d > 0 && out.indexOf(d) < 0) out.push(d);
        re.lastIndex = m.index + m[1].length + m[2].length;
    }
    return out.sort((a, b) => a - b);
}

function setDate(state, day) {
    if (state.dueDate !== "") return false;
    state.dueDate = day;
    return true;
}

function setTime(state, hour, minute) {
    if (state.dueTime !== "" || hour < 0 || hour > 23 || minute < 0 || minute > 59) return false;
    state.dueTime = `${pad(hour)}:${pad(minute)}`;
    return true;
}

// A day/month without a year: this year, or next year once it has passed.
function dayWithoutYear(today, month, day) {
    const year = Number(today.slice(0, 4));
    if (!validDay(year, month, day) && !validDay(year + 1, month, day)) return "";
    const candidate = validDay(year, month, day) ? makeDay(year, month, day) : "";
    if (candidate !== "" && candidate >= today) return candidate;
    return validDay(year + 1, month, day) ? makeDay(year + 1, month, day) : "";
}

function fullYear(raw) {
    const y = Number(raw);
    return raw.length <= 2 ? 2000 + y : y;
}

function parseRecurrence(state) {
    const setRule = (rule) => {
        if (state.recurrence !== null) return false;
        state.recurrence = rule;
        return "recurrence";
    };
    // "jeden Montag und Mittwoch", "every mon, wed", "montags"
    scan(state, `(?:jeden|jede|every|each)\\s+(?:${WD_ANY})\\.?(?:\\s*(?:,|und|and|&|\\+)\\s*(?:${WD_ANY})\\.?)*`, (_g, text) =>
        setRule({ freq: "weekly", interval: 1, days: weekdaysIn(text.replace(/^\S+\s+/, " ")) }));
    scan(state, "montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonntags|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays", (_g, text) =>
        setRule({ freq: "weekly", interval: 1, days: [weekdayFromWord(text)] }));
    // "alle 3 Tage", "every 2 weeks", "every other month", "jede zweite Woche"
    scan(state, `(?:alle|every|jede|jeden|jedes)\\s+(${NUM_RX}|other|zweite|zweiten|dritte|dritten|vierte|vierten)\\s+(tage|tagen|tag|days|day|wochen|woche|weeks|week|monate|monaten|monat|months|month|jahre|jahren|jahr|years|year)`, (g) => {
        const n = numberOf(g[0]);
        if (n < 1) return false;
        const unit = lower(g[1]);
        const freq = /^(tag|day)/.test(unit) ? "daily" : /^(woche|week)/.test(unit) ? "weekly" : /^(monat|month)/.test(unit) ? "monthly" : "yearly";
        return setRule({ freq, interval: n, days: [] });
    });
    scan(state, "täglich|taeglich|jeden\\s+tag|every\\s+day|daily", () => setRule({ freq: "daily", interval: 1 }));
    scan(state, "werktags|wochentags|jeden\\s+werktag|an\\s+werktagen|every\\s+weekday|weekdays", () => setRule({ freq: "weekdays", interval: 1 }));
    scan(state, "wöchentlich|woechentlich|jede\\s+woche|every\\s+week|weekly", () => setRule({ freq: "weekly", interval: 1, days: [] }));
    scan(state, "monatlich|jeden\\s+monat|every\\s+month|monthly", () => setRule({ freq: "monthly", interval: 1 }));
    scan(state, "jährlich|jaehrlich|jedes\\s+jahr|every\\s+year|yearly|annually", () => setRule({ freq: "yearly", interval: 1 }));
    // "ab Erledigung" / "after completion": count from the day it is done.
    scan(state, "(?:ab|nach)\\s+(?:der\\s+)?erledigung|(?:after|from)\\s+completion|after\\s+done", () => {
        state.fromCompleted = true;
        return "recurrence";
    });
}

function parseDates(state) {
    const today = state.today;
    // Combined day + part of day: "morgen früh", "heute abend", "tomorrow morning".
    scan(state, `(übermorgen|uebermorgen|heute|morgen|today|tomorrow)\\s+(?:in\\s+the\\s+)?(${PERIOD_RX})`, (g) => {
        const w = lower(g[0]);
        const offset = w === "heute" || w === "today" ? 0 : w === "morgen" || w === "tomorrow" ? 1 : 2;
        if (state.dueDate !== "" || state.dueTime !== "") return false;
        setDate(state, addDays(today, offset));
        state.dueTime = PERIODS[lower(g[1])];
        return "date";
    });
    scan(state, "tonight", () => {
        if (state.dueDate !== "" || state.dueTime !== "") return false;
        setDate(state, today);
        state.dueTime = PERIODS.tonight;
        return "date";
    });
    // ISO 2027-03-15
    scan(state, "(?:(?:am|on|bis|by|due)\\s+)?(\\d{4})-(\\d{1,2})-(\\d{1,2})", (g) => {
        const y = Number(g[0]), m = Number(g[1]), d = Number(g[2]);
        return validDay(y, m, d) && setDate(state, makeDay(y, m, d)) ? "date" : false;
    });
    // 15.3. / 15.03.2027 / 15.3.27
    scan(state, "(?:(?:am|bis|ab)\\s+)?(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4}|\\d{2})?", (g) => {
        const d = Number(g[0]), m = Number(g[1]);
        let day;
        if (g[2]) {
            const y = fullYear(g[2]);
            day = validDay(y, m, d) ? makeDay(y, m, d) : "";
        } else {
            day = dayWithoutYear(today, m, d);
        }
        return day !== "" && setDate(state, day) ? "date" : false;
    });
    // 3/15 (month/day, English) or 15/3 when the first number cannot be a month
    scan(state, "(?:(?:on|by|due)\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?", (g) => {
        let m = Number(g[0]), d = Number(g[1]);
        if (m > 12 && d <= 12) { const t = m; m = d; d = t; }
        let day;
        if (g[2]) {
            const y = fullYear(g[2]);
            day = validDay(y, m, d) ? makeDay(y, m, d) : "";
        } else {
            day = dayWithoutYear(today, m, d);
        }
        return day !== "" && setDate(state, day) ? "date" : false;
    });
    // 15. März 2027 / 15 march / 15th of March
    scan(state, `(?:(?:am|on\\s+the|on|bis|by)\\s+)?(\\d{1,2})(?:\\.|st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_RX})\\.?(?:\\s+(\\d{4}))?`, (g) => {
        const d = Number(g[0]), m = MONTHS[lower(g[1])];
        if (!m) return false;
        const day = g[2] ? (validDay(Number(g[2]), m, d) ? makeDay(Number(g[2]), m, d) : "") : dayWithoutYear(today, m, d);
        return day !== "" && setDate(state, day) ? "date" : false;
    });
    // March 15 / March 15th, 2027
    scan(state, `(?:(?:on|by)\\s+)?(${MONTH_RX})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`, (g) => {
        const m = MONTHS[lower(g[0])], d = Number(g[1]);
        if (!m) return false;
        const day = g[2] ? (validDay(Number(g[2]), m, d) ? makeDay(Number(g[2]), m, d) : "") : dayWithoutYear(today, m, d);
        return day !== "" && setDate(state, day) ? "date" : false;
    });
    // heute / morgen / übermorgen
    scan(state, "(?:(?:bis|by|ab)\\s+)?(übermorgen|uebermorgen|day\\s+after\\s+tomorrow|heute|morgen|today|tomorrow)", (g) => {
        const w = lower(g[0]).replace(/\s+/g, " ");
        const offset = w === "heute" || w === "today" ? 0 : w === "morgen" || w === "tomorrow" ? 1 : 2;
        return setDate(state, addDays(today, offset)) ? "date" : false;
    });
    // in 3 Tagen / in two weeks / in einem Monat
    scan(state, `in\\s+(${NUM_RX})\\s+(tagen|tage|tag|days|day|wochen|woche|weeks|week|monaten|monate|monat|months|month|jahren|jahr|years|year)`, (g) => {
        const n = numberOf(g[0]);
        if (n < 1) return false;
        const unit = lower(g[1]);
        let day;
        if (/^(tag|day)/.test(unit)) day = addDays(today, n);
        else if (/^(woche|week)/.test(unit)) day = addDays(today, 7 * n);
        else if (/^(monat|month)/.test(unit)) day = addMonths(today, n);
        else day = addMonths(today, 12 * n);
        return setDate(state, day) ? "date" : false;
    });
    // nächste Woche (Monday) / nächsten Monat (the 1st) / Ende der Woche (Friday) / Wochenende (Saturday)
    scan(state, "(?:nächste|naechste|kommende|next)\\s+(?:woche|week)", () =>
        setDate(state, nextWeekday(today, 1, true)) ? "date" : false);
    scan(state, "(?:nächsten|naechsten|kommenden|next)\\s+(?:monat|month)", () =>
        setDate(state, addMonths(today.slice(0, 8) + "01", 1)) ? "date" : false);
    scan(state, "ende\\s+(?:der|dieser)\\s+woche|end\\s+of\\s+(?:the\\s+|this\\s+)?week", () =>
        setDate(state, nextWeekday(today, 5, false)) ? "date" : false);
    scan(state, "(?:(?:am|this|dieses|on\\s+the)\\s+)?(?:wochenende|weekend)", () =>
        setDate(state, nextWeekday(today, 6, false)) ? "date" : false);
    // nächsten Freitag / next friday: strictly after today
    scan(state, `(?:nächsten|nächste|naechsten|naechste|kommenden|kommende|next)\\s+(${WD_FULL})`, (g) => {
        const d = weekdayFromWord(g[0]);
        return d > 0 && setDate(state, nextWeekday(today, d, true)) ? "date" : false;
    });
    // (am) Freitag / (on) friday / diesen Freitag: the coming one, today included
    scan(state, `(?:(?:am|on|this|diesen|bis|by|ab)\\s+)?(${WD_FULL})`, (g) => {
        const d = weekdayFromWord(g[0]);
        return d > 0 && setDate(state, nextWeekday(today, d, false)) ? "date" : false;
    });
}

function parseTimes(state) {
    // um 9 / um 14:30 / gegen 8 Uhr / at 9 / at 9:30pm
    scan(state, "(?:um|gegen|ab|at|by)\\s+(\\d{1,2})(?:[:.](\\d{2}))?\\s*(uhr|h|am|pm|a\\.m\\.|p\\.m\\.)?", (g) => {
        let h = Number(g[0]);
        const min = g[1] ? Number(g[1]) : 0;
        const suffix = lower(g[2]).replace(/\./g, "");
        if (suffix === "pm" && h < 12) h += 12;
        if (suffix === "am" && h === 12) h = 0;
        return setTime(state, h, min) ? "time" : false;
    });
    // 9 Uhr / 9:30 Uhr / 9.30 Uhr / 14h / 9am / 9:30pm
    scan(state, "(\\d{1,2})(?:[:.](\\d{2}))?\\s*(uhr|h|am|pm|a\\.m\\.|p\\.m\\.)", (g) => {
        let h = Number(g[0]);
        const min = g[1] ? Number(g[1]) : 0;
        const suffix = lower(g[2]).replace(/\./g, "");
        if ((suffix === "am" || suffix === "pm") && (h < 1 || h > 12)) return false;
        if (suffix === "pm" && h < 12) h += 12;
        if (suffix === "am" && h === 12) h = 0;
        return setTime(state, h, min) ? "time" : false;
    });
    // 14:30
    scan(state, "(\\d{1,2}):(\\d{2})", (g) => (setTime(state, Number(g[0]), Number(g[1])) ? "time" : false));
    // morgens / abends / in the afternoon / at noon
    scan(state, `(?:(?:in\\s+the|at)\\s+)?(${PERIOD_RX})`, (g) => {
        const t = PERIODS[lower(g[0])];
        if (!t || state.dueTime !== "") return false;
        state.dueTime = t;
        return "time";
    });
}

function parseMarkers(state, members) {
    scan(state, "!!!|!!", (_g, text) => {
        if (state.priority !== "") return false;
        state.priority = text === "!!!" ? "High" : "Medium";
        return "priority";
    });
    scan(state, "!(hoch|high|mittel|medium|niedrig|low|dringend|urgent|normal|[123hml])", (g) => {
        const p = PRIORITIES[lower(g[0])];
        if (!p || state.priority !== "") return false;
        state.priority = p;
        return "priority";
    });
    scan(state, "p([123])", (g) => {
        if (state.priority !== "") return false;
        state.priority = PRIORITIES[g[0]];
        return "priority";
    });
    scan(state, `#([${W}][${W}\\-]{0,23})`, (g) => {
        const label = g[0];
        if (state.labels.some((l) => lower(l) === lower(label))) return "label";
        if (state.labels.length >= 8) return false;
        state.labels.push(label);
        return "label";
    });
    scan(state, `[@＠]([${W}][${W}.\\-]{0,40})`, (g) => {
        if (state.assignee !== null) return false;
        const query = lower(g[0]);
        let match = null;
        for (const member of members) {
            const name = lower(member.name);
            const first = name.split(/\s+/)[0];
            if (name === query || first === query || name.replace(/\s+/g, "") === query) { match = member; break; }
            if (match === null && (first.startsWith(query) || name.startsWith(query))) match = member;
        }
        state.assignee = { query: g[0], id: match ? String(match.id) : "", name: match ? String(match.name) : "" };
        return "assignee";
    });
}

function timePassed(hhmm, now) {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m <= now.getHours() * 60 + now.getMinutes();
}

const DANGLING = /(?:^|\s)(am|um|bis|ab|at|on|by|due|für|for|und|and|,)\s*$/i;

/**
 * Reads a one-line task. Options: now (Date, default new Date()), members
 * ([{ id, name }] for @assignee). Unrecognised text is the title.
 */
function parseQuickAdd(input, options) {
    const opts = options || {};
    const now = opts.now instanceof Date ? opts.now : new Date();
    const state = {
        text: String(input || ""),
        today: dayOf(now),
        tokens: [],
        dueDate: "",
        dueTime: "",
        priority: "",
        labels: [],
        recurrence: null,
        fromCompleted: false,
        assignee: null,
    };
    parseMarkers(state, Array.isArray(opts.members) ? opts.members : []);
    parseRecurrence(state);
    parseDates(state);
    parseTimes(state);

    let recurrence = null;
    if (state.recurrence !== null) {
        const rule = Object.assign({}, state.recurrence, { from: state.fromCompleted ? "completed" : "due" });
        if (rule.freq === "weekly" && (!rule.days || rule.days.length === 0)) {
            rule.days = [weekdayOf(state.dueDate || state.today)];
        }
        recurrence = normalizeRecurrence(rule);
        if (state.dueDate === "") {
            state.dueDate = firstOccurrence(recurrence, state.today);
            // "täglich 9:15" typed at 10:00 starts with the next occurrence.
            if (state.dueDate === state.today && state.dueTime !== "" && timePassed(state.dueTime, now)) {
                state.dueDate = nextDueDate(Object.assign({}, recurrence, { from: "due" }), state.today, state.today);
            }
        }
        if (recurrence !== null && recurrence.freq === "monthly") recurrence.monthDay = Number(state.dueDate.slice(8, 10));
    }
    // A time without a day means today (or tomorrow once that time has passed).
    if (state.dueTime !== "" && state.dueDate === "") {
        state.dueDate = timePassed(state.dueTime, now) ? addDays(state.today, 1) : state.today;
    }

    const tokens = state.tokens.slice().sort((a, b) => a.start - b.start);
    let title = "";
    let cursor = 0;
    for (const t of tokens) {
        title += state.text.slice(cursor, t.start) + " ";
        cursor = t.end;
    }
    title += state.text.slice(cursor);
    title = title.replace(/\s+/g, " ").trim();
    for (let i = 0; i < 3 && DANGLING.test(title); i++) title = title.replace(DANGLING, "").trim();
    title = title.replace(/^[,;:\-–]\s*/, "").replace(/\s*[,;:\-–]$/, "").trim();

    return {
        title,
        dueDate: state.dueDate,
        dueTime: state.dueTime,
        priority: state.priority,
        labels: state.labels,
        recurrence,
        assignee: state.assignee,
        tokens,
    };
}
