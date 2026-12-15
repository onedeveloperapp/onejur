// The Hoje's card "Tarefas de hoje" (parity TR-038): the person's open tasks of today, how many and the first five, each
// opening its panel on the board; for who decides for the firm, how many tasks are of nobody, leading to them. The late
// ones are in the group "Atrasado" of what waits for the person, above. A card with nothing to say is not drawn; a read
// that fails says so in its place.
import { CheckSquareOffsetIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { readTodayTasks, tarefasWords as t } from "../../../../domains/tarefas/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";

export async function TasksToday() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readTodayTasks(claims).catch(() => null);
  if (!read?.viewer.ok || !read.today) return <CardFailed title={t("today.title")} what={t("today.what")} />;
  const today = read.today;
  if (today.count === 0 && (today.nobody ?? 0) === 0) return null;
  return (
    <Card>
      <CardTitle icon={<CheckSquareOffsetIcon size={22} aria-hidden />} aside={String(today.count)}>
        {t("today.title")}
      </CardTitle>
      {today.items.length > 0 ? (
        <ul className="flex flex-col gap-1.5 text-sm">
          {today.items.map((task) => (
            <li key={task.id} className="flex items-baseline justify-between gap-3">
              <Link className="text-text-primary min-w-0 truncate" href={`/tarefas?tarefa=${task.id}`}>
                {task.title}
              </Link>
              {task.case_number ? (
                <span className="text-text-muted shrink-0 text-xs">{t("card.case", { number: task.case_number })}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-text-secondary-dark text-sm">{t("today.none")}</p>
      )}
      <p className="flex flex-wrap gap-4 text-sm">
        {today.count > today.items.length ? (
          <Link className="text-primary font-semibold" href="/tarefas?ver=mine">
            {t("today.all", { count: today.count })}
          </Link>
        ) : null}
        {today.nobody ? (
          <Link className="text-primary font-semibold" href="/tarefas?pessoa=ninguem">
            {today.nobody === 1 ? t("today.nobody_one") : t("today.nobody", { count: today.nobody })}
          </Link>
        ) : null}
      </p>
    </Card>
  );
}
