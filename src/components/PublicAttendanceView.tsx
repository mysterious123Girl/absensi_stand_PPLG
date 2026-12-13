import { useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, LogIn, PlusCircle, ShieldCheck } from 'lucide-react';
import { submitPublicVisitor } from '../lib/boothService';
import { VALIDATION_LIMITS, validateVisitorInput } from '../lib/validation';
import type { StandConfig } from '../types';

interface PublicAttendanceViewProps {
  standConfig: StandConfig;
  onOpenStaffLogin: () => void;
}

interface SubmittedReceipt {
  name: string;
  phone: string;
  studentClass: string;
  purpose: string;
  timeText: string;
}

export function PublicAttendanceView({
  standConfig,
  onOpenStaffLogin,
}: PublicAttendanceViewProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [purpose, setPurpose] = useState('');
  const [notes, setNotes] = useState('');
  const [showOptional, setShowOptional] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<SubmittedReceipt | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);

  const handleReset = () => {
    setReceipt(null);
    setName('');
    setPhone('');
    setStudentClass('');
    setPurpose('');
    setNotes('');
    setShowOptional(false);
    setFieldErrors({});
    setSubmitError(null);
    setTimeout(() => {
      nameInputRef.current?.focus();
    }, 50);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const payload = {
      name,
      phone,
      studentClass,
      purpose,
      notes,
    };

    const errors = validateVisitorInput(payload);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      await submitPublicVisitor(payload);
      const now = new Date();
      setReceipt({
        name: name.trim(),
        phone: phone.trim(),
        studentClass: studentClass.trim(),
        purpose: purpose.trim(),
        timeText: now.toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim data absensi. Silakan periksa koneksi dan coba lagi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6 lg:gap-8">
          <a
            href="#formulir"
            className="inline-flex items-center gap-2.5 sm:gap-3 font-display text-sm sm:text-base lg:text-lg font-bold tracking-tight text-slate-900 min-w-0 shrink"
          >
            <img
              src="/assets/aistudio/IMG-20261213-WA0025_b7de05ae.jpg"
              alt="Logo SMKS Nusantara 1 Ciputat"
              className="h-8 sm:h-9 w-auto object-contain shrink-0"
            />
            <span className="truncate">
              Absensi Pengunjung stand PPLG
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 shrink-0">
            <a href="#formulir" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Formulir Absensi
            </a>
            <a href="#panduan" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Panduan Pengisian
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenStaffLogin}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-[#0F2A56] rounded-lg hover:bg-[#0A1D3D] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2A56]"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Login Petugas</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-start">
          {/* Left 7 Columns: Clean Direct Attendance Form (No Image) */}
          <section
            id="formulir"
            aria-label="Formulir Absensi Pengunjung"
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 lg:p-8"
          >
            <div className="pb-5 sm:pb-6 mb-5 sm:mb-6 border-b border-slate-200">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mb-1.5">
                <span>{standConfig.eventName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{standConfig.boothCode}</span>
                {standConfig.location && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{standConfig.location}</span>
                  </>
                )}
              </div>
              <h1
                className="font-display text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900"
                style={{ textWrap: 'balance' }}
              >
                Absensi Pengunjung {standConfig.boothName}
              </h1>
              <p className="text-sm text-slate-600 mt-1.5">
                Pengunjung cukup langsung mengisi nama lengkap, nomor HP, dan kelas tanpa perlu login.
              </p>
            </div>

            {receipt ? (
              <div className="py-4">
                <div className="flex items-center gap-3 text-[#0F2A56] mb-4">
                  <CheckCircle2 className="w-8 h-8 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-medium text-[#0F2A56]">Absensi Berhasil Disimpan</p>
                    <h2 className="font-display text-2xl font-bold text-slate-900">
                      Terima kasih, {receipt.name}
                    </h2>
                  </div>
                </div>

                <p className="text-sm text-slate-600 mb-6">
                  Kehadiran Anda di <strong className="font-semibold text-slate-900">{standConfig.boothName}</strong> telah tercatat. Selamat berkunjung dan menikmati rangkaian acara.
                </p>

                <div className="border-t border-b border-slate-200 py-4 mb-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Kelas</p>
                    <p className="text-sm font-semibold text-slate-900">{receipt.studentClass}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Nomor HP</p>
                    <p className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                      {receipt.phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-0.5">Waktu Hadir</p>
                    <p className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                      {receipt.timeText} WIB
                    </p>
                  </div>
                </div>

                {receipt.purpose && (
                  <p className="text-xs text-slate-500 mb-6">
                    Tujuan kunjungan: <span className="font-medium text-slate-800">{receipt.purpose}</span>
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0F2A56] rounded-lg hover:bg-[#0A1D3D] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2A56]"
                >
                  <PlusCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Isi Absensi Pengunjung Lain</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                {submitError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
                  >
                    {submitError}
                  </div>
                )}

                {/* 1. Nama */}
                <div>
                  <label htmlFor="public-name" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Nama Lengkap <span className="text-red-600">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id="public-name"
                    type="text"
                    required
                    maxLength={VALIDATION_LIMITS.VISITOR_NAME_MAX}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: '' }));
                    }}
                    placeholder="Contoh: Budi Santoso"
                    autoComplete="name"
                    className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56] transition-colors"
                  />
                  {fieldErrors.name && (
                    <p className="mt-1.5 text-xs text-red-600">{fieldErrors.name}</p>
                  )}
                </div>

                {/* 2. Nomor HP */}
                <div>
                  <label htmlFor="public-phone" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Nomor HP / WhatsApp <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="public-phone"
                    type="tel"
                    required
                    maxLength={VALIDATION_LIMITS.PHONE_MAX}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (fieldErrors.phone) setFieldErrors((prev) => ({ ...prev, phone: '' }));
                    }}
                    placeholder="Contoh: 0812 3456 7890"
                    autoComplete="tel"
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56] transition-colors"
                  />
                  {fieldErrors.phone && (
                    <p className="mt-1.5 text-xs text-red-600">{fieldErrors.phone}</p>
                  )}
                </div>

                {/* 3. Kelas */}
                <div>
                  <label htmlFor="public-class" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Kelas <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="public-class"
                    type="text"
                    required
                    maxLength={VALIDATION_LIMITS.STUDENT_CLASS_MAX}
                    value={studentClass}
                    onChange={(e) => {
                      setStudentClass(e.target.value);
                      if (fieldErrors.studentClass) {
                        setFieldErrors((prev) => ({ ...prev, studentClass: '' }));
                      }
                    }}
                    placeholder="Contoh: X PPLG 1, XI PPLG 2, atau Umum"
                    className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56] transition-colors"
                  />
                  {fieldErrors.studentClass && (
                    <p className="mt-1.5 text-xs text-red-600">{fieldErrors.studentClass}</p>
                  )}
                </div>

                {/* Optional Purpose & Notes */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowOptional((prev) => !prev)}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                  >
                    {showOptional
                      ? 'Sembunyikan tujuan kunjungan & catatan'
                      : '+ Isi tujuan kunjungan / catatan (opsional)'}
                  </button>

                  {showOptional && (
                    <div className="mt-4 pt-4 border-t border-slate-100 space-y-4">
                      <div>
                        <span className="block text-xs font-medium text-slate-700 mb-2">
                          Tujuan Kunjungan (Opsional)
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2.5">
                          {standConfig.purposeOptions.map((option) => (
                            <button
                              key={option}
                              type="button"
                              onClick={() =>
                                setPurpose((prev) => (prev === option ? '' : option))
                              }
                              className={`text-left px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                purpose === option
                                  ? 'bg-[#EBF1F8] border-[#0F2A56] text-[#0F2A56]'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {option}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          maxLength={VALIDATION_LIMITS.PURPOSE_MAX}
                          value={purpose}
                          onChange={(e) => setPurpose(e.target.value)}
                          placeholder="Atau tuliskan tujuan kunjungan lainnya..."
                          className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56]"
                        />
                      </div>

                      <div>
                        <label htmlFor="public-notes" className="block text-xs font-medium text-slate-700 mb-1">
                          Catatan Tambahan (Opsional)
                        </label>
                        <textarea
                          id="public-notes"
                          rows={2}
                          maxLength={VALIDATION_LIMITS.NOTES_MAX}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Pertanyaan atau kesan Anda..."
                          className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F2A56]/20 focus:border-[#0F2A56] resize-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full sm:w-auto px-6 py-3 text-sm font-semibold text-white bg-[#0F2A56] rounded-lg hover:bg-[#0A1D3D] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2A56]"
                  >
                    {isSubmitting ? 'Mengirim Absensi...' : 'Kirim Absensi'}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Right 5 Columns: Typographic Guide & Staff Access Card (Zero decorative images) */}
          <aside id="panduan" className="lg:col-span-5 space-y-5 sm:space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Panduan Pengisian Absensi
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Khusus pengunjung stand — tidak perlu membuat akun atau login
                </p>
              </div>

              <ol className="space-y-3.5 text-sm text-slate-700 border-t border-slate-100 pt-4">
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-[#0F2A56] pt-0.5">01</span>
                  <span>Masukkan <strong>Nama Lengkap</strong> Anda dengan benar.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-[#0F2A56] pt-0.5">02</span>
                  <span>Tuliskan <strong>Nomor HP / WhatsApp</strong> yang aktif.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-[#0F2A56] pt-0.5">03</span>
                  <span>Isi keterangan <strong>Kelas</strong> lalu tekan <strong>Kirim Absensi</strong>.</span>
                </li>
              </ol>

              <div className="flex items-start gap-2.5 text-xs text-slate-500 border-t border-slate-100 pt-4">
                <ShieldCheck className="w-4 h-4 text-[#0F2A56] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Data kehadiran pengunjung bersifat rahasia dan hanya dapat dibuka oleh petugas stand PPLG.
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Area Khusus Petugas Stand
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Hanya petugas stand yang terdaftar yang dapat masuk untuk melihat data rekap pengunjung, total akses halaman, dan mengunduh file CSV.
              </p>
              <button
                type="button"
                onClick={onOpenStaffLogin}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] text-xs font-semibold text-white bg-[#0F2A56] rounded-lg hover:bg-[#0A1D3D] transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Login Petugas</span>
              </button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
