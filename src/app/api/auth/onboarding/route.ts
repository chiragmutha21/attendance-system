import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { uploadCompanyLogo } from "@/lib/storage";
import { isUuid } from "@/lib/planRequests";
import { recordPolicyAcceptances } from "@/lib/policyAcceptance";
import {
  computePasswordVersion,
  getAuthenticatedSession,
  setSignedSessionCookie,
} from "@/lib/authSession";

export async function POST(request: Request) {
  try {
    // 1. Require verified server-side session
    const session = await getAuthenticatedSession(request);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const email = session.email.toLowerCase().trim();
    const authUserId = session.userId || null;

    if (body.organizationDeclarationAccepted !== true) {
      return NextResponse.json(
        { error: "Organization privacy & lawful basis declaration must be confirmed before completing setup." },
        { status: 400 }
      );
    }

    // 2. Verify authoritative PostgreSQL eligibility (prevent approval bypass through onboarding)
    let existingCompany = null;
    let latestPlanReq = null;
    try {
      [existingCompany, latestPlanReq] = await Promise.all([
        db.company.findFirst({
          where: {
            ...(session.companyId && isUuid(session.companyId)
              ? { id: session.companyId, adminEmail: { equals: email, mode: "insensitive" } }
              : { adminEmail: { equals: email, mode: "insensitive" } }),
          },
        }),
        db.planRequest.findFirst({
          where: { adminEmail: { equals: email, mode: "insensitive" } },
          orderBy: { createdAt: "desc" },
        }),
      ]);
    } catch (dbErr: any) {
      console.error("Database unavailable during onboarding eligibility check:", dbErr.message);
      return NextResponse.json(
        { error: "Service temporarily unavailable. Please try again shortly." },
        { status: 503 }
      );
    }

    // Reject suspended/inactive companies
    if (existingCompany && existingCompany.status !== "active") {
      return NextResponse.json(
        { error: "Your organization account is inactive or suspended." },
        { status: 403 }
      );
    }

    // Must have either an existing active company OR a Super-Admin-approved plan request
    if (!existingCompany && (!latestPlanReq || latestPlanReq.status !== "approved")) {
      return NextResponse.json(
        {
          error:
            latestPlanReq?.status === "rejected"
              ? "Your subscription request was declined and is not eligible for onboarding."
              : "Your subscription request must be approved by the Super Admin before onboarding.",
        },
        { status: 403 }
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

    const latNum = Number.isFinite(parseFloat(latitude)) ? parseFloat(latitude) : 28.6139;
    const lngNum = Number.isFinite(parseFloat(longitude)) ? parseFloat(longitude) : 77.209;
    const radiusNum = Number.isFinite(parseInt(radius, 10)) ? parseInt(radius, 10) : 200;
    const validAttendanceMode =
      attendanceMode === "without_photo" || attendanceMode === "with_photo"
        ? attendanceMode
        : existingCompany?.attendanceMode || latestPlanReq?.attendanceMode || "with_photo";
    const validGeofenceMode = geofenceMode === "flexible" ? "flexible" : "strict";
    const validShiftStandard = typeof shiftStandard === "string" && shiftStandard.trim() ? shiftStandard.trim() : "8_hours";

    // Upload logo before transaction if provided (external storage)
    let logoUrl: string | null = null;
    if (logo && typeof logo === "string" && (existingCompany?.id || latestPlanReq?.companyId)) {
      try {
        logoUrl = await uploadCompanyLogo(existingCompany?.id || latestPlanReq!.companyId!, logo);
      } catch (err) {
        console.warn("Logo upload warning during onboarding (continuing without logo):", err);
      }
    }

    // 3. Atomic transaction: update/create company (using ONLY approved entitlements) +
    //    mark plan request onboarded + record mandatory organization declaration.
    //    If policy acceptance recording fails, onboarding rolls back completely.
    const result = await db.$transaction(async (tx) => {
      let finalCompany;

      if (existingCompany) {
        finalCompany = await tx.company.update({
          where: { id: existingCompany.id },
          data: {
            name: (name || "").trim() || existingCompany.name,
            adminName: (adminName || "").trim() || existingCompany.adminName,
            adminPhone: (adminPhone || "").trim() || existingCompany.adminPhone,
            officeLatitude: latNum,
            officeLongitude: lngNum,
            officeRadiusMeters: radiusNum,
            address: address !== undefined ? String(address).trim() : existingCompany.address,
            attendanceMode: validAttendanceMode,
            geofenceMode: validGeofenceMode,
            shiftStandard: validShiftStandard,
            onboarded: true,
            locationSaved: true,
            ...(logoUrl ? { logoUrl } : {}),
          },
        });
      } else {
        // Guaranteed latestPlanReq is approved here — derive commercial entitlements strictly from approved planReq
        const approvedReq = latestPlanReq!;
        const companyCode =
          ((name || approvedReq.companyName || "company")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "")
            .slice(0, 10) || "company") + `-${Math.floor(100 + Math.random() * 900)}`;

        finalCompany = await tx.company.create({
          data: {
            name: (name || "").trim() || approvedReq.companyName,
            companyCode,
            adminName: (adminName || "").trim() || approvedReq.adminName,
            adminEmail: email,
            adminPhone: (adminPhone || "").trim() || approvedReq.adminPhone,
            countryCode: "+91",
            employeeLimit: approvedReq.employeeLimit,
            subscription: "active",
            planId: approvedReq.planId,
            attendanceMode: validAttendanceMode,
            geofenceMode: validGeofenceMode,
            shiftStandard: validShiftStandard,
            generatedPassword: approvedReq.generatedPassword || null,
            onboarded: true,
            locationSaved: true,
            status: "active",
            officeLatitude: latNum,
            officeLongitude: lngNum,
            officeRadiusMeters: radiusNum,
            address: address !== undefined ? String(address).trim() : approvedReq.address,
            ...(logoUrl ? { logoUrl } : {}),
          },
        });
      }

      if (latestPlanReq) {
        await tx.planRequest.update({
          where: { id: latestPlanReq.id },
          data: {
            companyId: finalCompany.id,
            companyName: finalCompany.name,
            adminName: finalCompany.adminName,
            adminPhone: finalCompany.adminPhone,
            address: finalCompany.address || "",
            attendanceMode: validAttendanceMode,
            onboarded: true,
          },
        });
      }

      // Mandatory append-only organization lawful-basis declaration inside the SAME transaction
      await recordPolicyAcceptances({
        tx,
        companyId: finalCompany.id,
        planRequestId: latestPlanReq?.id || null,
        userId: authUserId,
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

      return finalCompany;
    });

    const response = NextResponse.json({
      success: true,
      companyId: result.id,
      onboarded: true,
    });

    setSignedSessionCookie(response, {
      email,
      role: session.role,
      companyId: result.id,
      userId: authUserId,
      pwdVer: computePasswordVersion(result.generatedPassword || latestPlanReq?.generatedPassword),
    });

    response.cookies.set("admin_onboarded", "true", {
      path: "/",
      maxAge: 31536000,
      sameSite: "lax",
    });

    return response;
  } catch (error: any) {
    console.error("Onboarding error:", error);
    return NextResponse.json(
      { error: "Unable to complete company onboarding. Please try again." },
      { status: 503 }
    );
  }
}
