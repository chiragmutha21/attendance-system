"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import AuthGate from "@/components/AuthGate";
import styles from "../admin.module.css";
import {
  ShieldCheck,
  Download,
  Users,
  FileText,
  Clock,
  Sliders,
  Mail,
  Loader2,
  ExternalLink,
  CheckCircle,
} from "lucide-react";
import { LEGAL_ENTITY, LEGAL_POLICY_LIST } from "@/lib/legalPolicies";

interface AcceptanceRow {
  id: string;
  policyType: string;
  policyVersion: string;
  acceptedAt: string;
  acceptanceSource: string;
  acceptanceType: string;
}

interface CompanySummary {
  id: string;
  name: string;
  adminEmail: string;
  subscription: string;
  planId: string;
  employeeLimit: number;
  attendanceMode: string;
  geofenceMode: string;
  officeRadiusMeters: number;
  status: string;
}

const POLICY_LABELS: Record<string, string> = {
  terms_and_conditions: "Terms & Conditions",
  privacy_policy: "Privacy Policy",
  refund_policy: "Cancellation & Refund Policy",
  data_processing_agreement: "Data Processing Agreement",
  employee_privacy_notice: "Employee Privacy Notice",
  organization_authorization_declaration: "Organization Authorization Declaration",
  organization_lawful_basis_declaration: "Organization Lawful Basis Declaration",
};

export default function AdminPrivacyPage() {
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [company, setCompany] = useState<CompanySummary | null>(null);
  const [acceptances, setAcceptances] = useState<AcceptanceRow[]>([]);
  const [noticeSummary, setNoticeSummary] = useState({ totalEmployees: 0, noticedEmployees: 0 });

  const loadPrivacyData = async (companyId?: string) => {
    setLoading(true);
    setError("");
    try {
      const targetId = companyId || localStorage.getItem("selectedCompanyId") || "";
      const adminEmail = (localStorage.getItem("adminEmail") || "").toLowerCase().trim();
      const headers: Record<string, string> = {};
      if (targetId) headers["x-company-id"] = targetId;
      if (adminEmail) headers["x-admin-email"] = adminEmail;

      const res = await fetch("/api/admin/privacy", { headers });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load privacy dashboard.");
      } else {
        setCompany(data.company);
        setAcceptances(data.acceptances || []);
        setNoticeSummary(data.noticeSummary || { totalEmployees: 0, noticedEmployees: 0 });
      }
    } catch (err) {
      console.error(err);
      setError("Network error while loading privacy data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const stored = localStorage.getItem("selectedCompanyId") || "";
    setSelectedCompanyId(stored);
    loadPrivacyData(stored);
  }, []);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const targetId = selectedCompanyId || localStorage.getItem("selectedCompanyId") || "";
      const adminEmail = (localStorage.getItem("adminEmail") || "").toLowerCase().trim();
      const headers: Record<string, string> = {};
      if (targetId) headers["x-company-id"] = targetId;
      if (adminEmail) headers["x-admin-email"] = adminEmail;

      const res = await fetch("/api/admin/privacy?export=csv", { headers });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        alert(errData.error || "Failed to export attendance data.");
        return;
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(company?.name || "organization").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-attendance-export.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      alert("Network error while exporting CSV.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <AuthGate>
      <div className={styles.adminLayout}>
        <Sidebar
          activeKey="privacy"
          onCompanyChange={(id) => {
            setSelectedCompanyId(id);
            loadPrivacyData(id);
          }}
        />

        <main className={styles.mainContainer}>
          <div className={styles.header}>
            <div>
              <h1 className={styles.headerTitle}>Privacy &amp; Data</h1>
              <p className={styles.headerSubtitle}>
                Manage attendance data exports, accepted policy versions, retention terms, and privacy settings.
              </p>
            </div>
          </div>

          {error && (
            <div
              style={{
                padding: "12px 16px",
                borderRadius: "10px",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#b91c1c",
                marginBottom: "20px",
                fontSize: "0.9rem",
              }}
            >
              {error}
            </div>
          )}

          {loading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
              <Loader2 className="animate-spin" size={34} color="var(--color-primary)" />
            </div>
          ) : (
            <div style={{ display: "grid", gap: "24px" }}>
              {/* Top Action Cards Grid */}
              <div className={styles.formGridTwo}>
                {/* 1. Export Attendance Data */}
                <div className={styles.contentCard} style={{ marginBottom: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
                    <Download size={20} color="var(--color-primary)" />
                    <h2 style={{ fontSize: "1.08rem", fontWeight: 800, margin: 0, color: "var(--ink)" }}>
                      Export Attendance Data
                    </h2>
                  </div>
                  <p style={{ fontSize: "0.86rem", color: "var(--muted)", margin: "0 0 16px", lineHeight: 1.5 }}>
                    Download your organization&apos;s attendance logs in CSV format (scoped strictly to your company, without exposing sensitive image URLs).
                  </p>
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      disabled={exporting}
                      className="btn btn-primary"
                      style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}
                    >
                      {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                      Download Attendance CSV
                    </button>
                    <Link href="/admin/timesheet" className="btn btn-outline" style={{ textDecoration: "none" }}>
                      Open Timesheets →
                    </Link>
                  </div>
                </div>

                {/* 2. Employee Data Requests */}
                <div className={styles.contentCard} style={{ marginBottom: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
                    <Users size={20} color="var(--color-primary)" />
                    <h2 style={{ fontSize: "1.08rem", fontWeight: 800, margin: 0, color: "var(--ink)" }}>
                      Employee Data Requests
                    </h2>
                  </div>
                  <p style={{ fontSize: "0.86rem", color: "var(--muted)", margin: "0 0 10px", lineHeight: 1.5 }}>
                    Manage employee profile corrections, notice delivery records ({noticeSummary.noticedEmployees}/{noticeSummary.totalEmployees} recorded), and deletion requests.
                  </p>
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                    <Link href="/admin/employees" className="btn btn-outline" style={{ textDecoration: "none" }}>
                      Manage Employees
                    </Link>
                    <a
                      href={`mailto:${LEGAL_ENTITY.email}?subject=Employee%20Data%20Request%20-%20${encodeURIComponent(company?.name || "")}`}
                      className="btn btn-outline"
                      style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" }}
                    >
                      <Mail size={14} /> Submit Request via Email
                    </a>
                  </div>
                </div>

                {/* 3. Privacy Settings */}
                <div className={styles.contentCard} style={{ marginBottom: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
                    <Sliders size={20} color="var(--color-primary)" />
                    <h2 style={{ fontSize: "1.08rem", fontWeight: 800, margin: 0, color: "var(--ink)" }}>
                      Privacy Settings
                    </h2>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "0.86rem", marginBottom: "14px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: "6px", borderBottom: "1px solid #f1f5f9" }}>
                      <span style={{ color: "var(--muted)" }}>Attendance Mode:</span>
                      <strong style={{ color: "var(--ink)" }}>
                        {company?.attendanceMode === "without_photo" ? "Mobile Number Only (1-Tap)" : "With Photo / Facial Verification"}
                      </strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: "6px", borderBottom: "1px solid #f1f5f9" }}>
                      <span style={{ color: "var(--muted)" }}>Location Rule:</span>
                      <strong style={{ color: "var(--ink)", textTransform: "capitalize" }}>
                        {company?.geofenceMode || "strict"} ({company?.officeRadiusMeters || 200}m radius)
                      </strong>
                    </div>
                  </div>
                  <Link href="/admin/profile" className="btn btn-outline" style={{ textDecoration: "none" }}>
                    Review in Company Profile →
                  </Link>
                </div>

                {/* 4. Data Retention & Privacy Support */}
                <div className={styles.contentCard} style={{ marginBottom: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
                    <Clock size={20} color="var(--color-primary)" />
                    <h2 style={{ fontSize: "1.08rem", fontWeight: 800, margin: 0, color: "var(--ink)" }}>
                      Data Retention &amp; Privacy Support
                    </h2>
                  </div>
                  <ul style={{ margin: "0 0 12px", paddingLeft: "18px", fontSize: "0.83rem", color: "#334155", lineHeight: 1.55 }}>
                    <li><strong>Active Subscription:</strong> Full access and CSV export.</li>
                    <li><strong>Days 1–30 Post-Expiry:</strong> Read-only access and data export.</li>
                    <li><strong>Days 31–90:</strong> Account suspended with controlled export assistance.</li>
                    <li><strong>After 90 Days:</strong> Scheduled deletion subject to legal holds (no automated deletion without approval).</li>
                  </ul>
                  <div style={{ fontSize: "0.83rem", color: "var(--muted)" }}>
                    Privacy &amp; Grievance Contact:{" "}
                    <a href={`mailto:${LEGAL_ENTITY.email}`} style={{ color: "var(--color-primary)", fontWeight: 700 }}>
                      {LEGAL_ENTITY.email}
                    </a>
                  </div>
                </div>
              </div>

              {/* 5. Accepted Policies History */}
              <div className={styles.contentCard} style={{ marginBottom: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <FileText size={20} color="var(--color-primary)" />
                    <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0, color: "var(--ink)" }}>
                      Accepted Policies &amp; Legal Documents
                    </h2>
                  </div>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    {LEGAL_POLICY_LIST.map((p) => (
                      <Link
                        key={p.slug}
                        href={p.url}
                        target="_blank"
                        style={{
                          fontSize: "0.76rem",
                          fontWeight: 700,
                          color: "#1d4ed8",
                          background: "#eef4ff",
                          border: "1px solid #c7d8fe",
                          borderRadius: "999px",
                          padding: "4px 10px",
                          textDecoration: "none",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        {p.shortTitle} <ExternalLink size={11} />
                      </Link>
                    ))}
                  </div>
                </div>

                {acceptances.length === 0 ? (
                  <p style={{ fontSize: "0.86rem", color: "var(--muted)", margin: 0 }}>
                    No electronic policy acceptance entries recorded yet for this account (pre-v1.0 legacy organization).
                  </p>
                ) : (
                  <div className={styles.tableWrapper}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Policy / Declaration</th>
                          <th>Version</th>
                          <th>Source</th>
                          <th>Type</th>
                          <th>Accepted At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {acceptances.map((row) => (
                          <tr key={row.id}>
                            <td style={{ fontWeight: 700 }}>
                              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                <CheckCircle size={14} color="#15803d" />
                                {POLICY_LABELS[row.policyType] || row.policyType}
                              </span>
                            </td>
                            <td>v{row.policyVersion}</td>
                            <td style={{ textTransform: "capitalize" }}>{row.acceptanceSource.replace(/_/g, " ")}</td>
                            <td style={{ textTransform: "capitalize" }}>{row.acceptanceType.replace(/_/g, " ")}</td>
                            <td>{new Date(row.acceptedAt).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </AuthGate>
  );
}
