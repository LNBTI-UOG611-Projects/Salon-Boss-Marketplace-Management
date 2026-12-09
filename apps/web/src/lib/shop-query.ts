/** Page sizes offered on Shop All. */
export const PER_PAGE = [12, 24, 48] as const;

/** The URL of the shop (?q=&cat=a,b&brand=x,y&min=&max=&stock=&sort=&page=&per=) as an API query. */
export function shopApiQuery(params: URLSearchParams): string {
  const out = new URLSearchParams();
  const map: [string, string][] = [
    ['q', 'q'],
    ['cat', 'categories'],
    ['brand', 'brands'],
    ['min', 'minPrice'],
    ['max', 'maxPrice'],
    ['stock', 'stock'],
    ['sort', 'sort'],
    ['page', 'page'],
  ];
  for (const [from, to] of map) {
    const v = params.get(from);
    if (v) out.set(to, v);
  }
  const per = Number(params.get('per'));
  out.set('pageSize', String((PER_PAGE as readonly number[]).includes(per) ? per : 12));
  return out.toString();
}
