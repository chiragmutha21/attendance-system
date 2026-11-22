import fs from "fs";
import path from "path";

export interface FestivalItem {
  id: string;
  companyId: string;
  name: string;
  date: string; // YYYY-MM-DD
  createdAt?: string;
  updatedAt?: string;
}

const PRIMARY_DATA_DIR = path.join(process.cwd(), "data");
const STORAGE_FILE = path.join(PRIMARY_DATA_DIR, "local-festivals.json");
const SCRATCH_STORAGE_FILE = path.join(process.cwd(), "scratch", "local-festivals.json");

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

export function getLocalFestivals(companyId?: string): FestivalItem[] {
  try {
    ensureStorageDir();
    let data = "[]";
    if (fs.existsSync(STORAGE_FILE)) {
      data = fs.readFileSync(STORAGE_FILE, "utf-8");
    } else if (fs.existsSync(SCRATCH_STORAGE_FILE)) {
      data = fs.readFileSync(SCRATCH_STORAGE_FILE, "utf-8");
    }
    const parsed = JSON.parse(data);
    const festivals: FestivalItem[] = Array.isArray(parsed) ? parsed : [];
    if (companyId) {
      return festivals.filter((f) => f.companyId === companyId);
    }
    return festivals;
  } catch {
    return [];
  }
}

export function saveLocalFestivals(companyId: string, festivals: { name: string; date: string }[]): FestivalItem[] {
  try {
    ensureStorageDir();
    const all = getLocalFestivals();
    // Remove existing for this company
    const remaining = all.filter((f) => f.companyId !== companyId);

    const now = new Date().toISOString();
    const newItems: FestivalItem[] = festivals.map((f) => ({
      id: `fest_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      companyId,
      name: f.name.trim(),
      date: f.date.trim(),
      createdAt: now,
      updatedAt: now,
    }));

    const combined = [...remaining, ...newItems];
    const jsonStr = JSON.stringify(combined, null, 2);
    fs.writeFileSync(STORAGE_FILE, jsonStr, "utf-8");
    try {
      fs.writeFileSync(SCRATCH_STORAGE_FILE, jsonStr, "utf-8");
    } catch {}

    return newItems;
  } catch (err) {
    console.error("Error saving local festivals:", err);
    return [];
  }
}

