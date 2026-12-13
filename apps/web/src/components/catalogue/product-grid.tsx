import type { CatalogueProduct } from '@/lib/catalogue';

export function ProductGrid({ products }: {
  products: CatalogueProduct[];
}) {
  if (!products.length) {
    return (
      <div className="rounded-xl border bg-white p-10 text-center text-slate-500">
        No products available.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 md:gap-5">
      {products.map((product) => (
        <article
          key={product.id}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:-translate-y-1 hover:shadow-lg"
        >
          <div className="flex aspect-square items-center justify-center bg-slate-100 p-4">
            <span className="text-center text-xl font-bold text-blue-950">
              {product.brand?.name || 'BOSSONE'}
            </span>
          </div>
          <div className="space-y-2 p-4">
            <p className="text-xs font-semibold uppercase text-blue-700">
              {product.brand?.name}
            </p>
            <h3 className="font-semibold">{product.name}</h3>
            <p className="text-xs text-slate-500">
              {product.category?.name}
            </p>
            <p className="text-lg font-bold text-blue-950">
              Rs. {Number(product.listPrice).toLocaleString('en-LK', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
            <p className={product.inStock ? 'text-xs text-green-700' : 'text-xs text-red-600'}>
              {product.inStock ? 'In stock' : 'Out of stock'}
            </p>
          </div>
        </article>
      ))}
    </div>
  );
}
