import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  checkDuplicateRegistrationAsync,
  findPlanRequestByEmailAsync,
  isValidEmailFormat,
  isValidPhoneFormat,
  PRICING_PLANS,
} from "@/lib/planRequests";
import { recordPolicyAcceptances } from "@/lib/policyAcceptance";
import { getAuthenticatedSession } from "@/lib/authSession";

export async function GET(request: Request) {
  try {
    // 1. Require authenticated server-side session (no unauthenticated PII lookup by email)
    const session = await getAuthenticatedSession(request);
    if (!session) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const requestedEmail = searchParams.get("email")?.toLowerCase().trim() || session.email;

    // 2. Regular admins may only access their own plan request
    if (session.role !== "SUPER_ADMIN" && requestedEmail !== session.email) {
      return NextResponse.json(
        { success: false, error: "Forbidden: cannot access another organization's plan request" },
        { status: 403 }
      );
    }

    const matched = await findPlanRequestByEmailAsync(requestedEmail);

    if (!matched) {
      return NextResponse.json({ success: false, error: "No plan request found for this email" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      planRequest: {
        id: matched.id,
        companyName: matched.companyName,
        adminName: matched.adminName,
        adminEmail: matched.adminEmail,
        adminPhone: matched.adminPhone,
        address: matched.address,
        attendanceMode: matched.attendanceMode || "with_photo",
        employeeLimit: matched.employeeLimit,
        planId: matched.planId,
        planName: matched.planName,
        status: matched.status,
      },
    });
  } catch (err: any) {
    console.error("Fetch plan request error:", err);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      planId,
      adminName,
      adminEmail,
      adminPhone,
      companyName,
      address,
      attendanceMode,
      policyAcceptances,
    } = body;

    if (!adminName || !adminEmail || !adminPhone || !companyName) {
      return NextResponse.json(
        { error: "Please fill in all required fields (Name, Email, Phone, Company Name)." },
        { status: 400 }
      );
    }

    if (!isValidEmailFormat(adminEmail)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (!isValidPhoneFormat(adminPhone)) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit mobile number." },
        { status: 400 }
      );
    }

    // Backend validation of mandatory legal acceptances
    if (
      !policyAcceptances ||
      policyAcceptances.termsAndConditions !== true ||
      policyAcceptances.refundPolicy !== true ||
      policyAcceptances.dataProcessingAgreement !== true ||
      policyAcceptances.privacyPolicyAcknowledged !== true ||
      policyAcceptances.authorizedRepresentative !== true
    ) {
      return NextResponse.json(
        {
          error:
            "All legal agreements (Terms & Conditions, Cancellation & Refund Policy, Data Processing Agreement), Privacy Policy acknowledgment, and organization authorization declaration must be accepted before submitting.",
        },
        { status: 400 }
      );
    }

    const cleanEmail = adminEmail.toLowerCase().trim();
    const duplicateCheck = await checkDuplicateRegistrationAsync(cleanEmail, adminPhone);
    if (duplicateCheck.duplicate) {
      return NextResponse.json(
        { error: duplicateCheck.message || "Email or mobile number is already registered.", field: duplicateCheck.field },
        { status: 409 }
      );
    }

    const plan = PRICING_PLANS[planId] || PRICING_PLANS["plan-a"];
    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const mode = attendanceMode === "without_photo" ? "without_photo" : "with_photo";

    // Atomic transaction: create plan request AND append-only mandatory policy acceptances together.
    // If policy acceptance recording fails, the entire registration rolls back.
    const created = await db.$transaction(async (tx) => {
      const planRow = await tx.planRequest.create({
        data: {
          id: requestId,
          planId: plan.id,
          planName: plan.name,
          employeeLimit: plan.employeeLimit,
          basePrice: plan.basePrice,
          gstAmount: plan.gstAmount,
          totalAmount: plan.totalAmount,
          adminName: adminName.trim(),
          adminEmail: cleanEmail,
          adminPhone: adminPhone.trim(),
          companyName: companyName.trim(),
          address: (address || "").trim(),
          attendanceMode: mode,
          status: "pending",
          onboarded: false,
        },
      });

      await recordPolicyAcceptances({
        tx,
        planRequestId: planRow.id,
        actorEmail: cleanEmail,
        acceptanceSource: "plan_request",
        request,
        entries: [
          { policyType: "terms_and_conditions", acceptanceType: "explicit_acceptance" },
          { policyType: "refund_policy", acceptanceType: "explicit_acceptance" },
          { policyType: "data_processing_agreement", acceptanceType: "explicit_acceptance" },
          { policyType: "privacy_policy", acceptanceType: "privacy_acknowledgment" },
          { policyType: "organization_authorization_declaration", acceptanceType: "authorization_declaration" },
        ],
      });

      return planRow;
    });

    // Return only confirmation fields needed by the registration confirmation screen
    return NextResponse.json({
      success: true,
      message: "You get confirmation on your registered mail in 48 hours with id and pass",
      item: {
        id: created.id,
        companyName: created.companyName,
        planName: created.planName,
        totalAmount: created.totalAmount,
        status: created.status,
      },
    });
  } catch (err: any) {
    console.error("Plan request error:", err);
    return NextResponse.json(
      { error: "Unable to complete registration right now. Please try again later." },
      { status: 503 }
    );
  }
}
