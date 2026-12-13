export type LegalPolicyType =
  | "terms_and_conditions"
  | "privacy_policy"
  | "refund_policy"
  | "data_processing_agreement"
  | "employee_privacy_notice";

export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  afterBullets?: string[];
  subsections?: {
    subheading: string;
    paragraphs?: string[];
    bullets?: string[];
  }[];
}

export interface LegalPolicyDocument {
  type: LegalPolicyType;
  slug: string;
  url: string;
  title: string;
  shortTitle: string;
  seoTitle: string;
  seoDescription: string;
  version: string;
  effectiveDate: string;
  publicationStatus: "published" | "draft" | "archived";
  requiresFreshAcceptance: boolean;
  intro?: string[];
  sections: LegalSection[];
  footerNote?: string;
}

export const LEGAL_ENTITY = {
  brand: "Presivox",
  tagline: "Verified Presence. Simplified.",
  entityName: "Solution Planets",
  address: "6, Naresh Smruti, S L Road, Tambenagar, Mulund West, Mumbai - 400080, India",
  privacyAddress: "6, Naresh Smruti, S L Road, Vithal Nagar, Mulund West, Mumbai - 400080, India",
  email: "info@solutionplanets.com",
  website: "https://www.presivox.com",
  companyWebsite: "https://www.solutionplanets.com/",
};

export const LEGAL_POLICIES: Record<LegalPolicyType, LegalPolicyDocument> = {
  terms_and_conditions: {
    type: "terms_and_conditions",
    slug: "terms-and-conditions",
    url: "/terms-and-conditions",
    title: "PRESIVOX — Terms & Conditions",
    shortTitle: "Terms & Conditions",
    seoTitle: "Terms & Conditions | Presivox — Verified Presence. Simplified.",
    seoDescription:
      "Terms & Conditions governing access to and use of the Presivox cloud-based employee attendance management platform by Solution Planets.",
    version: "1.0",
    effectiveDate: "10th December, 2026",
    publicationStatus: "published",
    requiresFreshAcceptance: true,
    sections: [
      {
        heading: "1. Introduction",
        paragraphs: [
          "Presivox is a cloud-based employee attendance management platform offered by Solution Planets, India, hereinafter referred to as “Presivox”, “we”, “us” or “our”.",
          "These Terms & Conditions govern access to and use of the Presivox website, application and related services.",
          "By registering an organization, purchasing a subscription or accepting these Terms, the customer agrees to be bound by these Terms & Conditions.",
        ],
      },
      {
        heading: "2. Nature of the Service",
        paragraphs: [
          "Presivox is designed to simplify employee attendance management without requiring dedicated biometric machines or specialized attendance hardware.",
          "Depending on the selected subscription plan and organizational configuration, Presivox may provide:",
        ],
        bullets: [
          "QR code-based IN and OUT attendance.",
          "Registered mobile number-based employee identification.",
          "Employee photograph capture and optional facial verification.",
          "GPS location capture during attendance marking.",
          "Location-based attendance restrictions.",
          "Employee and branch management.",
          "Attendance records, working hours and reports.",
          "Administrative dashboards.",
        ],
        afterBullets: [
          "Presivox is not a comprehensive Human Resource Management System (HRMS), payroll processing system, continuous employee surveillance system or statutory labour compliance certification service.",
        ],
      },
      {
        heading: "3. Eligibility and Account Registration",
        paragraphs: [
          "The person registering an organization must be authorized to act on behalf of that organization and enter into contractual arrangements.",
          "Customers must provide accurate, complete and updated registration information.",
          "Presivox reserves the right to verify, approve or reject registration and subscription requests for legitimate operational, security or legal reasons.",
        ],
      },
      {
        heading: "4. Subscription Plans and Charges",
        paragraphs: [
          "Presivox operates on an annual subscription model.",
          "Subscription charges, employee limits, available features and applicable taxes shall be communicated on the website or in the relevant commercial quotation.",
          "Unless otherwise specified:",
        ],
        bullets: [
          "Subscription validity is twelve months from activation.",
          "Applicable GST and other statutory taxes shall be charged separately where required.",
          "Employee and branch limits shall depend on the selected plan.",
          "Subscription activation is subject to payment confirmation and account approval.",
          "Subscription fees do not include mobile devices, internet connectivity or other equipment required by the customer.",
        ],
        afterBullets: [
          "Renewals shall be subject to the applicable renewal terms communicated to the customer.",
          "Automatic renewal or payment deduction shall not occur without appropriate authorization.",
          "Presivox may revise pricing for future purchases and renewals. Such revisions shall not retrospectively alter an existing paid subscription.",
        ],
      },
      {
        heading: "5. Customer Responsibilities",
        paragraphs: ["The customer shall:"],
        bullets: [
          "Provide accurate employee and organizational information.",
          "Ensure that employee information is collected and processed lawfully.",
          "Inform employees about the attendance system and applicable data collection practices.",
          "Obtain consent wherever required under applicable law.",
          "Configure attendance, verification and location settings appropriately.",
          "Maintain confidentiality of administrator credentials.",
          "Review attendance records and discrepancies regularly.",
          "Prevent unauthorized access to employee information.",
          "Use Presivox only for legitimate and lawful purposes.",
        ],
        afterBullets: [
          "The customer is responsible for actions performed through its authorized administrator accounts.",
        ],
      },
      {
        heading: "6. Employee Identification and Attendance Verification",
        paragraphs: [
          "Presivox may offer different attendance verification modes.",
          "Where mobile-number-based identification is selected, matching a registered mobile number identifies the corresponding employee record but does not independently establish the identity of the individual entering that number.",
          "Where photograph capture or facial verification is enabled, verification results may be affected by lighting, camera quality, appearance, device limitations and other technical factors.",
          "Presivox does not guarantee that any attendance verification method will eliminate impersonation, proxy attendance or fraudulent attendance.",
          "Customers must select verification settings appropriate to their operational requirements.",
        ],
      },
      {
        heading: "7. QR Codes and Location Verification",
        paragraphs: [
          "Presivox uses QR codes to initiate attendance workflows.",
          "Customers are responsible for displaying and managing attendance QR codes appropriately.",
          "QR codes may be photographed, copied or shared. Scanning a QR code alone does not conclusively establish physical presence.",
          "Where GPS location capture or geofencing is enabled, location information depends on device permissions, browser capabilities, GPS availability and location accuracy.",
          "Location readings may be inaccurate, unavailable or manipulated.",
          "Presivox does not guarantee that every attendance record conclusively establishes an employee's physical presence at a particular location.",
        ],
      },
      {
        heading: "8. Attendance Records and Employment Decisions",
        paragraphs: [
          "Presivox provides attendance information as an administrative and operational tool.",
          "Customers remain responsible for reviewing and validating attendance records before using them for:",
        ],
        bullets: [
          "Salary calculations or deductions.",
          "Disciplinary action.",
          "Employee performance assessment.",
          "Employment termination.",
          "Statutory attendance or labour compliance reporting.",
        ],
        afterBullets: [
          "Customers should provide reasonable procedures for employees to report and correct attendance discrepancies.",
          "Presivox is not responsible for employment decisions independently made by customers.",
        ],
      },
      {
        heading: "9. Privacy and Employee Information",
        paragraphs: [
          "Personal information shall be processed in accordance with the Presivox Privacy Policy, applicable law and, where applicable, the Data Processing Agreement.",
          "The customer determines the purposes and configuration of employee attendance processing.",
          "Presivox processes employee attendance information on behalf of the customer and may independently process customer registration, billing, security and support information for its own legitimate operational purposes.",
        ],
      },
      {
        heading: "10. Acceptable Use",
        paragraphs: ["Customers and users shall not:"],
        bullets: [
          "Attempt to gain unauthorized access to the platform.",
          "Upload unlawful, malicious or misleading information.",
          "Use the platform for unauthorized surveillance or tracking.",
          "Access another organization's employee records.",
          "Attempt to bypass subscription limits or security controls.",
          "Reverse engineer or interfere with the platform except where expressly permitted by law.",
          "Use the platform in a manner that violates applicable privacy, employment or other laws.",
        ],
      },
      {
        heading: "11. Third-Party Services",
        paragraphs: [
          "Presivox may use third-party infrastructure, database, authentication, image storage, email and communication services.",
          "Certain platform functions may depend on the availability of these services.",
          "Presivox shall take reasonable measures to select and manage its service providers but does not guarantee uninterrupted availability of third-party services.",
        ],
      },
      {
        heading: "12. Service Availability and Maintenance",
        paragraphs: [
          "Presivox shall make commercially reasonable efforts to maintain service availability.",
          "Temporary interruptions may occur due to maintenance, upgrades, infrastructure failures, network problems, security incidents or circumstances beyond reasonable control.",
          "Unless separately agreed in writing, Presivox does not provide a guaranteed service-level agreement or uninterrupted availability commitment.",
        ],
      },
      {
        heading: "13. Intellectual Property",
        paragraphs: [
          "The Presivox software, website, branding, interface, documentation and associated intellectual property remain the property of Solution Planets or its respective licensors.",
          "Customers receive a limited, non-exclusive and non-transferable right to use the platform during their valid subscription period.",
          "Customers retain their rights in the organizational and employee information they provide, subject to applicable law and the rights of individual employees.",
        ],
      },
      {
        heading: "14. Suspension and Termination",
        paragraphs: ["Presivox may suspend or restrict access where reasonably necessary due to:"],
        bullets: [
          "Subscription expiry or non-payment.",
          "Material violation of these Terms.",
          "Unauthorized or unlawful use.",
          "Security risks.",
          "Legal or regulatory requirements.",
        ],
        afterBullets: [
          "Where reasonably practicable, customers shall be informed of the reason for suspension and given an opportunity to resolve the issue.",
          "Data access, retention and deletion following expiry or termination shall be governed by the applicable Privacy Policy and Data Processing Agreement.",
        ],
      },
      {
        heading: "15. Cancellation and Refunds",
        paragraphs: [
          "Cancellation and refund requests shall be governed by the Presivox Cancellation & Refund Policy.",
          "Nothing in these Terms restricts any mandatory statutory refund or consumer protection rights.",
        ],
      },
      {
        heading: "16. Limitation of Liability",
        paragraphs: [
          "To the extent permitted by applicable law, Presivox shall not be liable for indirect, incidental, special or consequential losses arising from the use or inability to use the platform.",
          "Subject to applicable law, the aggregate contractual liability of Presivox arising from the service shall ordinarily not exceed the subscription fees paid by the affected customer during the twelve months preceding the event giving rise to the claim.",
          "These limitations shall not exclude liability that cannot lawfully be excluded, including applicable liability arising from fraud, wilful misconduct or statutory obligations.",
        ],
      },
      {
        heading: "17. Force Majeure",
        paragraphs: [
          "Neither party shall be responsible for delays or failures caused by events beyond its reasonable control, including natural disasters, government restrictions, widespread telecommunications failures or major infrastructure disruptions.",
          "This provision does not remove obligations that remain applicable under law.",
        ],
      },
      {
        heading: "18. Changes to the Service and Terms",
        paragraphs: [
          "Presivox may update its features, services and policies from time to time.",
          "Material changes shall be communicated through appropriate channels. Where fresh acceptance is required, customers shall be requested to accept the updated Terms.",
        ],
      },
      {
        heading: "19. Governing Law and Jurisdiction",
        paragraphs: [
          "These Terms shall be governed by the laws of India.",
          "Subject to mandatory statutory rights and applicable jurisdictional requirements, disputes shall be subject to the jurisdiction of competent courts in Mumbai, Maharashtra.",
          "The parties shall first attempt to resolve disputes amicably.",
        ],
      },
      {
        heading: "20. Contact Information",
        paragraphs: [
          "Presivox — A product of Solution Planets",
          "Legal entity: Solution Planets",
          "Registered address: 6, Naresh Smruti, S L Road, Tambenagar, Mulund West, Mumbai - 400080, India.",
          "Email: info@solutionplanets.com",
          "Website: https://www.presivox.com",
        ],
      },
    ],
  },

  privacy_policy: {
    type: "privacy_policy",
    slug: "privacy-policy",
    url: "/privacy-policy",
    title: "PRESIVOX — Privacy Policy",
    shortTitle: "Privacy Policy",
    seoTitle: "Privacy Policy | Presivox — Verified Presence. Simplified.",
    seoDescription:
      "Privacy Policy explaining how Presivox (Solution Planets) collects, uses, stores, discloses, and protects personal information under applicable Indian law including DPDP Act, 2023.",
    version: "1.0",
    effectiveDate: "10th December, 2026",
    publicationStatus: "published",
    requiresFreshAcceptance: false,
    sections: [
      {
        heading: "1. Introduction",
        paragraphs: [
          "Presivox, a product of Solution Planets, respects the privacy of its customers, employees, website visitors and other users.",
          "This Privacy Policy explains how personal information is collected, used, stored, disclosed and protected when individuals and organizations use Presivox.",
          "We process personal information in accordance with applicable Indian privacy and data protection laws, including the Digital Personal Data Protection Act, 2023 and associated rules as and when applicable.",
        ],
      },
      {
        heading: "2. Our Role in Processing Personal Information",
        paragraphs: [
          "For employee attendance information, the customer organization generally determines the purpose and manner of processing.",
          "In such circumstances, the customer acts as the Data Fiduciary and Presivox acts as a Data Processor on its behalf.",
          "For information collected directly for customer registration, billing, website operation, account security, support and business administration, Solution Planets may independently act as a Data Fiduciary.",
        ],
      },
      {
        heading: "3. Information We Collect",
        subsections: [
          {
            subheading: "3.1 Customer and Organization Information",
            paragraphs: ["We may collect:"],
            bullets: [
              "Organization name and business address.",
              "Administrator name.",
              "Email address and mobile number.",
              "Subscription and billing information.",
              "Branch and office details.",
              "Attendance configuration and office location information.",
              "Account authentication information.",
            ],
          },
          {
            subheading: "3.2 Employee Information",
            paragraphs: ["Depending on the customer's configuration, we may process:"],
            bullets: [
              "Employee name and employee identifier.",
              "Registered mobile number.",
              "Assigned organization and branch.",
              "Employee profile photograph.",
              "Attendance photographs or selfies.",
              "Facial verification information, where enabled.",
              "Attendance dates and timestamps.",
              "GPS coordinates and available location accuracy information.",
              "IN and OUT attendance records.",
              "Working hours and attendance reports.",
            ],
          },
          {
            subheading: "3.3 Technical Information",
            paragraphs: [
              "We may collect technical information reasonably required for operating and securing the service, including:",
            ],
            bullets: [
              "IP addresses.",
              "Browser and device information.",
              "Authentication and session information.",
              "Application activity and error logs.",
              "Security-related events.",
            ],
          },
        ],
      },
      {
        heading: "4. How Information Is Collected",
        paragraphs: ["Information may be collected when:"],
        bullets: [
          "An organization registers or purchases a subscription.",
          "An administrator creates or updates employee records.",
          "An employee marks attendance.",
          "A user grants browser camera or location permissions.",
          "A user contacts customer support.",
          "A user accesses or interacts with the website or application.",
        ],
      },
      {
        heading: "5. Purposes of Processing",
        paragraphs: ["Personal information may be processed for:"],
        bullets: [
          "Creating and managing customer accounts.",
          "Identifying employee attendance records.",
          "Recording IN and OUT attendance.",
          "Performing configured attendance verification.",
          "Capturing location at the time of attendance.",
          "Generating attendance reports.",
          "Managing subscriptions and billing.",
          "Providing customer support.",
          "Maintaining platform security and reliability.",
          "Detecting unauthorized or fraudulent activity.",
          "Complying with applicable legal obligations.",
        ],
        afterBullets: [
          "Personal information shall not be used for unrelated purposes without an appropriate lawful basis.",
        ],
      },
      {
        heading: "6. Mobile Number-Based Attendance",
        paragraphs: [
          "Where an organization selects mobile-number-based attendance, Presivox uses the registered mobile number to identify the corresponding employee record.",
          "Mobile-number matching alone does not independently authenticate the person entering the number.",
          "Facial verification shall not be performed when that feature is disabled.",
        ],
      },
      {
        heading: "7. Photographs and Facial Verification",
        paragraphs: [
          "Where enabled by the customer, Presivox may capture or process employee photographs for attendance recording or facial verification.",
          "Such processing shall be limited to the attendance-related purposes communicated to the employee.",
          "Presivox shall not use employee facial information for advertising, unrelated profiling, public facial identification or training general-purpose artificial intelligence models.",
          "Where facial verification is used, the applicable technical method, storage of facial templates or embeddings, processing location and retention arrangements shall be disclosed in the relevant employee notice or supplementary documentation.",
          "Customers are responsible for establishing an appropriate lawful basis for such processing and obtaining consent wherever required.",
        ],
      },
      {
        heading: "8. GPS Location Information",
        paragraphs: [
          "Presivox may request access to the employee's device location when attendance is marked.",
          "Location information may be used to:",
        ],
        bullets: [
          "Record the location associated with attendance.",
          "Compare attendance location against an organization's configured office or branch location.",
          "Support configured geofencing rules.",
          "Assist authorized administrators in reviewing attendance records.",
        ],
        afterBullets: [
          "Presivox is not intended to continuously track employees outside the attendance workflow.",
          "Employees may manage location permissions through their device or browser settings. Refusing permission may prevent attendance submission where location is required by the organization's configuration.",
        ],
      },
      {
        heading: "9. Cookies and Similar Technologies",
        paragraphs: [
          "Presivox may use essential cookies, browser storage and similar technologies for authentication, session management, security and user preferences.",
          "Non-essential analytics, advertising or tracking technologies, if introduced, shall be disclosed and managed in accordance with applicable requirements.",
        ],
      },
      {
        heading: "10. Sharing of Personal Information",
        paragraphs: ["Personal information may be shared with:"],
        bullets: [
          "Authorized administrators of the relevant customer organization.",
          "Infrastructure and hosting service providers.",
          "Database and authentication service providers.",
          "Image storage and processing service providers.",
          "Email and communication service providers.",
          "Professional advisers where reasonably necessary.",
          "Government authorities where legally required.",
        ],
        afterBullets: [
          "Presivox does not sell employee attendance information to advertisers or data brokers.",
        ],
      },
      {
        heading: "11. Third-Party Service Providers",
        paragraphs: ["Presivox may use services including:"],
        bullets: [
          "Supabase for database, authentication and related infrastructure.",
          "Cloudinary for image storage and related services.",
          "Google email infrastructure for service-related email communication.",
          "Meta WhatsApp services where communication functionality is enabled.",
          "Server hosting and infrastructure providers.",
        ],
        afterBullets: [
          "Only information reasonably necessary for the relevant service should be shared with each provider.",
          "An updated list of relevant service providers and processing locations shall be maintained.",
        ],
      },
      {
        heading: "12. International Data Processing",
        paragraphs: [
          "Certain service providers may process or store information outside India.",
          "Such processing shall be subject to applicable Indian data protection requirements, contractual safeguards and any legally applicable restrictions on international transfers.",
          "Customers requiring specific data residency arrangements should confirm their requirements with Presivox before subscribing.",
        ],
      },
      {
        heading: "13. Data Security",
        paragraphs: [
          "Presivox shall implement reasonable technical and organizational safeguards appropriate to the nature of the information processed.",
          "These safeguards shall include, as applicable:",
        ],
        bullets: [
          "Secure communication protocols.",
          "Authentication and access controls.",
          "Separation of customer organization data.",
          "Restricted administrative access.",
          "Protection of credentials and application secrets.",
          "Appropriate storage security.",
          "Security monitoring and incident management.",
          "Backup and recovery arrangements.",
        ],
        afterBullets: [
          "No internet-based system can guarantee absolute security.",
          "Users should promptly report suspected unauthorized access or security incidents.",
        ],
      },
      {
        heading: "14. Data Retention",
        paragraphs: [
          "Personal information shall be retained only for as long as reasonably necessary for the applicable processing purposes, contractual obligations and legal requirements.",
          "Subject to the finalized retention schedule:",
        ],
        bullets: [
          "Attendance records may be retained during an active subscription.",
          "Photographs and facial verification information may be subject to shorter retention periods where appropriate.",
          "Financial and billing records may be retained as required by law.",
          "Security logs and backups may be retained for legitimate security and recovery purposes.",
        ],
        afterBullets: [
          "Following subscription expiry or termination, customer information shall be made available for export and subsequently deleted or anonymized in accordance with the applicable retention schedule and legal requirements.",
          "Information subject to a lawful preservation obligation may be retained for the duration of that obligation.",
        ],
      },
      {
        heading: "15. Individual Privacy Rights",
        paragraphs: ["Subject to applicable law, individuals may have rights relating to:"],
        bullets: [
          "Access to information about personal data processing.",
          "Correction and updating of inaccurate information.",
          "Erasure of personal information where applicable.",
          "Withdrawal of consent where consent is the basis of processing.",
          "Grievance redressal.",
          "Nomination and other rights available under applicable law.",
        ],
        afterBullets: [
          "Employees should ordinarily submit attendance-related privacy and correction requests to their employer.",
          "Where Presivox receives a request concerning information processed on behalf of a customer, it shall appropriately direct or assist with the request.",
          "Requests concerning information independently controlled by Solution Planets may be submitted directly to Presivox.",
        ],
      },
      {
        heading: "16. Withdrawal of Consent",
        paragraphs: [
          "Where processing relies on consent, individuals may withdraw that consent through the applicable process.",
          "Withdrawal shall not invalidate processing lawfully performed before withdrawal.",
          "Where withdrawal affects attendance verification, the customer organization should determine an appropriate alternative attendance arrangement consistent with applicable law.",
        ],
      },
      {
        heading: "17. Children's Information",
        paragraphs: [
          "Presivox is intended for business and workforce attendance management.",
          "Customers must not submit information relating to children unless such processing is lawful and all applicable safeguards and authorization requirements have been satisfied.",
        ],
      },
      {
        heading: "18. Personal Data Breaches",
        paragraphs: [
          "Presivox shall take reasonable steps to investigate, contain and mitigate personal data breaches.",
          "Where required, affected customers, individuals and relevant authorities shall be notified in accordance with applicable law and contractual responsibilities.",
        ],
      },
      {
        heading: "19. Changes to This Policy",
        paragraphs: [
          "This Privacy Policy may be updated to reflect changes in functionality, processing practices or legal requirements.",
          "Material changes shall be communicated appropriately.",
        ],
      },
      {
        heading: "20. Privacy and Grievance Contact",
        paragraphs: [
          "For privacy-related questions, grievances or requests, contact:",
          "Presivox — A product of Solution Planets",
          "Solution Planets",
          "Email: info@solutionplanets.com",
          "Registered address: 6, Naresh Smruti, S L Road, Vithal Nagar, Mulund West, Mumbai - 400080, India",
          "Website: https://www.presivox.com",
          "Grievances shall be handled within applicable statutory timelines.",
        ],
      },
    ],
  },

  refund_policy: {
    type: "refund_policy",
    slug: "refund-policy",
    url: "/refund-policy",
    title: "PRESIVOX — Cancellation & Refund Policy",
    shortTitle: "Cancellation & Refund Policy",
    seoTitle: "Cancellation & Refund Policy | Presivox — Verified Presence. Simplified.",
    seoDescription:
      "Cancellation, renewal, upgrade, downgrade, and refund policy for Presivox annual subscription plans.",
    version: "1.0",
    effectiveDate: "10th December, 2026",
    publicationStatus: "published",
    requiresFreshAcceptance: true,
    sections: [
      {
        heading: "1. Subscription Model",
        paragraphs: [
          "Presivox provides employee attendance management services through annual subscription plans.",
          "Subscription charges are payable for the selected plan and applicable subscription period.",
        ],
      },
      {
        heading: "2. Subscription Activation",
        paragraphs: [
          "A subscription shall be considered activated when payment has been verified and the customer has been granted access to the subscribed service.",
        ],
      },
      {
        heading: "3. Cancellation Before Activation",
        paragraphs: [
          "Customers may request cancellation before subscription activation.",
          "Where payment has been received but the subscription has not been activated, the customer shall ordinarily be eligible for a full refund.",
        ],
      },
      {
        heading: "4. Cancellation After Activation",
        paragraphs: [
          "Once a subscription has been activated, subscription fees are generally non-refundable for voluntary cancellation, non-usage or changes in the customer's business requirements.",
          "This restriction does not affect any refund rights available under applicable law or expressly agreed commercial terms.",
          "Customers may discontinue using the service during their subscription period.",
        ],
      },
      {
        heading: "5. Duplicate or Excess Payments",
        paragraphs: [
          "Where a customer has made a duplicate or excess payment, the verified excess amount shall be refunded.",
        ],
      },
      {
        heading: "6. Service Activation Failure",
        paragraphs: [
          "Where Presivox is unable to activate the purchased subscription due to a problem attributable to Presivox, reasonable efforts shall be made to resolve the issue.",
          "If the issue cannot be resolved within a reasonable period, the customer may request an appropriate refund.",
        ],
      },
      {
        heading: "7. Subscription Upgrades",
        paragraphs: [
          "Customers may request an upgrade to a higher subscription plan.",
          "Applicable charges, adjustments for unused subscription value and revised subscription validity shall be communicated before the upgrade is confirmed.",
        ],
      },
      {
        heading: "8. Subscription Downgrades",
        paragraphs: [
          "Downgrades shall ordinarily take effect from the next subscription renewal unless otherwise agreed in writing.",
        ],
      },
      {
        heading: "9. Subscription Renewal",
        paragraphs: [
          "Customers may choose whether to renew their subscriptions.",
          "Presivox shall not automatically deduct renewal charges without appropriate authorization.",
        ],
      },
      {
        heading: "10. Subscription Expiry",
        paragraphs: [
          "Following expiry, attendance submission and other subscribed features may be restricted.",
          "Data access, export and deletion shall be governed by the applicable data retention arrangements.",
        ],
      },
      {
        heading: "11. Refund Processing",
        paragraphs: [
          "Refund requests must include sufficient information to identify and verify the relevant transaction.",
          "Approved refunds shall ordinarily be initiated within seven to ten business days of approval, subject to banking and payment processing timelines.",
          "Refunds shall normally be made through the original payment method or another verified method agreed with the customer.",
        ],
      },
      {
        heading: "12. Requesting Cancellation or Refund",
        paragraphs: [
          "Customers may submit requests to:",
          "Email: info@solutionplanets.com",
          "Please include the registered organization name, administrator email address, subscription details, payment reference and reason for the request.",
        ],
      },
      {
        heading: "13. Statutory Rights",
        paragraphs: [
          "Nothing in this policy limits mandatory rights or remedies available under applicable Indian law.",
        ],
      },
    ],
  },

  data_processing_agreement: {
    type: "data_processing_agreement",
    slug: "data-processing-agreement",
    url: "/data-processing-agreement",
    title: "PRESIVOX — Data Processing Agreement",
    shortTitle: "Data Processing Agreement",
    seoTitle: "Data Processing Agreement | Presivox — Verified Presence. Simplified.",
    seoDescription:
      "Data Processing Agreement (DPA) between Customer Organizations and Solution Planets governing employee attendance data processing on Presivox.",
    version: "1.0",
    effectiveDate: "10th December, 2026",
    publicationStatus: "published",
    requiresFreshAcceptance: true,
    intro: [
      "This Data Processing Agreement forms part of the agreement between the customer organization (“Customer”) and Solution Planets, operating the Presivox platform (“Processor”).",
    ],
    sections: [
      {
        heading: "1. Purpose and Scope",
        paragraphs: [
          "This Agreement governs the processing of personal information by Presivox on behalf of the Customer in connection with employee attendance management services.",
        ],
      },
      {
        heading: "2. Roles of the Parties",
        paragraphs: [
          "The Customer acts as the Data Fiduciary for employee personal information processed for attendance management.",
          "Presivox acts as the Data Processor to the extent it processes such information on behalf of and under the documented instructions of the Customer.",
          "Each party shall comply with applicable data protection obligations relevant to its role.",
        ],
      },
      {
        heading: "3. Processing Instructions",
        paragraphs: ["Presivox shall process Customer personal information only:"],
        bullets: [
          "To provide the subscribed services.",
          "In accordance with the Customer's documented instructions and selected configurations.",
          "To maintain service security and reliability as authorized.",
          "As required by applicable law.",
        ],
        afterBullets: [
          "Where Presivox reasonably believes an instruction violates applicable data protection law, it shall notify the Customer and may suspend the affected processing where appropriate.",
        ],
      },
      {
        heading: "4. Nature and Purpose of Processing",
        paragraphs: [
          "Processing may include collection, recording, storage, retrieval, verification, transmission, reporting, correction, export and deletion of attendance-related personal information.",
          "Processing shall be limited to the purposes necessary for providing and supporting the contracted service.",
        ],
      },
      {
        heading: "5. Categories of Data Subjects",
        paragraphs: ["Personal information may relate to:"],
        bullets: [
          "Employees.",
          "Contractors and other authorized workers.",
          "Customer administrators.",
          "Other authorized users of the Customer's attendance system.",
        ],
      },
      {
        heading: "6. Categories of Personal Information",
        paragraphs: ["Depending on the subscribed functionality and configuration:"],
        bullets: [
          "Names and employee identifiers.",
          "Mobile numbers and relevant contact details.",
          "Employee photographs.",
          "Attendance selfies.",
          "Facial verification information where enabled.",
          "GPS coordinates.",
          "Attendance dates and timestamps.",
          "Branch and organizational information.",
          "Working hours and attendance reports.",
          "Relevant technical and security logs.",
        ],
      },
      {
        heading: "7. Customer Obligations",
        paragraphs: ["The Customer shall:"],
        bullets: [
          "Establish a lawful basis for processing employee information.",
          "Provide appropriate privacy notices.",
          "Obtain consent wherever legally required.",
          "Ensure information provided is accurate and relevant.",
          "Select attendance verification methods proportionate to its requirements.",
          "Manage authorized administrator access.",
          "Respond to applicable employee privacy requests.",
          "Review attendance discrepancies before taking employment-related decisions.",
        ],
      },
      {
        heading: "8. Confidentiality",
        paragraphs: [
          "Presivox shall restrict access to Customer personal information to authorized personnel and service providers who require such access for legitimate service purposes.",
          "Such personnel shall be subject to appropriate confidentiality obligations.",
        ],
      },
      {
        heading: "9. Security Measures",
        paragraphs: [
          "Presivox shall maintain reasonable technical and organizational safeguards, including appropriate access controls, tenant isolation, secure communications, credential protection, monitoring and incident response procedures.",
          "The safeguards shall be reviewed periodically and updated where reasonably necessary.",
        ],
      },
      {
        heading: "10. Sub-processors",
        paragraphs: [
          "The Customer authorizes Presivox to engage appropriate sub-processors necessary for providing the service.",
          "Relevant sub-processors may include database, authentication, hosting, image storage, email and communication service providers.",
          "Presivox shall impose appropriate contractual data protection and confidentiality obligations on its sub-processors.",
          "An updated sub-processor list shall be made available to the Customer.",
          "Material changes to relevant sub-processors shall be communicated appropriately, with reasonable opportunity for the Customer to raise legitimate data protection objections.",
        ],
      },
      {
        heading: "11. International Transfers",
        paragraphs: [
          "Where Customer personal information is processed outside India, Presivox shall comply with applicable legal restrictions and maintain appropriate contractual and organizational safeguards.",
        ],
      },
      {
        heading: "12. Assistance with Individual Rights",
        paragraphs: [
          "Presivox shall provide reasonable assistance to the Customer in responding to applicable employee privacy requests, including access, correction and deletion requests.",
          "Where Presivox receives a request directly from an employee concerning Customer-controlled information, it shall notify or direct the employee to the Customer as appropriate.",
        ],
      },
      {
        heading: "13. Personal Data Breach Notification",
        paragraphs: [
          "Presivox shall notify the Customer without undue delay after becoming aware of a personal data breach affecting Customer personal information.",
          "Available information shall include, where reasonably ascertainable:",
        ],
        bullets: [
          "Nature of the incident.",
          "Categories of information affected.",
          "Potential consequences.",
          "Containment and mitigation measures.",
          "Relevant contact information.",
        ],
        afterBullets: [
          "The parties shall cooperate in meeting applicable notification and incident response obligations.",
        ],
      },
      {
        heading: "14. Compliance and Audit Assistance",
        paragraphs: [
          "Presivox shall make reasonably necessary information available to demonstrate compliance with its obligations under this Agreement.",
          "Where appropriate, the parties may agree on proportionate audit arrangements that protect other customers' information, platform security and confidential business information.",
        ],
      },
      {
        heading: "15. Return and Deletion of Information",
        paragraphs: [
          "Following termination or expiry, Presivox shall provide appropriate arrangements for returning or exporting Customer information and deleting remaining copies in accordance with the agreed retention schedule.",
          "Information required to be retained by law may be retained for the applicable period and protected against unrelated processing.",
          "Backup copies shall be deleted or overwritten in accordance with the documented backup lifecycle.",
        ],
      },
      {
        heading: "16. Restrictions on Secondary Use",
        paragraphs: [
          "Presivox shall not sell Customer employee information or use it for unrelated advertising, unauthorized profiling or general-purpose AI model training.",
        ],
      },
      {
        heading: "17. Duration",
        paragraphs: [
          "This Agreement shall remain effective for the duration of the service relationship and for as long as Presivox retains Customer personal information.",
        ],
      },
      {
        heading: "18. Relationship with Main Agreement",
        paragraphs: [
          "This Agreement supplements the Presivox Terms & Conditions.",
          "Where there is a conflict concerning personal information processing, this Agreement shall prevail to the extent necessary to give effect to applicable data protection obligations.",
        ],
      },
      {
        heading: "19. Governing Law",
        paragraphs: ["This Agreement shall be governed by the laws of India."],
      },
      {
        heading: "20. Acceptance",
        paragraphs: [
          "This Agreement may be accepted electronically by an authorized representative of the Customer.",
          "Service Provider: Solution Planets",
          "Product: Presivox",
          "Contact: info@solutionplanets.com",
          "Customer: As identified in the subscription and registration records.",
          "Processing Schedule: Processing shall continue for the subscribed service period and the applicable post-termination retention period. The approved retention schedule, technical safeguards and sub-processor list shall form supplementary schedules to this Agreement.",
        ],
      },
    ],
  },

  employee_privacy_notice: {
    type: "employee_privacy_notice",
    slug: "employee-privacy-notice",
    url: "/employee-privacy-notice",
    title: "PRESIVOX — Employee Privacy Notice",
    shortTitle: "Employee Privacy Notice",
    seoTitle: "Employee Privacy Notice | Presivox — Verified Presence. Simplified.",
    seoDescription:
      "Employee Privacy Notice explaining what attendance, location, and optional photograph data Presivox collects and your privacy rights.",
    version: "1.0",
    effectiveDate: "10th December, 2026",
    publicationStatus: "published",
    requiresFreshAcceptance: false,
    intro: ["Your organization uses Presivox to record employee attendance."],
    sections: [
      {
        heading: "What information is collected?",
        paragraphs: ["Depending on your organization's attendance settings, Presivox may record:"],
        bullets: [
          "Your name and registered mobile number.",
          "Your attendance date and time.",
          "Your IN and OUT attendance.",
          "Your device location when marking attendance.",
          "Your photograph, where enabled.",
          "Facial verification information, where enabled.",
          "Your recorded working hours.",
        ],
      },
      {
        heading: "Why is this information collected?",
        paragraphs: [
          "This information is used to help your organization record and manage employee attendance, verify attendance according to its selected settings and prepare attendance reports.",
        ],
      },
      {
        heading: "Is my location continuously tracked?",
        paragraphs: [
          "No. Presivox is intended to capture location during the attendance marking process. It is not designed to continuously monitor your movements outside that process.",
        ],
      },
      {
        heading: "Is facial recognition compulsory?",
        paragraphs: [
          "Your organization determines which attendance verification method is used.",
          "If facial verification is disabled, Presivox does not perform facial verification for your attendance.",
          "If photograph capture or facial verification is enabled, you will be informed through the applicable attendance screen.",
        ],
      },
      {
        heading: "Who can see my attendance information?",
        paragraphs: [
          "Your attendance information may be accessed by authorized representatives of your organization and authorized service personnel where necessary to operate, secure or support the platform.",
          "Presivox does not sell your attendance information to advertisers.",
        ],
      },
      {
        heading: "What if I do not provide camera or location permission?",
        paragraphs: [
          "Some attendance functions may require camera or location access, depending on your organization's settings.",
          "If you cannot provide the required permission or experience a technical problem, please contact your organization's attendance administrator for assistance or an alternative attendance arrangement.",
        ],
      },
      {
        heading: "What if my attendance is incorrect?",
        paragraphs: [
          "Please contact your organization's attendance administrator to report incorrect attendance records, location errors or verification problems.",
        ],
      },
      {
        heading: "How long is my information retained?",
        paragraphs: [
          "Your information is retained according to your organization's attendance requirements, the applicable Presivox retention arrangements and legal requirements.",
        ],
      },
      {
        heading: "What are my privacy rights?",
        paragraphs: [
          "Subject to applicable law, you may request information about the processing of your personal information, correction of inaccurate information, deletion where applicable and withdrawal of consent where processing relies on consent.",
          "You may also raise a privacy-related grievance.",
          "Please contact your organization's administrator for requests relating to your employee attendance records.",
          "For questions concerning the Presivox platform, you may contact info@solutionplanets.com",
          "For more information, visit the Privacy Policy at https://www.presivox.com/privacy-policy.",
        ],
      },
    ],
    footerNote: "PRESIVOX — Verified Presence. Simplified. A product of Solution Planets.",
  },
};

export const LEGAL_POLICY_LIST: LegalPolicyDocument[] = [
  LEGAL_POLICIES.terms_and_conditions,
  LEGAL_POLICIES.privacy_policy,
  LEGAL_POLICIES.refund_policy,
  LEGAL_POLICIES.data_processing_agreement,
  LEGAL_POLICIES.employee_privacy_notice,
];
