import 'server-only';

export interface CatalogueProduct {
  id: string;
  name: string;
  listPrice: string | number;
  inStock: boolean;
  brand: { name: string; slug: string } | null;
  category: { name: string; slug: string } | null;
}

export async function getCatalogue(): Promise<CatalogueProduct[]> {
  const base = (process.env.API_URL || 'http://localhost:3001/api').replace(/\/$/, '');

  const response = await fetch(`${base}/catalogue/products`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error('Unable to load catalogue');
  }

  return response.json();
}
