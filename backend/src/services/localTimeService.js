const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export function isValidLocalDate(date) {
  if (typeof date !== 'string' || !DATE_PATTERN.test(date)) return false;
  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function isValidLocalTime(time) {
  return typeof time === 'string' && TIME_PATTERN.test(time);
}

export function getHospitalClock(timezone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

export function isPastLocalDateTime(date, time, timezone, now = new Date()) {
  const localNow = getHospitalClock(timezone, now);
  if (date < localNow.date) return true;
  if (date > localNow.date) return false;
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute <= localNow.hour * 60 + localNow.minute;
}

export function generateScheduleSlots(schedule, date, timezone, now = new Date()) {
  if (!isValidLocalDate(date)) return [];
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  if (
    !schedule.workingDays.includes(weekday) ||
    schedule.unavailableDates.includes(date) ||
    date < getHospitalClock(timezone, now).date
  ) {
    return [];
  }

  const start = timeToMinutes(schedule.startTime);
  const end = timeToMinutes(schedule.endTime);
  const duration = schedule.consultationDurationMinutes;
  const breakStart = schedule.breakStartTime
    ? timeToMinutes(schedule.breakStartTime)
    : null;
  const breakEnd = schedule.breakEndTime
    ? timeToMinutes(schedule.breakEndTime)
    : null;
  const localNow = getHospitalClock(timezone, now);
  const currentMinute = localNow.hour * 60 + localNow.minute;
  const slots = new Set();

  for (let slotStart = start; slotStart + duration <= end; slotStart += duration) {
    const slotEnd = slotStart + duration;
    const overlapsBreak =
      breakStart !== null &&
      breakEnd !== null &&
      slotStart < breakEnd &&
      breakStart < slotEnd;
    if (overlapsBreak || (date === localNow.date && slotStart <= currentMinute)) {
      continue;
    }
    slots.add(minutesToTime(slotStart));
  }

  return Array.from(slots);
}

export function hasRecurringScheduleOverlap(
  firstSchedule,
  firstTimezone,
  secondSchedule,
  secondTimezone,
  now = new Date()
) {
  const firstIntervals = getRecurringIntervals(firstSchedule, firstTimezone, now);
  const secondIntervals = getRecurringIntervals(secondSchedule, secondTimezone, now);
  firstIntervals.sort((left, right) => left.start - right.start);
  secondIntervals.sort((left, right) => left.start - right.start);

  let firstIndex = 0;
  let secondIndex = 0;
  while (firstIndex < firstIntervals.length && secondIndex < secondIntervals.length) {
    const first = firstIntervals[firstIndex];
    const second = secondIntervals[secondIndex];
    if (first.start < second.end && second.start < first.end) return true;
    if (first.end <= second.end) firstIndex += 1;
    else secondIndex += 1;
  }
  return false;
}

function timeToMinutes(time) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

function minutesToTime(minutes) {
  const hour = String(Math.floor(minutes / 60)).padStart(2, '0');
  const minute = String(minutes % 60).padStart(2, '0');
  return `${hour}:${minute}`;
}

export function getLocalDateTimeEpoch(date, time, timezone) {
  if (!isValidLocalDate(date) || !isValidLocalTime(time)) return null;
  return localDateTimeToEpoch(date, time, timezone);
}

function getRecurringIntervals(schedule, timezone, now) {
  const utcToday = new Date(now);
  const firstDate = new Date(
    Date.UTC(utcToday.getUTCFullYear(), utcToday.getUTCMonth(), utcToday.getUTCDate()) -
      2 * DAY_MS
  );
  const intervals = [];
  const workingDays = new Set(schedule.workingDays);
  const start = schedule.startTime;
  const end = schedule.endTime;

  for (let offset = 0; offset <= 370; offset += 1) {
    const date = new Date(firstDate.getTime() + offset * DAY_MS)
      .toISOString()
      .slice(0, 10);
    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    if (!workingDays.has(weekday)) continue;

    const startTime = localDateTimeToEpoch(date, start, timezone);
    const endTime = localDateTimeToEpoch(date, end, timezone);
    if (startTime !== null && endTime !== null && startTime < endTime) {
      intervals.push({ start: startTime, end: endTime });
    }
  }
  return intervals;
}

function localDateTimeToEpoch(date, time, timezone) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let guess = desired;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(guess)).map(({ type, value }) => [type, value])
    );
    const observed = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute)
    );
    const difference = desired - observed;
    if (difference === 0) return guess;
    guess += difference;
  }

  const finalParts = Object.fromEntries(
    formatter.formatToParts(new Date(guess)).map(({ type, value }) => [type, value])
  );
  const finalObserved = Date.UTC(
    Number(finalParts.year),
    Number(finalParts.month) - 1,
    Number(finalParts.day),
    Number(finalParts.hour),
    Number(finalParts.minute)
  );
  return finalObserved === desired ? guess : null;
}
