// The Agenda's grids (parity TR-040; the canvas the owner approved on 2026-12-04): the month of six weeks, each day a
// button that opens it whole at the side, with its first items and how many more; the week and the day by the hour,
// what has no hour on top and each item as long as it lasts, side by side only with what it meets; and, on a phone,
// the days as cards, one under the other. A band says a day with no deadline: the code's suspension, a national
// holiday, a court's own day that touches a lawsuit of the firm.
import { cn } from "../../../ui/cn.ts";
import { HEARING_MINUTES, monthGrid } from "./agenda.ts";
import {
  type AgendaBand,
  bandsOn,
  type CalendarItem,
  hoursOf,
  hourShare,
  itemLanes,
  itemMinutes,
} from "./calendars.ts";
import { bandWords, itemCaseLine, itemTitle, lookOf, type Word } from "./look.ts";

const weekdayShort = (day: string) =>
  new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
const dayNumber = (day: string) => Number.parseInt(day.slice(8, 10), 10);
const cardDay = (day: string) =>
  new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );

/** How many items a month's day shows before "e mais". */
const MONTH_LINES = 3;
/** The height of an hour in the week's grid, in pixels. */
const HOUR_PX = 48;

function ItemLine({ item, w }: { item: CalendarItem; w: Word }) {
  const look = lookOf(item);
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs">
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", look.dot)} />
      {item.time ? <span className="text-text-muted shrink-0 tabular-nums">{item.time}</span> : null}
      <span className={cn("min-w-0 truncate", item.overdue ? "text-text-primary font-semibold" : "text-text-primary")}>
        {itemTitle(item, w)}
      </span>
    </span>
  );
}

export function MonthGrid({
  day,
  today,
  byDay,
  bands,
  w,
  onOpen,
}: {
  day: string;
  today: string;
  byDay: ReadonlyMap<string, CalendarItem[]>;
  bands: readonly AgendaBand[];
  w: Word;
  onOpen: (day: string) => void;
}) {
  const month = day.slice(0, 7);
  const grid = monthGrid(day);
  return (
    <div className="border-grey-100 bg-background-paper overflow-hidden rounded-xl border">
      <div className="border-grey-100 grid grid-cols-7 border-b">
        {grid.slice(0, 7).map((weekday) => (
          <span key={weekday} className="text-text-muted px-2 py-2 text-xs font-semibold uppercase">
            {weekdayShort(weekday)}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {grid.map((cell, index) => {
          const items = byDay.get(cell) ?? [];
          const over = bandsOn(bands, cell);
          const other = cell.slice(0, 7) !== month;
          const isToday = cell === today;
          const more = items.length - MONTH_LINES;
          return (
            <button
              key={cell}
              type="button"
              onClick={() => onOpen(cell)}
              aria-label={w(items.length === 1 ? "cal.day_label_one" : "cal.day_label_many", {
                day: cardDay(cell),
                count: items.length,
              })}
              className={cn(
                "border-grey-100 hover:bg-grey-25 focus-visible:outline-primary flex min-h-28 min-w-0 cursor-pointer flex-col items-stretch gap-1 border-t p-1.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2",
                index % 7 !== 0 && "border-l",
                index < 7 && "border-t-0",
                other && "bg-grey-25",
              )}
            >
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-full text-xs font-semibold",
                  isToday ? "bg-primary text-text-contrast" : other ? "text-text-disabled" : "text-text-primary",
                )}
              >
                {dayNumber(cell)}
              </span>
              {over.map((band) => (
                <span
                  key={band.key}
                  className="bg-grey-50 text-text-secondary-dark truncate rounded px-1.5 text-[11px]"
                >
                  {bandWords(band, w)}
                </span>
              ))}
              {items.slice(0, MONTH_LINES).map((item) => (
                <ItemLine key={item.id} item={item} w={w} />
              ))}
              {more > 0 ? (
                <span className="text-text-muted text-[11px] font-semibold">{w("cal.more", { count: more })}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function WeekGrid({
  days,
  today,
  nowTime,
  byDay,
  bands,
  w,
  onOpen,
  onDay,
}: {
  days: readonly string[];
  today: string;
  nowTime: string | null;
  byDay: ReadonlyMap<string, CalendarItem[]>;
  bands: readonly AgendaBand[];
  w: Word;
  onOpen: (day: string) => void;
  onDay: (day: string) => void;
}) {
  const inDays = days.flatMap((day) => byDay.get(day) ?? []);
  const { first, last } = hoursOf(inDays);
  const hours = Array.from({ length: last - first }, (_, index) => first + index);
  const height = (last - first) * HOUR_PX;
  const columns = { gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` };
  return (
    <div className="border-grey-100 bg-background-paper overflow-hidden rounded-xl border">
      <div className="border-grey-100 grid border-b" style={columns}>
        <span />
        {days.map((day) => (
          <button
            key={day}
            type="button"
            onClick={() => (days.length > 1 ? onDay(day) : onOpen(day))}
            className="border-grey-100 hover:bg-grey-25 flex cursor-pointer flex-col items-center gap-0.5 border-l px-1 py-2"
          >
            <span className="text-text-muted text-xs font-semibold uppercase">{weekdayShort(day)}</span>
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full text-sm font-bold",
                day === today ? "bg-primary text-text-contrast" : "text-text-primary",
              )}
            >
              {dayNumber(day)}
            </span>
          </button>
        ))}
      </div>
      {/* What has no hour: the deadlines, the publications, a session or a limit with no hour said, the bands. */}
      <div className="border-grey-100 grid border-b" style={columns}>
        <span className="text-text-muted px-1 py-2 text-right text-[11px]">{w("cal.all_day")}</span>
        {days.map((day) => {
          const whole = (byDay.get(day) ?? []).filter((item) => item.time === null);
          const over = bandsOn(bands, day);
          return (
            <div key={day} className="border-grey-100 flex min-w-0 flex-col gap-1 border-l p-1">
              {over.map((band) => (
                <span
                  key={band.key}
                  className="bg-grey-50 text-text-secondary-dark truncate rounded px-1.5 text-[11px]"
                >
                  {bandWords(band, w)}
                </span>
              ))}
              {whole.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpen(day)}
                  className={cn("cursor-pointer rounded border-l-4 px-1.5 py-1 text-left", lookOf(item).block)}
                >
                  <span className="text-text-primary block truncate text-xs font-semibold">{itemTitle(item, w)}</span>
                  {days.length === 1 ? (
                    <span className="text-text-secondary-dark block truncate text-[11px]">{itemCaseLine(item, w)}</span>
                  ) : null}
                </button>
              ))}
            </div>
          );
        })}
      </div>
      <div className="grid overflow-y-auto" style={{ ...columns, maxHeight: "36rem" }}>
        <div className="relative" style={{ height }}>
          {hours.map((hour, index) => (
            <span
              key={hour}
              className="text-text-muted absolute right-1 -translate-y-1/2 text-[11px] tabular-nums"
              style={{ top: index * HOUR_PX }}
            >
              {index === 0 ? "" : `${String(hour).padStart(2, "0")}:00`}
            </span>
          ))}
        </div>
        {days.map((day) => {
          const timed = (byDay.get(day) ?? []).filter((item) => item.time !== null);
          const lanes = itemLanes(timed);
          return (
            <div key={day} className="border-grey-100 relative border-l" style={{ height }}>
              {hours.map((hour, index) => (
                <span
                  key={hour}
                  aria-hidden
                  className="border-grey-100 absolute right-0 left-0 border-t"
                  style={{ top: index * HOUR_PX }}
                />
              ))}
              {day === today && nowTime ? (
                <span
                  aria-hidden
                  className="bg-primary absolute right-0 left-0 z-10 h-0.5"
                  style={{ top: hourShare(nowTime, first, last) * height }}
                />
              ) : null}
              {timed.map((item) => {
                const place = lanes.get(item.id) ?? { lane: 0, lanes: 1 };
                const top = hourShare(item.time!, first, last) * height;
                const tall = Math.max((itemMinutes(item, HEARING_MINUTES) / 60) * HOUR_PX, 22);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpen(day)}
                    className={cn(
                      "absolute cursor-pointer overflow-hidden rounded border-l-4 px-1.5 py-0.5 text-left",
                      lookOf(item).block,
                    )}
                    style={{
                      top,
                      height: Math.min(tall, height - top),
                      left: `calc(${(place.lane / place.lanes) * 100}% + 2px)`,
                      width: `calc(${100 / place.lanes}% - 4px)`,
                    }}
                  >
                    <span className="text-text-primary block truncate text-xs font-semibold">
                      <span className="tabular-nums">{item.time}</span> {itemTitle(item, w)}
                    </span>
                    {tall >= 40 ? (
                      <span className="text-text-secondary-dark block truncate text-[11px]">
                        {itemCaseLine(item, w)}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** On a phone: the days as cards, those with something (and today), each item one line. */
export function DayCards({
  days,
  today,
  byDay,
  bands,
  w,
  onOpen,
}: {
  days: readonly string[];
  today: string;
  byDay: ReadonlyMap<string, CalendarItem[]>;
  bands: readonly AgendaBand[];
  w: Word;
  onOpen: (day: string) => void;
}) {
  const shown = days.filter(
    (day) => day === today || (byDay.get(day)?.length ?? 0) > 0 || bandsOn(bands, day).length > 0,
  );
  return (
    <ol className="flex flex-col gap-3">
      {shown.map((day) => {
        const items = byDay.get(day) ?? [];
        return (
          <li key={day}>
            <button
              type="button"
              onClick={() => onOpen(day)}
              className="border-grey-100 bg-background-paper hover:bg-grey-25 flex w-full cursor-pointer flex-col gap-2 rounded-xl border p-4 text-left"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-text-primary font-bold first-letter:uppercase">{cardDay(day)}</span>
                {day === today ? (
                  <span className="bg-primary-tint rounded-full px-2.5 py-0.5 text-xs font-semibold">
                    {w("cal.today")}
                  </span>
                ) : null}
              </span>
              {bandsOn(bands, day).map((band) => (
                <span key={band.key} className="bg-grey-50 text-text-secondary-dark rounded px-2 py-0.5 text-xs">
                  {bandWords(band, w)}
                </span>
              ))}
              {items.length === 0 ? (
                <span className="text-text-muted text-sm">{w("cal.day_empty")}</span>
              ) : (
                items.map((item) => (
                  <span key={item.id} className="flex min-w-0 flex-col">
                    <ItemLine item={item} w={w} />
                    <span className="text-text-muted truncate pl-3.5 text-xs">{itemCaseLine(item, w)}</span>
                  </span>
                ))
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
