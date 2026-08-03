export interface Patient {
  id: number;
  mrn: string; // medical record number
  fullName: string;
  dateOfBirth: string;
  lastVisit: string;
  provider: string;
}

export interface BackupManifest {
  fileName: string;
  takenAt: string; // ISO timestamp
  rowCount: number;
  checksum: string;
}
