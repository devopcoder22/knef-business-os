'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, CheckCircle, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth.store';
import { PERMISSIONS } from '@knef/constants';

interface Location {
  id: string;
  name: string;
  code: string;
  address: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  email: string | null;
  isWarehouse: boolean;
  isActive: boolean;
  _count: { users: number };
}

interface LocationsResponse {
  data: Location[];
}

interface LocationForm {
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  isWarehouse: boolean;
}

const EMPTY_FORM: LocationForm = {
  name: '',
  code: '',
  address: '',
  city: '',
  state: '',
  phone: '',
  email: '',
  isWarehouse: false,
};

function toForm(loc: Location): LocationForm {
  return {
    name: loc.name,
    code: loc.code,
    address: loc.address ?? '',
    city: loc.city ?? '',
    state: loc.state ?? '',
    phone: loc.phone ?? '',
    email: loc.email ?? '',
    isWarehouse: loc.isWarehouse,
  };
}

// Only send fields the API accepts; blank optional fields are omitted.
function toPayload(form: LocationForm) {
  const optional = (v: string) => v.trim() || undefined;
  return {
    name: form.name.trim(),
    code: form.code.trim().toUpperCase(),
    address: optional(form.address),
    city: optional(form.city),
    state: optional(form.state),
    phone: optional(form.phone),
    email: optional(form.email),
    isWarehouse: form.isWarehouse,
  };
}

function apiErrorMessage(err: unknown): string {
  const message = (err as { response?: { data?: { error?: { message?: unknown } } } })?.response
    ?.data?.error?.message;
  if (Array.isArray(message)) return message.join(', ');
  if (typeof message === 'string') return message;
  return 'Could not save the location. Please try again.';
}

const inputClass =
  'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500';

function LocationFormCard({
  title,
  initial,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  title: string;
  initial: LocationForm;
  submitLabel: string;
  pending: boolean;
  error: string | null;
  onSubmit: (form: LocationForm) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<LocationForm>(initial);
  const set = (key: keyof LocationForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: key === 'isWarehouse' ? e.target.checked : e.target.value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim()) return;
    onSubmit(form);
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <h3 className="text-sm font-semibold text-gray-700 mb-4">{title}</h3>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-gray-600 mb-1">Name *</label>
            <input type="text" value={form.name} onChange={set('name')} placeholder="e.g. Ikeja Branch" required maxLength={100} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Code *</label>
            <input type="text" value={form.code} onChange={set('code')} placeholder="e.g. IKJ" required maxLength={10} className={`${inputClass} uppercase`} />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm text-gray-700 py-2">
              <input type="checkbox" checked={form.isWarehouse} onChange={set('isWarehouse')} className="rounded border-gray-300" />
              Warehouse
            </label>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-gray-600 mb-1">Address</label>
            <input type="text" value={form.address} onChange={set('address')} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">City</label>
            <input type="text" value={form.city} onChange={set('city')} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">State</label>
            <input type="text" value={form.state} onChange={set('state')} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Phone</label>
            <input type="tel" value={form.phone} onChange={set('phone')} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
            <input type="email" value={form.email} onChange={set('email')} className={inputClass} />
          </div>
        </div>
        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
        )}
        <div className="flex gap-2">
          <button type="submit" disabled={pending} className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 disabled:opacity-50">
            {pending ? 'Saving...' : submitLabel}
          </button>
          <button type="button" onClick={onCancel} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

export default function LocationsPage() {
  const { hasPermission } = useAuthStore();
  const queryClient = useQueryClient();
  const canManage = hasPermission(PERMISSIONS.ADMIN.MANAGE_LOCATIONS);

  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Location | null>(null);

  const { data, isLoading } = useQuery<LocationsResponse>({
    queryKey: ['locations'],
    queryFn: async () => {
      const res = await api().get<LocationsResponse>('/locations');
      return res.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (form: LocationForm) => {
      await api().post('/locations', toPayload(form));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      setShowCreate(false);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, form }: { id: string; form: LocationForm }) => {
      await api().patch(`/locations/${id}`, toPayload(form));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      setEditing(null);
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const action = isActive ? 'activate' : 'deactivate';
      await api().patch(`/locations/${id}/${action}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locations'] });
    },
  });

  const openCreate = () => {
    setEditing(null);
    updateMutation.reset();
    createMutation.reset();
    setShowCreate((v) => !v);
  };

  const openEdit = (loc: Location) => {
    setShowCreate(false);
    createMutation.reset();
    updateMutation.reset();
    setEditing(loc);
  };

  const columns = canManage ? 7 : 6;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Locations</h1>
          <p className="text-gray-500 text-sm mt-1">Manage office and branch locations</p>
        </div>
        {canManage && (
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus size={16} />
            New Location
          </button>
        )}
      </div>

      {showCreate && canManage && (
        <LocationFormCard
          title="Create Location"
          initial={EMPTY_FORM}
          submitLabel="Create"
          pending={createMutation.isPending}
          error={createMutation.isError ? apiErrorMessage(createMutation.error) : null}
          onSubmit={(form) => createMutation.mutate(form)}
          onCancel={() => setShowCreate(false)}
        />
      )}

      {editing && canManage && (
        <LocationFormCard
          key={editing.id}
          title={`Edit ${editing.name}`}
          initial={toForm(editing)}
          submitLabel="Save"
          pending={updateMutation.isPending}
          error={updateMutation.isError ? apiErrorMessage(updateMutation.error) : null}
          onSubmit={(form) => updateMutation.mutate({ id: editing.id, form })}
          onCancel={() => setEditing(null)}
        />
      )}

      {toggleStatusMutation.isError && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {apiErrorMessage(toggleStatusMutation.error)}
        </p>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Name</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Code</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Address</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Contact</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Users</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Status</th>
                {canManage && (
                  <th className="px-4 py-3 text-right font-medium text-gray-600">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: columns }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-gray-100 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : data?.data.length === 0 ? (
                <tr>
                  <td colSpan={columns} className="px-4 py-12 text-center text-gray-400">
                    No locations yet
                  </td>
                </tr>
              ) : (
                data?.data.map((loc) => {
                  const addressLine = [loc.address, loc.city, loc.state].filter(Boolean).join(', ');
                  const contactLine = [loc.phone, loc.email].filter(Boolean).join(' · ');
                  return (
                    <tr key={loc.id} className={editing?.id === loc.id ? 'bg-blue-50' : 'hover:bg-gray-50'}>
                      <td className="px-4 py-3 font-medium text-gray-900">
                        {loc.name}
                        {loc.isWarehouse && (
                          <span className="ml-2 px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-600 font-medium">
                            Warehouse
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-600 font-mono text-xs">{loc.code}</td>
                      <td className="px-4 py-3 text-gray-500">
                        {addressLine || <span className="text-gray-300">—</span>}
                      </td>
                      <td className="px-4 py-3 text-gray-500">
                        {contactLine || <span className="text-gray-300">—</span>}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{loc._count.users}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                            loc.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {loc.isActive ? <CheckCircle size={10} /> : <XCircle size={10} />}
                          {loc.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => openEdit(loc)}
                              className="text-xs text-blue-600 hover:text-blue-700 font-medium px-2 py-1 rounded hover:bg-blue-50"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() =>
                                toggleStatusMutation.mutate({ id: loc.id, isActive: !loc.isActive })
                              }
                              className={`text-xs font-medium px-2 py-1 rounded ${
                                loc.isActive
                                  ? 'text-red-600 hover:text-red-700 hover:bg-red-50'
                                  : 'text-green-600 hover:text-green-700 hover:bg-green-50'
                              }`}
                            >
                              {loc.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
