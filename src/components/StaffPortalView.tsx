import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ADMIN_EMAIL,
  addStaffMember,
  checkStaffAuthorization,
  deleteVisitorRecord,
  fetchStaffList,
  fetchTotalPageVisitsCount,
  removeStaffMember,
  saveStandConfig,
  updateVisitorDetails,
  updateVisitorFollowUp,
} from '../lib/boothService';
import {
  VALIDATION_LIMITS,
  formatWhatsAppUrl,
  validateStandConfigInput,
  validateVisitorInput,
} from '../lib/validation';
import type { FollowUpStatus, StaffMember, StaffTab, StandConfig, Visitor } from '../types';

interface StaffPortalViewProps {
  user: User | null;
  authReady: boolean;
  staffAuthenticated: boolean;
  standConfig: StandConfig;
  isSigningIn: boolean;
  authError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBackToPublic: () => void;
  onStandConfigSaved: (updated: StandConfig) => void;
}

export function StaffPortalView({
  user,
  authReady,
  staffAuthenticated,
  standConfig,
  isSigningIn,
  authError,
  onSignIn,
  onSignOut,
  onBackToPublic,
  onStandConfigSaved,
}: StaffPortalViewProps) {
  const [activeTab, setActiveTab] = useState<StaffTab>('recap');
  const [isCheckingAuthz, setIsCheckingAuthz] = useState(false);
  const [isAuthorizedStaff, setIsAuthorizedStaff] = useState(false);

  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [visitorsLoading, setVisitorsLoading] = useState(false);
  const [totalPageVisits, setTotalPageVisits] = useState<number | null>(null);
  const [visitsLoading, setVisitsLoading] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today'>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Row actions
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Edit Visitor modal
  const [editingVisitor, setEditingVisitor] = useState<Visitor | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editClass, setEditClass] = useState('');
  const [editPurpose, setEditPurpose] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  // Stand settings form state
  const [boothName, setBoothName] = useState(standConfig.boothName);
  const [eventName, setEventName] = useState(standConfig.eventName);
  const [boothCode, setBoothCode] = useState(standConfig.boothCode);
  const [location, setLocation] = useState(standConfig.location ?? '');
  const [purposeOptions, setPurposeOptions] = useState<string[]>(standConfig.purposeOptions);
  const [newPurpose, setNewPurpose] = useState('');
  const [settingsErrors, setSettingsErrors] = useState<Record<string, string>>({});
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);

  // Admin staff allowlist state
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [staffMsg, setStaffMsg] = useState<string | null>(null);
  const [staffErr, setStaffErr] = useState<string | null>(null);

  const isAdmin = Boolean(
    user?.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL
  );

  useEffect(() => {
    setBoothName(standConfig.boothName);
    setEventName(standConfig.eventName);
    setBoothCode(standConfig.boothCode);
    setLocation(standConfig.location ?? '');
    setPurposeOptions(standConfig.purposeOptions);
  }, [standConfig]);

  // Verify staff authorization when user explicitly logs in on the staff login screen
  useEffect(() => {
    if (!authReady || !staffAuthenticated || !user || !user.emailVerified) {
      setIsAuthorizedStaff(false);
      setIsCheckingAuthz(false);
      return;
    }

    let cancelled = false;
    setIsCheckingAuthz(true);

    checkStaffAuthorization(user.email)
      .then((allowed) => {
        if (!cancelled) {
          setIsAuthorizedStaff(allowed);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsCheckingAuthz(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, staffAuthenticated, user]);

  // Live visitor listener & page visits count for authorized staff
  useEffect(() => {
    if (!authReady || !staffAuthenticated || !user?.uid || !user.emailVerified || !isAuthorizedStaff) {
      setVisitors([]);
      setVisitorsLoading(false);
      return;
    }

    setVisitorsLoading(true);
    const visitorsQuery = query(collection(db, 'visitors'), limit(1000));
    const unsubscribe = onSnapshot(
      visitorsQuery,
      (snap) => {
        const list: Visitor[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            name: d.name,
            phone: d.phone,
            studentClass: d.studentClass ?? '',
            purpose: d.purpose ?? '',
            notes: d.notes ?? '',
            followUpStatus: d.followUpStatus,
            createdAt: d.createdAt ?? null,
            updatedAt: d.updatedAt ?? null,
          };
        });
        setVisitors(list);
        setVisitorsLoading(false);
      },
      (error) => {
        setVisitorsLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'visitors');
      }
    );

    return unsubscribe;
  }, [authReady, staffAuthenticated, user?.uid, user?.emailVerified, isAuthorizedStaff]);

  const refreshPageVisits = async () => {
    if (!isAuthorizedStaff) return;
    setVisitsLoading(true);
    try {
      const count = await fetchTotalPageVisitsCount();
      setTotalPageVisits(count);
    } catch {
      // handled in service
    } finally {
      setVisitsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorizedStaff) {
      void refreshPageVisits();
    }
  }, [isAuthorizedStaff]);

  useEffect(() => {
    if (isAdmin && activeTab === 'settings') {
      fetchStaffList()
        .then(setStaffList)
        .catch(() => setStaffErr('Gagal memuat daftar petugas.'));
    }
  }, [isAdmin, activeTab]);

  const sortedVisitors = useMemo(() => {
    return [...visitors].sort((a, b) => {
      const tA = a.createdAt ? a.createdAt.toMillis() : Date.now();
      const tB = b.createdAt ? b.createdAt.toMillis() : Date.now();
      return tB - tA;
    });
  }, [visitors]);

  const isSameLocalDay = (date: Date, ref: Date) =>
    date.getFullYear() === ref.getFullYear() &&
    date.getMonth() === ref.getMonth() &&
    date.getDate() === ref.getDate();

  const stats = useMemo(() => {
    const now = new Date();
    let today = 0;
    let pending = 0;
    const classCounts = new Map<string, number>();

    for (const v of sortedVisitors) {
      if (v.createdAt && isSameLocalDay(v.createdAt.toDate(), now)) {
        today += 1;
      }
      if (v.followUpStatus !== 'Sudah Dihubungi') {
        pending += 1;
      }
      const clsLabel = v.studentClass.trim() || 'Tidak Diisi';
      classCounts.set(clsLabel, (classCounts.get(clsLabel) ?? 0) + 1);
    }

    const classBreakdown = Array.from(classCounts.entries())
      .map(([studentClass, count]) => ({
        studentClass,
        count,
        pct:
          sortedVisitors.length > 0
            ? Math.round((count / sortedVisitors.length) * 100)
            : 0,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      totalRegistered: sortedVisitors.length,
      today,
      pending,
      classBreakdown,
    };
  }, [sortedVisitors]);

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    sortedVisitors.forEach((v) => {
      if (v.studentClass.trim()) set.add(v.studentClass.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [sortedVisitors]);

  const filteredVisitors = useMemo(() => {
    const now = new Date();
    const q = searchQuery.trim().toLowerCase();
    return sortedVisitors.filter((v) => {
      if (dateFilter === 'today') {
        if (!v.createdAt || !isSameLocalDay(v.createdAt.toDate(), now)) return false;
      }
      if (classFilter !== 'all' && v.studentClass.trim() !== classFilter) return false;
      if (statusFilter !== 'all' && v.followUpStatus !== statusFilter) return false;
      if (q) {
        const hay = `${v.name} ${v.phone} ${v.studentClass} ${v.purpose ?? ''} ${v.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedVisitors, searchQuery, dateFilter, classFilter, statusFilter]);

  const handleCopyPhone = async (visitor: Visitor) => {
    try {
      await navigator.clipboard.writeText(visitor.phone);
      setCopiedId(visitor.id);
      setTimeout(() => setCopiedId((prev) => (prev === visitor.id ? null : prev)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleStatusChange = async (visitor: Visitor, nextStatus: FollowUpStatus) => {
    if (nextStatus === visitor.followUpStatus) return;
    setActionError(null);
    setBusyId(visitor.id);
    try {
      await updateVisitorFollowUp(visitor.id, nextStatus);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memperbarui status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (visitorId: string) => {
    setActionError(null);
    setBusyId(visitorId);
    try {
      await deleteVisitorRecord(visitorId);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menghapus data pengunjung.');
    } finally {
      setBusyId(null);
    }
  };

  const openEditModal = (visitor: Visitor) => {
    setEditingVisitor(visitor);
    setEditName(visitor.name);
    setEditPhone(visitor.phone);
    setEditClass(visitor.studentClass);
    setEditPurpose(visitor.purpose ?? '');
    setEditNotes(visitor.notes ?? '');
    setEditErrors({});
    setActionError(null);
  };

  const handleSaveEdit = async () => {
    if (!editingVisitor) return;
    const input = {
      name: editName,
      phone: editPhone,
      studentClass: editClass,
      purpose: editPurpose,
      notes: editNotes,
    };
    const errors = validateVisitorInput(input);
    if (Object.keys(errors).length > 0) {
      setEditErrors(errors);
      return;
    }

    setBusyId(editingVisitor.id);
    try {
      await updateVisitorDetails(editingVisitor.id, input);
      setEditingVisitor(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const headers = [
      'No',
      'Waktu Hadir',
      'Nama Pengunjung',
      'Nomor HP',
      'Kelas',
      'Tujuan Kunjungan',
      'Catatan',
      'Status Tindak Lanjut',
    ];
    const rows = filteredVisitors.map((v, idx) => {
      const timeStr = v.createdAt
        ? v.createdAt.toDate().toLocaleString('id-ID', {
            dateStyle: 'short',
            timeStyle: 'short',
          })
        : '-';
      return [
        String(idx + 1),
        escapeCsv(timeStr),
        escapeCsv(v.name),
        escapeCsv(v.phone),
        escapeCsv(v.studentClass),
        escapeCsv(v.purpose ?? ''),
        escapeCsv(v.notes ?? ''),
        escapeCsv(v.followUpStatus),
      ].join(',');
    });

    const csvContent = `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.download = `rekap-pengunjung-stand-${dateStamp}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSaveStandSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSettingsSavedMsg(null);
    const input = {
      boothName,
      eventName,
      boothCode,
      location,
      purposeOptions,
    };
    const errs = validateStandConfigInput(input);
    if (Object.keys(errs).length > 0) {
      setSettingsErrors(errs);
      return;
    }

    setSettingsErrors({});
    setSettingsSaving(true);
    try {
      await saveStandConfig(user.uid, input);
      onStandConfigSaved({
        boothName: boothName.trim(),
        eventName: eventName.trim(),
        boothCode: boothCode.trim(),
        location: location.trim(),
        purposeOptions,
      });
      setSettingsSavedMsg('Pengaturan stand berhasil disimpan dan tampil di halaman pengunjung.');
    } catch (err) {
      setSettingsErrors({
        general: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.',
      });
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setStaffErr(null);
    setStaffMsg(null);
    try {
      await addStaffMember(user.uid, newStaffEmail);
      const updated = await fetchStaffList();
      setStaffList(updated);
      setNewStaffEmail('');
      setStaffMsg('Akses petugas berhasil ditambahkan.');
    } catch (err) {
      setStaffErr(err instanceof Error ? err.message : 'Gagal menambahkan petugas.');
    }
  };

  const handleRemoveStaff = async (email: string) => {
    setStaffErr(null);
    setStaffMsg(null);
    try {
      await removeStaffMember(email);
      setStaffList((prev) => prev.filter((item) => item.email !== email));
    } catch (err) {
      setStaffErr(err instanceof Error ? err.message : 'Gagal menghapus akses petugas.');
    }
  };

  const formatDateTime = (visitor: Visitor) => {
    if (!visitor.createdAt) return 'Baru saja';
    return visitor.createdAt.toDate().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const statusTextColor = (status: FollowUpStatus) => {
    if (status === 'Sudah Dihubungi') return 'text-emerald-700';
    if (status === 'Prioritas') return 'text-amber-700';
    return 'text-slate-700';
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: strictly 3 zones */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6 lg:gap-8">
          <button
            type="button"
            onClick={onBackToPublic}
            className="inline-flex items-center gap-2.5 sm:gap-3 font-display text-sm sm:text-base lg:text-lg font-bold tracking-tight text-slate-900 min-w-0 shrink cursor-pointer text-left"
          >
            <img
              src="/assets/aistudio/IMG-20261213-WA0025_b7de05ae.jpg"
              alt="Logo SMKS Nusantara 1 Ciputat"
              className="h-8 sm:h-9 w-auto object-contain shrink-0"
            />
            <span className="truncate">
              Absensi Pengunjung stand PPLG
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium shrink-0">
            {staffAuthenticated && isAuthorizedStaff && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('recap')}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    activeTab === 'recap'
                      ? 'border-[#0F2A56] text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Rekap Pengunjung
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    activeTab === 'settings'
                      ? 'border-[#0F2A56] text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pengaturan Stand
                </button>
              </>
            )}
            {staffAuthenticated && user && (
              <button
                type="button"
                onClick={onSignOut}
                className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
              >
                Keluar
              </button>
            )}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onBackToPublic}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-[#0F2A56] rounded-lg hover:bg-[#0A1D3D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Form Pengunjung</span>
            </button>
          </div>
        </div>

        {staffAuthenticated && isAuthorizedStaff && (
          <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-2 overflow-x-auto bg-white">
            <button
              type="button"
              onClick={() => setActiveTab('recap')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                activeTab === 'recap' ? 'bg-[#EBF1F8] text-[#0F2A56]' : 'text-slate-600'
              }`}
            >
              Rekap Pengunjung
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                activeTab === 'settings' ? 'bg-[#EBF1F8] text-[#0F2A56]' : 'text-slate-600'
              }`}
            >
              Pengaturan Stand
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-3 py-1.5 text-xs font-medium rounded-md text-slate-500 whitespace-nowrap shrink-0"
            >
              Keluar
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
        {!staffAuthenticated || !user ? (
          <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-xl p-5 sm:p-8 mt-4 sm:mt-6">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mb-2">
              Login Petugas Stand
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              Khusus petugas atau panitia stand pameran. Silakan login menggunakan akun Google petugas yang terdaftar untuk melihat rekap data pengunjung dan total akses web.
            </p>

            {authError && (
              <div role="alert" className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
                {authError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="px-5 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-[#0F2A56] rounded-lg hover:bg-[#0A1D3D] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isSigningIn ? 'Menghubungkan...' : 'Masuk dengan Google (Petugas)'}
              </button>
              <button
                type="button"
                onClick={onBackToPublic}
                className="px-4 py-2.5 min-h-[42px] text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Kembali ke Form Pengunjung
              </button>
            </div>
          </div>
        ) : isCheckingAuthz ? (
          <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center">
            <p className="text-sm text-slate-600">Memeriksa izin akses petugas stand...</p>
          </div>
        ) : !isAuthorizedStaff ? (
          <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-xl p-8 mt-6">
            <div className="flex items-center gap-2.5 text-amber-700 mb-3">
              <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold text-slate-900">
                Akses Petugas Belum Terdaftar
              </h1>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed mb-4">
              Akun <span className="font-mono text-slate-900">{user.email}</span> tidak memiliki izin untuk melihat data pengunjung (nama dan nomor HP dilindungi privasi). Silakan masuk menggunakan akun admin atau minta admin menambahkan email Anda di Pengaturan Stand.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Ganti Akun Google</span>
              </button>
              <button
                type="button"
                onClick={onBackToPublic}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Kembali ke Form Pengunjung
              </button>
            </div>
          </div>
        ) : activeTab === 'recap' ? (
          <div className="space-y-6">
            {/* Header Info */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">
                  {standConfig.eventName} · {standConfig.boothCode}
                </p>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Rekap Pengunjung &amp; Statistik Akses
                </h1>
              </div>

              <button
                type="button"
                onClick={refreshPageVisits}
                disabled={visitsLoading}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer self-start sm:self-auto"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${visitsLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Segarkan Total Akses</span>
              </button>
            </div>

            {/* 4-Column KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-4">
                <p className="text-xs text-slate-500">Total Mengisi Absensi</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {stats.totalRegistered}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-4">
                <p className="text-xs text-slate-500">Total Pengunjung Akses Web</p>
                <p className="font-mono text-2xl font-semibold text-[#0F2A56] tabular-nums mt-1">
                  {totalPageVisits === null ? '...' : totalPageVisits}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-4">
                <p className="text-xs text-slate-500">Hadir Hari Ini</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                  {stats.today}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-4">
                <p className="text-xs text-slate-500">Perlu Tindak Lanjut</p>
                <p className="font-mono text-2xl font-semibold text-amber-700 tabular-nums mt-1">
                  {stats.pending}
                </p>
              </div>
            </div>

            {/* Class Distribution */}
            {stats.classBreakdown.length > 0 && (
              <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Rekap Kehadiran Berdasarkan Kelas
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Sebaran pengunjung berdasarkan kelas yang diinputkan
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                    {stats.classBreakdown.length} kelas
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5">
                  {stats.classBreakdown.slice(0, 8).map((item) => (
                    <div key={item.studentClass}>
                      <div className="flex items-center justify-between text-xs mb-1.5 gap-3">
                        <span className="font-medium text-slate-800 truncate">
                          {item.studentClass}
                        </span>
                        <span className="font-mono text-slate-600 tabular-nums shrink-0">
                          {item.count} ({item.pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0F2A56] rounded-full"
                          style={{ width: `${Math.max(item.pct, 3)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Filter Toolbar + Table */}
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4">
                <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 flex-1">
                  <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama, nomor HP, atau kelas..."
                      aria-label="Cari pengunjung"
                      className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                    />
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start">
                    <button
                      type="button"
                      onClick={() => setDateFilter('all')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        dateFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => setDateFilter('today')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        dateFilter === 'today'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Hari Ini
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
                    <select
                      value={classFilter}
                      onChange={(e) => setClassFilter(e.target.value)}
                      aria-label="Filter kelas"
                      className="w-full sm:w-auto px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                    >
                      <option value="all">Semua Kelas</option>
                      {uniqueClasses.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>

                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      aria-label="Filter status"
                      className="w-full sm:w-auto px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                    >
                      <option value="all">Semua Status</option>
                      <option value="Baru">Baru</option>
                      <option value="Prioritas">Prioritas</option>
                      <option value="Sudah Dihubungi">Sudah Dihubungi</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredVisitors.length === 0}
                  className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] text-xs font-semibold text-white bg-[#0F2A56] rounded-lg hover:bg-[#0A1D3D] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Unduh CSV ({filteredVisitors.length})</span>
                </button>
              </div>

              {actionError && (
                <div role="alert" className="mx-5 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {actionError}
                </div>
              )}

              {visitorsLoading ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3, 4].map((row) => (
                    <div key={row} className="h-11 bg-slate-100 rounded animate-pulse" />
                  ))}
                </div>
              ) : sortedVisitors.length === 0 ? (
                <div className="py-14 px-6 text-center">
                  <p className="font-display text-base font-semibold text-slate-900">
                    Belum ada pengunjung mengisi absensi
                  </p>
                  <p className="text-sm text-slate-600 mt-1 mb-5 max-w-md mx-auto">
                    Pengunjung yang membuka halaman utama dan mengirim Nama, Nomor HP, dan Kelas akan muncul langsung di sini.
                  </p>
                  <button
                    type="button"
                    onClick={onBackToPublic}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#0F2A56] rounded-lg hover:bg-[#0A1D3D] cursor-pointer"
                  >
                    Lihat Form Pengunjung
                  </button>
                </div>
              ) : filteredVisitors.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <p className="text-sm font-medium text-slate-800">
                    Tidak ada data yang cocok dengan filter pencarian
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setDateFilter('all');
                      setClassFilter('all');
                      setStatusFilter('all');
                    }}
                    className="mt-3 px-4 py-2 text-xs font-medium text-[#0F2A56] border border-[#0F2A56] rounded-lg hover:bg-[#EBF1F8] cursor-pointer"
                  >
                    Reset Filter
                  </button>
                </div>
              ) : (
                <>
                  {/* Mobile Card List View (< md) */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {filteredVisitors.map((visitor) => {
                      const isLockedTerminal =
                        visitor.followUpStatus === 'Sudah Dihubungi' && !isAdmin;
                      const waUrl = formatWhatsAppUrl(visitor.phone);

                      return (
                        <div key={visitor.id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-slate-900 truncate">
                                {visitor.name}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                                <span className="font-medium text-slate-700">{visitor.studentClass}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{formatDateTime(visitor)}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {!isLockedTerminal && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(visitor)}
                                  aria-label={`Edit ${visitor.name}`}
                                  className="p-2 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" aria-hidden="true" />
                                </button>
                              )}
                              {confirmDeleteId === visitor.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busyId === visitor.id}
                                    onClick={() => handleDelete(visitor.id)}
                                    className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(visitor.id)}
                                  aria-label={`Hapus ${visitor.name}`}
                                  className="p-2 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-3 pt-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono text-xs text-slate-800 tabular-nums truncate">
                                {visitor.phone}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyPhone(visitor)}
                                aria-label={`Salin nomor HP ${visitor.name}`}
                                className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                              >
                                {copiedId === visitor.id ? (
                                  <Check className="w-3.5 h-3.5 text-[#0F2A56]" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Hubungi ${visitor.name} via WhatsApp`}
                                  className="p-1.5 text-slate-400 hover:text-[#0F2A56] rounded"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                </a>
                              )}
                            </div>

                            {isLockedTerminal ? (
                              <span className="text-xs font-medium text-emerald-700 shrink-0">
                                Sudah Dihubungi
                              </span>
                            ) : (
                              <select
                                value={visitor.followUpStatus}
                                disabled={busyId === visitor.id}
                                onChange={(e) =>
                                  handleStatusChange(visitor, e.target.value as FollowUpStatus)
                                }
                                aria-label={`Status untuk ${visitor.name}`}
                                className={`text-xs font-medium bg-white border border-slate-200 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56] cursor-pointer shrink-0 ${statusTextColor(
                                  visitor.followUpStatus
                                )}`}
                              >
                                <option value="Baru">Baru</option>
                                <option value="Prioritas">Prioritas</option>
                                <option value="Sudah Dihubungi">Sudah Dihubungi</option>
                              </select>
                            )}
                          </div>

                          {(visitor.purpose || visitor.notes) && (
                            <div className="text-xs text-slate-600 pt-1">
                              {visitor.purpose && <p>{visitor.purpose}</p>}
                              {visitor.notes && <p className="text-slate-500 mt-0.5">{visitor.notes}</p>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop & Tablet Table View (>= md) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                          <th className="py-3 px-5 whitespace-nowrap">Waktu Hadir</th>
                          <th className="py-3 px-4 whitespace-nowrap">Nama</th>
                          <th className="py-3 px-4 whitespace-nowrap">Nomor HP</th>
                          <th className="py-3 px-4 whitespace-nowrap">Kelas</th>
                          <th className="py-3 px-4 whitespace-nowrap">Tujuan / Catatan</th>
                          <th className="py-3 px-4 whitespace-nowrap">Status</th>
                          <th className="py-3 px-5 text-right whitespace-nowrap">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {filteredVisitors.map((visitor) => {
                          const isLockedTerminal =
                            visitor.followUpStatus === 'Sudah Dihubungi' && !isAdmin;
                          const waUrl = formatWhatsAppUrl(visitor.phone);

                          return (
                            <tr key={visitor.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 px-5 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap align-top">
                                {formatDateTime(visitor)}
                              </td>

                              <td className="py-3 px-4 align-top font-semibold text-slate-900">
                                {visitor.name}
                              </td>

                              <td className="py-3 px-4 align-top whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs text-slate-800 tabular-nums">
                                    {visitor.phone}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyPhone(visitor)}
                                    title="Salin nomor HP"
                                    aria-label={`Salin nomor HP ${visitor.name}`}
                                    className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                                  >
                                    {copiedId === visitor.id ? (
                                      <Check className="w-3.5 h-3.5 text-[#0F2A56]" aria-hidden="true" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                  {waUrl && (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="Hubungi via WhatsApp"
                                      aria-label={`Hubungi ${visitor.name} via WhatsApp`}
                                      className="p-1 text-slate-400 hover:text-[#0F2A56] rounded"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                    </a>
                                  )}
                                </div>
                              </td>

                              <td className="py-3 px-4 align-top font-medium text-slate-800 whitespace-nowrap">
                                {visitor.studentClass}
                              </td>

                              <td className="py-3 px-4 align-top">
                                {visitor.purpose ? (
                                  <p className="text-slate-800">{visitor.purpose}</p>
                                ) : (
                                  <p className="text-xs text-slate-400">—</p>
                                )}
                                {visitor.notes && (
                                  <p className="text-xs text-slate-500 mt-0.5 max-w-xs">
                                    {visitor.notes}
                                  </p>
                                )}
                              </td>

                              <td className="py-3 px-4 align-top whitespace-nowrap">
                                {isLockedTerminal ? (
                                  <span className="text-xs font-medium text-emerald-700">
                                    Sudah Dihubungi
                                  </span>
                                ) : (
                                  <select
                                    value={visitor.followUpStatus}
                                    disabled={busyId === visitor.id}
                                    onChange={(e) =>
                                      handleStatusChange(visitor, e.target.value as FollowUpStatus)
                                    }
                                    aria-label={`Status untuk ${visitor.name}`}
                                    className={`text-xs font-medium bg-white border border-slate-200 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56] cursor-pointer ${statusTextColor(
                                      visitor.followUpStatus
                                    )}`}
                                  >
                                    <option value="Baru">Baru</option>
                                    <option value="Prioritas">Prioritas</option>
                                    <option value="Sudah Dihubungi">Sudah Dihubungi</option>
                                  </select>
                                )}
                              </td>

                              <td className="py-3 px-5 align-top text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  {!isLockedTerminal && (
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(visitor)}
                                      title="Edit data pengunjung"
                                      aria-label={`Edit ${visitor.name}`}
                                      className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                  )}

                                  {confirmDeleteId === visitor.id ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={busyId === visitor.id}
                                        onClick={() => handleDelete(visitor.id)}
                                        className="px-2 py-1 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                                      >
                                        Hapus
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                                      >
                                        Batal
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(visitor.id)}
                                      title="Hapus data pengunjung"
                                      aria-label={`Hapus ${visitor.name}`}
                                      className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </div>
        ) : (
          /* Stand Settings & Staff Management Tab */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
              <div className="mb-6">
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Pengaturan Stand Pameran
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Informasi stand di bawah ini ditampilkan langsung di halaman absensi pengunjung.
                </p>
              </div>

              {settingsSavedMsg && (
                <div className="mb-5 p-3.5 rounded-lg bg-[#EBF1F8] border border-[#0F2A56]/25 text-sm text-[#0F2A56]">
                  {settingsSavedMsg}
                </div>
              )}

              {settingsErrors.general && (
                <div role="alert" className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
                  {settingsErrors.general}
                </div>
              )}

              <form onSubmit={handleSaveStandSettings} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">
                      Nama Stand
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.BOOTH_NAME_MAX}
                      value={boothName}
                      onChange={(e) => setBoothName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                    />
                    {settingsErrors.boothName && (
                      <p className="text-xs text-red-600 mt-1">{settingsErrors.boothName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">
                      Kode / Nomor Stand
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.BOOTH_CODE_MAX}
                      value={boothCode}
                      onChange={(e) => setBoothCode(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                    />
                    {settingsErrors.boothCode && (
                      <p className="text-xs text-red-600 mt-1">{settingsErrors.boothCode}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">
                      Nama Acara Pameran
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.EVENT_NAME_MAX}
                      value={eventName}
                      onChange={(e) => setEventName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                    />
                    {settingsErrors.eventName && (
                      <p className="text-xs text-red-600 mt-1">{settingsErrors.eventName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">
                      Lokasi / Hall (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.LOCATION_MAX}
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium text-slate-800">
                      Pilihan Tujuan Kunjungan (Opsional di Form)
                    </label>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {purposeOptions.length}/{VALIDATION_LIMITS.PURPOSE_OPTIONS_MAX_COUNT}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 mb-3">
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.PURPOSE_MAX}
                      value={newPurpose}
                      onChange={(e) => setNewPurpose(e.target.value)}
                      placeholder="Tambah pilihan tujuan..."
                      className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const t = newPurpose.trim();
                        if (!t || purposeOptions.length >= VALIDATION_LIMITS.PURPOSE_OPTIONS_MAX_COUNT) return;
                        setPurposeOptions((prev) => [...prev, t]);
                        setNewPurpose('');
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Tambah</span>
                    </button>
                  </div>

                  {settingsErrors.purposeOptions && (
                    <p className="text-xs text-red-600 mb-2">{settingsErrors.purposeOptions}</p>
                  )}

                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {purposeOptions.map((opt, idx) => (
                      <li key={`${opt}-${idx}`} className="px-3.5 py-2 flex items-center justify-between text-sm">
                        <span>{opt}</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (purposeOptions.length <= 1) return;
                            setPurposeOptions((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={settingsSaving}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2A56] rounded-lg hover:bg-[#0A1D3D] disabled:opacity-60 cursor-pointer"
                  >
                    {settingsSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}
                  </button>
                </div>
              </form>
            </section>

            {/* Right Column: Account & Staff Access List */}
            <aside className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Akun Petugas Aktif
                </h2>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {user.displayName || 'Petugas Stand'}
                  </p>
                  <p className="text-xs font-mono text-slate-500">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Keluar Akun</span>
                </button>
              </div>

              {isAdmin && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Kelola Akses Petugas Lain
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Tambahkan email Google panitia lain agar mereka bisa membuka Rekap Pengunjung.
                    </p>
                  </div>

                  {staffMsg && (
                    <p className="text-xs text-[#0F2A56] bg-[#EBF1F8] border border-[#0F2A56]/25 rounded-lg p-2.5">
                      {staffMsg}
                    </p>
                  )}
                  {staffErr && (
                    <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-2.5">
                      {staffErr}
                    </p>
                  )}

                  <form onSubmit={handleAddStaff} className="flex items-center gap-2">
                    <input
                      type="email"
                      value={newStaffEmail}
                      onChange={(e) => setNewStaffEmail(e.target.value)}
                      placeholder="petugas@gmail.com"
                      className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
                    >
                      Tambah
                    </button>
                  </form>

                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
                    <li className="px-3 py-2.5 flex items-center justify-between text-slate-700">
                      <span className="font-mono">{ADMIN_EMAIL}</span>
                      <span className="text-slate-400">Admin Utama</span>
                    </li>
                    {staffList.map((member) => (
                      <li
                        key={member.email}
                        className="px-3 py-2.5 flex items-center justify-between gap-2 text-slate-700"
                      >
                        <span className="font-mono truncate">{member.email}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveStaff(member.email)}
                          aria-label={`Hapus akses ${member.email}`}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </aside>
          </div>
        )}
      </main>

      {/* Edit Visitor Modal */}
      {editingVisitor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-visitor-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h3 id="edit-visitor-modal-title" className="font-display text-lg font-bold text-slate-900">
                Ubah Data Pengunjung
              </h3>
              <button
                type="button"
                onClick={() => setEditingVisitor(null)}
                aria-label="Tutup modal"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.VISITOR_NAME_MAX}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                />
                {editErrors.name && <p className="text-xs text-red-600 mt-1">{editErrors.name}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nomor HP
                  </label>
                  <input
                    type="tel"
                    maxLength={VALIDATION_LIMITS.PHONE_MAX}
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                  />
                  {editErrors.phone && (
                    <p className="text-xs text-red-600 mt-1">{editErrors.phone}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kelas
                  </label>
                  <input
                    type="text"
                    maxLength={VALIDATION_LIMITS.STUDENT_CLASS_MAX}
                    value={editClass}
                    onChange={(e) => setEditClass(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                  />
                  {editErrors.studentClass && (
                    <p className="text-xs text-red-600 mt-1">{editErrors.studentClass}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tujuan Kunjungan (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.PURPOSE_MAX}
                  value={editPurpose}
                  onChange={(e) => setEditPurpose(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Catatan (Opsional)
                </label>
                <textarea
                  rows={2}
                  maxLength={VALIDATION_LIMITS.NOTES_MAX}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56] resize-none"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingVisitor(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyId === editingVisitor.id}
                onClick={handleSaveEdit}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0F2A56] rounded-lg hover:bg-[#0A1D3D] disabled:opacity-60 cursor-pointer"
              >
                {busyId === editingVisitor.id ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
