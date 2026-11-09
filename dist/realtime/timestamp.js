// RFC 3339 calendar/grammar validation, without Date.parse normalization or
// precision loss. This validates a possible leap-second position, not whether
// an authority announced a leap second for that date.
export function validRealtimeTimestamp(value) {
    if (typeof value !== "string")
        return false;
    const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})[Tt]([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.[0-9]+)?([Zz]|([+-])([0-9]{2}):([0-9]{2}))$/.exec(value);
    if (!match || match[0] !== value)
        return false;
    const [, yearText, monthText, dayText, hourText, minuteText, secondText, zone, sign, offsetHour, offsetMinute] = match;
    const year = Number(yearText), month = Number(monthText), day = Number(dayText);
    const hour = Number(hourText), minute = Number(minuteText), second = Number(secondText);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const monthDays = days[month - 1];
    if (monthDays === undefined || month < 1 || month > 12 || day < 1 || day > monthDays || hour > 23 || minute > 59 || second > 60)
        return false;
    let offset = 0;
    if (zone !== "Z" && zone !== "z") {
        if (Number(offsetHour) > 23 || Number(offsetMinute) > 59)
            return false;
        offset = (Number(offsetHour) * 60 + Number(offsetMinute)) * (sign === "-" ? -1 : 1);
    }
    const utcMinute = hour * 60 + minute - offset;
    return second < 60 || (utcMinute === 1439 && day === monthDays) || (utcMinute === -1 && day === 1);
}
