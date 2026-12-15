import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { findPlanRequestByEmailAsync } from "@/lib/planRequests";
import { getAuthenticatedSession, resolveAuthorizedCompany } from "@/lib/authSession";

export async function GET(request: Request) {
  try {
    // 1. Validate server-side signed session or Supabase Bearer token
    const session = await getAuthenticatedSession(request);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.role === "SUPER_ADMIN") {
      return NextResponse.json({
        success: true,
        user: { email: session.email, name: "Super Admin" },
        role: "SUPER_ADMIN",
        companyId: null,
        needsOnboarding: false,
      });
    }

    const planReq = await findPlanRequestByEmailAsync(session.email);
    const company = await db.company.findFirst({
      where: {
        adminEmail: { equals: session.email, mode: "insensitive" },
      },
      select: {
        id: true,
        name: true,
        adminName: true,
        adminEmail: true,
        adminPhone: true,
        address: true,
        logoUrl: true,
        attendanceMode: true,
        geofenceMode: true,
        shiftStandard: true,
        planId: true,
        employeeLimit: true,
        subscription: true,
        status: true,
        onboarded: true,
        locationSaved: true,
        officeLatitude: true,
        officeLongitude: true,
        officeRadiusMeters: true,
      },
    });

    if (!company && !planReq) {
      return NextResponse.json({ error: "No organization profile found for this account." }, { status: 404 });
    }

    const isOnboarded = Boolean(company?.onboarded || planReq?.onboarded);
    const companyId = company?.id || planReq?.companyId || session.companyId || "";
    const companyName = company?.name || planReq?.companyName || "My Company";

    return NextResponse.json({
      success: true,
      user: {
        email: session.email,
        name: company?.adminName || planReq?.adminName || "Admin",
      },
      role: "ADMIN",
      companyId,
      company: company || {
        id: companyId,
        name: companyName,
        status: "active",
      },
      needsOnboarding: !isOnboarded,
    });
  } catch (error: any) {
    console.error("Auth profile GET error:", error);
    return NextResponse.json({ error: "Failed to load profile" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    // 1. Validate server-side signed session
    const session = await getAuthenticatedSession(request);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { companyId, name, adminName, adminPhone, address, attendanceMode } = body;

    // 2. Verify company authorization
    const authz = await resolveAuthorizedCompany(session, companyId, "profile_update");
    if (!authz.ok) {
      return NextResponse.json({ error: authz.error }, { status: authz.status });
    }

    const authorizedCompanyId = authz.companyId;
    const updateData: any = {};
    if (name) updateData.name = name.trim();
    if (adminName) updateData.adminName = adminName.trim();
    if (adminPhone) updateData.adminPhone = adminPhone.trim();
    if (address !== undefined) updateData.address = address.trim();
    if (attendanceMode === "with_photo" || attendanceMode === "without_photo") {
      updateData.attendanceMode = attendanceMode;
    }

    const updatedComp = await db.company.update({
      where: { id: authorizedCompanyId },
      data: updateData,
      select: {
        id: true,
        name: true,
        adminName: true,
        adminEmail: true,
        adminPhone: true,
        address: true,
        attendanceMode: true,
        status: true,
      },
    });

    await db.adminUser.updateMany({
      where: { email: { equals: updatedComp.adminEmail, mode: "insensitive" } },
      data: { ...(adminName ? { name: adminName.trim() } : {}) },
    });

    await db.planRequest.updateMany({
      where: { companyId: authorizedCompanyId },
      data: {
        ...(name ? { companyName: name.trim() } : {}),
        ...(adminName ? { adminName: adminName.trim() } : {}),
        ...(adminPhone ? { adminPhone: adminPhone.trim() } : {}),
        ...(address !== undefined ? { address: address.trim() } : {}),
        ...(updateData.attendanceMode ? { attendanceMode: updateData.attendanceMode } : {}),
      },
    });

    return NextResponse.json({
      success: true,
      message: "Company profile updated successfully",
      company: updatedComp,
    });
  } catch (error: any) {
    console.error("Profile update error:", error);
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }
}
