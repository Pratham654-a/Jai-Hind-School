export async function collectPages<T>(
  fetchPage: (after: string | undefined, pageSize: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  getId: (row: T) => string,
  pageSize = 500
): Promise<{ data: T[] | null; error: unknown | null }> {
  const rows: T[] = [];
  let after: string | undefined;
  while (true) {
    const { data, error } = await fetchPage(after, pageSize);
    if (error) return { data: null, error };
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) break;
    after = getId(page[page.length - 1]);
  }
  return { data: rows, error: null };
}
