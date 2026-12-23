import Link from "next/link";
import { birthdaysBetween, type Person } from "@gmt/core";

/** The birthdays of one day, as chips that open the person. */
export function Birthdays({ people, date }: { people: Person[]; date: string }) {
  return birthdaysBetween(people, date, date).map(({ person, age }) => (
    <Link
      key={person.id}
      href={`/people?id=${person.id}`}
      className="block truncate rounded border-l-4 border-pink-600 bg-pink-100 px-1.5 text-left text-xs dark:bg-pink-950"
      title={`Aniversário de ${person.name}${age === null ? "" : `: ${age} anos`}`}
    >
      🎂 {person.nickname || person.name}
    </Link>
  ));
}
