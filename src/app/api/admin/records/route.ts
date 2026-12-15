import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdminApiContext } from "@/lib/authSession";

// GET: Fetch attendance logs with optional filtering and automatic check-in/check-out pairing
export async function GET(request: Request) {
  try {
    const auth = await requireAdminApiContext(request, undefined, "records_read");
    if (!auth.ok) return auth.response;
    const companyId = auth.companyId;
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "";
    const employeeId = searchParams.get("employeeId") || "";
    const type = searchParams.get("type") || "";
    const branchId = searchParams.get("branchId") || "";
    const startDateStr = searchParams.get("startDate");
    const endDateStr = searchParams.get("endDate");

    const isCompanyUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(companyId);

    // Fetch records from DB if UUID
    let dbRecords: any[] = [];
    if (isCompanyUuid) {
      try {
        const where: any = { companyId };
        if (status && status !== "all") where.status = status;
        if (employeeId && employeeId !== "all") where.employeeId = employeeId;
        if (branchId && branchId !== "all") {
          const isBranchUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(branchId);
          if (isBranchUuid) where.branchId = branchId;
          else where.branchName = branchId;
        }

        dbRecords = await db.attendanceRecord.findMany({
          where,
          orderBy: { checkInTime: "asc" },
        });
      } catch (dbErr: any) {
        console.warn("DB attendanceRecord lookup warning:", dbErr.message);
      }
    }

    // Also fetch records from local store
    const { getLocalRecords } = await import("@/lib/localRecords");
    const localRecords = getLocalRecords(companyId);

    // Merge DB records and local records
    const recordMap = new Map<string, any>();
    for (const r of dbRecords) {
      recordMap.set(r.id, r);
    }
    for (const r of localRecords) {
      if (!recordMap.has(r.id)) {
        recordMap.set(r.id, r);
      }
    }

    let records = Array.from(recordMap.values());

    // Apply filters across combined records
    if (search) {
      const q = search.toLowerCase().trim();
      records = records.filter(
        (r: any) =>
          (r.employeeName || "").toLowerCase().includes(q) ||
          (r.employeeId || "").toLowerCase().includes(q)
      );
    }

    if (status && status !== "all") {
      records = records.filter((r: any) => r.status === status);
    }

    if (employeeId && employeeId !== "all") {
      records = records.filter((r: any) => r.employeeId === employeeId);
    }

    if (branchId && branchId !== "all") {
      records = records.filter(
        (r: any) => r.branchId === branchId || r.branchName === branchId
      );
    }

    // Precise local timezone date filtering
    if (startDateStr || endDateStr) {
      records = records.filter((r: any) => {
        const targetDate = r.checkInTime || r.checkoutTime;
        if (!targetDate) return true;
        const dStr = new Intl.DateTimeFormat("en-CA", {
          timeZone: r.timezone || "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date(targetDate));

        if (startDateStr && dStr < startDateStr) return false;
        if (endDateStr && dStr > endDateStr) return false;
        return true;
      });
    }

    // Sort chronologically ascending for pairing
    records.sort((a: any, b: any) => {
      const timeA = new Date(a.checkInTime || a.checkoutTime).getTime();
      const timeB = new Date(b.checkInTime || b.checkoutTime).getTime();
      return timeA - timeB;
    });

    // Fetch company branches to map branch names accurately
    let companyBranches: any[] = [];
    if (isCompanyUuid) {
      try {
        companyBranches = await db.branch.findMany({
          where: { companyId },
          select: { id: true, name: true, isMainOffice: true },
        });
      } catch {}
    }

    const { getLocalBranches } = await import("@/lib/planRequests");
    const localBranches = getLocalBranches(companyId);
    for (const lb of localBranches) {
      if (!companyBranches.some((b) => b.id === lb.id)) {
        companyBranches.push(lb);
      }
    }
    const branchMap = new Map(companyBranches.map((b) => [b.id, b.name]));
    const mainBranch = companyBranches.find((b) => b.isMainOffice) || companyBranches[0];
    const defaultBranchName = mainBranch?.name || "Main Office";

    const getBranchName = (r: any) => {
      if (r?.branchName && r.branchName.trim() !== "") return r.branchName;
      if (r?.branchId && branchMap.has(r.branchId)) return branchMap.get(r.branchId);
      return defaultBranchName;
    };

    const checkIns = records.filter(r => r.type === "check-in");
    const checkOuts = records.filter(r => r.type === "check-out");

    // Pair check-ins with their corresponding check-outs on the same day
    const pairedRecords = checkIns.map((ci: any) => {
      const ciDateStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: ci.timezone || "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(ci.checkInTime));

      const matchingCO = checkOuts.find((co: any) => {
        if (co.employeeId !== ci.employeeId) return false;
        
        const coDateStr = new Intl.DateTimeFormat("en-CA", {
          timeZone: co.timezone || "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date(co.checkInTime));

        return coDateStr === ciDateStr && new Date(co.checkInTime) > new Date(ci.checkInTime);
      });

      let checkoutTime = null;
      let workHours = null;

      if (matchingCO) {
        checkoutTime = matchingCO.checkInTime;
        const diffMs = new Date(matchingCO.checkInTime).getTime() - new Date(ci.checkInTime).getTime();
        if (diffMs > 0) {
          const diffMins = Math.floor(diffMs / 60000);
          const hours = Math.floor(diffMins / 60);
          const mins = diffMins % 60;
          workHours = `${hours}h ${mins}m`;
        } else {
          workHours = "0h 0m";
        }
      }

      const checkInBranch = getBranchName(ci);
      const checkOutBranch = matchingCO ? getBranchName(matchingCO) : null;

      return {
        ...ci,
        branchName: checkInBranch,
        checkInBranchName: checkInBranch,
        checkOutBranchName: checkOutBranch,
        checkoutTime,
        workHours,
      };
    });

    // Handle check-out mapping for type=check-out queries
    const checkOutsMapped = checkOuts.map((co: any) => {
      const coDateStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: co.timezone || "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(co.checkInTime));

      const matchingCI = checkIns.find((ci: any) => {
        if (co.employeeId !== ci.employeeId) return false;
        const ciDateStr = new Intl.DateTimeFormat("en-CA", {
          timeZone: ci.timezone || "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date(ci.checkInTime));
        return ciDateStr === coDateStr && new Date(co.checkInTime) > new Date(ci.checkInTime);
      });

      let checkinTimeVal = null;
      let workHours = null;

      if (matchingCI) {
        checkinTimeVal = matchingCI.checkInTime;
        const diffMs = new Date(co.checkInTime).getTime() - new Date(matchingCI.checkInTime).getTime();
        if (diffMs > 0) {
          const diffMins = Math.floor(diffMs / 60000);
          const hours = Math.floor(diffMins / 60);
          const mins = diffMins % 60;
          workHours = `${hours}h ${mins}m`;
        } else {
          workHours = "0h 0m";
        }
      }

      const coBranch = getBranchName(co);
      const ciBranch = matchingCI ? getBranchName(matchingCI) : null;

      return {
        ...co,
        branchName: coBranch,
        checkInBranchName: ciBranch,
        checkOutBranchName: coBranch,
        originalCheckInTime: checkinTimeVal,
        workHours,
      };
    });

    // Unpaired check-outs (in case they checked out but didn't check in)
    const unpairedCheckOuts = checkOuts.filter((co: any) => {
      const isMatched = checkIns.some((ci: any) => {
        if (co.employeeId !== ci.employeeId) return false;
        const ciDateStr = new Intl.DateTimeFormat("en-CA", {
          timeZone: ci.timezone || "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date(ci.checkInTime));
        const coDateStr = new Intl.DateTimeFormat("en-CA", {
          timeZone: co.timezone || "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date(co.checkInTime));
        return coDateStr === ciDateStr && new Date(co.checkInTime) > new Date(ci.checkInTime);
      });
      return !isMatched;
    }).map((co: any) => {
      const coBranch = getBranchName(co);
      return {
        ...co,
        branchName: coBranch,
        checkInBranchName: null,
        checkOutBranchName: coBranch,
        checkoutTime: co.checkInTime,
        checkInTime: null,
        workHours: null,
      };
    });

    // Filter by type requested
    let resultRecords = [];
    if (type === "check-in") {
      resultRecords = pairedRecords;
    } else if (type === "check-out") {
      resultRecords = checkOutsMapped;
    } else {
      // Default / Check Attendance: Show paired check-ins + unpaired check-outs
      resultRecords = [...pairedRecords, ...unpairedCheckOuts];
    }

    // Sort by primary timestamp descending (newest first)
    resultRecords.sort((a: any, b: any) => {
      const timeA = new Date(a.checkInTime || a.checkoutTime).getTime();
      const timeB = new Date(b.checkInTime || b.checkoutTime).getTime();
      return timeB - timeA;
    });

    // Fetch company festivals to check for holiday check-ins
    let companyFestivals: any[] = [];
    if (isCompanyUuid) {
      try {
        companyFestivals = await db.festival.findMany({
          where: { companyId },
        });
      } catch (festErr: any) {
        console.warn("Could not query DB festivals:", festErr.message);
      }
    }

    const festivalMap = new Map(companyFestivals.map(f => [f.date, f.name]));

    const recordsWithFestival = resultRecords.map((record: any) => {
      const targetTime = record.checkInTime || record.checkoutTime;
      const localDateStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: record.timezone || "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(targetTime));

      return {
        ...record,
        festival: festivalMap.get(localDateStr) || null,
      };
    });

    return NextResponse.json({ success: true, records: recordsWithFestival });
  } catch (error: any) {
    console.warn("Database connection unavailable, returning fallback records list:", error.message);
    return NextResponse.json({ success: true, records: [] });
  }
}
