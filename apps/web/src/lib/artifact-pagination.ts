export interface PageItems<T> {
  items: T[];
  page: number;
  start: number;
  total: number;
}

export function pageItems<T>(items: readonly T[], page: number, pageSize: number): PageItems<T> {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new RangeError("pageSize must be a positive integer");
  const lastPage = Math.max(0, Math.ceil(items.length / pageSize) - 1);
  const currentPage = Math.min(Math.max(0, Math.trunc(page)), lastPage);
  const start = currentPage * pageSize;
  return { items: items.slice(start, start + pageSize), page: currentPage, start, total: items.length };
}
