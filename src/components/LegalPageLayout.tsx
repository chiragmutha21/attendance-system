import Link from "next/link";
import { ArrowLeft, Calendar, FileText, Mail, MapPin, ShieldCheck } from "lucide-react";
import { LEGAL_ENTITY, LEGAL_POLICY_LIST, LegalPolicyDocument } from "@/lib/legalPolicies";
import PrintPolicyButton from "./PrintPolicyButton";

export default function LegalPageLayout({ policy }: { policy: LegalPolicyDocument }) {
  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f7f9fd",
        color: "#10213d",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <style>{`
        @media print {
          .legal-no-print { display: none !important; }
          body { background: #ffffff !important; }
          .legal-card { box-shadow: none !important; border: none !important; padding: 0 !important; }
        }
      `}</style>

      {/* Top Header */}
      <header
        className="legal-no-print"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 40,
          background: "rgba(255, 255, 255, 0.94)",
          backdropFilter: "blur(10px)",
          borderBottom: "1px solid #dfe6f0",
        }}
      >
        <div
          style={{
            maxWidth: "1080px",
            margin: "0 auto",
            padding: "14px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "16px",
            flexWrap: "wrap",
          }}
        >
          <Link href="/" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
            <img
              src="/images/presivox-logo.png"
              alt="PRESIVOX — Verified Presence. Simplified."
              style={{ height: "38px", width: "auto", display: "block" }}
            />
          </Link>

          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <Link
              href="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 14px",
                borderRadius: "10px",
                border: "1px solid #dfe6f0",
                background: "#ffffff",
                color: "#10213d",
                fontSize: "0.85rem",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              <ArrowLeft size={15} /> Back to Home
            </Link>
            <PrintPolicyButton />
          </div>
        </div>
      </header>

      {/* Quick Policy Navigation Strip */}
      <nav
        className="legal-no-print"
        aria-label="Legal Documents"
        style={{
          background: "#ffffff",
          borderBottom: "1px solid #e2e8f0",
        }}
      >
        <div
          style={{
            maxWidth: "1080px",
            margin: "0 auto",
            padding: "10px 20px",
            display: "flex",
            gap: "8px",
            overflowX: "auto",
            WebkitOverflowScrolling: "touch",
          }}
        >
          {LEGAL_POLICY_LIST.map((item) => {
            const active = item.slug === policy.slug;
            return (
              <Link
                key={item.slug}
                href={item.url}
                style={{
                  whiteSpace: "nowrap",
                  padding: "7px 13px",
                  borderRadius: "999px",
                  fontSize: "0.8rem",
                  fontWeight: 700,
                  textDecoration: "none",
                  border: active ? "1px solid #3566ec" : "1px solid #e2e8f0",
                  background: active ? "#eef4ff" : "#f8fafc",
                  color: active ? "#1d4ed8" : "#475569",
                }}
              >
                {item.shortTitle}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Main Document Body */}
      <main
        style={{
          flex: 1,
          width: "100%",
          maxWidth: "920px",
          margin: "0 auto",
          padding: "32px 20px 56px",
        }}
      >
        <article
          className="legal-card"
          style={{
            background: "#ffffff",
            border: "1px solid #dfe6f0",
            borderRadius: "20px",
            padding: "36px 32px",
            boxShadow: "0 12px 36px rgba(16, 33, 61, 0.05)",
          }}
        >
          {/* Policy Header Banner */}
          <div
            style={{
              borderBottom: "1px solid #e2e8f0",
              paddingBottom: "24px",
              marginBottom: "28px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", flexWrap: "wrap" }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 12px",
                  borderRadius: "999px",
                  background: "#eef4ff",
                  color: "#1d4ed8",
                  fontSize: "0.76rem",
                  fontWeight: 750,
                }}
              >
                <FileText size={13} /> Version {policy.version}
              </span>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 12px",
                  borderRadius: "999px",
                  background: "#f0fdf4",
                  color: "#15803d",
                  fontSize: "0.76rem",
                  fontWeight: 750,
                }}
              >
                <Calendar size={13} /> Effective Date: {policy.effectiveDate}
              </span>
            </div>

            <h1
              style={{
                fontSize: "clamp(1.5rem, 3vw, 2.05rem)",
                fontWeight: 850,
                color: "#10213d",
                letterSpacing: "-0.4px",
                margin: "0 0 8px",
                lineHeight: 1.2,
              }}
            >
              {policy.title}
            </h1>

            <p style={{ fontSize: "0.86rem", color: "#64748b", margin: 0 }}>
              Website:{" "}
              <a href={LEGAL_ENTITY.website} style={{ color: "#3566ec", fontWeight: 600 }}>
                {LEGAL_ENTITY.website}
              </a>{" "}
              · Legal Entity: <strong style={{ color: "#334155" }}>{LEGAL_ENTITY.entityName}</strong>
            </p>
          </div>

          {/* Optional Intro */}
          {policy.intro && policy.intro.length > 0 && (
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                padding: "16px 18px",
                marginBottom: "26px",
              }}
            >
              {policy.intro.map((text, idx) => (
                <p
                  key={idx}
                  style={{
                    fontSize: "0.95rem",
                    color: "#1e293b",
                    lineHeight: 1.65,
                    margin: idx === 0 ? 0 : "8px 0 0",
                    fontWeight: 550,
                  }}
                >
                  {text}
                </p>
              ))}
            </div>
          )}

          {/* Policy Sections */}
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            {policy.sections.map((section) => (
              <section key={section.heading}>
                <h2
                  style={{
                    fontSize: "1.12rem",
                    fontWeight: 800,
                    color: "#10213d",
                    margin: "0 0 10px",
                    lineHeight: 1.35,
                  }}
                >
                  {section.heading}
                </h2>

                {section.paragraphs?.map((para, i) => (
                  <p
                    key={i}
                    style={{
                      fontSize: "0.94rem",
                      color: "#334155",
                      lineHeight: 1.7,
                      margin: "0 0 10px",
                    }}
                  >
                    {para}
                  </p>
                ))}

                {section.bullets && section.bullets.length > 0 && (
                  <ul
                    style={{
                      margin: "6px 0 12px",
                      paddingLeft: "22px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                    }}
                  >
                    {section.bullets.map((bullet, i) => (
                      <li
                        key={i}
                        style={{
                          fontSize: "0.93rem",
                          color: "#334155",
                          lineHeight: 1.6,
                        }}
                      >
                        {bullet}
                      </li>
                    ))}
                  </ul>
                )}

                {section.afterBullets?.map((para, i) => (
                  <p
                    key={i}
                    style={{
                      fontSize: "0.94rem",
                      color: "#334155",
                      lineHeight: 1.7,
                      margin: "0 0 10px",
                    }}
                  >
                    {para}
                  </p>
                ))}

                {section.subsections && section.subsections.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "10px" }}>
                    {section.subsections.map((sub) => (
                      <div
                        key={sub.subheading}
                        style={{
                          background: "#f8fafc",
                          border: "1px solid #edf2f7",
                          borderRadius: "12px",
                          padding: "14px 18px",
                        }}
                      >
                        <h3
                          style={{
                            fontSize: "0.98rem",
                            fontWeight: 750,
                            color: "#10213d",
                            margin: "0 0 8px",
                          }}
                        >
                          {sub.subheading}
                        </h3>
                        {sub.paragraphs?.map((p, idx) => (
                          <p
                            key={idx}
                            style={{ fontSize: "0.91rem", color: "#475569", margin: "0 0 6px", lineHeight: 1.6 }}
                          >
                            {p}
                          </p>
                        ))}
                        {sub.bullets && (
                          <ul
                            style={{
                              margin: "4px 0 0",
                              paddingLeft: "20px",
                              display: "flex",
                              flexDirection: "column",
                              gap: "4px",
                            }}
                          >
                            {sub.bullets.map((b, idx) => (
                              <li key={idx} style={{ fontSize: "0.91rem", color: "#334155", lineHeight: 1.55 }}>
                                {b}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>

          {policy.footerNote && (
            <div
              style={{
                marginTop: "28px",
                paddingTop: "18px",
                borderTop: "1px solid #e2e8f0",
                fontSize: "0.88rem",
                fontWeight: 700,
                color: "#1e3a8a",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <ShieldCheck size={17} color="#3566ec" />
              <span>{policy.footerNote}</span>
            </div>
          )}
        </article>
      </main>

      {/* Public Legal Footer */}
      <footer
        className="legal-no-print"
        style={{
          background: "#ffffff",
          borderTop: "1px solid #dfe6f0",
          padding: "28px 20px",
        }}
      >
        <div
          style={{
            maxWidth: "1080px",
            margin: "0 auto",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: "16px",
              alignItems: "flex-start",
            }}
          >
            <div>
              <div style={{ fontWeight: 850, fontSize: "0.96rem", color: "#10213d" }}>
                PRESIVOX · Verified Presence. Simplified.
              </div>
              <div
                style={{
                  fontSize: "0.82rem",
                  color: "#64748b",
                  marginTop: "6px",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <MapPin size={14} color="#3566ec" />
                <span>
                  {LEGAL_ENTITY.entityName}, {LEGAL_ENTITY.address}
                </span>
              </div>
              <div
                style={{
                  fontSize: "0.82rem",
                  color: "#64748b",
                  marginTop: "4px",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <Mail size={14} color="#3566ec" />
                <a href={`mailto:${LEGAL_ENTITY.email}`} style={{ color: "#3566ec", fontWeight: 600 }}>
                  {LEGAL_ENTITY.email}
                </a>
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", fontSize: "0.82rem" }}>
              {LEGAL_POLICY_LIST.map((item) => (
                <Link
                  key={item.slug}
                  href={item.url}
                  style={{ color: "#334155", fontWeight: 650, textDecoration: "none" }}
                >
                  {item.shortTitle}
                </Link>
              ))}
            </div>
          </div>

          <div
            style={{
              borderTop: "1px solid #f1f5f9",
              paddingTop: "12px",
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "8px",
              fontSize: "0.78rem",
              color: "#64748b",
            }}
          >
            <span>© 2026 Presivox · All rights reserved.</span>
            <span>
              A Product of{" "}
              <a
                href={LEGAL_ENTITY.companyWebsite}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "#3566ec", fontWeight: 700, textDecoration: "underline" }}
              >
                {LEGAL_ENTITY.entityName}
              </a>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
