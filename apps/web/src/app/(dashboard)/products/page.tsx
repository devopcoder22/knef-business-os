'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Filter,
  Package,
  MoreHorizontal,
  Edit,
  Eye,
  Trash2,
  AlertTriangle,
  Printer,
  Upload,
  CircleCheck,
  CircleOff,
  Star,
  StarOff,
} from 'lucide-react';
import { PrintSingleLabelModal } from '@/components/barcode/print-labels-modal';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  sellingPrice: string;
  costPrice: string;
  status: 'ACTIVE' | 'INACTIVE' | 'DISCONTINUED' | 'DRAFT';
  isFeatured: boolean;
  lowStockAlert: number;
  category: { id: string; name: string } | null;
  brand: { id: string; name: string } | null;
  images: Array<{ url: string; altText: string | null }>;
  inventoryLevels: Array<{ quantity: number; reserved: number; locationId: string }>;
}

interface ProductsResponse {
  data: Product[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

interface Category {
  id: string;
  name: string;
}

interface Brand {
  id: string;
  name: string;
}

const STATUS_COLORS = {
  ACTIVE: 'bg-green-100 text-green-700',
  INACTIVE: 'bg-gray-100 text-gray-600',
  DISCONTINUED: 'bg-red-100 text-red-700',
  DRAFT: 'bg-yellow-100 text-yellow-700',
};

function totalStock(product: Product): number {
  return product.inventoryLevels.reduce((sum, l) => sum + l.quantity, 0);
}

const PAGE_SIZE_OPTIONS = [20, 50, 100, 200];
const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZE_STORAGE_KEY = 'products.pageSize';

export default function ProductsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [status, setStatus] = useState('');
  const [featured, setFeatured] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);

  // Restore the remembered page size after mount (not during render, to avoid a hydration mismatch).
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
      if (PAGE_SIZE_OPTIONS.includes(saved)) setPageSize(saved);
    } catch {
      // storage unavailable — keep the default
    }
  }, []);
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [printProductId, setPrintProductId] = useState<string | null>(null);

  const changePageSize = (size: number) => {
    setPageSize(size);
    setPage(1);
    try {
      localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(size));
    } catch {
      // storage unavailable (private mode) — the choice just isn't remembered
    }
  };

  const { data, isLoading } = useQuery<ProductsResponse>({
    queryKey: ['products', page, pageSize, search, categoryId, brandId, status, featured],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
      if (search) params.set('search', search);
      if (categoryId) params.set('categoryId', categoryId);
      if (brandId) params.set('brandId', brandId);
      if (status) params.set('status', status);
      if (featured) params.set('featured', featured);
      const res = await api().get<ProductsResponse>(`/products?${params}`);
      return res.data;
    },
  });

  const { data: categoriesData } = useQuery<{ data: Category[] }>({
    queryKey: ['categories-flat'],
    queryFn: async () => {
      const res = await api().get<{ data: Category[] }>('/categories/flat');
      return res.data;
    },
  });

  const { data: brandsData } = useQuery<{ data: Brand[]; meta: object }>({
    queryKey: ['brands-list'],
    queryFn: async () => {
      const res = await api().get<{ data: Brand[]; meta: object }>('/brands?limit=100');
      return res.data;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api().delete(`/products/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setActiveMenu(null);
    },
  });

  // One-click Active/Inactive switch from the row menu (same endpoint the edit page's status uses).
  const statusMutation = useMutation({
    mutationFn: async ({ id, status: next }: { id: string; status: 'ACTIVE' | 'INACTIVE' }) => {
      await api().patch(`/products/${id}/status`, { status: next });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setActiveMenu(null);
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error?.message ?? 'Could not change the product status.';
      alert(Array.isArray(msg) ? msg.join(', ') : msg);
    },
  });

  // One-click: add to / remove from the storefront's Featured Products section.
  const featuredMutation = useMutation({
    mutationFn: async ({ id, isFeatured }: { id: string; isFeatured: boolean }) => {
      await api().patch(`/products/${id}`, { isFeatured });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setActiveMenu(null);
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error?.message ?? 'Could not update the featured setting.';
      alert(Array.isArray(msg) ? msg.join(', ') : msg);
    },
  });

  const products = data?.data ?? [];
  const meta = data?.meta;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <p className="text-gray-500 text-sm mt-1">
            Manage your product catalog
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/products/import"
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
          >
            <Upload size={16} />
            Import
          </Link>
          <Link
            href="/products/new"
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus size={16} />
            New Product
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              placeholder="Search name, SKU, barcode..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            value={categoryId}
            onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Categories</option>
            {categoriesData?.data?.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <select
            value={brandId}
            onChange={(e) => { setBrandId(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Brands</option>
            {brandsData?.data?.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="DRAFT">Draft</option>
            <option value="DISCONTINUED">Discontinued</option>
          </select>

          <select
            value={featured}
            onChange={(e) => { setFeatured(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Featured &amp; not featured</option>
            <option value="true">★ Featured only</option>
            <option value="false">Not featured</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="text-left px-4 py-3 font-medium text-gray-700">Product</th>
                <th className="text-left px-4 py-3 font-medium text-gray-700">SKU</th>
                <th className="text-left px-4 py-3 font-medium text-gray-700">Category</th>
                <th className="text-left px-4 py-3 font-medium text-gray-700">Brand</th>
                <th className="text-right px-4 py-3 font-medium text-gray-700">Price</th>
                <th className="text-right px-4 py-3 font-medium text-gray-700">Stock</th>
                <th className="text-left px-4 py-3 font-medium text-gray-700">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b border-gray-100">
                      {Array.from({ length: 8 }).map((__, j) => (
                        <td key={j} className="px-4 py-3">
                          <div className="h-4 bg-gray-100 rounded animate-pulse" />
                        </td>
                      ))}
                    </tr>
                  ))
                : products.map((product) => {
                    const stock = totalStock(product);
                    const isLow = stock <= product.lowStockAlert;
                    return (
                      <tr
                        key={product.id}
                        className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                              {product.images[0] ? (
                                <img
                                  src={product.images[0].url}
                                  alt={product.name}
                                  className="w-10 h-10 rounded-lg object-cover"
                                />
                              ) : (
                                <Package size={18} className="text-gray-400" />
                              )}
                            </div>
                            <div>
                              <p className="font-medium text-gray-900 truncate max-w-[200px] flex items-center gap-1">
                                {product.isFeatured && (
                                  <Star
                                    size={13}
                                    className="shrink-0 text-amber-500 fill-amber-400"
                                    aria-label="Featured on storefront"
                                  />
                                )}
                                <span className="truncate">{product.name}</span>
                              </p>
                              {product.barcode && (
                                <p className="text-xs text-gray-400">{product.barcode}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-600 font-mono text-xs">
                          {product.sku}
                        </td>
                        <td className="px-4 py-3 text-gray-600">
                          {product.category?.name ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-gray-600">
                          {product.brand?.name ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-900 font-medium">
                          {Number(product.sellingPrice).toLocaleString('en-NG', {
                            style: 'currency',
                            currency: 'NGN',
                          })}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={cn(
                              'font-medium',
                              stock === 0
                                ? 'text-red-600'
                                : isLow
                                ? 'text-amber-600'
                                : 'text-gray-900',
                            )}
                          >
                            {stock}
                            {isLow && stock > 0 && (
                              <AlertTriangle size={12} className="inline ml-1 text-amber-500" />
                            )}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-xs font-medium',
                              STATUS_COLORS[product.status],
                            )}
                          >
                            {product.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="relative">
                            <button
                              onClick={() =>
                                setActiveMenu(activeMenu === product.id ? null : product.id)
                              }
                              className="p-1 rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                            >
                              <MoreHorizontal size={16} />
                            </button>
                            {activeMenu === product.id && (
                              <div className="absolute right-0 top-8 bg-white border border-gray-200 rounded-lg shadow-lg z-10 min-w-[140px]">
                                <Link
                                  href={`/products/${product.id}`}
                                  className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                                  onClick={() => setActiveMenu(null)}
                                >
                                  <Eye size={14} />
                                  View
                                </Link>
                                <Link
                                  href={`/products/${product.id}/edit`}
                                  className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                                  onClick={() => setActiveMenu(null)}
                                >
                                  <Edit size={14} />
                                  Edit
                                </Link>
                                <button
                                  onClick={() => { setActiveMenu(null); setPrintProductId(product.id); }}
                                  className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 w-full"
                                >
                                  <Printer size={14} />
                                  Print Label
                                </button>
                                <button
                                  onClick={() =>
                                    featuredMutation.mutate({ id: product.id, isFeatured: !product.isFeatured })
                                  }
                                  disabled={featuredMutation.isPending}
                                  className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 w-full disabled:opacity-50 whitespace-nowrap"
                                >
                                  {product.isFeatured ? (
                                    <>
                                      <StarOff size={14} />
                                      Remove from featured
                                    </>
                                  ) : (
                                    <>
                                      <Star size={14} className="text-amber-500" />
                                      Feature on storefront
                                    </>
                                  )}
                                </button>
                                <button
                                  onClick={() =>
                                    statusMutation.mutate({
                                      id: product.id,
                                      status: product.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                                    })
                                  }
                                  disabled={statusMutation.isPending}
                                  className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 w-full disabled:opacity-50"
                                >
                                  {product.status === 'ACTIVE' ? (
                                    <>
                                      <CircleOff size={14} />
                                      Make inactive
                                    </>
                                  ) : (
                                    <>
                                      <CircleCheck size={14} className="text-green-600" />
                                      Make active
                                    </>
                                  )}
                                </button>
                                <button
                                  onClick={() => {
                                    if (confirm('Delete this product?')) {
                                      deleteMutation.mutate(product.id);
                                    }
                                  }}
                                  className="flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 w-full"
                                >
                                  <Trash2 size={14} />
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              {!isLoading && products.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-gray-400">
                    <Package size={32} className="mx-auto mb-2 opacity-50" />
                    <p>No products found</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {meta && meta.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-gray-200">
            <div className="flex flex-wrap items-center gap-4">
              <p className="text-sm text-gray-500">
                Showing {(meta.page - 1) * meta.limit + 1}–{Math.min(meta.page * meta.limit, meta.total)} of {meta.total}
              </p>
              <label className="flex items-center gap-2 text-sm text-gray-500">
                Per page
                <select
                  value={pageSize}
                  onChange={(e) => changePageSize(Number(e.target.value))}
                  className="px-2 py-1 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </label>
            </div>
            {meta.totalPages > 1 && (
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-3 py-1 text-sm border border-gray-200 rounded-lg disabled:opacity-50 hover:bg-gray-50"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                disabled={page === meta.totalPages}
                className="px-3 py-1 text-sm border border-gray-200 rounded-lg disabled:opacity-50 hover:bg-gray-50"
              >
                Next
              </button>
            </div>
            )}
          </div>
        )}
      </div>

      {printProductId && (
        <PrintSingleLabelModal
          productId={printProductId}
          onClose={() => setPrintProductId(null)}
        />
      )}
    </div>
  );
}
