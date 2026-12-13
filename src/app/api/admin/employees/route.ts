import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { employeeSchema, formatZodError, normalizeEmployeeInput } from "@/lib/validation";
import { getCompanyIdFromRequest } from "@/lib/tenant";
import { uploadFaceImage } from "@/lib/storage";
import { getLocalEmployees, addLocalEmployee, saveLocalEmployees } from "@/lib/localEmployees";
import { findPlanRequestByCompanyIdAsync, getLocalCompanies, isUuid, normalizePhoneDigits } from "@/lib/planRequests";

// GET: List all employees
export async function GET(request: Request) {
  let companyId = "";
  try {
    companyId = await getCompanyIdFromRequest(request);
  } catch {
    const { searchParams } = new URL(request.url);
    companyId = searchParams.get("companyId") || request.headers.get("x-company-id") || "00000000-0000-0000-0000-000000000000";
  }

  try {
    const employees = await db.employee.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
    });

    const localEmps = getLocalEmployees(companyId);
    if (employees.length === 0 && localEmps.length > 0) {
      return NextResponse.json({ success: true, employees: localEmps });
    }

    return NextResponse.json({ success: true, employees });
  } catch (error: any) {
    console.warn("Database connection unavailable, returning local employees list:", error.message);
    const localEmps = getLocalEmployees(companyId);
    return NextResponse.json({ success: true, employees: localEmps });
  }
}

// POST: Create a new employee
export async function POST(request: Request) {
  let companyId = "";
  try {
    companyId = await getCompanyIdFromRequest(request);
  } catch {
    const { searchParams } = new URL(request.url);
    companyId = searchParams.get("companyId") || request.headers.get("x-company-id") || "00000000-0000-0000-0000-000000000000";
  }

  try {
    const body = await request.json();
    const parsed = employeeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const { employeeId, fullName, mobileNumber, department, role, status, registeredFaceImage } = normalizeEmployeeInput(parsed.data);

    // Resolve company and plan employee limit
    let employeeLimit = 999999;
    let attendanceMode = "with_photo";

    // 1. Check local companies / plan requests
    const localCompanies = getLocalCompanies();
    const matchedComp = localCompanies.find((c) => c.id === companyId);
    const planReq = await findPlanRequestByCompanyIdAsync(companyId);

    if (matchedComp) {
      employeeLimit = matchedComp.employeeLimit || 25;
      attendanceMode = matchedComp.attendanceMode || "with_photo";
    } else if (planReq) {
      employeeLimit = planReq.employeeLimit || 25;
      attendanceMode = planReq.attendanceMode || "with_photo";
    }

    // 2. Check DB company (if available)
    let dbCount = 0;
    if (isUuid(companyId)) {
      try {
        const company = await db.company.findUnique({
          where: { id: companyId },
          include: {
            _count: {
              select: { employees: true },
            },
          },
        });
        if (company) {
          dbCount = company._count?.employees || 0;
          if (company.employeeLimit) {
            employeeLimit = company.employeeLimit;
          }
          if (company.attendanceMode) {
            attendanceMode = company.attendanceMode;
          }
        }
      } catch {
        // Use resolved local limit
      }
    }

    // Reject duplicate employeeId or mobileNumber within the same company
    const targetPhone10 = normalizePhoneDigits(mobileNumber);
    const localList = getLocalEmployees(companyId);
    let dbDupChecked = false;

    if (isUuid(companyId)) {
      try {
        const dbEmployees = await db.employee.findMany({
          where: { companyId },
          select: { employeeId: true, mobileNumber: true },
        });
        dbDupChecked = true;
        dbCount = dbEmployees.length;

        if (dbEmployees.some((e) => e.employeeId.toUpperCase() === employeeId.toUpperCase())) {
          return NextResponse.json(
            { error: `Employee ID "${employeeId}" is already registered in your company.` },
            { status: 409 }
          );
        }
        if (
          targetPhone10.length >= 10 &&
          dbEmployees.some((e) => normalizePhoneDigits(e.mobileNumber) === targetPhone10)
        ) {
          return NextResponse.json(
            { error: "An employee with this mobile number is already registered in your company." },
            { status: 409 }
          );
        }
      } catch (dupErr: any) {
        console.warn("DB duplicate employee check warning:", dupErr.message);
      }
    }

    if (!dbDupChecked) {
      if (localList.some((e) => e.employeeId.toUpperCase() === employeeId.toUpperCase())) {
        return NextResponse.json(
          { error: `Employee ID "${employeeId}" is already registered in your company.` },
          { status: 409 }
        );
      }
      if (
        targetPhone10.length >= 10 &&
        localList.some((e) => normalizePhoneDigits(e.mobileNumber) === targetPhone10)
      ) {
        return NextResponse.json(
          { error: "An employee with this mobile number is already registered in your company." },
          { status: 409 }
        );
      }
    }

    // Count existing employees (DB primary, local fallback)
    const currentCount = dbDupChecked ? dbCount : localList.length;

    // Strict Plan Limit Enforcement: e.g. Plan A cannot have > 10 employees
    if (employeeLimit && employeeLimit < 999990 && currentCount >= employeeLimit) {
      return NextResponse.json(
        {
          error: `Employee limit reached! Your current plan allows a maximum of ${employeeLimit} employees (${currentCount}/${employeeLimit} registered). Please upgrade your plan to add more staff.`,
        },
        { status: 400 }
      );
    }

    // Only require photo if company uses "with_photo" mode
    if (attendanceMode !== "without_photo" && !registeredFaceImage) {
      return NextResponse.json({ error: "Profile photo is required for face verification in With-Photo mode." }, { status: 400 });
    }

    // Upload / store photo
    let uploadedImageUrl = registeredFaceImage;
    if (registeredFaceImage && registeredFaceImage.startsWith("data:image")) {
      try {
        uploadedImageUrl = await uploadFaceImage(companyId, employeeId, registeredFaceImage);
      } catch (uploadError) {
        console.warn("Storage upload fallback:", uploadError);
        uploadedImageUrl = registeredFaceImage;
      }
    }

    let branchIds = parsed.data.assignedBranchIds || [];
    const noticeProvided = body.employeeNoticeProvided === true;
    const noticeProvidedBy = request.headers.get("x-admin-email")?.toLowerCase().trim() || "company_admin";

    // Try DB creation
    let dbEmployee = null;
    try {
      dbEmployee = await db.employee.create({
        data: {
          companyId,
          employeeId,
          fullName,
          mobileNumber,
          department,
          role,
          status,
          registeredFaceImage: uploadedImageUrl || "",
          assignedBranchIds: branchIds,
          ...(noticeProvided
            ? {
                employeeNoticeVersion: "1.0",
                employeeNoticeProvidedAt: new Date(),
                employeeNoticeProvidedBy: noticeProvidedBy,
              }
            : {}),
        },
      });
    } catch (dbErr: any) {
      if (dbErr?.code === "P2002") {
        return NextResponse.json(
          { error: "An employee with this Employee ID or mobile number already exists in your company." },
          { status: 409 }
        );
      }
      console.warn("Prisma DB create employee fallback to local:", dbErr.message);
    }

    // Only write to local employees store if DB creation did not succeed (prevents stale/duplicate local records)
    let createdLocal = null;
    if (!dbEmployee) {
      createdLocal = addLocalEmployee({
        companyId,
        employeeId,
        fullName,
        mobileNumber,
        department,
        role,
        status,
        registeredFaceImage: uploadedImageUrl || "",
      });
    }

    return NextResponse.json({ success: true, employee: dbEmployee || createdLocal });
  } catch (error: any) {
    console.error("Create employee error:", error);
    return NextResponse.json({ error: "Failed to create employee record", details: error.message }, { status: 500 });
  }
}

// PUT: Update an existing employee
export async function PUT(request: Request) {
  let companyId = "";
  try {
    companyId = await getCompanyIdFromRequest(request);
  } catch {
    const { searchParams } = new URL(request.url);
    companyId = searchParams.get("companyId") || request.headers.get("x-company-id") || "00000000-0000-0000-0000-000000000000";
  }

  try {
    const body = await request.json();
    const { id } = body;

    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "Employee record ID is required for update." }, { status: 400 });
    }

    const parsed = employeeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const { employeeId, fullName, mobileNumber, department, role, status, registeredFaceImage } = normalizeEmployeeInput(parsed.data);
    const branchIds = parsed.data.assignedBranchIds || [];
    const targetPhone10 = normalizePhoneDigits(mobileNumber);

    // Check for duplicate employeeId or mobileNumber among OTHER employees in the same company
    if (isUuid(companyId)) {
      try {
        const otherEmployees = await db.employee.findMany({
          where: {
            companyId,
            ...(isUuid(id) ? { id: { not: id } } : {}),
          },
          select: { id: true, employeeId: true, mobileNumber: true },
        });

        if (otherEmployees.some((e) => e.employeeId.toUpperCase() === employeeId.toUpperCase())) {
          return NextResponse.json(
            { error: `Employee ID "${employeeId}" is already assigned to another employee.` },
            { status: 409 }
          );
        }

        if (
          targetPhone10.length >= 10 &&
          otherEmployees.some((e) => normalizePhoneDigits(e.mobileNumber) === targetPhone10)
        ) {
          return NextResponse.json(
            { error: "This mobile number is already assigned to another employee in your company." },
            { status: 409 }
          );
        }
      } catch (dupErr: any) {
        console.warn("DB duplicate check warning on PUT employee:", dupErr.message);
      }
    }

    // Upload new face image only if a new base64 photo was provided
    let uploadedImageUrl: string | undefined = undefined;
    if (registeredFaceImage && registeredFaceImage.startsWith("data:image")) {
      try {
        uploadedImageUrl = await uploadFaceImage(companyId, employeeId, registeredFaceImage);
      } catch (uploadError) {
        console.warn("Storage upload fallback on edit:", uploadError);
        uploadedImageUrl = registeredFaceImage;
      }
    }

    let updatedEmployee: any = null;

    if (isUuid(id) && isUuid(companyId)) {
      try {
        const existing = await db.employee.findFirst({
          where: { id, companyId },
        });
        if (!existing) {
          return NextResponse.json({ error: "Employee not found in this company." }, { status: 404 });
        }

        const noticeProvided = body.employeeNoticeProvided === true;
        const noticeProvidedBy = request.headers.get("x-admin-email")?.toLowerCase().trim() || "company_admin";

        updatedEmployee = await db.employee.update({
          where: { id },
          data: {
            employeeId,
            fullName,
            mobileNumber,
            department,
            role,
            status,
            assignedBranchIds: branchIds,
            ...(uploadedImageUrl !== undefined ? { registeredFaceImage: uploadedImageUrl } : {}),
            ...(noticeProvided && !existing.employeeNoticeProvidedAt
              ? {
                  employeeNoticeVersion: "1.0",
                  employeeNoticeProvidedAt: new Date(),
                  employeeNoticeProvidedBy: noticeProvidedBy,
                }
              : {}),
          },
        });
      } catch (dbErr: any) {
        if (dbErr?.code === "P2002") {
          return NextResponse.json(
            { error: "Another employee already uses this Employee ID or mobile number." },
            { status: 409 }
          );
        }
        console.error("DB update employee error:", dbErr);
        return NextResponse.json(
          { error: "Failed to update employee in database.", details: dbErr.message },
          { status: 500 }
        );
      }
    }

    // Sync local employees store if present
    try {
      const allLocal = getLocalEmployees();
      const idx = allLocal.findIndex((e) => e.id === id);
      if (idx >= 0) {
        allLocal[idx] = {
          ...allLocal[idx],
          employeeId,
          fullName,
          mobileNumber,
          department,
          role,
          status,
          ...(uploadedImageUrl !== undefined ? { registeredFaceImage: uploadedImageUrl } : {}),
        };
        saveLocalEmployees(allLocal);
        if (!updatedEmployee) updatedEmployee = allLocal[idx];
      }
    } catch { }

    if (!updatedEmployee) {
      return NextResponse.json({ error: "Employee record not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, employee: updatedEmployee });
  } catch (error: any) {
    console.error("Update employee error:", error);
    return NextResponse.json({ error: "Failed to update employee", details: error.message }, { status: 500 });
  }
}

// DELETE: Remove an employee
export async function DELETE(request: Request) {
  let companyId = "";
  try {
    companyId = await getCompanyIdFromRequest(request);
  } catch {
    const { searchParams } = new URL(request.url);
    companyId = searchParams.get("companyId") || request.headers.get("x-company-id") || "00000000-0000-0000-0000-000000000000";
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Employee ID is required." }, { status: 400 });
    }

    let deleted = false;
    if (isUuid(id) && isUuid(companyId)) {
      const res = await db.employee.deleteMany({
        where: { id, companyId },
      });
      if (res.count > 0) deleted = true;
    }

    try {
      const allLocal = getLocalEmployees();
      const filtered = allLocal.filter((e) => e.id !== id);
      if (filtered.length !== allLocal.length) {
        saveLocalEmployees(filtered);
        deleted = true;
      }
    } catch { }

    if (!deleted) {
      return NextResponse.json({ error: "Employee not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: "Employee deleted successfully." });
  } catch (error: any) {
    console.error("Delete employee error:", error);
    return NextResponse.json({ error: "Failed to delete employee", details: error.message }, { status: 500 });
  }
}
