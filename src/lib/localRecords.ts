import fs from "fs";
import path from "path";

export interface AttendanceRecordItem {
  id: string;
  companyId: string;
  employeeId: string;
  employeeName: string;
  selfieUrl: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  distanceFromOffice: number;
  status: string;
  type: "check-in" | "check-out";
  checkInTime: string; // ISO string
  timezone: string;
  deviceInfo: string;
  address?: string;
  branchId?: string;
  branchName?: string;
  distanceFromBranch?: number;
  createdAt?: string;
}

const PRIMARY_DATA_DIR = path.join(process.cwd(), "data");
const STORAGE_FILE = path.join(PRIMARY_DATA_DIR, "local-records.json");
const SCRATCH_STORAGE_FILE = path.join(process.cwd(), "scratch", "local-records.json");

function ensureStorageDir() {
  if (!fs.existsSync(PRIMARY_DATA_DIR)) {
    fs.mkdirSync(PRIMARY_DATA_DIR, { recursive: true });
  }
  const scratchDir = path.dirname(SCRATCH_STORAGE_FILE);
  if (!fs.existsSync(scratchDir)) {
    fs.mkdirSync(scratchDir, { recursive: true });
  }

  if (!fs.existsSync(STORAGE_FILE)) {
    if (fs.existsSync(SCRATCH_STORAGE_FILE)) {
      try {
        fs.copyFileSync(SCRATCH_STORAGE_FILE, STORAGE_FILE);
      } catch {
        fs.writeFileSync(STORAGE_FILE, JSON.stringify([]), "utf-8");
      }
    } else {
      fs.writeFileSync(STORAGE_FILE, JSON.stringify([]), "utf-8");
    }
  }
}

export function getLocalRecords(companyId?: string): AttendanceRecordItem[] {
  try {
    ensureStorageDir();
    let data = "[]";
    if (fs.existsSync(STORAGE_FILE)) {
      data = fs.readFileSync(STORAGE_FILE, "utf-8");
    } else if (fs.existsSync(SCRATCH_STORAGE_FILE)) {
      data = fs.readFileSync(SCRATCH_STORAGE_FILE, "utf-8");
    }
    const parsed = JSON.parse(data);
    const records: AttendanceRecordItem[] = Array.isArray(parsed) ? parsed : [];
    if (companyId) {
      return records.filter((r) => r.companyId === companyId);
    }
    return records;
  } catch {
    return [];
  }
}

export function saveLocalRecords(records: AttendanceRecordItem[]) {
  try {
    ensureStorageDir();
    const jsonStr = JSON.stringify(records, null, 2);
    fs.writeFileSync(STORAGE_FILE, jsonStr, "utf-8");
    try {
      fs.writeFileSync(SCRATCH_STORAGE_FILE, jsonStr, "utf-8");
    } catch {}
  } catch (err) {
    console.error("Error saving local attendance records:", err);
  }
}

export function addLocalRecord(recordData: Omit<AttendanceRecordItem, "id" | "checkInTime"> & { id?: string; checkInTime?: string }): AttendanceRecordItem {
  ensureStorageDir();
  const records = getLocalRecords();
  const id = recordData.id || `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const checkInTime = recordData.checkInTime || new Date().toISOString();

  const newRecord: AttendanceRecordItem = {
    ...recordData,
    id,
    checkInTime,
    createdAt: checkInTime,
  };

  records.unshift(newRecord);
  saveLocalRecords(records);
  return newRecord;
}

export function findLocalLastRecord(employeeId: string, companyId?: string): AttendanceRecordItem | undefined {
  const records = getLocalRecords(companyId);
  const employeeRecords = records.filter((r) => r.employeeId === employeeId);
  if (employeeRecords.length === 0) return undefined;
  employeeRecords.sort((a, b) => new Date(b.checkInTime).getTime() - new Date(a.checkInTime).getTime());
  return employeeRecords[0];
}

