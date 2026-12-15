import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { defaultOfficeConfig, getOfficeConfig } from "@/lib/tenant";
import { requireAdminApiContext } from "@/lib/authSession";
import {
  getLocalCompanies,
  saveLocalCompanies,
  getLocalBranches,
  saveLocalBranches,
  upsertLocalBranch,
} from "@/lib/planRequests";

// GET: Fetch office config
export async function GET(request: Request) {
  try {
    const auth = await requireAdminApiContext(request, undefined, "settings_read");
    if (!auth.ok) return auth.response;
    const companyId = auth.companyId;
    const officeConfig = await getOfficeConfig(companyId);

    return NextResponse.json({ success: true, officeConfig });
  } catch (error: any) {
    console.error("Fetch setting error:", error);
    return NextResponse.json({ error: "Failed to fetch configurations" }, { status: 500 });
  }
}

// POST/PUT: Update office config
export async function POST(request: Request) {
  try {
    const auth = await requireAdminApiContext(request, undefined, "settings_update");
    if (!auth.ok) return auth.response;
    const companyId = auth.companyId;
    const body = await request.json();
    const { latitude, longitude, radius } = body;

    if (latitude === undefined || longitude === undefined || radius === undefined) {
      return NextResponse.json({ error: "Latitude, longitude, and radius are required" }, { status: 400 });
    }

    const latNum = Number.isFinite(parseFloat(latitude)) ? parseFloat(latitude) : defaultOfficeConfig.latitude;
    const lngNum = Number.isFinite(parseFloat(longitude)) ? parseFloat(longitude) : defaultOfficeConfig.longitude;
    const radNum = Number.isFinite(parseInt(radius)) ? parseInt(radius) : defaultOfficeConfig.radius;

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(companyId);

    // 1. Update Database Company if UUID
    let dbUpdated = false;
    if (isUuid) {
      try {
        await db.company.update({
          where: { id: companyId },
          data: {
            officeLatitude: latNum,
            officeLongitude: lngNum,
            officeRadiusMeters: radNum,
            locationSaved: true,
          },
        });
        dbUpdated = true;

        // Sync main office branch in DB
        const mainBranch = await db.branch.findFirst({
          where: { companyId, isMainOffice: true },
        });

        if (mainBranch) {
          await db.branch.update({
            where: { id: mainBranch.id },
            data: {
              latitude: latNum,
              longitude: lngNum,
              radiusMeters: radNum,
            },
          });
        } else {
          await db.branch.create({
            data: {
              companyId,
              name: "Head Office",
              address: "Main Office Location",
              latitude: latNum,
              longitude: lngNum,
              radiusMeters: radNum,
              isMainOffice: true,
            },
          });
        }
      } catch (dbErr: any) {
        console.warn("Database company update warning:", dbErr.message);
      }
    }

    // 2. Update local-companies store to persist across refreshes
    try {
      const local = getLocalCompanies();
      const compIdx = local.findIndex((c: any) => c.id === companyId);
      if (compIdx >= 0) {
        local[compIdx].officeLatitude = latNum;
        local[compIdx].officeLongitude = lngNum;
        local[compIdx].officeRadiusMeters = radNum;
        local[compIdx].locationSaved = true;
        saveLocalCompanies(local);
      } else {
        local.push({
          id: companyId,
          officeLatitude: latNum,
          officeLongitude: lngNum,
          officeRadiusMeters: radNum,
          locationSaved: true,
        });
        saveLocalCompanies(local);
      }
    } catch (localErr: any) {
      console.warn("Local companies update warning:", localErr.message);
    }

    // 3. Sync Main Office in local branches store
    try {
      const allLocalBranches = getLocalBranches();
      const mainBranchIndex = allLocalBranches.findIndex(
        (b: any) => b.companyId === companyId && b.isMainOffice
      );
      if (mainBranchIndex >= 0) {
        allLocalBranches[mainBranchIndex].latitude = latNum;
        allLocalBranches[mainBranchIndex].longitude = lngNum;
        allLocalBranches[mainBranchIndex].radiusMeters = radNum;
        allLocalBranches[mainBranchIndex].updatedAt = new Date().toISOString();
        saveLocalBranches(allLocalBranches);
      } else {
        const compBranchIndex = allLocalBranches.findIndex((b: any) => b.companyId === companyId);
        if (compBranchIndex >= 0) {
          allLocalBranches[compBranchIndex].latitude = latNum;
          allLocalBranches[compBranchIndex].longitude = lngNum;
          allLocalBranches[compBranchIndex].radiusMeters = radNum;
          allLocalBranches[compBranchIndex].isMainOffice = true;
          allLocalBranches[compBranchIndex].updatedAt = new Date().toISOString();
          saveLocalBranches(allLocalBranches);
        } else {
          upsertLocalBranch({
            id: crypto.randomUUID(),
            companyId,
            name: "Main Office",
            address: "Main Office Location",
            latitude: latNum,
            longitude: lngNum,
            radiusMeters: radNum,
            isMainOffice: true,
          });
        }
      }
    } catch (branchErr: any) {
      console.warn("Local branch sync warning:", branchErr.message);
    }

    return NextResponse.json({
      success: true,
      locationSaved: true,
      config: {
        latitude: latNum,
        longitude: lngNum,
        radius: radNum,
        locationSaved: true,
      },
    });
  } catch (error: any) {
    console.error("Update settings error:", error);
    return NextResponse.json({ error: "Failed to save office configurations", details: error.message }, { status: 500 });
  }
}
