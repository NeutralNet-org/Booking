import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Clock,
  DollarSign,
  Upload,
  CheckCircle2,
  Tag,
  FileText,
  GripVertical,
  ArrowUp,
  ArrowDown,
  ArrowRightLeft,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { calculateServiceDeposit } from '../../shared/depositEngine';
import { applyVenueServiceOrder, formatVenueCurrency, STOCK_BOOKING_MEDIA } from '../../shared/venueThemes';
import { ImageUploadWidget } from './ImageUploadWidget';

export interface CategoryItem {
  id: string;
  name: string;
  description?: string | null;
  sortOrder: number;
}

export interface StaffOption {
  id: string;
  name: string;
  roleTitle: string;
}

export interface ServiceItem {
  id: string;
  categoryId?: string | null;
  name: string;
  description?: string | null;
  durationMin: number;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  price: number;
  depositOverride?: number | null;
  imageUrl?: string | null;
  requiresIntake: boolean;
  intakePrompt?: string | null;
  requiresArtUpload: boolean;
  isActive: boolean;
  category?: CategoryItem | null;
  staffAssignments?: { staff: StaffOption }[];
  depositBreakdown?: {
    fullPrice: number;
    depositAmount: number;
    balanceDueOnArrival: number;
    effectiveRule: string;
  };
}

export interface DestinationVenueOption {
  id: string;
  name: string;
  slug: string;
}

interface Props {
  venueId: string;
  currency: string;
  depositType: 'PERCENTAGE' | 'FIXED';
  depositValue: number;
  serviceOrder?: string[];
  staffMembers: StaffOption[];
  availableVenues?: DestinationVenueOption[];
  onCatalogUpdated: () => void;
}

export const ServiceCatalogManager: React.FC<Props> = ({
  venueId,
  currency,
  depositType,
  depositValue,
  serviceOrder,
  staffMembers,
  availableVenues = [],
  onCatalogUpdated,
}) => {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Category Form
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');

  // Service Modal State
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [srvName, setSrvName] = useState('');
  const [srvCategoryId, setSrvCategoryId] = useState('');
  const [srvDesc, setSrvDesc] = useState('');
  const [srvDuration, setSrvDuration] = useState(60);
  const [srvBufferBefore, setSrvBufferBefore] = useState(5);
  const [srvBufferAfter, setSrvBufferAfter] = useState(10);
  const [srvPrice, setSrvPrice] = useState(120);
  const [srvDepositOverride, setSrvDepositOverride] = useState<string>('');
  const [srvImageUrl, setSrvImageUrl] = useState('');
  const [srvImageBase64, setSrvImageBase64] = useState<string | null>(null);
  const [srvRequiresIntake, setSrvRequiresIntake] = useState(false);
  const [srvIntakePrompt, setSrvIntakePrompt] = useState('');
  const [srvRequiresArt, setSrvRequiresArt] = useState(false);
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Atomic Cross-Venue Service Transfer Modal State
  const destinationVenues = availableVenues.filter((v) => v.id !== venueId);
  const [transferService, setTransferService] = useState<ServiceItem | null>(null);
  const [transferTargetVenueId, setTransferTargetVenueId] = useState('');
  const [transferMode, setTransferMode] = useState<'MOVE' | 'COPY'>('MOVE');
  const [transferArchiveIfBooked, setTransferArchiveIfBooked] = useState(true);
  const [transferCreateCategory, setTransferCreateCategory] = useState(true);
  const [transferAssignTargetStaff, setTransferAssignTargetStaff] = useState(true);
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  const openTransferModal = (srv: ServiceItem) => {
    setTransferService(srv);
    setTransferTargetVenueId(destinationVenues[0]?.id || '');
    setTransferMode('COPY');
    setTransferArchiveIfBooked(true);
    setTransferCreateCategory(true);
    setTransferAssignTargetStaff(true);
    setTransferError(null);
  };

  const handleTransferService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferService || !transferTargetVenueId) return;
    setTransferring(true);
    setTransferError(null);
    setError(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        strategy: 'MOVED' | 'CLONED_AND_ARCHIVED' | 'COPIED';
        targetVenueName: string;
      }>(`/venues/${venueId}/services/${transferService.id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({
          targetVenueId: transferTargetVenueId,
          mode: transferMode,
          archiveSourceIfBooked: transferArchiveIfBooked,
          createCategoryIfMissing: transferCreateCategory,
          assignAllTargetStaff: transferAssignTargetStaff,
        }),
      });
      const msg =
        res.strategy === 'MOVED'
          ? `Atomically moved "${transferService.name}" to ${res.targetVenueName}.`
          : res.strategy === 'CLONED_AND_ARCHIVED'
            ? `Safe Move complete: cloned "${transferService.name}" to ${res.targetVenueName} and archived source to protect booking history.`
            : `Copied "${transferService.name}" to ${res.targetVenueName} (isolated copy).`;
      setFeedback(msg);
      setTransferService(null);
      await loadCatalog();
      onCatalogUpdated();
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : 'Service transfer failed.');
    } finally {
      setTransferring(false);
    }
  };

  const loadCatalog = async () => {
    setLoading(true);
    try {
      const [catRes, srvRes] = await Promise.all([
        apiFetch<{ categories: CategoryItem[] }>(`/venues/${venueId}/categories`),
        apiFetch<{ services: ServiceItem[] }>(`/venues/${venueId}/services`),
      ]);
      setCategories(catRes.categories);
      setServices(applyVenueServiceOrder(srvRes.services, serviceOrder));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load service catalog');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalog();
  }, [venueId]);

  const openCreateModal = () => {
    setEditingService(null);
    setSrvName('');
    setSrvCategoryId(categories[0]?.id || '');
    setSrvDesc('');
    setSrvDuration(60);
    setSrvBufferBefore(5);
    setSrvBufferAfter(10);
    setSrvPrice(120);
    setSrvDepositOverride('');
    setSrvImageUrl('');
    setSrvImageBase64(null);
    setSrvRequiresIntake(false);
    setSrvIntakePrompt('');
    setSrvRequiresArt(false);
    setSelectedStaffIds(staffMembers.map((s) => s.id));
    setShowServiceModal(true);
  };

  const openEditModal = (srv: ServiceItem) => {
    setEditingService(srv);
    setSrvName(srv.name);
    setSrvCategoryId(srv.categoryId || '');
    setSrvDesc(srv.description || '');
    setSrvDuration(srv.durationMin);
    setSrvBufferBefore(srv.bufferBeforeMin);
    setSrvBufferAfter(srv.bufferAfterMin);
    setSrvPrice(srv.price);
    setSrvDepositOverride(srv.depositOverride ? String(srv.depositOverride) : '');
    setSrvImageUrl(srv.imageUrl || '');
    setSrvImageBase64(null);
    setSrvRequiresIntake(srv.requiresIntake);
    setSrvIntakePrompt(srv.intakePrompt || '');
    setSrvRequiresArt(srv.requiresArtUpload);
    setSelectedStaffIds(srv.staffAssignments?.map((a) => a.staff.id) || []);
    setShowServiceModal(true);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await apiFetch(`/venues/${venueId}/categories`, {
        method: 'POST',
        body: JSON.stringify({
          name: newCategoryName,
          description: newCategoryDesc,
          sortOrder: categories.length + 1,
        }),
      });
      setNewCategoryName('');
      setNewCategoryDesc('');
      setFeedback('Service category added.');
      await loadCatalog();
      onCatalogUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category');
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        categoryId: srvCategoryId || null,
        name: srvName,
        description: srvDesc,
        durationMin: Number(srvDuration),
        bufferBeforeMin: Number(srvBufferBefore),
        bufferAfterMin: Number(srvBufferAfter),
        price: Number(srvPrice),
        depositOverride: srvDepositOverride ? Number(srvDepositOverride) : null,
        imageUrl: srvImageUrl || null,
        imageBase64: srvImageBase64,
        requiresIntake: srvRequiresIntake,
        intakePrompt: srvIntakePrompt || null,
        requiresArtUpload: srvRequiresArt,
        staffIds: selectedStaffIds,
      };

      if (editingService) {
        await apiFetch(`/venues/${venueId}/services/${editingService.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setFeedback(`Updated service "${srvName}"`);
      } else {
        await apiFetch(`/venues/${venueId}/services`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFeedback(`Created service "${srvName}"`);
      }

      setShowServiceModal(false);
      await loadCatalog();
      onCatalogUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save service');
    } finally {
      setSaving(false);
    }
  };

  const reorderServicesByIndex = async (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= services.length ||
      toIdx >= services.length
    ) {
      return;
    }
    const next = [...services];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setServices(next);
    setSavingOrder(true);
    try {
      await apiFetch(`/venues/${venueId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          themeConfig: { serviceOrder: next.map((s) => s.id) },
        }),
      });
      setFeedback('Storefront service order saved.');
      onCatalogUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save service order');
    } finally {
      setSavingOrder(false);
    }
  };

  const handleDeleteService = async (serviceId: string, name: string) => {
    try {
      await apiFetch(`/venues/${venueId}/services/${serviceId}`, {
        method: 'DELETE',
      });
      setFeedback(`Removed service "${name}".`);
      await loadCatalog();
      onCatalogUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete service');
    }
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSrvImageBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const previewBreakdown = calculateServiceDeposit(
    Number(srvPrice || 0),
    { depositType, depositValue },
    srvDepositOverride ? Number(srvDepositOverride) : null
  );

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {feedback}
          </span>
          <button onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {/* Categories Bar */}
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Tag className="w-4 h-4 text-brand-400" />
            Service Categories ({categories.length})
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <span
              key={cat.id}
              className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 font-medium"
            >
              {cat.name}
            </span>
          ))}
        </div>

        <form onSubmit={handleCreateCategory} className="flex flex-wrap gap-2 pt-2">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="New Category Name (e.g., Bridal Styling)"
            className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white flex-1 min-w-[200px]"
          />
          <input
            type="text"
            value={newCategoryDesc}
            onChange={(e) => setNewCategoryDesc(e.target.value)}
            placeholder="Optional description"
            className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white flex-1 min-w-[200px]"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-brand-300 text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Category
          </button>
        </form>
      </div>

      {/* Services List */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">
              Service Catalog & Granular Deposit Rules ({services.length})
            </h3>
            <p className="text-xs text-slate-400">
              Drag rows (or use ↑↓ arrows) to rearrange storefront display order. {savingOrder ? 'Saving order...' : ''}
            </p>
          </div>
          <button
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Service
          </button>
        </div>

        {loading ? (
          <div className="text-xs text-slate-400 py-4">Loading services...</div>
        ) : (
          <div className="space-y-3">
            {services.map((srv, idx) => {
              const bd =
                srv.depositBreakdown ||
                calculateServiceDeposit(
                  srv.price,
                  { depositType, depositValue },
                  srv.depositOverride
                );
              const isDragged = draggedId === srv.id;
              const isDragOver = dragOverId === srv.id && draggedId !== srv.id;
              return (
                <div
                  key={srv.id}
                  draggable={services.length > 1}
                  onDragStart={(e) => {
                    setDraggedId(srv.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', srv.id);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverId !== srv.id) setDragOverId(srv.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverId === srv.id) setDragOverId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const srcId = draggedId || e.dataTransfer.getData('text/plain');
                    setDraggedId(null);
                    setDragOverId(null);
                    if (!srcId || srcId === srv.id) return;
                    const fromIdx = services.findIndex((s) => s.id === srcId);
                    const toIdx = services.findIndex((s) => s.id === srv.id);
                    void reorderServicesByIndex(fromIdx, toIdx);
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  className={`p-4 rounded-xl bg-slate-950 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition ${
                    services.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''
                  } ${
                    isDragged
                      ? 'opacity-40 border-slate-700'
                      : isDragOver
                        ? 'border-brand-500 border-t-2 bg-brand-600/5'
                        : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex items-center gap-1 pt-1 shrink-0">
                      <GripVertical className="w-4 h-4 text-slate-500 hover:v-accent-text" />
                      <span className="text-[10px] font-mono font-bold text-slate-500 w-5">
                        #{idx + 1}
                      </span>
                      {services.length > 1 && (
                        <div className="flex flex-col">
                          <button
                            type="button"
                            disabled={idx === 0 || savingOrder}
                            onClick={() => void reorderServicesByIndex(idx, idx - 1)}
                            className="p-0.5 text-slate-500 hover:text-white disabled:opacity-25"
                            title="Move up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === services.length - 1 || savingOrder}
                            onClick={() => void reorderServicesByIndex(idx, idx + 1)}
                            className="p-0.5 text-slate-500 hover:text-white disabled:opacity-25"
                            title="Move down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                    {srv.imageUrl && (
                      <img
                        src={srv.imageUrl}
                        alt={srv.name}
                        className="w-14 h-14 rounded-lg object-cover border border-slate-800 shrink-0"
                      />
                    )}
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-white">{srv.name}</span>
                        {srv.category && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 v-accent-text">
                            {srv.category.name}
                          </span>
                        )}
                        {srv.requiresIntake && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
                            Intake Form
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                        {srv.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400 mt-2">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 v-accent-text" />
                          {srv.durationMin}m (Pre: {srv.bufferBeforeMin}m / Post:{' '}
                          {srv.bufferAfterMin}m)
                        </span>
                        <span className="text-emerald-400 font-semibold">
                          Deposit: {formatVenueCurrency(bd.depositAmount, currency)} • Balance Due:{' '}
                          {formatVenueCurrency(bd.balanceDueOnArrival, currency)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    <div className="text-right mr-2">
                      <div className="text-sm font-bold text-white font-mono">
                        {formatVenueCurrency(srv.price, currency)}
                      </div>
                      <div className="text-[10px] text-slate-500">Full Price</div>
                    </div>
                    {destinationVenues.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openTransferModal(srv)}
                        className="p-2 rounded-lg bg-slate-900 hover:bg-cyan-950/60 text-cyan-400 border border-slate-800"
                        title="Move or Copy Service to Another Venue"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => openEditModal(srv)}
                      className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800"
                      title="Edit Service"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteService(srv.id, srv.name)}
                      className="p-2 rounded-lg bg-slate-900 hover:bg-rose-950/60 text-rose-400 border border-slate-800"
                      title="Delete Service"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Atomic Cross-Venue Service Transfer Modal */}
      {transferService && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 my-8 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-cyan-400 font-bold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Atomic Cross-Venue Transfer
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">
                  Move or Reuse: {transferService.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTransferService(null)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            {transferError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                {transferError}
              </div>
            )}

            <form onSubmit={handleTransferService} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1.5">
                  Destination Venue
                </label>
                <select
                  required
                  value={transferTargetVenueId}
                  onChange={(e) => setTransferTargetVenueId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                >
                  {destinationVenues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} (/v/{v.slug})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTransferMode('COPY')}
                  className={`p-3 rounded-xl border text-left transition ${
                    transferMode === 'COPY'
                      ? 'bg-emerald-500/15 border-emerald-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <span className="font-bold block">Copy / Reuse</span>
                  <span className="text-[10px] opacity-80 block mt-0.5">
                    Creates an isolated copy in target venue. Keeps this service active here.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTransferMode('MOVE')}
                  className={`p-3 rounded-xl border text-left transition ${
                    transferMode === 'MOVE'
                      ? 'bg-cyan-500/15 border-cyan-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <span className="font-bold block">Move Service</span>
                  <span className="text-[10px] opacity-80 block mt-0.5">
                    Transfers service &amp; removes it from this venue atomically.
                  </span>
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                {transferMode === 'MOVE' && (
                  <label className="flex items-start gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={transferArchiveIfBooked}
                      onChange={(e) => setTransferArchiveIfBooked(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      <strong className="text-white">Safe Move if booked:</strong> If existing bookings reference this service, atomically clone it to the destination and soft-archive it here so historical bookings stay isolated and intact.
                    </span>
                  </label>
                )}
                <label className="flex items-start gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transferCreateCategory}
                    onChange={(e) => setTransferCreateCategory(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Match or create the same category in the destination venue.</span>
                </label>
                <label className="flex items-start gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transferAssignTargetStaff}
                    onChange={(e) => setTransferAssignTargetStaff(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Assign the destination venue&apos;s active specialists (never shares source staff).</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferService(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={transferring || !transferTargetVenueId}
                  className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  {transferring
                    ? 'Transferring...'
                    : transferMode === 'MOVE'
                      ? 'Confirm Atomic Move'
                      : 'Copy to Venue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Service Modal */}
      {showServiceModal && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 my-8">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">
                {editingService ? `Edit Service: ${editingService.name}` : 'Create New Service'}
              </h3>
              <button
                onClick={() => setShowServiceModal(false)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Service Name</label>
                  <input
                    type="text"
                    required
                    value={srvName}
                    onChange={(e) => setSrvName(e.target.value)}
                    placeholder="Full Sleeve Custom Consultation & Session"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Category</label>
                  <select
                    value={srvCategoryId}
                    onChange={(e) => setSrvCategoryId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Service Description</label>
                <textarea
                  rows={2}
                  value={srvDesc}
                  onChange={(e) => setSrvDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Duration (mins)</label>
                  <input
                    type="number"
                    min={5}
                    required
                    value={srvDuration}
                    onChange={(e) => setSrvDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Buffer Before (mins)</label>
                  <input
                    type="number"
                    min={0}
                    value={srvBufferBefore}
                    onChange={(e) => setSrvBufferBefore(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Buffer After (mins)</label>
                  <input
                    type="number"
                    min={0}
                    value={srvBufferAfter}
                    onChange={(e) => setSrvBufferAfter(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Full Service Price ({currency})
                  </label>
                  <div className="relative">
                    <DollarSign className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="number"
                      min={1}
                      step="0.01"
                      required
                      value={srvPrice}
                      onChange={(e) => setSrvPrice(Number(e.target.value))}
                      className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Custom Deposit Override ({currency}, optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={srvDepositOverride}
                    onChange={(e) => setSrvDepositOverride(e.target.value)}
                    placeholder={`Leave blank for venue default (${
                      depositType === 'PERCENTAGE' ? `${depositValue}%` : `${currency} ${depositValue}`
                    })`}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-2 text-xs text-emerald-400 flex items-center justify-between pt-1 border-t border-slate-800/80">
                  <span>
                    Live Calculation ({previewBreakdown.effectiveRule.replace(/_/g, ' ')}):
                  </span>
                  <span className="font-bold">
                    Deposit Due at Booking: {currency} {previewBreakdown.depositAmount.toFixed(2)} •
                    Balance on Arrival: {currency} {previewBreakdown.balanceDueOnArrival.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Cloudinary Service Image Upload + Stock Photo Quick-Pick */}
              <div className="space-y-2.5">
                <ImageUploadWidget
                  label="Service Photograph (Cloudinary CDN)"
                  folder="services"
                  currentImageUrl={srvImageUrl}
                  onUploadSuccess={(url) => {
                    setSrvImageUrl(url);
                    setSrvImageBase64(null);
                  }}
                  aspectClass="aspect-video max-h-40"
                />
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <span className="text-[10px] text-slate-400 shrink-0 mr-1">Quick Stock:</span>
                  {Object.values(STOCK_BOOKING_MEDIA)
                    .flatMap((g) => g.services)
                    .slice(0, 10)
                    .map((st, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSrvImageUrl(st.imageUrl);
                          setSrvImageBase64(null);
                        }}
                        title={st.title}
                        className={`w-10 h-10 rounded-lg overflow-hidden border shrink-0 ${
                          srvImageUrl === st.imageUrl ? 'border-emerald-500 ring-2 ring-emerald-500/40' : 'border-slate-800'
                        }`}
                      >
                        <img src={st.imageUrl} alt={st.title} className="w-full h-full object-cover" />
                      </button>
                    ))}
                </div>
              </div>

              {/* Intake & Artwork Options */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center gap-6">
                  <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={srvRequiresIntake}
                      onChange={(e) => setSrvRequiresIntake(e.target.checked)}
                    />
                    <FileText className="w-3.5 h-3.5 text-amber-400" />
                    Require Client Intake / Health Questionnaire
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={srvRequiresArt}
                      onChange={(e) => setSrvRequiresArt(e.target.checked)}
                    />
                    Require Reference Artwork / Photo Upload
                  </label>
                </div>

                {srvRequiresIntake && (
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Intake Questionnaire Prompt Shown to Customer
                    </label>
                    <input
                      type="text"
                      value={srvIntakePrompt}
                      onChange={(e) => setSrvIntakePrompt(e.target.value)}
                      placeholder="Describe placement, size in cm, skin allergies, or prior treatments..."
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                    />
                  </div>
                )}
              </div>

              {/* Assign Specialists */}
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  Assigned Specialists ({selectedStaffIds.length} selected)
                </label>
                <div className="flex flex-wrap gap-2">
                  {staffMembers.map((st) => {
                    const checked = selectedStaffIds.includes(st.id);
                    return (
                      <button
                        type="button"
                        key={st.id}
                        onClick={() =>
                          setSelectedStaffIds((prev) =>
                            checked ? prev.filter((id) => id !== st.id) : [...prev, st.id]
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs border transition ${
                          checked
                            ? 'bg-brand-600/20 border-brand-500 text-brand-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        {st.name} ({st.roleTitle})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowServiceModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold"
                >
                  {saving ? 'Saving...' : editingService ? 'Save Service Changes' : 'Create Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
