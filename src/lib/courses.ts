/** Batches of the same course share a course title; this is the key that groups them. */
export const courseKey = (title: string) => title.trim().toLowerCase().replace(/\s+/g, " ");

export function groupByCourse<T extends { course_title: string }>(rows: T[]): T[][] {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const k = courseKey(r.course_title);
    map.set(k, [...(map.get(k) ?? []), r]);
  }
  return [...map.values()];
}
