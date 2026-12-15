import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdminApiContext } from "@/lib/authSession";
import { getLocalFestivals, saveLocalFestivals } from "@/lib/localFestivals";

const isUuid = (val: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

// GET: Fetch all observed festivals for the active company
export async function GET(request: Request) {
  try {
    const auth = await requireAdminApiContext(request, undefined, "festivals_read");
    if (!auth.ok) return auth.response;
    const companyId = auth.companyId;

    // 1. Fetch from DB if valid UUID
    let dbFestivals: any[] = [];
    if (isUuid(companyId)) {
      try {
        dbFestivals = await db.festival.findMany({
          where: { companyId },
          orderBy: { date: "asc" },
        });
      } catch (dbErr: any) {
        console.warn("DB festivals fetch warning:", dbErr.message);
      }
    }

    // 2. Fetch from local festivals store
    const localFestivals = getLocalFestivals(companyId);

    // Merge: combine DB and local, keyed by date
    const festivalMap = new Map<string, any>();
    for (const f of dbFestivals) {
      festivalMap.set(f.date, f);
    }
    for (const f of localFestivals) {
      if (!festivalMap.has(f.date)) {
        festivalMap.set(f.date, f);
      }
    }

    const festivals = Array.from(festivalMap.values());
    festivals.sort((a, b) => a.date.localeCompare(b.date));

    return NextResponse.json({ success: true, festivals });
  } catch (error: any) {
    console.error("Fetch festivals error:", error);
    try {
      const fallbackLocal = getLocalFestivals();
      return NextResponse.json({ success: true, festivals: fallbackLocal });
    } catch {
      return NextResponse.json({ success: true, festivals: [] });
    }
  }
}

// POST: Save/update the list of observed festivals for the active company
export async function POST(request: Request) {
  try {
    const auth = await requireAdminApiContext(request, undefined, "festivals_update");
    if (!auth.ok) return auth.response;
    const companyId = auth.companyId;
    const body = await request.json();
    const { festivals } = body;

    if (!Array.isArray(festivals)) {
      return NextResponse.json({ error: "Invalid festivals data format" }, { status: 400 });
    }

    // Validate entries and deduplicate by date
    const dateMap = new Map<string, { companyId: string; name: string; date: string }>();

    for (const f of festivals) {
      const name = (f.name || "").trim();
      const date = (f.date || "").trim();

      if (!name || !date) {
        return NextResponse.json({ error: "Holiday name and date are required" }, { status: 400 });
      }

      // Check YYYY-MM-DD format
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return NextResponse.json({ error: `Invalid date format for ${name}: must be YYYY-MM-DD` }, { status: 400 });
      }

      dateMap.set(date, {
        companyId,
        name,
        date,
      });
    }

    const finalFestivals = Array.from(dateMap.values());

    // 1. Always persist to local store for instant availability
    saveLocalFestivals(companyId, finalFestivals);

    // 2. Persist to DB if companyId is UUID and company exists
    if (isUuid(companyId)) {
      try {
        const compExists = await db.company.findUnique({
          where: { id: companyId },
          select: { id: true },
        });

        if (compExists) {
          await db.festival.deleteMany({
            where: { companyId },
          });

          if (finalFestivals.length > 0) {
            await db.festival.createMany({
              data: finalFestivals,
            });
          }
        }
      } catch (dbErr: any) {
        console.warn("DB festival save warning (saved locally):", dbErr.message);
      }
    }

    return NextResponse.json({ success: true, message: "Holidays saved successfully", count: finalFestivals.length });
  } catch (error: any) {
    console.error("Save festivals error:", error);
    return NextResponse.json({ error: "Failed to save holidays", details: error.message }, { status: 500 });
  }
}
