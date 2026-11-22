import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCompanyIdFromRequest } from "@/lib/tenant";
import { uploadCompanyLogo } from "@/lib/storage";
import { getLocalCompanies, saveLocalCompanies, getAllPlanRequests, savePlanRequests } from "@/lib/planRequests";

export async function POST(request: Request) {
  try {
    const companyId = await getCompanyIdFromRequest(request);
    
    if (!companyId) {
      return NextResponse.json({ error: "Unauthorized or missing company context" }, { status: 401 });
    }

    const body = await request.json();
    const { logo } = body;

    if (!logo) {
      return NextResponse.json({ error: "Missing logo data" }, { status: 400 });
    }

    // Upload to Cloudinary / Supabase / Local storage
    const logoUrl = await uploadCompanyLogo(companyId, logo);

    // 1. Update in local companies store
    try {
      const local = getLocalCompanies();
      const compIdx = local.findIndex((c: any) => c.id === companyId);
      if (compIdx >= 0) {
        local[compIdx].logoUrl = logoUrl;
        saveLocalCompanies(local);
      }
    } catch (e) {
      console.warn("Failed to update local-companies with logoUrl:", e);
    }

    // 2. Update in plan requests store
    try {
      const requests = getAllPlanRequests();
      const reqIdx = requests.findIndex((r: any) => r.companyId === companyId);
      if (reqIdx >= 0) {
        (requests[reqIdx] as any).logoUrl = logoUrl;
        savePlanRequests(requests);
      }
    } catch (e) {
      console.warn("Failed to update plan-requests with logoUrl:", e);
    }

    // 3. Save url to DB Company record if valid UUID
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(companyId);
    if (isUuid) {
      try {
        await db.company.update({
          where: { id: companyId },
          data: { logoUrl },
        });
      } catch (dbErr: any) {
        console.warn("Database company logo update warning (saved to local cache):", dbErr.message);
      }
    }

    return NextResponse.json({
      success: true,
      logoUrl,
    });
  } catch (error: any) {
    console.error("Upload company logo API error:", error);
    return NextResponse.json({ error: "Failed to upload company logo", details: error.message }, { status: 500 });
  }
}
