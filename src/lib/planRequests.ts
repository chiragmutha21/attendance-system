import fs from "fs";
import path from "path";
import crypto from "crypto";
import { db } from "@/lib/db";
import { ensureAuthUser } from "@/lib/tenant";
import { PRICING_PLANS, PlanConfig, PlanRequestItem } from "./plans";
import { generateTemporaryPassword, hashPassword, isPasswordHashed } from "./password";

export { PRICING_PLANS };
export type { PlanConfig, PlanRequestItem };

const PRIMARY_DATA_DIR = path.join(process.cwd(), "data");
const STORAGE_FILE = path.join(PRIMARY_DATA_DIR, "plan-requests.json");
const COMPANIES_CACHE_FILE = path.join(PRIMARY_DATA_DIR, "local-companies.json");
const BRANCHES_CACHE_FILE = path.join(PRIMARY_DATA_DIR, "local-branches.json");

const SCRATCH_STORAGE_FILE = path.join(process.cwd(), "scratch", "plan-requests.json");
const SCRATCH_COMPANIES_FILE = path.join(process.cwd(), "scratch", "local-companies.json");
const SCRATCH_BRANCHES_FILE = path.join(process.cwd(), "scratch", "local-branches.json");

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (val: unknown): val is string =>
  typeof val === "string" && UUID_REGEX.test(val.trim());

export function normalizePhoneDigits(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || "").trim());
}

export function isValidPhoneFormat(phone: string): boolean {
  const digits = (phone || "").replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

export class DuplicateRegistrationError extends Error {
  statusCode = 409;
  field: "email" | "mobile";
  constructor(message: string, field: "email" | "mobile") {
    super(message);
    this.name = "DuplicateRegistrationError";
    this.field = field;
  }
}

/**
 * Checks PostgreSQL (and local fallback if DB is unreachable) for duplicate
 * email or mobile number across active/pending plan requests, companies, and admin users.
 */
export async function checkDuplicateRegistrationAsync(email: string, phone: string): Promise<{
  duplicate: boolean;
  field?: "email" | "mobile";
  message?: string;
}> {
  const emailLower = (email || "").toLowerCase().trim();
  const phoneLast10 = normalizePhoneDigits(phone);

  try {
    await ensurePlanRequestsSeeded();

    // 1. Check duplicate Email in PlanRequest (pending or approved)
    const existingReqByEmail = await db.planRequest.findFirst({
      where: {
        adminEmail: { equals: emailLower, mode: "insensitive" },
        status: { in: ["pending", "approved"] },
      },
    });
    if (existingReqByEmail) {
      return {
        duplicate: true,
        field: "email",
        message:
          existingReqByEmail.status === "pending"
            ? "This email already has a registration request pending approval. Please wait for confirmation."
            : "This email is already registered. Please log in to your account or use a different email.",
      };
    }

    // 2. Check duplicate Email in Company or AdminUser
    const [existingCompByEmail, existingAdminByEmail] = await Promise.all([
      db.company.findFirst({
        where: { adminEmail: { equals: emailLower, mode: "insensitive" } },
        select: { id: true },
      }),
      db.adminUser.findFirst({
        where: { email: { equals: emailLower, mode: "insensitive" } },
        select: { id: true },
      }),
    ]);

    if (existingCompByEmail || existingAdminByEmail) {
      return {
        duplicate: true,
        field: "email",
        message: "This email is already registered. Please log in to your account or use a different email.",
      };
    }

    // 3. Check duplicate Mobile Number across PlanRequest (pending/approved) and Company
    if (phoneLast10.length >= 10) {
      const [activeReqs, allCompanies] = await Promise.all([
        db.planRequest.findMany({
          where: { status: { in: ["pending", "approved"] } },
          select: { adminPhone: true },
        }),
        db.company.findMany({
          select: { adminPhone: true },
        }),
      ]);

      const phoneTaken =
        activeReqs.some((r) => normalizePhoneDigits(r.adminPhone) === phoneLast10) ||
        allCompanies.some((c) => normalizePhoneDigits(c.adminPhone) === phoneLast10);

      if (phoneTaken) {
        return {
          duplicate: true,
          field: "mobile",
          message: "This mobile number is already registered. Please use a different mobile number.",
        };
      }
    }

    return { duplicate: false };
  } catch (err: any) {
    console.warn("DB warning in checkDuplicateRegistrationAsync (using local fallback):", err.message);

    // Local fallback check
    const localReqs = getAllPlanRequests().filter((r) => r.status === "pending" || r.status === "approved");
    const localComps = getLocalCompanies();

    const emailMatch =
      localReqs.find((r) => r.adminEmail.toLowerCase().trim() === emailLower) ||
      localComps.find((c) => c.adminEmail && c.adminEmail.toLowerCase().trim() === emailLower);

    if (emailMatch) {
      return {
        duplicate: true,
        field: "email",
        message: "This email is already registered. Please log in to your account or use a different email.",
      };
    }

    if (phoneLast10.length >= 10) {
      const phoneMatch =
        localReqs.some((r) => normalizePhoneDigits(r.adminPhone) === phoneLast10) ||
        localComps.some((c) => normalizePhoneDigits(c.adminPhone) === phoneLast10);

      if (phoneMatch) {
        return {
          duplicate: true,
          field: "mobile",
          message: "This mobile number is already registered. Please use a different mobile number.",
        };
      }
    }

    return { duplicate: false };
  }
}

function ensureStorageDir() {
  try {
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

    if (!fs.existsSync(COMPANIES_CACHE_FILE)) {
      if (fs.existsSync(SCRATCH_COMPANIES_FILE)) {
        try {
          fs.copyFileSync(SCRATCH_COMPANIES_FILE, COMPANIES_CACHE_FILE);
        } catch {
          fs.writeFileSync(COMPANIES_CACHE_FILE, JSON.stringify([]), "utf-8");
        }
      } else {
        fs.writeFileSync(COMPANIES_CACHE_FILE, JSON.stringify([]), "utf-8");
      }
    }

    if (!fs.existsSync(BRANCHES_CACHE_FILE)) {
      if (fs.existsSync(SCRATCH_BRANCHES_FILE)) {
        try {
          fs.copyFileSync(SCRATCH_BRANCHES_FILE, BRANCHES_CACHE_FILE);
        } catch {
          fs.writeFileSync(BRANCHES_CACHE_FILE, JSON.stringify([]), "utf-8");
        }
      } else {
        fs.writeFileSync(BRANCHES_CACHE_FILE, JSON.stringify([]), "utf-8");
      }
    }
  } catch {
    // Read-only / serverless filesystem: ignore local cache setup errors
  }
}

function mapDbPlanRequest(row: any): PlanRequestItem {
  return {
    id: row.id,
    planId: (row.planId || "plan-b") as PlanRequestItem["planId"],
    planName: row.planName,
    employeeLimit: row.employeeLimit,
    basePrice: row.basePrice,
    gstAmount: row.gstAmount,
    totalAmount: row.totalAmount,
    adminName: row.adminName,
    adminEmail: row.adminEmail,
    adminPhone: row.adminPhone,
    companyName: row.companyName,
    address: row.address || "",
    attendanceMode: (row.attendanceMode || "with_photo") as "with_photo" | "without_photo",
    status: (row.status || "pending") as PlanRequestItem["status"],
    rejectionReason: row.rejectionReason || undefined,
    generatedPassword: row.generatedPassword || undefined,
    companyId: row.companyId || undefined,
    approvedAt: row.approvedAt ? new Date(row.approvedAt).toISOString() : undefined,
    onboarded: Boolean(row.onboarded),
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function inferPlanFromCompany(comp: any): { planId: "plan-a" | "plan-b" | "plan-c"; planDef: PlanConfig } {
  const rawPlanId = (comp.planId || "").toLowerCase();
  const sub = (comp.subscription || "").toLowerCase();
  const limit = Number(comp.employeeLimit || 0);

  let planId: "plan-a" | "plan-b" | "plan-c" = "plan-b";
  if (rawPlanId === "plan-a" || sub.includes("plan a") || (limit > 0 && limit <= 10)) {
    planId = "plan-a";
  } else if (rawPlanId === "plan-c" || sub.includes("plan c") || limit >= 999990) {
    planId = "plan-c";
  }
  return { planId, planDef: PRICING_PLANS[planId] || PRICING_PLANS["plan-b"] };
}

function sanitizeHash(pwd?: string | null): string | null {
  if (!pwd) return null;
  return isPasswordHashed(pwd) ? pwd : hashPassword(pwd);
}

export function sanitizePlanRequestForClient(item: PlanRequestItem): Omit<PlanRequestItem, "generatedPassword"> & { hasPassword: boolean } {
  const { generatedPassword, ...rest } = item;
  return {
    ...rest,
    hasPassword: Boolean(generatedPassword),
  };
}

function buildPlanRequestFromCompany(comp: any): PlanRequestItem {
  const { planId, planDef } = inferPlanFromCompany(comp);
  const attendanceMode: "with_photo" | "without_photo" =
    comp.attendanceMode === "without_photo" || (comp.subscription || "").toLowerCase().includes("without_photo")
      ? "without_photo"
      : "with_photo";

  return {
    id: `req_${comp.id}`,
    companyId: comp.id,
    companyName: comp.name,
    planId,
    planName: planDef.name,
    employeeLimit: comp.employeeLimit || planDef.employeeLimit,
    basePrice: planDef.basePrice,
    gstAmount: planDef.gstAmount,
    totalAmount: planDef.totalAmount,
    adminName: comp.adminName || "Admin",
    adminEmail: (comp.adminEmail || "").toLowerCase().trim(),
    adminPhone: comp.adminPhone || "N/A",
    address: comp.address || "",
    attendanceMode,
    status: "approved",
    generatedPassword: sanitizeHash(comp.generatedPassword || "Smart@123456") || undefined,
    onboarded: Boolean(comp.onboarded),
    createdAt: comp.createdAt ? new Date(comp.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: comp.updatedAt ? new Date(comp.updatedAt).toISOString() : new Date().toISOString(),
    approvedAt: comp.createdAt ? new Date(comp.createdAt).toISOString() : new Date().toISOString(),
  };
}

let seedPromise: Promise<void> | null = null;

/**
 * One-time bootstrap that migrates any legacy JSON plan requests & existing
 * DB companies into the PostgreSQL `plan_requests` table so nothing is lost.
 */
async function ensurePlanRequestsSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const existingCount = await db.planRequest.count();
      if (existingCount === 0) {
        const fileRequests = getAllPlanRequests();
        for (const r of fileRequests) {
          const emailLower = (r.adminEmail || "").toLowerCase().trim();
          if (!emailLower) continue;
          await db.planRequest.upsert({
            where: { id: r.id },
            update: {},
            create: {
              id: r.id,
              planId: r.planId || "plan-b",
              planName: r.planName || "Plan B",
              employeeLimit: r.employeeLimit || 50,
              basePrice: r.basePrice || 11999,
              gstAmount: r.gstAmount || 2159.82,
              totalAmount: r.totalAmount || 14158.82,
              adminName: r.adminName || "Admin",
              adminEmail: emailLower,
              adminPhone: r.adminPhone || "N/A",
              companyName: r.companyName || "Company",
              address: r.address || "",
              attendanceMode: r.attendanceMode || "with_photo",
              status: r.status || "pending",
              rejectionReason: r.rejectionReason || null,
              generatedPassword: r.generatedPassword ? sanitizeHash(r.generatedPassword) : null,
              companyId: r.companyId || null,
              approvedAt: r.approvedAt ? new Date(r.approvedAt) : null,
              onboarded: Boolean(r.onboarded ?? r.status === "approved"),
              createdAt: r.createdAt ? new Date(r.createdAt) : new Date(),
            },
          });
        }

        // Also mark legacy DB companies as onboarded if they already have data/branches
        const dbCompanies = await db.company.findMany();
        for (const comp of dbCompanies) {
          if (!comp.onboarded) {
            await db.company.update({
              where: { id: comp.id },
              data: { onboarded: true },
            }).catch(() => {});
          }
          const emailLower = (comp.adminEmail || "").toLowerCase().trim();
          if (!emailLower) continue;
          const existing = await db.planRequest.findFirst({
            where: { adminEmail: { equals: emailLower, mode: "insensitive" } },
          });
          if (!existing) {
            const item = buildPlanRequestFromCompany({ ...comp, onboarded: true });
            await db.planRequest.create({
              data: {
                id: item.id,
                planId: item.planId,
                planName: item.planName,
                employeeLimit: item.employeeLimit,
                basePrice: item.basePrice,
                gstAmount: item.gstAmount,
                totalAmount: item.totalAmount,
                adminName: item.adminName,
                adminEmail: emailLower,
                adminPhone: item.adminPhone,
                companyName: item.companyName,
                address: item.address,
                attendanceMode: item.attendanceMode,
                status: "approved",
                generatedPassword: item.generatedPassword,
                companyId: comp.id,
                approvedAt: new Date(item.approvedAt || item.createdAt),
                onboarded: true,
              },
            }).catch(() => {});
          }
        }
      }
    } catch (err: any) {
      seedPromise = null;
      console.warn("ensurePlanRequestsSeeded warning:", err.message);
    }
  })();
  return seedPromise;
}

export function getAllPlanRequests(): PlanRequestItem[] {
  try {
    ensureStorageDir();
    let data = "[]";
    if (fs.existsSync(STORAGE_FILE)) {
      data = fs.readFileSync(STORAGE_FILE, "utf-8");
    } else if (fs.existsSync(SCRATCH_STORAGE_FILE)) {
      data = fs.readFileSync(SCRATCH_STORAGE_FILE, "utf-8");
    }
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("Error reading plan requests:", err);
    return [];
  }
}

/**
 * Primary PostgreSQL-backed list of all plan requests (synced with Company table),
 * falling back to local JSON only if DB is unreachable.
 */
export async function getAllPlanRequestsAsync(): Promise<PlanRequestItem[]> {
  try {
    await ensurePlanRequestsSeeded();
    const rows = await db.planRequest.findMany({
      orderBy: { createdAt: "desc" },
    });
    const items = rows.map(mapDbPlanRequest);
    const existingEmails = new Set(items.map((r) => r.adminEmail.toLowerCase().trim()));

    // Ensure any company created directly in DB also appears
    const dbCompanies = await db.company.findMany({
      orderBy: { createdAt: "desc" },
    });
    for (const comp of dbCompanies) {
      const emailLower = (comp.adminEmail || "").toLowerCase().trim();
      if (emailLower && !existingEmails.has(emailLower)) {
        const restoredItem = buildPlanRequestFromCompany(comp);
        items.push(restoredItem);
        existingEmails.add(emailLower);
        await db.planRequest.upsert({
          where: { id: restoredItem.id },
          update: {},
          create: {
            id: restoredItem.id,
            planId: restoredItem.planId,
            planName: restoredItem.planName,
            employeeLimit: restoredItem.employeeLimit,
            basePrice: restoredItem.basePrice,
            gstAmount: restoredItem.gstAmount,
            totalAmount: restoredItem.totalAmount,
            adminName: restoredItem.adminName,
            adminEmail: emailLower,
            adminPhone: restoredItem.adminPhone,
            companyName: restoredItem.companyName,
            address: restoredItem.address,
            attendanceMode: restoredItem.attendanceMode,
            status: "approved",
            generatedPassword: restoredItem.generatedPassword,
            companyId: comp.id,
            approvedAt: new Date(restoredItem.approvedAt || restoredItem.createdAt),
            onboarded: Boolean(comp.onboarded),
          },
        }).catch(() => {});
      }
    }

    savePlanRequests(items);
    return items;
  } catch (err: any) {
    console.warn("Prisma DB unavailable in getAllPlanRequestsAsync (using file fallback):", err.message);
    return getAllPlanRequests();
  }
}

export function savePlanRequests(requests: PlanRequestItem[]) {
  try {
    ensureStorageDir();
    const jsonStr = JSON.stringify(requests, null, 2);
    fs.writeFileSync(STORAGE_FILE, jsonStr, "utf-8");
    try {
      fs.writeFileSync(SCRATCH_STORAGE_FILE, jsonStr, "utf-8");
    } catch {}
  } catch {
    // Ignore on read-only filesystems
  }
}

export function findPlanRequestByEmail(email: string): PlanRequestItem | undefined {
  const cleanEmail = email.toLowerCase().trim();
  const requests = getAllPlanRequests();
  return requests.find((r) => r.adminEmail.toLowerCase().trim() === cleanEmail);
}

export async function findPlanRequestByEmailAsync(email: string): Promise<PlanRequestItem | undefined> {
  const cleanEmail = email.toLowerCase().trim();
  if (!cleanEmail) return undefined;
  try {
    await ensurePlanRequestsSeeded();
    const row = await db.planRequest.findFirst({
      where: { adminEmail: { equals: cleanEmail, mode: "insensitive" } },
      orderBy: { createdAt: "desc" },
    });
    if (row) return mapDbPlanRequest(row);

    const comp = await db.company.findFirst({
      where: { adminEmail: { equals: cleanEmail, mode: "insensitive" } },
    });
    if (comp) return buildPlanRequestFromCompany(comp);
    return undefined;
  } catch (err: any) {
    console.warn("DB lookup warning in findPlanRequestByEmailAsync:", err.message);
    return findPlanRequestByEmail(cleanEmail);
  }
}

export function findPlanRequestByCompanyId(companyId: string): PlanRequestItem | undefined {
  const requests = getAllPlanRequests();
  return requests.find((r) => r.companyId === companyId);
}

export async function findPlanRequestByCompanyIdAsync(companyId: string): Promise<PlanRequestItem | undefined> {
  if (!companyId) return undefined;
  try {
    await ensurePlanRequestsSeeded();
    const row = await db.planRequest.findFirst({
      where: { companyId },
      orderBy: { createdAt: "desc" },
    });
    if (row) return mapDbPlanRequest(row);

    if (isUuid(companyId)) {
      const comp = await db.company.findUnique({ where: { id: companyId } });
      if (comp) return buildPlanRequestFromCompany(comp);
    }
    return undefined;
  } catch (err: any) {
    console.warn("DB lookup warning in findPlanRequestByCompanyIdAsync:", err.message);
    return findPlanRequestByCompanyId(companyId);
  }
}

/**
 * Resolves a PlanRequestItem by any combination of requestId, companyId, or adminEmail.
 * Safely guards UUID columns so non-UUID IDs like `req_...` never throw Prisma UUID errors.
 */
export async function resolvePlanRequestForDispatchAsync(params: {
  requestId?: string;
  companyId?: string;
  adminEmail?: string;
}): Promise<PlanRequestItem | undefined> {
  const requestId = params.requestId?.trim() || "";
  const companyId = params.companyId?.trim() || "";
  const adminEmail = params.adminEmail?.toLowerCase().trim() || "";
  const cleanId = requestId.replace(/^req_/, "");

  try {
    await ensurePlanRequestsSeeded();

    // 1. Direct lookup in PlanRequest table
    const orClauses: any[] = [];
    if (requestId) {
      orClauses.push({ id: requestId }, { companyId: requestId });
      if (cleanId && cleanId !== requestId) {
        orClauses.push({ id: cleanId }, { companyId: cleanId });
      }
      if (requestId.includes("@")) {
        orClauses.push({ adminEmail: { equals: requestId.toLowerCase(), mode: "insensitive" } });
      }
    }
    if (companyId) {
      orClauses.push({ companyId });
    }
    if (adminEmail) {
      orClauses.push({ adminEmail: { equals: adminEmail, mode: "insensitive" } });
    }

    if (orClauses.length > 0) {
      const foundReq = await db.planRequest.findFirst({
        where: { OR: orClauses },
        orderBy: { createdAt: "desc" },
      });
      if (foundReq) {
        return mapDbPlanRequest(foundReq);
      }
    }

    // 2. Safe lookup in Company table (UUID-guarded for `id` column)
    const compOrClauses: any[] = [];
    if (isUuid(companyId)) compOrClauses.push({ id: companyId });
    if (isUuid(cleanId)) compOrClauses.push({ id: cleanId });
    if (isUuid(requestId)) compOrClauses.push({ id: requestId });
    if (adminEmail) {
      compOrClauses.push({ adminEmail: { equals: adminEmail, mode: "insensitive" } });
    } else if (requestId.includes("@")) {
      compOrClauses.push({ adminEmail: { equals: requestId.toLowerCase(), mode: "insensitive" } });
    }

    if (compOrClauses.length > 0) {
      const comp = await db.company.findFirst({
        where: { OR: compOrClauses },
      });
      if (comp && comp.adminEmail) {
        return buildPlanRequestFromCompany(comp);
      }
    }
  } catch (err: any) {
    console.warn("DB lookup warning in resolvePlanRequestForDispatchAsync:", err.message);
  }

  // 3. Local JSON fallback
  const localReqs = getAllPlanRequests();
  return localReqs.find(
    (r) =>
      (requestId && (r.id === requestId || r.companyId === requestId || `req_${r.companyId}` === requestId)) ||
      (companyId && r.companyId === companyId) ||
      (adminEmail && r.adminEmail.toLowerCase().trim() === adminEmail)
  );
}

// Local companies cache (for offline fallback only)
export function getLocalCompanies(): any[] {
  try {
    ensureStorageDir();
    let data = "[]";
    if (fs.existsSync(COMPANIES_CACHE_FILE)) {
      data = fs.readFileSync(COMPANIES_CACHE_FILE, "utf-8");
    } else if (fs.existsSync(SCRATCH_COMPANIES_FILE)) {
      data = fs.readFileSync(SCRATCH_COMPANIES_FILE, "utf-8");
    }
    const parsed = JSON.parse(data);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }

    const planReqs = getAllPlanRequests();
    const approved = planReqs.filter((r) => r.status === "approved");
    if (approved.length > 0) {
      const reconstructed = approved.map((r) => ({
        id: r.companyId || `comp_${r.id}`,
        name: r.companyName,
        companyCode: "01",
        adminName: r.adminName,
        adminEmail: r.adminEmail,
        adminPhone: r.adminPhone,
        address: r.address,
        countryCode: "+91",
        employeeLimit: r.employeeLimit,
        status: "active",
        officeLatitude: 28.6139,
        officeLongitude: 77.2090,
        officeRadiusMeters: 200,
        _count: { employees: 0 },
        createdAt: r.createdAt,
      }));
      saveLocalCompanies(reconstructed);
      return reconstructed;
    }

    return [];
  } catch {
    return [];
  }
}

export function saveLocalCompanies(companies: any[]) {
  try {
    ensureStorageDir();
    const jsonStr = JSON.stringify(companies, null, 2);
    fs.writeFileSync(COMPANIES_CACHE_FILE, jsonStr, "utf-8");
    try {
      fs.writeFileSync(SCRATCH_COMPANIES_FILE, jsonStr, "utf-8");
    } catch {}
  } catch {
    // Ignore on read-only filesystems
  }
}

export function getLocalBranches(companyId?: string): any[] {
  try {
    ensureStorageDir();
    let data = "[]";
    if (fs.existsSync(BRANCHES_CACHE_FILE)) {
      data = fs.readFileSync(BRANCHES_CACHE_FILE, "utf-8");
    } else if (fs.existsSync(SCRATCH_BRANCHES_FILE)) {
      data = fs.readFileSync(SCRATCH_BRANCHES_FILE, "utf-8");
    }
    const parsed = JSON.parse(data);
    if (!Array.isArray(parsed)) return [];
    if (companyId) {
      return parsed.filter((b: any) => b.companyId === companyId);
    }
    return parsed;
  } catch {
    return [];
  }
}

export function saveLocalBranches(branches: any[]) {
  try {
    ensureStorageDir();
    const jsonStr = JSON.stringify(branches, null, 2);
    fs.writeFileSync(BRANCHES_CACHE_FILE, jsonStr, "utf-8");
    try {
      fs.writeFileSync(SCRATCH_BRANCHES_FILE, jsonStr, "utf-8");
    } catch {}
  } catch {
    // Ignore on read-only filesystems
  }
}

export function upsertLocalBranch(branch: any): any {
  const allBranches = getLocalBranches();
  const index = allBranches.findIndex((b) => b.id === branch.id);
  if (index >= 0) {
    allBranches[index] = { ...allBranches[index], ...branch, updatedAt: new Date().toISOString() };
  } else {
    allBranches.push({
      ...branch,
      createdAt: branch.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
  saveLocalBranches(allBranches);
  return branch;
}

export function deleteLocalBranch(branchId: string) {
  const allBranches = getLocalBranches();
  const filtered = allBranches.filter((b) => b.id !== branchId);
  saveLocalBranches(filtered);
}

export async function createPlanRequest(params: {
  planId: "plan-a" | "plan-b" | "plan-c";
  adminName: string;
  adminEmail: string;
  adminPhone: string;
  companyName: string;
  address: string;
  attendanceMode?: "with_photo" | "without_photo";
}): Promise<PlanRequestItem> {
  const plan = PRICING_PLANS[params.planId] || PRICING_PLANS["plan-a"];
  const id = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const attendanceMode = params.attendanceMode || "with_photo";
  const adminEmail = params.adminEmail.toLowerCase().trim();
  const nowIso = new Date().toISOString();

  const newItem: PlanRequestItem = {
    id,
    planId: plan.id,
    planName: plan.name,
    employeeLimit: plan.employeeLimit,
    basePrice: plan.basePrice,
    gstAmount: plan.gstAmount,
    totalAmount: plan.totalAmount,
    adminName: params.adminName.trim(),
    adminEmail,
    adminPhone: params.adminPhone.trim(),
    companyName: params.companyName.trim(),
    address: params.address.trim(),
    attendanceMode,
    status: "pending",
    onboarded: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const duplicateCheck = await checkDuplicateRegistrationAsync(adminEmail, params.adminPhone);
  if (duplicateCheck.duplicate) {
    throw new DuplicateRegistrationError(
      duplicateCheck.message || "Email or mobile number is already registered.",
      duplicateCheck.field || "email"
    );
  }

  try {
    await ensurePlanRequestsSeeded();
    const created = await db.planRequest.create({
      data: {
        id: newItem.id,
        planId: newItem.planId,
        planName: newItem.planName,
        employeeLimit: newItem.employeeLimit,
        basePrice: newItem.basePrice,
        gstAmount: newItem.gstAmount,
        totalAmount: newItem.totalAmount,
        adminName: newItem.adminName,
        adminEmail: newItem.adminEmail,
        adminPhone: newItem.adminPhone,
        companyName: newItem.companyName,
        address: newItem.address,
        attendanceMode: newItem.attendanceMode,
        status: "pending",
        onboarded: false,
      },
    });
    const mapped = mapDbPlanRequest(created);
    const requests = getAllPlanRequests().filter(
      (r) => !(r.adminEmail.toLowerCase() === adminEmail && r.status === "pending")
    );
    requests.unshift(mapped);
    savePlanRequests(requests);
    return mapped;
  } catch (err: any) {
    console.warn("DB unavailable in createPlanRequest (saving locally):", err.message);
    const requests = getAllPlanRequests();
    const filtered = requests.filter((r) => !(r.adminEmail.toLowerCase() === adminEmail && r.status === "pending"));
    filtered.unshift(newItem);
    savePlanRequests(filtered);
    return newItem;
  }
}

export async function approvePlanRequest(requestId: string): Promise<{ success: boolean; item?: PlanRequestItem; error?: string }> {
  await ensurePlanRequestsSeeded();

  let req: PlanRequestItem | undefined;
  try {
    const dbReq = await db.planRequest.findUnique({ where: { id: requestId } });
    if (dbReq) req = mapDbPlanRequest(dbReq);
  } catch (err: any) {
    console.warn("DB lookup warning in approvePlanRequest:", err.message);
  }

  const fileRequests = getAllPlanRequests();
  if (!req) {
    req = fileRequests.find((r) => r.id === requestId);
  }

  if (!req) {
    return { success: false, error: "Plan request not found" };
  }

  if (req.status === "approved" && req.companyId && isUuid(req.companyId)) {
    const { generatedPassword: _omitHash, ...safeItem } = req;
    return { success: true, item: safeItem };
  }

  const emailLower = req.adminEmail.toLowerCase().trim();
  const plainPassword = generateTemporaryPassword();
  const hashedPassword = hashPassword(plainPassword);
  const companyCode =
    req.companyName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 10) + `-${Math.floor(100 + Math.random() * 900)}`;

  let finalCompanyId = req.companyId && isUuid(req.companyId) ? req.companyId : "";

  try {
    let authUserId: string;
    try {
      authUserId = await ensureAuthUser(emailLower);
    } catch (authErr: any) {
      console.warn("ensureAuthUser fallback to generated UUID:", authErr.message);
      authUserId = crypto.randomUUID();
    }

    const admin = await db.adminUser.upsert({
      where: { email: emailLower },
      update: {
        name: req.adminName,
        status: "active",
      },
      create: {
        authUserId,
        name: req.adminName,
        email: emailLower,
        role: "company_admin",
        status: "active",
      },
    });

    const existingCompany = await db.company.findFirst({
      where: { adminEmail: { equals: emailLower, mode: "insensitive" } },
    });

    if (existingCompany) {
      const updatedCompany = await db.company.update({
        where: { id: existingCompany.id },
        data: {
          name: req.companyName,
          adminAuthId: admin.id,
          adminName: req.adminName,
          adminPhone: req.adminPhone,
          address: req.address,
          employeeLimit: req.employeeLimit,
          subscription: "active",
          planId: req.planId,
          attendanceMode: req.attendanceMode || "with_photo",
          generatedPassword: hashedPassword,
          status: "active",
        },
      });
      finalCompanyId = updatedCompany.id;
    } else {
      const createdCompany = await db.company.create({
        data: {
          name: req.companyName,
          companyCode,
          adminAuthId: admin.id,
          adminName: req.adminName,
          adminEmail: emailLower,
          adminPhone: req.adminPhone,
          address: req.address,
          countryCode: "+91",
          employeeLimit: req.employeeLimit,
          // MUST match DB CHECK constraint: 'trial' | 'active' | 'paused' | 'cancelled'
          subscription: "active",
          planId: req.planId,
          attendanceMode: req.attendanceMode || "with_photo",
          generatedPassword: hashedPassword,
          onboarded: Boolean(req.onboarded),
          status: "active",
          officeLatitude: 28.6139,
          officeLongitude: 77.2090,
          officeRadiusMeters: 200,
        },
      });
      finalCompanyId = createdCompany.id;
    }

    const approvedAt = new Date();
    const savedReq = await db.planRequest.upsert({
      where: { id: req.id },
      update: {
        status: "approved",
        generatedPassword: hashedPassword,
        companyId: finalCompanyId,
        approvedAt,
      },
      create: {
        id: req.id,
        planId: req.planId,
        planName: req.planName,
        employeeLimit: req.employeeLimit,
        basePrice: req.basePrice,
        gstAmount: req.gstAmount,
        totalAmount: req.totalAmount,
        adminName: req.adminName,
        adminEmail: emailLower,
        adminPhone: req.adminPhone,
        companyName: req.companyName,
        address: req.address,
        attendanceMode: req.attendanceMode || "with_photo",
        status: "approved",
        generatedPassword: hashedPassword,
        companyId: finalCompanyId,
        approvedAt,
        onboarded: Boolean(req.onboarded),
      },
    });
    req = mapDbPlanRequest(savedReq);
  } catch (err: any) {
    console.error("Prisma DB error during company approval (falling back to local store):", err);
    if (!finalCompanyId) {
      finalCompanyId = `comp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    }
    req.status = "approved";
    req.generatedPassword = hashedPassword;
    req.companyId = finalCompanyId;
    req.approvedAt = new Date().toISOString();
    req.updatedAt = new Date().toISOString();
  }

  // Update local caches (best-effort, storing ONLY hashed password)
  const localCompanies = getLocalCompanies();
  const existingCompIndex = localCompanies.findIndex(
    (c) => (c.adminEmail && c.adminEmail.toLowerCase() === emailLower) || c.id === finalCompanyId
  );
  const companyRecord = {
    id: finalCompanyId,
    name: req.companyName,
    companyCode,
    adminName: req.adminName,
    adminEmail: emailLower,
    adminPhone: req.adminPhone,
    address: req.address,
    countryCode: "+91",
    employeeLimit: req.employeeLimit,
    subscription: "active",
    planId: req.planId,
    attendanceMode: req.attendanceMode,
    generatedPassword: hashedPassword,
    status: "active",
    officeLatitude: 28.6139,
    officeLongitude: 77.2090,
    officeRadiusMeters: 200,
    _count: { employees: 0 },
    createdAt: new Date().toISOString(),
  };

  if (existingCompIndex >= 0) {
    localCompanies[existingCompIndex] = { ...localCompanies[existingCompIndex], ...companyRecord };
  } else {
    localCompanies.push(companyRecord);
  }
  saveLocalCompanies(localCompanies);

  const reqIdx = fileRequests.findIndex((r) => r.id === req!.id);
  if (reqIdx >= 0) {
    fileRequests[reqIdx] = req;
  } else {
    fileRequests.unshift(req);
  }
  savePlanRequests(fileRequests);

  // Return one-time plaintext temporary password to caller for immediate SuperAdmin display/email dispatch
  return { success: true, item: { ...req, generatedPassword: plainPassword } };
}

/**
 * Issues and persists a fresh hashed temporary password for a company/plan request
 * when dispatching credentials via email (e.g. re-sending from Super Admin table).
 */
export async function issueTemporaryPasswordAsync(params: {
  requestId?: string;
  companyId?: string;
  adminEmail?: string;
}): Promise<string> {
  const plainPassword = generateTemporaryPassword();
  const hashedPassword = hashPassword(plainPassword);
  const emailLower = params.adminEmail?.toLowerCase().trim() || "";
  const companyId = params.companyId?.trim() || "";
  const requestId = params.requestId?.trim() || "";

  try {
    if (requestId) {
      await db.planRequest.updateMany({
        where: { id: requestId },
        data: { generatedPassword: hashedPassword },
      });
    }
    if (emailLower) {
      await db.planRequest.updateMany({
        where: { adminEmail: { equals: emailLower, mode: "insensitive" } },
        data: { generatedPassword: hashedPassword },
      });
      await db.company.updateMany({
        where: { adminEmail: { equals: emailLower, mode: "insensitive" } },
        data: { generatedPassword: hashedPassword },
      });
    }
    if (isUuid(companyId)) {
      await db.company.updateMany({
        where: { id: companyId },
        data: { generatedPassword: hashedPassword },
      });
    }
  } catch (err: any) {
    console.warn("DB warning updating issued password hash:", err.message);
  }

  return plainPassword;
}

export async function rejectPlanRequestAsync(
  requestId: string,
  reason?: string
): Promise<{ success: boolean; item?: PlanRequestItem; error?: string }> {
  const rejectionReason = reason || "Declined by Super Admin";
  let item: PlanRequestItem | undefined;

  try {
    const existing = await db.planRequest.findUnique({ where: { id: requestId } });
    if (existing) {
      const updated = await db.planRequest.update({
        where: { id: requestId },
        data: { status: "rejected", rejectionReason },
      });
      item = mapDbPlanRequest(updated);
    }
  } catch (err: any) {
    console.warn("DB warning in rejectPlanRequestAsync:", err.message);
  }

  const requests = getAllPlanRequests();
  const index = requests.findIndex((r) => r.id === requestId);
  if (!item && index === -1) {
    return { success: false, error: "Plan request not found" };
  }

  if (index >= 0) {
    requests[index] = item || {
      ...requests[index],
      status: "rejected",
      rejectionReason,
      updatedAt: new Date().toISOString(),
    };
    item = requests[index];
    savePlanRequests(requests);
  }

  return { success: true, item };
}

export function rejectPlanRequest(requestId: string, reason?: string): { success: boolean; item?: PlanRequestItem; error?: string } {
  const requests = getAllPlanRequests();
  const index = requests.findIndex((r) => r.id === requestId);
  if (index === -1) {
    return { success: false, error: "Plan request not found" };
  }

  const req = requests[index];
  req.status = "rejected";
  req.rejectionReason = reason || "Declined by Super Admin";
  req.updatedAt = new Date().toISOString();

  requests[index] = req;
  savePlanRequests(requests);

  return { success: true, item: req };
}
