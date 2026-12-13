import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { getSupabaseServerClient } from "@/lib/supabaseServer";
import { uploadCompanyLogo } from "@/lib/storage";
import { 
  getLocalCompanies, 
  saveLocalCompanies, 
  getAllPlanRequests, 
  savePlanRequests,
  findPlanRequestByEmailAsync,
  isUuid
} from "@/lib/planRequests";
import { recordPolicyAcceptances } from "@/lib/policyAcceptance";

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();

    const cookieStore = await cookies();
    const cookieAdminEmail = cookieStore.get("admin_email")?.value;
    const cookieCompanyId = cookieStore.get("admin_company_id")?.value;
    const headerAdminEmail = request.headers.get("x-admin-email");
    const headerCompanyId = request.headers.get("x-company-id");

    const body = await request.json();

    let email = (
      headerAdminEmail ||
      cookieAdminEmail ||
      body.adminEmail ||
      ""
    ).toLowerCase().trim();

    let targetCompanyId = headerCompanyId || cookieCompanyId || body.companyId || "";
    let authUserId = "";

    // If Supabase token provided, attempt verification
    if (token && token !== "local-admin-token") {
      try {
        const supabase = getSupabaseServerClient();
        const { data, error } = await supabase.auth.getUser(token);
        if (!error && data.user?.email) {
          email = data.user.email.toLowerCase().trim();
          authUserId = data.user.id;
        }
      } catch (authErr) {
        console.warn("Supabase token verification fallback in onboarding:", authErr);
      }
    }

    if (!email) {
      return NextResponse.json({ error: "Admin email is required to complete onboarding" }, { status: 400 });
    }

    if (body.organizationDeclarationAccepted !== true) {
      return NextResponse.json(
        { error: "Organization privacy & lawful basis declaration must be confirmed before completing setup." },
        { status: 400 }
      );
    }

    const {
      name,
      adminName,
      adminPhone,
      latitude,
      longitude,
      radius,
      logo,
      address,
      attendanceMode,
      geofenceMode,
      shiftStandard,
    } = body;

    const latNum = parseFloat(latitude) || 28.6139;
    const lngNum = parseFloat(longitude) || 77.2090;
    const radiusNum = parseInt(radius) || 200;

    let logoUrl: string | null = null;
    if (logo && targetCompanyId) {
      try {
        logoUrl = await uploadCompanyLogo(targetCompanyId, logo);
      } catch (err) {
        console.warn("Failed to upload company logo:", err);
      }
    }

    const existingPlanReq = await findPlanRequestByEmailAsync(email);

    // 1. Update in Database if available
    try {
      let dbCompany = null;
      if (isUuid(targetCompanyId)) {
        dbCompany = await db.company.findUnique({ where: { id: targetCompanyId } });
      }
      if (!dbCompany) {
        dbCompany = await db.company.findFirst({
          where: { adminEmail: { equals: email, mode: "insensitive" } },
        });
      }

      if (dbCompany) {
        targetCompanyId = dbCompany.id;
        if (logo && !logoUrl) {
          try {
            logoUrl = await uploadCompanyLogo(targetCompanyId, logo);
          } catch (e) {}
        }

        await db.company.update({
          where: { id: targetCompanyId },
          data: {
            name: name || dbCompany.name,
            adminName: adminName || dbCompany.adminName,
            adminPhone: adminPhone || dbCompany.adminPhone,
            officeLatitude: latNum,
            officeLongitude: lngNum,
            officeRadiusMeters: radiusNum,
            address: address || dbCompany.address,
            attendanceMode: attendanceMode || dbCompany.attendanceMode,
            geofenceMode: geofenceMode || dbCompany.geofenceMode,
            shiftStandard: shiftStandard || dbCompany.shiftStandard,
            onboarded: true,
            locationSaved: true,
            ...(logoUrl ? { logoUrl } : {}),
          },
        });
      } else {
        // Create new company in DB
        const companyCode =
          (name || "company")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "")
            .slice(0, 10) + `-${Math.floor(100 + Math.random() * 900)}`;

        const created = await db.company.create({
          data: {
            name: name || existingPlanReq?.companyName || "My Company",
            companyCode,
            adminName: adminName || existingPlanReq?.adminName || "Admin",
            adminEmail: email,
            adminPhone: adminPhone || existingPlanReq?.adminPhone || "+919999999999",
            countryCode: "+91",
            employeeLimit: existingPlanReq?.employeeLimit || 50,
            subscription: "active",
            planId: existingPlanReq?.planId || "plan-b",
            attendanceMode: attendanceMode || existingPlanReq?.attendanceMode || "with_photo",
            geofenceMode: geofenceMode || "strict",
            shiftStandard: shiftStandard || "8_hours",
            generatedPassword: existingPlanReq?.generatedPassword || null,
            onboarded: true,
            locationSaved: true,
            status: "active",
            officeLatitude: latNum,
            officeLongitude: lngNum,
            officeRadiusMeters: radiusNum,
            address: address || existingPlanReq?.address || "",
            ...(logoUrl ? { logoUrl } : {}),
          },
        });
        targetCompanyId = created.id;
      }

      // Sync onboarding state in DB plan_requests
      await db.planRequest.updateMany({
        where: { adminEmail: { equals: email, mode: "insensitive" } },
        data: {
          companyId: targetCompanyId,
          ...(name ? { companyName: name } : {}),
          ...(adminName ? { adminName } : {}),
          ...(adminPhone ? { adminPhone } : {}),
          ...(address !== undefined ? { address } : {}),
          ...(attendanceMode ? { attendanceMode } : {}),
          onboarded: true,
        },
      });
    } catch (dbErr: any) {
      console.warn("Database unavailable during onboarding save (using local sync):", dbErr.message);
    }

    if (!targetCompanyId) {
      targetCompanyId = `comp_${Date.now()}`;
    }

    // 2. Update local companies store
    const localCompanies = getLocalCompanies();
    const existingIdx = localCompanies.findIndex(
      (c) => (targetCompanyId && c.id === targetCompanyId) || (c.adminEmail && c.adminEmail.toLowerCase() === email)
    );

    if (existingIdx !== -1) {
      localCompanies[existingIdx] = {
        ...localCompanies[existingIdx],
        name: name || localCompanies[existingIdx].name,
        adminName: adminName || localCompanies[existingIdx].adminName,
        adminPhone: adminPhone || localCompanies[existingIdx].adminPhone,
        officeLatitude: latNum,
        officeLongitude: lngNum,
        officeRadiusMeters: radiusNum,
        address: address || localCompanies[existingIdx].address,
        attendanceMode: attendanceMode || localCompanies[existingIdx].attendanceMode,
        geofenceMode: geofenceMode || "strict",
        shiftStandard: shiftStandard || "8_hours",
        ...(logoUrl ? { logoUrl } : {}),
        onboarded: true,
        updatedAt: new Date().toISOString(),
      };
    } else {
      localCompanies.push({
        id: targetCompanyId,
        name: name || "My Company",
        companyCode: "01",
        adminName: adminName || "Admin",
        adminEmail: email,
        adminPhone: adminPhone || "+919999999999",
        countryCode: "+91",
        employeeLimit: 50,
        status: "active",
        officeLatitude: latNum,
        officeLongitude: lngNum,
        officeRadiusMeters: radiusNum,
        address: address || "",
        attendanceMode: attendanceMode || "with_photo",
        geofenceMode: geofenceMode || "strict",
        shiftStandard: shiftStandard || "8_hours",
        ...(logoUrl ? { logoUrl } : {}),
        onboarded: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    saveLocalCompanies(localCompanies);

    // 3. Mark plan request as onboarded
    const planRequests = getAllPlanRequests();
    const planIdx = planRequests.findIndex((r) => r.adminEmail.toLowerCase() === email);
    if (planIdx !== -1) {
      planRequests[planIdx] = {
        ...planRequests[planIdx],
        companyId: targetCompanyId,
        companyName: name || planRequests[planIdx].companyName,
        adminName: adminName || planRequests[planIdx].adminName,
        adminPhone: adminPhone || planRequests[planIdx].adminPhone,
        address: address || planRequests[planIdx].address,
        attendanceMode: attendanceMode || planRequests[planIdx].attendanceMode,
        onboarded: true,
        updatedAt: new Date().toISOString(),
      };
      savePlanRequests(planRequests);
    }

    // Record append-only organization lawful-basis declaration
    await recordPolicyAcceptances({
      companyId: targetCompanyId,
      planRequestId: existingPlanReq?.id || null,
      userId: authUserId || null,
      actorEmail: email,
      acceptanceSource: "company_onboarding",
      request,
      entries: [
        {
          policyType: "organization_lawful_basis_declaration",
          acceptanceType: "organization_declaration",
        },
      ],
    });

    const response = NextResponse.json({
      success: true,
      companyId: targetCompanyId,
      onboarded: true,
    });

    response.cookies.set("admin_onboarded", "true", {
      path: "/",
      maxAge: 31536000,
      sameSite: "lax",
    });

    response.cookies.set("admin_company_id", targetCompanyId, {
      path: "/",
      maxAge: 31536000,
      sameSite: "lax",
    });

    return response;
  } catch (error: any) {
    console.error("Onboarding error:", error);
    return NextResponse.json({ error: "Failed to complete onboarding", details: error.message }, { status: 500 });
  }
}
