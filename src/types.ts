import type { Timestamp } from 'firebase/firestore';

export type FollowUpStatus = 'Baru' | 'Prioritas' | 'Sudah Dihubungi';

export interface StandConfig {
  boothName: string;
  eventName: string;
  boothCode: string;
  location?: string;
  purposeOptions: string[];
  updatedBy?: string;
  updatedAt?: Timestamp | null;
}

export interface Visitor {
  id: string;
  name: string;
  phone: string;
  studentClass: string;
  purpose?: string;
  notes?: string;
  followUpStatus: FollowUpStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StaffMember {
  email: string;
  addedBy: string;
  createdAt: Timestamp | null;
}

export type AppMode = 'public' | 'staff';
export type StaffTab = 'recap' | 'settings';
