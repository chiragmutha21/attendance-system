"use client";

import { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import AuthGate from "@/components/AuthGate";
import styles from "../admin.module.css";
import {
  Building2,
  User,
  Mail,
  Phone,
  MapPin,
  Camera,
  Upload,
  CheckCircle,
  AlertCircle,
  Loader2,
  CreditCard,
  ShieldCheck,
  Save,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabaseClient";

export default function CompanyProfilePage() {
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Form Fields
  const [companyName, setCompanyName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [attendanceMode, setAttendanceMode] = useState<"with_photo" | "without_photo">("with_photo");
  const [subscription, setSubscription] = useState("");
  const [employeeLimit, setEmployeeLimit] = useState<number | string>(25);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  // Logo upload state
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  useEffect(() => {
    const storedCompanyId = localStorage.getItem("selectedCompanyId") || "";
    setSelectedCompanyId(storedCompanyId);
    fetchProfile(storedCompanyId);
  }, []);

  const fetchProfile = async (targetCompanyId?: string) => {
    setLoading(true);
    setErrorMsg("");
    try {
      const activeId = targetCompanyId || selectedCompanyId;
      const adminEmailStored = (localStorage.getItem("adminEmail") || "").toLowerCase().trim();

      const headers: Record<string, string> = {};
      if (activeId) headers["x-company-id"] = activeId;
      if (adminEmailStored) headers["x-admin-email"] = adminEmailStored;

      const res = await fetch("/api/admin/companies", { headers });
      const data = await res.json();

      if (data.success && Array.isArray(data.companies) && data.companies.length > 0) {
        const comp = data.companies.find((c: any) => c.id === activeId) || data.companies[0];
        if (comp) {
          setCompanyName(comp.name || "");
          setAdminName(comp.adminName || "");
          setAdminEmail(comp.adminEmail || adminEmailStored || "");
          setAdminPhone(comp.adminPhone || "");
          setCompanyAddress(comp.address || "");
          setAttendanceMode(comp.attendanceMode === "without_photo" ? "without_photo" : "with_photo");
          setSubscription(comp.subscription || "Active Plan");
          setEmployeeLimit(comp.employeeLimit || 25);
          setLogoUrl(comp.logoUrl || null);
          setLogoPreview(comp.logoUrl || null);
        }
      }
    } catch (err: any) {
      console.error("Profile fetch error:", err);
      setErrorMsg("Failed to load company profile.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg("Logo image must be smaller than 2MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      setLogoPreview(base64);
      setLogoUploading(true);
      setErrorMsg("");

      try {
        const supabase = getSupabaseBrowserClient();
        const { data: { session } } = await supabase.auth.getSession();

        const res = await fetch("/api/admin/company/logo", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: session?.access_token ? `Bearer ${session.access_token}` : "",
            "x-company-id": selectedCompanyId,
          },
          body: JSON.stringify({ logo: base64 }),
        });

        const data = await res.json();
        if (data.success && data.logoUrl) {
          setLogoUrl(data.logoUrl);
          setLogoPreview(data.logoUrl);
          setSuccessMsg("Company logo updated successfully!");
          setTimeout(() => setSuccessMsg(""), 3500);
        } else {
          setErrorMsg(data.error || "Failed to upload logo.");
        }
      } catch (uploadErr: any) {
        console.error(uploadErr);
        setErrorMsg("Network error. Failed to upload logo.");
      } finally {
        setLogoUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await fetch("/api/auth/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-company-id": selectedCompanyId,
          "x-admin-email": adminEmail,
        },
        body: JSON.stringify({
          companyId: selectedCompanyId,
          name: companyName,
          adminName,
          adminPhone,
          address: companyAddress,
          attendanceMode,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setSuccessMsg("Company details updated successfully!");
        setTimeout(() => setSuccessMsg(""), 4000);
      } else {
        setErrorMsg(data.error || "Failed to update profile details.");
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg("Network error. Failed to save changes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthGate>
      <div className={styles.adminLayout}>
        <Sidebar activeKey="profile" onCompanyChange={(id) => { setSelectedCompanyId(id); fetchProfile(id); }} />

        <main className={styles.mainContent}>
          <div className={styles.topBar}>
            <div>
              <h1 className={styles.pageTitle}>My Company Profile</h1>
              <p className={styles.pageSubtitle}>
                Manage your organization identity, administrator contact details, and attendance preferences.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div style={{
              padding: "12px 16px",
              borderRadius: "10px",
              backgroundColor: "#fef2f2",
              border: "1px solid #fecaca",
              color: "#b91c1c",
              fontSize: "0.9rem",
              marginBottom: "20px",
              display: "flex",
              alignItems: "center",
              gap: "10px"
            }}>
              <AlertCircle size={18} />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div style={{
              padding: "12px 16px",
              borderRadius: "10px",
              backgroundColor: "#f0fdf4",
              border: "1px solid #bbf7d0",
              color: "#15803d",
              fontSize: "0.9rem",
              marginBottom: "20px",
              display: "flex",
              alignItems: "center",
              gap: "10px"
            }}>
              <CheckCircle size={18} />
              <span>{successMsg}</span>
            </div>
          )}

          {loading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
              <Loader2 className="animate-spin" size={36} color="var(--color-primary)" />
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "24px" }}>
              {/* Left Column: Organization & Admin Details Form */}
              <div className="glass-panel" style={{ padding: "28px", borderRadius: "16px", backgroundColor: "#ffffff", border: "1px solid var(--border-light)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
                  <Building2 size={22} color="var(--color-primary)" />
                  <h2 style={{ fontSize: "1.2rem", fontWeight: 700, margin: 0, color: "var(--text-main)" }}>
                    Organization Information
                  </h2>
                </div>

                <form onSubmit={handleSaveProfile} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "6px" }}>
                      Company / Organization Name *
                    </label>
                    <input
                      type="text"
                      className="input"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      required
                      style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem" }}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "6px" }}>
                      Company Address / Headquarters
                    </label>
                    <textarea
                      className="input"
                      value={companyAddress}
                      onChange={(e) => setCompanyAddress(e.target.value)}
                      rows={2}
                      placeholder="e.g. 402, Cyber Tower, Sector 62, Noida"
                      style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem" }}
                    />
                  </div>

                  <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "18px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                      <User size={18} color="var(--color-primary)" />
                      <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: 0, color: "var(--text-main)" }}>
                        Administrator Contact
                      </h3>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                      <div>
                        <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "6px" }}>
                          Admin Name *
                        </label>
                        <input
                          type="text"
                          className="input"
                          value={adminName}
                          onChange={(e) => setAdminName(e.target.value)}
                          required
                          style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.92rem" }}
                        />
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "6px" }}>
                          Admin Mobile / WhatsApp *
                        </label>
                        <input
                          type="text"
                          className="input"
                          value={adminPhone}
                          onChange={(e) => setAdminPhone(e.target.value)}
                          required
                          style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.92rem" }}
                        />
                      </div>
                    </div>

                    <div style={{ marginTop: "14px" }}>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "6px" }}>
                        Registered Work Email (Login ID)
                      </label>
                      <input
                        type="email"
                        className="input"
                        value={adminEmail}
                        readOnly
                        disabled
                        style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", backgroundColor: "#f8fafc", color: "#64748b", fontSize: "0.92rem", cursor: "not-allowed" }}
                      />
                      <span style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "4px", display: "block" }}>
                        Login email is verified and locked to your subscription.
                      </span>
                    </div>
                  </div>

                  <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "18px" }}>
                    <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "8px" }}>
                      Attendance Verification Mode
                    </label>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                      <label style={{
                        padding: "12px",
                        borderRadius: "10px",
                        border: `2px solid ${attendanceMode === "with_photo" ? "var(--color-primary)" : "#cbd5e1"}`,
                        backgroundColor: attendanceMode === "with_photo" ? "rgba(37, 99, 235, 0.04)" : "#ffffff",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                      }}>
                        <input
                          type="radio"
                          name="attendanceMode"
                          value="with_photo"
                          checked={attendanceMode === "with_photo"}
                          onChange={() => setAttendanceMode("with_photo")}
                          style={{ display: "none" }}
                        />
                        <span style={{ fontWeight: 700, fontSize: "0.9rem", color: attendanceMode === "with_photo" ? "var(--color-primary)" : "#334155" }}>
                          📸 With Photo Mode
                        </span>
                        <span style={{ fontSize: "0.76rem", color: "#64748b" }}>
                          Requires live selfie face-match on check-in & check-out.
                        </span>
                      </label>

                      <label style={{
                        padding: "12px",
                        borderRadius: "10px",
                        border: `2px solid ${attendanceMode === "without_photo" ? "var(--color-primary)" : "#cbd5e1"}`,
                        backgroundColor: attendanceMode === "without_photo" ? "rgba(37, 99, 235, 0.04)" : "#ffffff",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                      }}>
                        <input
                          type="radio"
                          name="attendanceMode"
                          value="without_photo"
                          checked={attendanceMode === "without_photo"}
                          onChange={() => setAttendanceMode("without_photo")}
                          style={{ display: "none" }}
                        />
                        <span style={{ fontWeight: 700, fontSize: "0.9rem", color: attendanceMode === "without_photo" ? "var(--color-primary)" : "#334155" }}>
                          ⚡ 1-Tap Mode
                        </span>
                        <span style={{ fontSize: "0.76rem", color: "#64748b" }}>
                          Fast check-in via mobile number & GPS coordinates only.
                        </span>
                      </label>
                    </div>
                  </div>

                  <div style={{ marginTop: "10px" }}>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={saving}
                      style={{ width: "100%", padding: "12px", fontSize: "0.95rem", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}
                    >
                      {saving ? (
                        <>
                          <Loader2 className="animate-spin" size={18} />
                          Saving Changes...
                        </>
                      ) : (
                        <>
                          <Save size={18} />
                          Save Profile Changes
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>

              {/* Right Column: Logo Upload & Subscription Status */}
              <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
                {/* Logo Box */}
                <div className="glass-panel" style={{ padding: "28px", borderRadius: "16px", backgroundColor: "#ffffff", border: "1px solid var(--border-light)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
                    <Camera size={22} color="var(--color-primary)" />
                    <h2 style={{ fontSize: "1.2rem", fontWeight: 700, margin: 0, color: "var(--text-main)" }}>
                      Company Branding Logo
                    </h2>
                  </div>
                  <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", margin: "0 0 16px 0", lineHeight: 1.5 }}>
                    Your logo is featured on check-in kiosks, mobile check-in receipts, and timesheet reports.
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "14px" }}>
                    <div style={{
                      width: "140px",
                      height: "140px",
                      borderRadius: "16px",
                      border: "2px dashed #cbd5e1",
                      backgroundColor: "#f8fafc",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      position: "relative",
                    }}>
                      {logoPreview ? (
                        <img
                          src={logoPreview}
                          alt="Company Logo Preview"
                          style={{ width: "100%", height: "100%", objectFit: "contain", padding: "8px" }}
                        />
                      ) : (
                        <div style={{ textAlign: "center", color: "#94a3b8" }}>
                          <Building2 size={36} style={{ margin: "0 auto 6px" }} />
                          <span style={{ fontSize: "0.75rem", display: "block" }}>No Logo Uploaded</span>
                        </div>
                      )}

                      {logoUploading && (
                        <div style={{
                          position: "absolute",
                          inset: 0,
                          backgroundColor: "rgba(255, 255, 255, 0.8)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}>
                          <Loader2 className="animate-spin" size={24} color="var(--color-primary)" />
                        </div>
                      )}
                    </div>

                    <label style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "10px 18px",
                      borderRadius: "8px",
                      backgroundColor: "#f1f5f9",
                      border: "1px solid #cbd5e1",
                      color: "#334155",
                      fontSize: "0.88rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      transition: "all 0.2s",
                    }}>
                      <Upload size={16} />
                      <span>{logoPreview ? "Replace Logo" : "Upload Logo"}</span>
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/jpg"
                        onChange={handleLogoFileChange}
                        style={{ display: "none" }}
                      />
                    </label>
                    <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                      Max size: 2MB. Formats: PNG, JPG, JPEG.
                    </span>
                  </div>
                </div>

                {/* Subscription Details Box */}
                <div className="glass-panel" style={{ padding: "28px", borderRadius: "16px", backgroundColor: "#ffffff", border: "1px solid var(--border-light)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
                    <CreditCard size={22} color="var(--color-primary)" />
                    <h2 style={{ fontSize: "1.2rem", fontWeight: 700, margin: 0, color: "var(--text-main)" }}>
                      Active Subscription
                    </h2>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid #f1f5f9" }}>
                      <span style={{ fontSize: "0.88rem", color: "#64748b" }}>Current Plan:</span>
                      <span style={{ fontSize: "0.92rem", fontWeight: 700, color: "var(--text-main)" }}>
                        {subscription}
                      </span>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid #f1f5f9" }}>
                      <span style={{ fontSize: "0.88rem", color: "#64748b" }}>Employee Limit:</span>
                      <span style={{ fontSize: "0.92rem", fontWeight: 700, color: "var(--text-main)" }}>
                        {Number(employeeLimit) >= 999990 ? "Unlimited" : `Up to ${employeeLimit} Employees`}
                      </span>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 0" }}>
                      <span style={{ fontSize: "0.88rem", color: "#64748b" }}>Status:</span>
                      <span style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        fontSize: "0.82rem",
                        fontWeight: 700,
                        padding: "3px 10px",
                        borderRadius: "20px",
                        backgroundColor: "#ecfdf5",
                        color: "#059669",
                      }}>
                        <ShieldCheck size={14} /> Active & Verified
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </AuthGate>
  );
}

