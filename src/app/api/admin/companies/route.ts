import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { companySchema, formatZodError } from "@/lib/validation";
import { DEFAULT_COMPANY_ID, ensureAuthUser } from "@/lib/tenant";
import { checkDuplicateRegistrationAsync } from "@/lib/planRequests";
import { getAuthenticatedSession } from "@/lib/authSession";

export async function GET(request: Request) {
  try {
    // 1. Require verified server-side session
    const session = await getAuthenticatedSession(request);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formatCompany = (c: any) => {
      const lat = c.officeLatitude;
      const lng = c.officeLongitude;
      const isSaved =
        c.locationSaved === true ||
        (lat !== null && lat !== undefined && !(lat === 28.6139 && (lng === 77.209 || lng === 77.2090)));

      return {
        ...c,
        locationSaved: isSaved,
        attendanceMode: c.attendanceMode || "with_photo",
      };
    };

    const companySelect = {
      id: true,
      name: true,
      companyCode: true,
      adminName: true,
      adminEmail: true,
      adminPhone: true,
      logoUrl: true,
      address: true,
      countryCode: true,
      employeeLimit: true,
      subscription: true,
      planId: true,
      attendanceMode: true,
      geofenceMode: true,
      shiftStandard: true,
      onboarded: true,
      locationSaved: true,
      status: true,
      officeLatitude: true,
      officeLongitude: true,
      officeRadiusMeters: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: { employees: true },
      },
    };

    if (session.role === "SUPER_ADMIN") {
      const companies = await db.company.findMany({
        select: companySelect,
        orderBy: { createdAt: "asc" },
      });
      return NextResponse.json({ success: true, companies: companies.map(formatCompany) });
    }

    // Strict Tenant Isolation: regular ADMIN receives ONLY their own verified company
    const companies = await db.company.findMany({
      where: {
        adminEmail: { equals: session.email, mode: "insensitive" },
      },
      select: companySelect,
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({ success: true, companies: companies.map(formatCompany) });
  } catch (error: any) {
    console.error("GET /api/admin/companies error:", error);
    return NextResponse.json({ error: "Failed to fetch companies" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getAuthenticatedSession(request);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden: Super Admin access required" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = companySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const {
      name,
      adminName,
      adminEmail,
      adminPhone,
      countryCode,
      employeeLimit,
      subscription,
      status,
      latitude,
      longitude,
      radius,
      address,
    } = parsed.data;

    const duplicateCheck = await checkDuplicateRegistrationAsync(adminEmail, adminPhone);
    if (duplicateCheck.duplicate) {
      return NextResponse.json(
        { error: duplicateCheck.message || "Email or mobile number is already registered.", field: duplicateCheck.field },
        { status: 409 }
      );
    }

    const authUserId = await ensureAuthUser(adminEmail);

    const company = await db.$transaction(async (tx) => {
      const companyCode =
        name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10) +
        `-${Math.floor(100 + Math.random() * 900)}`;

      const createdCompany = await tx.company.create({
        data: {
          name,
          companyCode,
          adminName,
          adminEmail: adminEmail.toLowerCase(),
          adminPhone,
          countryCode,
          employeeLimit,
          subscription,
          status,
          officeLatitude: latitude,
          officeLongitude: longitude,
          officeRadiusMeters: radius,
          address,
        },
      });

      const admin = await tx.adminUser.upsert({
        where: { email: adminEmail.toLowerCase() },
        update: {
          authUserId,
          name: adminName,
          role: "COMPANY_ADMIN",
          status: "active",
        },
        create: {
          authUserId,
          name: adminName,
          email: adminEmail.toLowerCase(),
          role: "COMPANY_ADMIN",
          status: "active",
        },
      });

      await tx.company.update({
        where: { id: createdCompany.id },
        data: { adminAuthId: admin.id },
      });

      return createdCompany;
    });

    console.info(`[AUDIT][SUPER_ADMIN] action=create_company actor=${session.email} companyId=${company.id} at=${new Date().toISOString()}`);

    return NextResponse.json({ success: true, company });
  } catch (error: any) {
    console.error("Create company error:", error);
    return NextResponse.json({ error: "Failed to create company" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getAuthenticatedSession(request);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden: Super Admin access required" }, { status: 403 });
    }

    const body = await request.json();
    const { id, employeeLimit, subscription, status } = body;

    if (!id) {
      return NextResponse.json({ error: "Company ID is required" }, { status: 400 });
    }

    const limit = Number(employeeLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 10000) {
      return NextResponse.json({ error: "Employee limit must be between 1 and 10000" }, { status: 400 });
    }

    if (!["trial", "active", "paused", "cancelled"].includes(subscription)) {
      return NextResponse.json({ error: "Invalid subscription status" }, { status: 400 });
    }

    if (!["active", "inactive"].includes(status)) {
      return NextResponse.json({ error: "Invalid company status" }, { status: 400 });
    }

    const company = await db.company.update({
      where: { id },
      data: {
        employeeLimit: limit,
        subscription,
        status,
      },
    });

    console.info(`[AUDIT][SUPER_ADMIN] action=update_company actor=${session.email} companyId=${id} at=${new Date().toISOString()}`);

    return NextResponse.json({ success: true, company });
  } catch (error: any) {
    console.error("Update company error:", error);
    return NextResponse.json({ error: "Failed to update company" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getAuthenticatedSession(request);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden: Super Admin access required" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Company ID is required" }, { status: 400 });
    }

    if (id === DEFAULT_COMPANY_ID) {
      return NextResponse.json({ error: "Default demo company cannot be deleted" }, { status: 400 });
    }

    await db.company.delete({
      where: { id },
    });

    console.info(`[AUDIT][SUPER_ADMIN] action=delete_company actor=${session.email} companyId=${id} at=${new Date().toISOString()}`);

    return NextResponse.json({ success: true, message: "Company deleted successfully" });
  } catch (error: any) {
    console.error("Delete company error:", error);
    return NextResponse.json({ error: "Failed to delete company" }, { status: 500 });
  }
}
