// Tasks' issue fields (backend API 87): priority names, due dates as calendar
// days in the browser's own time zone, and the due picker's month grid.
export type Priority = 'urgent' | 'high' | 'normal' | 'low';
export const PRIORITIES: { id: Priority | null; name: string }[] = [
  { id: null, name: 'No priority' },
  { id: 'urgent', name: 'Urgent' },
  { id: 'high', name: 'High' },
  { id: 'normal', name: 'Normal' },
  { id: 'low', name: 'Low' },
];
export const priorityName = (p: Priority | null | undefined) => PRIORITIES.find((x) => x.id === (p ?? null))!.name;
// Signal bars filled for each level; Urgent draws its own mark.
export const PRIORITY_BARS: Record<Priority, number> = { urgent: 3, high: 3, normal: 2, low: 1 };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n: number) => String(n).padStart(2, '0');
export const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dateOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// The picker's shortcuts. End of this week is the coming Sunday (today on a Sunday).
export function quickDues(now = new Date()): { name: string; day: string }[] {
  return [
    { name: 'Today', day: dayOf(now) },
    { name: 'Tomorrow', day: dayOf(addDays(now, 1)) },
    { name: 'End of this week', day: dayOf(addDays(now, (7 - now.getDay()) % 7)) },
    { name: 'In one week', day: dayOf(addDays(now, 7)) },
  ];
}

// "Today", "Tomorrow", "Yesterday", "Nov 20", or "Nov 20, 2027" in another year.
export function dueLabel(day: string, now = new Date()): string {
  const today = dayOf(now);
  if (day === today) return 'Today';
  if (day === dayOf(addDays(now, 1))) return 'Tomorrow';
  if (day === dayOf(addDays(now, -1))) return 'Yesterday';
  const d = dateOf(day);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? '' : `, ${d.getFullYear()}`}`;
}
export const overdue = (day: string, now = new Date(), time?: string | null) =>
  day < dayOf(now) || (!!time && day === dayOf(now) && time <= `${pad(now.getHours())}:${pad(now.getMinutes())}`);
// API 88: "9:30 AM" from HH:MM.
export const timeLabel = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return new Date(2000, 0, 1, h!, m!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};
export const shortDay = (day: string) => {
  const d = dateOf(day);
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
};

// Six rows of seven days, weeks starting Monday, for the month holding `month` (YYYY-MM).
export function monthGrid(month: string): { day: string; inMonth: boolean }[] {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y!, m! - 1, 1);
  const start = addDays(first, -((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => {
    const d = addDays(start, i);
    return { day: dayOf(d), inMonth: d.getMonth() === m! - 1 };
  });
}
export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y!, m! - 1 + by, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

// What words at the end of a quick-added title set: "Book the venue fri 3pm p1" is
// "Book the venue", due Friday at 3 PM, Urgent. Only a run of recognised words at the
// very end counts, so "Fix the Monday report" keeps its Monday, and a title that would
// be left empty stays as typed. Matches quick_fields in desktop/core/src/task_dates.rs.
export type QuickFields = { title: string; priority: Priority | null; dueDate: string | null; dueTime: string | null };
const QUICK_PRIORITY: Record<string, Priority> = { p1: 'urgent', '!urgent': 'urgent', p2: 'high', '!high': 'high', p3: 'normal', '!normal': 'normal', p4: 'low', '!low': 'low' };
const QUICK_WEEKDAY: Record<string, number> = {
  sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, weds: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6,
};
// "3pm", "3:30pm", "15:00" or "noon" as HH:MM. A bare "3" could be anything, so it isn't one.
function quickTime(w: string): string | null {
  if (w === 'noon') return '12:00';
  const m = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/.exec(w);
  if (!m || (!m[2] && !m[3])) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3] === 'pm' ? 12 : 0);
  }
  return h > 23 || min > 59 ? null : `${pad(h)}:${pad(min)}`;
}
function quickDay(w: string, now: Date): { day: string; weekday: boolean } | null {
  if (w === 'today' || w === 'tonight') return { day: dayOf(now), weekday: false };
  if (w === 'tomorrow' || w === 'tmrw') return { day: dayOf(addDays(now, 1)), weekday: false };
  const wd = QUICK_WEEKDAY[w];
  return wd === undefined ? null : { day: dayOf(addDays(now, (wd - now.getDay() + 7) % 7)), weekday: true };
}
export function quickFields(title: string, now = new Date()): QuickFields {
  const words = title.trim().split(/\s+/).filter(Boolean);
  const out: QuickFields = { title: title.trim(), priority: null, dueDate: null, dueTime: null };
  let end = words.length;
  let last: 'none' | 'weekday' | 'day' | 'time' | 'other' = 'none';
  let next = false;
  for (; end > 0; end--) {
    const w = words[end - 1]!.replace(/,+$/, '').toLowerCase();
    const time = out.dueTime ? null : quickTime(w);
    const day = out.dueDate ? null : quickDay(w, now);
    if (!out.priority && QUICK_PRIORITY[w]) {
      out.priority = QUICK_PRIORITY[w]!;
      last = 'other';
    } else if (time) {
      out.dueTime = time;
      last = 'time';
    } else if (day) {
      out.dueDate = day.day;
      last = day.weekday ? 'weekday' : 'day';
    } else if (w === 'next' && last === 'weekday' && !next) {
      out.dueDate = dayOf(addDays(dateOf(out.dueDate!), 7));
      next = true;
      last = 'day';
    } else if (['due', 'by', 'at', 'on'].includes(w) && (last === 'weekday' || last === 'day' || last === 'time')) {
      last = 'other';
    } else break;
  }
  if (end === 0 || end === words.length) return { title: title.trim(), priority: null, dueDate: null, dueTime: null };
  if (out.dueTime && !out.dueDate) {
    const passed = out.dueTime <= `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    out.dueDate = dayOf(addDays(now, passed ? 1 : 0));
  }
  out.title = words.slice(0, end).join(' ');
  return out;
}
// "due Fri, Dec 4 at 3:00 PM, High priority", for the hint under the quick-add box.
export function quickSummary(q: QuickFields): string {
  const parts: string[] = [];
  if (q.dueDate) parts.push(`due ${shortDay(q.dueDate)}${q.dueTime ? ` at ${timeLabel(q.dueTime)}` : ''}`);
  if (q.priority) parts.push(`${priorityName(q.priority)} priority`);
  return parts.join(', ');
}

// "1/2 closed" for a task's sub-tasks, or null with none.
export function subTaskProgress(children: { status: string }[]): string | null {
  if (!children.length) return null;
  return `${children.filter((c) => c.status === 'done').length}/${children.length}`;
}

// A pasted address as an https link, or null.
export function cleanUrl(text: string): string | null {
  const t = text.trim();
  if (!t || /\s/.test(t)) return null;
  const url = /^https?:\/\//i.test(t) ? t : /^[\w-]+(\.[\w-]+)+(\/|$)/.test(t) ? `https://${t}` : null;
  try {
    return url && new URL(url).hostname ? url : null;
  } catch {
    return null;
  }
}

// Whether every whitespace-separated term in query appears (case-insensitive)
// in at least one of the task's searchable text fields. Matches desktop/core/src/task_search.rs.
export function matchesTaskQuery(query: string, fields: (string | null | undefined)[]): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const lowered = fields.filter((f): f is string => !!f).map((f) => f.toLowerCase());
  return terms.every((term) => lowered.some((field) => field.includes(term)));
}
