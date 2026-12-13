// Validation constants synchronized verbatim with firebase-blueprint.json and firestore.rules
export const VALIDATION_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX_LENGTH: 128,
  BOOTH_NAME_MIN: 1,
  BOOTH_NAME_MAX: 80,
  EVENT_NAME_MIN: 1,
  EVENT_NAME_MAX: 100,
  BOOTH_CODE_MIN: 1,
  BOOTH_CODE_MAX: 24,
  LOCATION_MAX: 80,
  PURPOSE_OPTIONS_MAX_COUNT: 10,
  VISITOR_NAME_MIN: 2,
  VISITOR_NAME_MAX: 100,
  PHONE_MIN: 7,
  PHONE_MAX: 24,
  PHONE_PATTERN: /^[+0-9\s\-()]{7,24}$/,
  STUDENT_CLASS_MIN: 1,
  STUDENT_CLASS_MAX: 50,
  PURPOSE_MAX: 80,
  NOTES_MAX: 300,
  EMAIL_MIN: 5,
  EMAIL_MAX: 120,
  EMAIL_PATTERN: /^[^/\s@]+@[^/\s@]+\.[^/\s@]+$/,
} as const;

export const DEFAULT_PURPOSE_OPTIONS: string[] = [
  'Informasi & Brosur Stand',
  'Demo & Konsultasi',
  'Pendaftaran / Minat Bergabung',
  'Kunjungan Pameran Umum',
];

export interface VisitorInput {
  name: string;
  phone: string;
  studentClass: string;
  purpose?: string;
  notes?: string;
}

export interface StandConfigInput {
  boothName: string;
  eventName: string;
  boothCode: string;
  location?: string;
  purposeOptions: string[];
}

export function validateVisitorInput(input: VisitorInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const phone = input.phone.trim();
  const studentClass = input.studentClass.trim();
  const purpose = (input.purpose ?? '').trim();
  const notes = (input.notes ?? '').trim();

  if (name.length < VALIDATION_LIMITS.VISITOR_NAME_MIN) {
    errors.name = 'Nama lengkap minimal 2 karakter.';
  } else if (name.length > VALIDATION_LIMITS.VISITOR_NAME_MAX) {
    errors.name = `Nama maksimal ${VALIDATION_LIMITS.VISITOR_NAME_MAX} karakter.`;
  }

  if (!phone) {
    errors.phone = 'Nomor HP wajib diisi.';
  } else if (phone.length < VALIDATION_LIMITS.PHONE_MIN || phone.length > VALIDATION_LIMITS.PHONE_MAX) {
    errors.phone = 'Nomor HP harus antara 7 hingga 24 karakter.';
  } else if (!VALIDATION_LIMITS.PHONE_PATTERN.test(phone)) {
    errors.phone = 'Gunakan angka, spasi, tanda +, -, atau tanda kurung yang valid.';
  } else {
    const digitCount = phone.replace(/\D/g, '').length;
    if (digitCount < 7) {
      errors.phone = 'Nomor HP harus memuat minimal 7 digit angka.';
    }
  }

  if (studentClass.length < VALIDATION_LIMITS.STUDENT_CLASS_MIN) {
    errors.studentClass = 'Kelas wajib diisi.';
  } else if (studentClass.length > VALIDATION_LIMITS.STUDENT_CLASS_MAX) {
    errors.studentClass = `Kelas maksimal ${VALIDATION_LIMITS.STUDENT_CLASS_MAX} karakter.`;
  }

  if (purpose.length > VALIDATION_LIMITS.PURPOSE_MAX) {
    errors.purpose = `Tujuan kunjungan maksimal ${VALIDATION_LIMITS.PURPOSE_MAX} karakter.`;
  }

  if (notes.length > VALIDATION_LIMITS.NOTES_MAX) {
    errors.notes = `Catatan maksimal ${VALIDATION_LIMITS.NOTES_MAX} karakter.`;
  }

  return errors;
}

export function validateStandConfigInput(input: StandConfigInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const boothName = input.boothName.trim();
  const eventName = input.eventName.trim();
  const boothCode = input.boothCode.trim();
  const location = (input.location ?? '').trim();

  if (boothName.length < VALIDATION_LIMITS.BOOTH_NAME_MIN || boothName.length > VALIDATION_LIMITS.BOOTH_NAME_MAX) {
    errors.boothName = `Nama stand wajib diisi (1–${VALIDATION_LIMITS.BOOTH_NAME_MAX} karakter).`;
  }

  if (eventName.length < VALIDATION_LIMITS.EVENT_NAME_MIN || eventName.length > VALIDATION_LIMITS.EVENT_NAME_MAX) {
    errors.eventName = `Nama pameran wajib diisi (1–${VALIDATION_LIMITS.EVENT_NAME_MAX} karakter).`;
  }

  if (boothCode.length < VALIDATION_LIMITS.BOOTH_CODE_MIN || boothCode.length > VALIDATION_LIMITS.BOOTH_CODE_MAX) {
    errors.boothCode = `Kode/nomor stand wajib diisi (1–${VALIDATION_LIMITS.BOOTH_CODE_MAX} karakter).`;
  }

  if (location.length > VALIDATION_LIMITS.LOCATION_MAX) {
    errors.location = `Lokasi maksimal ${VALIDATION_LIMITS.LOCATION_MAX} karakter.`;
  }

  const cleanedPurposes = input.purposeOptions
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p.length <= VALIDATION_LIMITS.PURPOSE_MAX);

  if (cleanedPurposes.length === 0) {
    errors.purposeOptions = 'Minimal harus ada 1 pilihan tujuan kunjungan.';
  } else if (cleanedPurposes.length > VALIDATION_LIMITS.PURPOSE_OPTIONS_MAX_COUNT) {
    errors.purposeOptions = `Maksimal ${VALIDATION_LIMITS.PURPOSE_OPTIONS_MAX_COUNT} pilihan tujuan kunjungan.`;
  }

  return errors;
}

export function validateStaffEmail(email: string): string | null {
  const normalized = email.trim().toLowerCase();
  if (
    normalized.length < VALIDATION_LIMITS.EMAIL_MIN ||
    normalized.length > VALIDATION_LIMITS.EMAIL_MAX ||
    !VALIDATION_LIMITS.EMAIL_PATTERN.test(normalized)
  ) {
    return 'Masukkan alamat email Google yang valid.';
  }
  return null;
}

export function formatWhatsAppUrl(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
}
