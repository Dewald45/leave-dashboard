import "server-only";
import { q, q1 } from "@/lib/db";
import { accessToken, GMAIL_SCOPE, isGoogleConfigured } from "@/lib/googleCalendar";
import { getHolidaySet } from "@/lib/holidays";
import { currentOrNextClosure, formatDate, isWeekendOrHoliday } from "@/lib/leave";

/**
 * Gmail's own "vacation responder", switched on for the person's next approved
 * leave (opt-in on Account, needs the gmail.settings.basic permission).
 *
 * Gmail only has one auto-reply at a time, so TimeOff points it at the next
 * approved leave that hasn't finished yet; Gmail itself starts and stops
 * replying at the window's edges. The window TimeOff set is remembered so it
 * only ever switches off a reply it put there, never one the person set up
 * themselves. Best-effort: never throws.
 */

const API_BASE = process.env.GOOGLE_API_BASE || "https://www.googleapis.com";
const VACATION_URL = `${API_BASE}/gmail/v1/users/me/settings/vacation`;
/** South Africa is UTC+2 all year (no daylight saving). */
const SAST_OFFSET_MS = 2 * 60 * 60 * 1000;

type Link = {
  profile_id: string;
  scopes: string;
  gmail_reply_on: boolean;
  gmail_reply_message: string | null;
  gmail_reply_request: string | null;
  gmail_reply_start: string | null; // bigint comes back as text
  gmail_reply_end: string | null;
};

const startOfDay = (iso: string) => Date.parse(iso + "T00:00:00Z") - SAST_OFFSET_MS;
const addDays = (iso: string, n: number) =>
  new Date(Date.parse(iso + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);

function firstDayBack(endDate: string, holidays: ReadonlySet<string>): string {
  let d = addDays(endDate, 1);
  for (let i = 0; i < 30 && isWeekendOrHoliday(d, holidays); i++) d = addDays(d, 1);
  return d;
}

/** Stands in for a request id when the reply window is (or includes) the closure. */
export const CLOSURE_REPLY_ID = "00000000-0000-0000-0000-00000000c106";

export type ReplyWindow = { id: string; start: string; end: string; closure: boolean };

/**
 * The next stretch away from work: the earliest approved leave or closure that
 * hasn't ended, joined with any that follow on without a working day between
 * (leave 15–18 Dec runs straight into the closure, so one reply covers both).
 */
export function pickReplyWindow(
  leaves: { id: string; start_date: string; end_date: string }[],
  today: string,
  holidays: ReadonlySet<string>
): ReplyWindow | null {
  const closure = currentOrNextClosure(today);
  const all: ReplyWindow[] = [
    ...leaves.map((l) => ({ id: l.id, start: l.start_date, end: l.end_date, closure: false })),
    { id: CLOSURE_REPLY_ID, start: closure.start, end: closure.end, closure: true },
  ]
    .filter((w) => w.end >= today)
    .sort((a, b) => a.start.localeCompare(b.start));
  if (!all.length) return null;
  const win = { ...all[0] };
  for (const w of all.slice(1)) {
    if (w.start > firstDayBack(win.end, holidays)) break;
    if (w.end > win.end) win.end = w.end;
    win.closure ||= w.closure;
  }
  if (win.closure) win.id = CLOSURE_REPLY_ID;
  return win;
}

const longDate = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** "19 December" — the year is left off the closing day; it's obvious. */
const dayMonth = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-ZA", { day: "numeric", month: "long", timeZone: "UTC" });

/** The closure wording, also shown on the Account page as the default. */
export function closureMessage(closureStart: string, reopens: string, back = reopens) {
  const tail = back > reopens ? ` I'm also on leave after that, back on ${longDate(back)}.` : "";
  return (
    `Thanks for your email. Our office is closed from ${dayMonth(closureStart)} ` +
    `and reopens on ${longDate(reopens)}.${tail} I'll reply when we're back.`
  );
}

function defaultMessage(name: string, back: string, closure: { start: string; reopens: string } | null) {
  const body = closure
    ? closureMessage(closure.start, closure.reopens, back)
    : `Thanks for your email. I'm on leave and back on ${formatDate(back)}. I'll reply when I'm back.`;
  return `Hi,\n\n${body}\n\n${name}`;
}

/** Why the last Gmail change failed (shown on the Account page after Save). */
let lastGmailError = "";
export const takeGmailError = () => {
  const e = lastGmailError;
  lastGmailError = "";
  return e;
};

async function putVacation(token: string, body: Record<string, unknown>) {
  const res = await fetch(VACATION_URL, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    console.error("[gmail] vacation update failed", res.status, text);
    let msg = text;
    try {
      msg = (JSON.parse(text) as { error?: { message?: string } }).error?.message || text;
    } catch {}
    lastGmailError = `${res.status}: ${msg}`.slice(0, 300);
  }
  return res.ok;
}

async function getLink(profileId: string) {
  return q1<Link>(
    `select profile_id, scopes, gmail_reply_on, gmail_reply_message, gmail_reply_request,
            gmail_reply_start::text, gmail_reply_end::text
       from google_calendar_links where profile_id = $1`,
    [profileId]
  );
}

/** Switch off the auto-reply if (and only if) it's still the one TimeOff set. */
export async function stopOurAutoReply(profileId: string): Promise<void> {
  if (!isGoogleConfigured()) return;
  const link = await getLink(profileId);
  if (!link?.gmail_reply_request || !link.scopes.includes(GMAIL_SCOPE)) return;
  const token = await accessToken(profileId);
  if (!token) return;
  try {
    const res = await fetch(VACATION_URL, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const cur = (await res.json()) as { enableAutoReply?: boolean; startTime?: string; endTime?: string };
      const ours =
        cur.enableAutoReply &&
        cur.startTime === link.gmail_reply_start &&
        cur.endTime === link.gmail_reply_end;
      if (ours) await putVacation(token, { enableAutoReply: false });
    }
  } catch (err) {
    console.error("[gmail] couldn't check the current auto-reply:", err);
  }
  await q(
    `update google_calendar_links
        set gmail_reply_request = null, gmail_reply_start = null, gmail_reply_end = null
      where profile_id = $1`,
    [profileId]
  );
}

/**
 * Point the person's Gmail auto-reply at their next approved full-day leave,
 * or switch TimeOff's one off when there's none. `force` re-sends it even if
 * the window hasn't changed (after the message is edited).
 */
export async function syncGmailAutoReply(profileId: string, force = false): Promise<boolean> {
  if (!isGoogleConfigured()) return true;
  try {
    const link = await getLink(profileId);
    if (!link || !link.scopes.includes(GMAIL_SCOPE)) return true;
    if (!link.gmail_reply_on) {
      await stopOurAutoReply(profileId);
      return true;
    }

    // Half days are skipped: an auto-reply for a morning off would confuse people.
    const person = await q1<{ full_name: string; today: string }>(
      `select full_name, (now() at time zone 'Africa/Johannesburg')::date::text as today
         from profiles where id = $1`,
      [profileId]
    );
    if (!person) return true;
    const leaves = await q<{ id: string; start_date: string; end_date: string }>(
      `select id, start_date::text as start_date, end_date::text as end_date
         from leave_requests
        where profile_id = $1 and status = 'approved' and half_day is null
          and end_date >= $2::date
        order by start_date`,
      [profileId, person.today]
    );
    const holidays = await getHolidaySet();
    const next = pickReplyWindow(leaves, person.today, holidays);
    if (!next) {
      await stopOurAutoReply(profileId);
      return true;
    }

    const start = String(startOfDay(next.start));
    const end = String(startOfDay(addDays(next.end, 1)) - 1);
    const same =
      link.gmail_reply_request === next.id &&
      link.gmail_reply_start === start &&
      link.gmail_reply_end === end;
    if (same && !force) return true;

    const token = await accessToken(profileId);
    if (!token) {
      lastGmailError = "TimeOff couldn't get access to your Google account. Reconnect Google.";
      return false;
    }
    const back = firstDayBack(next.end, holidays);
    const ok = await putVacation(token, {
      enableAutoReply: true,
      responseSubject: "Out of office",
      responseBodyPlainText:
        link.gmail_reply_message?.trim() ||
        defaultMessage(
          person.full_name,
          back,
          next.closure
            ? (() => {
                const c = currentOrNextClosure(person.today);
                return { start: c.start, reopens: firstDayBack(c.end, holidays) };
              })()
            : null
        ),
      restrictToContacts: false,
      restrictToDomain: false,
      startTime: start,
      endTime: end,
    });
    if (!ok) return false;
    await q(
      `update google_calendar_links
          set gmail_reply_request = $2, gmail_reply_start = $3, gmail_reply_end = $4
        where profile_id = $1`,
      [profileId, next.id, start, end]
    );
    return true;
  } catch (err) {
    console.error("[gmail] auto-reply sync failed:", err);
    lastGmailError = String(err).slice(0, 300);
    return false;
  }
}

/** Hourly sweep: when one leave ends, line the auto-reply up for the next. */
export async function syncAllGmailAutoReplies(): Promise<number> {
  if (!isGoogleConfigured()) return 0;
  const rows = await q<{ profile_id: string }>(
    "select profile_id from google_calendar_links where gmail_reply_on or gmail_reply_request is not null"
  );
  for (const r of rows) await syncGmailAutoReply(r.profile_id);
  return rows.length;
}
