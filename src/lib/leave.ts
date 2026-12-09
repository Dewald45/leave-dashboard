/**
 * Leave business helpers — South African context.
 * Working days exclude weekends and public holidays (BCEA uses working days
 * for the common 5-day-week annual-leave calculation).
 */

// Public holidays live in the `public_holidays` table (edited in Admin) and are
// passed in, so this module stays usable from client components.

function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Today's date (YYYY-MM-DD) in South Africa, whatever the server's timezone. */
export function todaySA(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
}

/**
 * Whether the requester can still cancel: pending requests any time, approved
 * leave only until it starts (once it has begun it's been taken).
 */
export function canCancel(r: { status: string; start_date: string }): boolean {
  if (r.status === "pending") return true;
  return r.status === "approved" && r.start_date > todaySA();
}

/** Count working days (Mon–Fri, excluding the given public holidays) inclusive. */
export function workingDaysBetween(
  startISO: string,
  endISO: string,
  holidays: ReadonlySet<string>
): number {
  const start = new Date(startISO + "T00:00:00Z");
  const end = new Date(endISO + "T00:00:00Z");
  if (end < start) return 0;

  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const dow = cur.getUTCDay(); // 0 Sun … 6 Sat
    const iso = toISO(cur);
    if (dow !== 0 && dow !== 6 && !holidays.has(iso)) count++;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return count;
}

export function isWeekendOrHoliday(iso: string, holidays: ReadonlySet<string>): boolean {
  const dow = new Date(iso + "T00:00:00Z").getUTCDay();
  return dow === 0 || dow === 6 || holidays.has(iso);
}

/**
 * Annual office shutdown: the first and last days the office is CLOSED.
 *
 * The last working day is 18 Dec and everyone is back at their desk on 6 Jan,
 * so neither of those is a closure day — the office is shut from 19 Dec up to
 * and including 5 Jan. `from` doubles as the date the days held back for the
 * closure are counted as spent, which is the first day nobody is working.
 */
export const CLOSURE = { from: "12-19", to: "01-05" } as const;

/** Whether a date falls in the year-end shutdown (the range wraps new year). */
export const isClosureDay = (date: string): boolean => {
  const md = date.slice(5);
  return md >= CLOSURE.from || md <= CLOSURE.to;
};

/** The closure still running or still to come on `today` (first and last closed days). */
export function currentOrNextClosure(today: string): { start: string; end: string } {
  const y = Number(today.slice(0, 4));
  // Until 5 Jan we're still in the closure that began the previous December.
  const startYear = today.slice(5) <= CLOSURE.to ? y - 1 : y;
  return { start: `${startYear}-${CLOSURE.from}`, end: `${startYear + 1}-${CLOSURE.to}` };
}

/**
 * The days in a range that cost the employee nothing: public holidays plus the
 * year-end closure.
 *
 * Nobody applies for the shutdown — five of those days are already held back
 * from everyone's annual leave as `reserved_days` and five are the company's
 * gift. Booking leave over them would charge the same days twice, so they are
 * treated exactly like a public holiday when a request is counted.
 *
 * Returned as a set to drop straight into `workingDaysBetween` and
 * `isWeekendOrHoliday`, which leaves the counting used by the leave import and
 * the exports untouched — those read history, where the closure of the day may
 * not have applied.
 */
export function freeDates(
  startISO: string,
  endISO: string,
  holidays: ReadonlySet<string>
): Set<string> {
  const out = new Set(holidays);
  const end = Date.parse(endISO + "T00:00:00Z");
  for (let t = Date.parse(startISO + "T00:00:00Z"); t <= end; t += 86_400_000) {
    const iso = new Date(t).toISOString().slice(0, 10);
    if (isClosureDay(iso)) out.add(iso);
  }
  return out;
}

export type HalfDay = "am" | "pm";

export const HALF_DAY_LABELS: Record<HalfDay, string> = {
  am: "Morning",
  pm: "Afternoon",
};

/** "3", "½ (morning)", "2.5" — how many days a request takes, for tables. */
export function formatDays(days: number, halfDay?: HalfDay | null): string {
  if (halfDay) return `½ (${HALF_DAY_LABELS[halfDay].toLowerCase()})`;
  return Number.isInteger(days) ? String(days) : String(Number(days.toFixed(2)));
}

/** "Morning (½ day)" or "3 working days" — for headings and sentences. */
export function describeDuration(days: number, halfDay?: HalfDay | null): string {
  if (halfDay) return `${HALF_DAY_LABELS[halfDay]} (½ day)`;
  const n = formatDays(days);
  return `${n} working day${n === "1" ? "" : "s"}`;
}

/**
 * Card accents. The DB still carries the original per-type colours (blue,
 * amber, purple); these override them so the dashboard reads in the brand's
 * three-colour language. Chosen for legibility on the black cards:
 *   green  = leave you've earned and can spend
 *   red    = leave you only touch when something's wrong
 *   orange = statutory leave with strings attached
 */
export const LEAVE_ACCENTS: Record<string, string> = {
  annual: "#22c55e",
  closure: "#22c55e",
  sick: "#ef4444",
  family: "#ff9500",
  parental: "#ff9500",
};

export function leaveAccent(code: string, fallback: string): string {
  return LEAVE_ACCENTS[code] ?? fallback;
}

export const STATUS_STYLES: Record<
  string,
  { label: string; className: string }
> = {
  pending: {
    label: "Pending",
    className: "bg-amber-100 text-amber-800 ring-amber-600/20",
  },
  approved: {
    label: "Approved",
    className: "bg-emerald-100 text-emerald-800 ring-emerald-600/20",
  },
  rejected: {
    label: "Rejected",
    className: "bg-rose-100 text-rose-800 ring-rose-600/20",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-sand-100 text-sand-600 ring-sand-600/20",
  },
};

export function formatDate(iso: string): string {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** A date range without repeating itself: "23 – 25 Nov 2026", "28 Nov – 2 Dec 2026". */
export function formatDateRange(startISO: string, endISO: string): string {
  if (startISO === endISO) return formatDate(startISO);
  const s = new Date(startISO + "T00:00:00Z");
  const e = new Date(endISO + "T00:00:00Z");
  const part = (d: Date, opts: Intl.DateTimeFormatOptions) =>
    d.toLocaleDateString("en-ZA", { ...opts, timeZone: "UTC" });
  if (s.getUTCFullYear() !== e.getUTCFullYear()) {
    return `${formatDate(startISO)} – ${formatDate(endISO)}`;
  }
  const startText =
    s.getUTCMonth() === e.getUTCMonth()
      ? part(s, { day: "numeric" })
      : part(s, { day: "numeric", month: "short" });
  return `${startText} – ${formatDate(endISO)}`;
}

/** "15 Oct 2026, 14:05" in South African time, from an ISO timestamp. */
export function formatDateTime(isoTimestamp: string): string {
  return new Date(isoTimestamp).toLocaleString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Johannesburg",
  });
}

/**
 * The day leave lands each month: the 25th, or the Friday before when the
 * 25th is a Saturday or Sunday. Same rule as `leave_accrued()` in schema.sql.
 */
export function accrualDay(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month - 1, 25));
  const dow = d.getUTCDay();
  if (dow === 6) d.setUTCDate(24);
  if (dow === 0) d.setUTCDate(23);
  return toISO(d);
}

/** Every accrual date inside a cycle, in order. */
export function accrualDates(cycleStart: string, cycleEnd: string): string[] {
  const out: string[] = [];
  let y = Number(cycleStart.slice(0, 4));
  let m = Number(cycleStart.slice(5, 7));
  for (let i = 0; i < 400; i++) {
    const d = accrualDay(y, m);
    if (d > cycleEnd) break;
    if (d >= cycleStart) out.push(d);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

/** Leave per accrual date (15 days over 12 paydays = 1.25). */
export function accrualStep(cycleStart: string, cycleEnd: string, entitled: number): number {
  const n = accrualDates(cycleStart, cycleEnd).length;
  return n > 0 ? entitled / n : 0;
}

/**
 * Leave earned by the end of `dateISO` within a cycle: one step (1.25 days for
 * annual leave) on each 25th — or the Friday before — that has come round.
 */
export function earnedBy(
  dateISO: string,
  cycleStart: string,
  cycleEnd: string,
  entitled: number
): number {
  const dates = accrualDates(cycleStart, cycleEnd);
  if (!dates.length) return 0;
  const got = dates.filter((d) => d <= dateISO).length;
  return Math.min(entitled, Math.round(((entitled * got) / dates.length) * 100) / 100);
}

/** First date in the cycle by which at least `days` have been earned (ISO), or null if never. */
export function dateEarning(
  days: number,
  cycleStart: string,
  cycleEnd: string,
  entitled: number
): string | null {
  if (days > entitled || entitled <= 0) return null;
  if (days <= 0) return cycleStart;
  const dates = accrualDates(cycleStart, cycleEnd);
  const need = Math.ceil((days / entitled) * dates.length - 1e-9);
  return dates[Math.max(0, need - 1)] ?? null;
}

/**
 * The one set of numbers every page uses for a leave year:
 *   total = the standard bookable days for the year — annual: 15 − 5 closure = 10.
 *           The same for everyone; carry-over and adjustments don't change it.
 *   used  = approved days · pending = waiting on a manager
 *   left  = what can still be booked (includes any carry-over / adjustments)
 */
export function yearAllowance(b: {
  available_days: number | string;
  used_days: number | string;
  pending_days: number | string;
  entitled_days: number | string;
  full_entitled_days?: number | string | null;
  reserved_days: number | string;
}) {
  const r = (n: number) => Math.round(n * 100) / 100;
  const full = Number(b.full_entitled_days ?? b.entitled_days);
  return {
    total: r(full - Number(b.reserved_days)),
    used: r(Number(b.used_days)),
    pending: r(Number(b.pending_days)),
    left: r(Number(b.available_days) - Number(b.pending_days)),
  };
}
