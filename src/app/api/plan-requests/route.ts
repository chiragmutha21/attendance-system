import { NextResponse } from "next/server";
import {
  createPlanRequest,
  DuplicateRegistrationError,
  findPlanRequestByEmailAsync,
  isValidEmailFormat,
  isValidPhoneFormat,
} from "@/lib/planRequests";
import { recordPolicyAcceptances } from "@/lib/policyAcceptance";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const email = searchParams.get("email")?.toLowerCase().trim();

    if (!email) {
      return NextResponse.json({ success: false, error: "Email query param required" }, { status: 400 });
    }

    const matched = await findPlanRequestByEmailAsync(email);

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

    const item = await createPlanRequest({
      planId: planId || "plan-a",
      adminName,
      adminEmail,
      adminPhone,
      companyName,
      address: address || "",
      attendanceMode: attendanceMode || "with_photo",
    });

    // Append-only policy acceptance audit records
    await recordPolicyAcceptances({
      planRequestId: item.id,
      actorEmail: item.adminEmail,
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

    return NextResponse.json({
      success: true,
      message: "You get confirmation on your registered mail in 48 hours with id and pass",
      item,
    });
  } catch (err: any) {
    if (err instanceof DuplicateRegistrationError) {
      return NextResponse.json(
        { error: err.message, field: err.field },
        { status: 409 }
      );
    }
    console.error("Plan request error:", err);
    return NextResponse.json(
      { error: "Failed to submit plan request", details: err.message },
      { status: 500 }
    );
  }
}
