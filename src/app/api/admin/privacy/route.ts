import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { getCompanyIdFromRequest } from "@/lib/tenant";
import { isUuid } from "@/lib/planRequests";

function csvEscape(val: unknown): string {
  const str = String(val ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: Request) {
  try {
    const cookieStore = await cookies();
    const localSession = cookieStore.get("local_admin_session")?.value;
    const superAdminSession = cookieStore.get("super_admin_session")?.value;
    const cookieEmail = (cookieStore.get("admin_email")?.value || "").toLowerCase().trim();
    const headerEmail = (request.headers.get("x-admin-email") || "").toLowerCase().trim();
    const effectiveEmail = headerEmail || cookieEmail;

    if (!localSession && !superAdminSession && !effectiveEmail) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const companyId = await getCompanyIdFromRequest(request);
    if (!companyId || !isUuid(companyId)) {
      return NextResponse.json({ error: "Valid company context required" }, { status: 400 });
    }

    const company = await db.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        adminEmail: true,
        subscription: true,
        planId: true,
        employeeLimit: true,
        attendanceMode: true,
        geofenceMode: true,
        officeRadiusMeters: true,
        status: true,
        createdAt: true,
      },
    });

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    // Enforce tenant isolation for non-superadmin users
    const isSuperAdmin = Boolean(superAdminSession || localSession === "superadmin");
    if (
      !isSuperAdmin &&
      effectiveEmail &&
      effectiveEmail !== "admin@example.com" &&
      company.adminEmail.toLowerCase().trim() !== effectiveEmail
    ) {
      return NextResponse.json({ error: "Forbidden: cross-organization access denied" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const exportFormat = searchParams.get("export");

    if (exportFormat === "csv") {
      const records = await db.attendanceRecord.findMany({
        where: { companyId },
        orderBy: { checkInTime: "desc" },
        select: {
          employeeId: true,
          employeeName: true,
          type: true,
          status: true,
          branchName: true,
          checkInTime: true,
          timezone: true,
          distanceFromOffice: true,
          distanceFromBranch: true,
          accuracy: true,
        },
      });

      const header = [
        "Employee ID",
        "Employee Name",
        "Type",
        "Status",
        "Branch",
        "Timestamp (ISO)",
        "Timezone",
        "Distance (m)",
        "GPS Accuracy (m)",
      ].join(",");

      const lines = records.map((r) =>
        [
          csvEscape(r.employeeId),
          csvEscape(r.employeeName),
          csvEscape(r.type),
          csvEscape(r.status),
          csvEscape(r.branchName || "Main Office"),
          csvEscape(r.checkInTime.toISOString()),
          csvEscape(r.timezone),
          csvEscape(Math.round(r.distanceFromBranch ?? r.distanceFromOffice ?? 0)),
          csvEscape(Math.round(r.accuracy ?? 0)),
        ].join(",")
      );

      const csvBody = [header, ...lines].join("\r\n");
      const safeName = company.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "company";

      return new NextResponse(csvBody, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${safeName}-attendance-export.csv"`,
        },
      });
    }

    const planReq = await db.planRequest.findFirst({
      where: {
        OR: [
          { companyId },
          { adminEmail: { equals: company.adminEmail, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });

    const acceptances = await db.policyAcceptance.findMany({
      where: {
        OR: [
          { companyId },
          ...(planReq ? [{ planRequestId: planReq.id }] : []),
          { actorEmail: { equals: company.adminEmail, mode: "insensitive" } },
        ],
      },
      orderBy: { acceptedAt: "desc" },
      select: {
        id: true,
        policyType: true,
        policyVersion: true,
        acceptedAt: true,
        acceptanceSource: true,
        acceptanceType: true,
      },
    });

    const [totalEmployees, noticedEmployees] = await Promise.all([
      db.employee.count({ where: { companyId } }),
      db.employee.count({
        where: { companyId, employeeNoticeProvidedAt: { not: null } },
      }),
    ]);

    return NextResponse.json({
      success: true,
      company,
      acceptances,
      noticeSummary: {
        totalEmployees,
        noticedEmployees,
      },
    });
  } catch (err: any) {
    console.error("Admin privacy API error:", err);
    return NextResponse.json({ error: "Failed to load privacy & data dashboard", details: err.message }, { status: 500 });
  }
}
