import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthenticatedSession, resolveAuthorizedCompany } from "@/lib/authSession";

function csvEscape(val: unknown): string {
  let str = String(val ?? "");
  // Neutralize CSV formula injection (=, +, -, @, tab, CR)
  if (/^[\t\r\n]*[=+\-@]/.test(str) || str.startsWith("\t") || str.startsWith("\r")) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: Request) {
  try {
    // 1. Validate cryptographically signed server-side session (NEVER trust headers or unsigned cookies)
    const session = await getAuthenticatedSession(request);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Verify role permissions
    if (session.role !== "ADMIN" && session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 3. Resolve & authorize company membership BEFORE executing any protected DB query
    const { searchParams } = new URL(request.url);
    const exportFormat = searchParams.get("export");
    const requestedCompanyId = searchParams.get("companyId") || request.headers.get("x-company-id");

    const authz = await resolveAuthorizedCompany(
      session,
      requestedCompanyId,
      exportFormat === "csv" ? "privacy_export_csv" : "privacy_dashboard_view"
    );

    if (!authz.ok) {
      return NextResponse.json({ error: authz.error }, { status: authz.status });
    }

    const authorizedCompanyId = authz.companyId;

    // 4. Fetch authorized company record
    const company = await db.company.findUnique({
      where: { id: authorizedCompanyId },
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

    // 5. Tenant-scoped CSV export (omits raw selfie image URLs)
    if (exportFormat === "csv") {
      const records = await db.attendanceRecord.findMany({
        where: { companyId: authorizedCompanyId },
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

    // 6. Strictly tenant-scoped policy acceptance lookup (bound to authorizedCompanyId & its linked planRequestId only)
    const linkedPlanRequests = await db.planRequest.findMany({
      where: { companyId: authorizedCompanyId },
      select: { id: true },
    });
    const linkedPlanRequestIds = linkedPlanRequests.map((r) => r.id);

    const acceptances = await db.policyAcceptance.findMany({
      where: {
        OR: [
          { companyId: authorizedCompanyId },
          ...(linkedPlanRequestIds.length > 0 ? [{ planRequestId: { in: linkedPlanRequestIds } }] : []),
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
      db.employee.count({ where: { companyId: authorizedCompanyId } }),
      db.employee.count({
        where: { companyId: authorizedCompanyId, employeeNoticeProvidedAt: { not: null } },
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
    return NextResponse.json({ error: "Failed to load privacy & data dashboard" }, { status: 500 });
  }
}
