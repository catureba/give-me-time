import Link from "next/link";
import { birthdaysBetween, type Person } from "@gmt/core";
import { Cake } from "lucide-react";

/** The birthdays of one day, as chips that open the person. */
export function Birthdays({ people, date }: { people: Person[]; date: string }) {
  return birthdaysBetween(people, date, date).map(({ person, age }) => (
    <Link
      key={person.id}
      href={`/people?id=${person.id}`}
      className="flex min-w-0 items-center gap-1 rounded-md bg-pink-100 px-1.5 py-0.5 text-xs text-pink-900 dark:bg-pink-950/60 dark:text-pink-200"
      title={`Aniversário de ${person.name}${age === null ? "" : `: ${age} anos`}`}
    >
      <Cake className="size-3 shrink-0" aria-hidden />
      <span className="min-w-0 truncate">{person.nickname || person.name}</span>
    </Link>
  ));
}
