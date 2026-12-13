# Presivox — Legal, Privacy & Compliance Deployment Summary

**Effective Date:** 10th December, 2026  
**Policy Version:** 1.0  
**Application:** https://www.presivox.com  
**Legal Entity:** Solution Planets (6, Naresh Smruti, S L Road, Tambenagar, Mulund West, Mumbai - 400080, India)

---

## 1. Public Legal Pages & Footer
All 5 public legal routes are accessible without authentication, mobile-responsive, SEO-tagged, display Version `1.0` + Effective Date `10th December, 2026`, and include a **Print / Save PDF** button:
- `/terms-and-conditions`
- `/privacy-policy`
- `/refund-policy`
- `/data-processing-agreement`
- `/employee-privacy-notice`

All 5 links, `Solution Planets` address, and `info@solutionplanets.com` are linked in the public footer (`src/app/page.tsx`) and across all legal pages (`src/components/LegalPageLayout.tsx`).

---

## 2. Database Schema Changes & SQL Migration
- **SQL Migration File:** `prisma/sql/20261213_legal_compliance_migration.sql` (idempotent, `public` schema only, zero destructive changes, does not touch Supabase `auth` schema).
- **New Table:** `public.policy_acceptances` (append-only audit table storing `company_id`, `plan_request_id`, `user_id`, `actor_email`, `policy_type`, `policy_version`, `policy_content_hash` [SHA-256], `accepted_at`, `acceptance_source`, `acceptance_type`, limited `ip_address` & truncated `user_agent`).
- **New Columns on `public.employee_details`:**
  - `employee_notice_version` (`TEXT`, nullable)
  - `employee_notice_provided_at` (`TIMESTAMPTZ(6)`, nullable)
  - `employee_notice_provided_by` (`TEXT`, nullable)

---

## 3. Third-Party Processing Review (Section 17)

| Provider | Data Processed | Purpose | Storage / Processing Location | Access Controls & Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Supabase (PostgreSQL & Auth)** | Organization details, admin accounts, employee registry, attendance records, policy acceptances | Primary relational database & authentication | Configured Supabase region (e.g., `ap-northeast-2`) | Server-side `DATABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`; tenant-scoped queries (`companyId`) |
| **Cloudinary** | Employee profile photos, attendance selfies, company logos | Media storage & delivery | Cloudinary cloud storage | Server-side `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` |
| **Google SMTP / Gmail** | Admin email, company name, temporary credentials | Transactional approval & support emails | Google mail infrastructure | Server-side `SMTP_USER` / `SMTP_PASS` (App Password) |
| **Meta WhatsApp API** *(when enabled)* | Employee mobile number, attendance link tokens | Attendance notifications / links | Meta cloud infrastructure | Server-side `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_VERIFY_TOKEN` |
| **Browser `face-api.js`** | Live selfie & registered reference photo | Optional facial similarity verification (`with_photo` mode only) | **Client browser** (runs in-browser via WebGL/CPU; no external face-recognition API; no facial embeddings persisted in DB) | Disabled completely in `without_photo` (1-Tap) mode |

---

## 4. Production Deployment Steps (Docker Compose)
> **Note:** Production runs via **Docker Compose** (not PM2).

1. **Pull latest code:**
   ```bash
   git pull origin main
   ```
2. **Apply SQL Migration (safe & idempotent — skip if already applied to the same Supabase DB):**
   Run `prisma/sql/20261213_legal_compliance_migration.sql` in Supabase SQL Editor or via `psql`.
3. **Environment Variables:** No new `.env` variables are required. Ensure existing secrets remain outside Git and Docker image layers. *(Recommended: rotate any previously exposed credentials as noted in Section 16.)*
4. **Rebuild & Restart Containers:**
   ```bash
   docker compose build
   docker compose up -d
   ```
   *(Ensure `npx prisma generate` runs during the Docker build stage before `npm run build`.)*

---

## 5. Existing Customer Impact & Rollback Considerations
- **Existing Customers & Employees:** Zero breaking impact. Existing companies are not forced through onboarding again, and daily employee attendance remains uninterrupted (no commercial Terms checkbox on daily punch screens).
- **Rollback:** All DB changes are purely additive (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`). Rolling back to the previous Docker image will continue to operate safely without needing to drop tables or columns.
