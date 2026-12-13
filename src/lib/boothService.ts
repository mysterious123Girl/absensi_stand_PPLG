import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_PURPOSE_OPTIONS,
  VALIDATION_LIMITS,
  validateStaffEmail,
  validateStandConfigInput,
  validateVisitorInput,
  type StandConfigInput,
  type VisitorInput,
} from './validation';
import type { FollowUpStatus, StaffMember, StandConfig } from '../types';

export const ADMIN_EMAIL = 'noengsiheka@gmail.com';
const PAGE_VISIT_SESSION_KEY = 'lokahadir_page_visit_logged';

export const DEFAULT_STAND_CONFIG: StandConfig = {
  boothName: 'Stand PPLG',
  eventName: 'Expo dan Market Day SMKS Nusantara 1 Ciputat',
  boothCode: 'Stand PPLG',
  location: 'SMKS Nusantara 1 Ciputat',
  purposeOptions: DEFAULT_PURPOSE_OPTIONS,
};

export async function fetchStandConfig(): Promise<StandConfig> {
  const path = 'stand_config/default';
  try {
    const snap = await getDoc(doc(db, 'stand_config', 'default'));
    if (!snap.exists()) {
      return DEFAULT_STAND_CONFIG;
    }
    const d = snap.data();
    return {
      boothName: d.boothName || DEFAULT_STAND_CONFIG.boothName,
      eventName: d.eventName || DEFAULT_STAND_CONFIG.eventName,
      boothCode: d.boothCode || DEFAULT_STAND_CONFIG.boothCode,
      location: d.location ?? '',
      purposeOptions:
        Array.isArray(d.purposeOptions) && d.purposeOptions.length > 0
          ? d.purposeOptions
          : DEFAULT_PURPOSE_OPTIONS,
      updatedBy: d.updatedBy,
      updatedAt: d.updatedAt ?? null,
    };
  } catch (error) {
    console.warn('Could not fetch custom stand_config, using default:', error);
    return DEFAULT_STAND_CONFIG;
  }
}

export async function saveStandConfig(uid: string, input: StandConfigInput): Promise<void> {
  const errors = validateStandConfigInput(input);
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0]);
  }

  const cleanedPurposes = input.purposeOptions
    .map((p) => p.trim().slice(0, VALIDATION_LIMITS.PURPOSE_MAX))
    .filter((p) => p.length > 0)
    .slice(0, VALIDATION_LIMITS.PURPOSE_OPTIONS_MAX_COUNT);

  const path = 'stand_config/default';
  try {
    await setDoc(doc(db, 'stand_config', 'default'), {
      boothName: input.boothName.trim().slice(0, VALIDATION_LIMITS.BOOTH_NAME_MAX),
      eventName: input.eventName.trim().slice(0, VALIDATION_LIMITS.EVENT_NAME_MAX),
      boothCode: input.boothCode.trim().slice(0, VALIDATION_LIMITS.BOOTH_CODE_MAX),
      location: (input.location ?? '').trim().slice(0, VALIDATION_LIMITS.LOCATION_MAX),
      purposeOptions: cleanedPurposes,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function logPublicPageAccess(): Promise<void> {
  try {
    if (sessionStorage.getItem(PAGE_VISIT_SESSION_KEY) === '1') {
      return;
    }
    sessionStorage.setItem(PAGE_VISIT_SESSION_KEY, '1');
  } catch {
    // Proceed if sessionStorage is unavailable
  }

  try {
    const visitRef = doc(collection(db, 'page_visits'));
    const deviceType =
      typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'desktop';
    await setDoc(visitRef, {
      deviceType,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-blocking telemetry: never disrupt public visitor check-in
    console.warn('Failed to record public page visit:', error);
  }
}

export async function submitPublicVisitor(input: VisitorInput): Promise<string> {
  const errors = validateVisitorInput(input);
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0]);
  }

  const visitorRef = doc(collection(db, 'visitors'));
  const visitorPath = `visitors/${visitorRef.id}`;

  const payload = {
    name: input.name.trim().slice(0, VALIDATION_LIMITS.VISITOR_NAME_MAX),
    phone: input.phone.trim().slice(0, VALIDATION_LIMITS.PHONE_MAX),
    studentClass: input.studentClass.trim().slice(0, VALIDATION_LIMITS.STUDENT_CLASS_MAX),
    purpose: (input.purpose ?? '').trim().slice(0, VALIDATION_LIMITS.PURPOSE_MAX),
    notes: (input.notes ?? '').trim().slice(0, VALIDATION_LIMITS.NOTES_MAX),
    followUpStatus: 'Baru' as FollowUpStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(visitorRef, payload);
    return visitorRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, visitorPath);
  }
}

export async function checkStaffAuthorization(email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (normalized === ADMIN_EMAIL) return true;

  try {
    const snap = await getDoc(doc(db, 'staff', normalized));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchTotalPageVisitsCount(): Promise<number> {
  const path = 'page_visits';
  try {
    const snapshot = await getCountFromServer(collection(db, path));
    return snapshot.data().count;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStaffList(): Promise<StaffMember[]> {
  const path = 'staff';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        email: data.email || d.id,
        addedBy: data.addedBy,
        createdAt: data.createdAt ?? null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addStaffMember(adminUid: string, email: string): Promise<void> {
  const emailErr = validateStaffEmail(email);
  if (emailErr) {
    throw new Error(emailErr);
  }
  const normalized = email.trim().toLowerCase();
  const path = `staff/${normalized}`;
  try {
    await setDoc(doc(db, 'staff', normalized), {
      email: normalized,
      addedBy: adminUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeStaffMember(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const path = `staff/${normalized}`;
  try {
    await deleteDoc(doc(db, 'staff', normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateVisitorFollowUp(
  visitorId: string,
  followUpStatus: FollowUpStatus,
  notes?: string
): Promise<void> {
  const path = `visitors/${visitorId}`;
  const patch: Record<string, unknown> = {
    followUpStatus,
    updatedAt: serverTimestamp(),
  };
  if (notes !== undefined) {
    patch.notes = notes.trim().slice(0, VALIDATION_LIMITS.NOTES_MAX);
  }

  try {
    await updateDoc(doc(db, 'visitors', visitorId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateVisitorDetails(
  visitorId: string,
  input: VisitorInput
): Promise<void> {
  const errors = validateVisitorInput(input);
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0]);
  }

  const path = `visitors/${visitorId}`;
  try {
    await updateDoc(doc(db, 'visitors', visitorId), {
      name: input.name.trim().slice(0, VALIDATION_LIMITS.VISITOR_NAME_MAX),
      phone: input.phone.trim().slice(0, VALIDATION_LIMITS.PHONE_MAX),
      studentClass: input.studentClass.trim().slice(0, VALIDATION_LIMITS.STUDENT_CLASS_MAX),
      purpose: (input.purpose ?? '').trim().slice(0, VALIDATION_LIMITS.PURPOSE_MAX),
      notes: (input.notes ?? '').trim().slice(0, VALIDATION_LIMITS.NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVisitorRecord(visitorId: string): Promise<void> {
  const path = `visitors/${visitorId}`;
  try {
    await deleteDoc(doc(db, 'visitors', visitorId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
