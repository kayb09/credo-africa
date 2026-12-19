const {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo
} = React;
const C = {
  bg: "#07080E",
  surface: "#0F1219",
  surface2: "#161B27",
  border: "#1E2535",
  green: "#00E87A",
  gold: "#F0B429",
  blue: "#3B6EF8",
  text: "#F0F4FF",
  muted: "#6B7A99",
  red: "#FF6B6B"
};
const CREDO_PRODUCTION_HOSTS = new Set(["credo-africa.vercel.app", "credo-africa-karabotsontsi-2364s-projects.vercel.app", "credo-africa-git-main-karabotsontsi-2364s-projects.vercel.app"]);
const CREDO_HOST = window.location.hostname;
const CREDO_IS_PRODUCTION_HOST = CREDO_PRODUCTION_HOSTS.has(CREDO_HOST);
const CREDO_IS_LOCAL_TEST_HOST = ["localhost", "127.0.0.1", "::1"].includes(CREDO_HOST);
const CREDO_IS_VERCEL_PREVIEW_HOST = CREDO_HOST.startsWith("credo-africa-") && CREDO_HOST.endsWith(".vercel.app");
const CREDO_LOCAL_TEST_CONFIG = CREDO_IS_LOCAL_TEST_HOST ? window.CREDO_SUPABASE_CONFIG : null;
let CREDO_SUPABASE_CONFIG;
if (CREDO_LOCAL_TEST_CONFIG) {
  CREDO_SUPABASE_CONFIG = CREDO_LOCAL_TEST_CONFIG;
} else if (CREDO_IS_PRODUCTION_HOST) {
  CREDO_SUPABASE_CONFIG = {
    url: "https://mfvhurvsgnzltkwvmoki.supabase.co",
    key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1mdmh1cnZzZ256bHRrd3Ztb2tpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0NTI1MTAsImV4cCI6MjA5NjAyODUxMH0.pTQJ7WXXGMxbsMLSey5JDBV3go10XUhWJXqUBJW2gBo"
  };
} else if (CREDO_IS_VERCEL_PREVIEW_HOST) {
  CREDO_SUPABASE_CONFIG = {
    url: "https://hqxgpmopjtgggldolimz.supabase.co",
    key: "sb_publishable_-WROsSHrk5K4sNe6pWto9Q_HIJa4s4M"
  };
} else {
  throw new Error("Unrecognized Credo deployment host. Authentication has been stopped to protect merchant data.");
}
const SUPABASE_URL = CREDO_SUPABASE_CONFIG.url;
const SUPABASE_KEY = CREDO_SUPABASE_CONFIG.key;
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  }
});
function latestScore(scoresArray) {
  if (!scoresArray || !scoresArray.length) return null;
  return [...scoresArray].sort((a, b) => new Date(b.scored_at) - new Date(a.scored_at))[0];
}
function scoreColor(score) {
  if (score >= 700) return C.green;
  if (score >= 600) return C.gold;
  return C.red;
}
function formatCurrency(n) {
  if (!n) return "R0";
  return n >= 1e6 ? "R" + (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? "R" + (n / 1e3).toFixed(0) + "K" : "R" + n.toLocaleString();
}
function escapeHtml(t) {
  if (!t) return "";
  const d = document.createElement("div");
  d.textContent = t;
  return d.innerHTML;
}
function CredoLogo({
  size = 32,
  showTagline = false
}) {
  return /*#__PURE__*/React.createElement("svg", {
    viewBox: "0 0 400 120",
    width: size * (400 / 120),
    height: size,
    style: {
      display: 'block'
    }
  }, /*#__PURE__*/React.createElement("defs", null, /*#__PURE__*/React.createElement("linearGradient", {
    id: "mg",
    x1: "0%",
    y1: "0%",
    x2: "100%",
    y2: "100%"
  }, /*#__PURE__*/React.createElement("stop", {
    offset: "0%",
    stopColor: "#00E87A"
  }), /*#__PURE__*/React.createElement("stop", {
    offset: "100%",
    stopColor: "#3B6EF8"
  }))), /*#__PURE__*/React.createElement("path", {
    d: "M 85,20 A 40,40 0 1,0 85,100",
    stroke: "url(#mg)",
    strokeWidth: "7",
    fill: "none",
    strokeLinecap: "round"
  }), /*#__PURE__*/React.createElement("polyline", {
    points: "52,72 62,62 72,55 80,44",
    stroke: "#00E87A",
    strokeWidth: "3.5",
    fill: "none",
    strokeLinecap: "round"
  }), /*#__PURE__*/React.createElement("circle", {
    cx: "80",
    cy: "44",
    r: "4",
    fill: "#00E87A"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "78",
    y1: "20",
    x2: "92",
    y2: "20",
    stroke: "#00E87A",
    strokeWidth: "5",
    strokeLinecap: "round"
  }), /*#__PURE__*/React.createElement("line", {
    x1: "78",
    y1: "100",
    x2: "92",
    y2: "100",
    stroke: "#00E87A",
    strokeWidth: "5",
    strokeLinecap: "round"
  }), /*#__PURE__*/React.createElement("text", {
    x: "118",
    y: "72",
    fontFamily: "Georgia,serif",
    fontWeight: "700",
    fontSize: "48",
    fill: "#F0F4FF",
    letterSpacing: "-1"
  }, "CREDO"), showTagline && /*#__PURE__*/React.createElement("text", {
    x: "118",
    y: "94",
    fontFamily: "DM Sans,sans-serif",
    fontWeight: "400",
    fontSize: "10",
    fill: "#6B7A99",
    letterSpacing: "3.5"
  }, "FINANCIAL IDENTITY FOR AFRICA"));
}

// ── LEGAL PAGES (kept) ────────────────────
function PrivacyPage() {
  const goHome = () => window.location.hash = '';
  return /*#__PURE__*/React.createElement("div", {
    className: "legal-page"
  }, /*#__PURE__*/React.createElement("a", {
    className: "back-link",
    onClick: goHome
  }, "Back to Home"), /*#__PURE__*/React.createElement("h1", null, "Privacy Notice (Under Review)"), /*#__PURE__*/React.createElement("p", null, /*#__PURE__*/React.createElement("strong", null, "Last reviewed:"), " 18 December 2026"), /*#__PURE__*/React.createElement("p", null, /*#__PURE__*/React.createElement("strong", null, "Responsible party:"), " K2026333209 T/a Credo Africa (Pty) Ltd, Reg No. K2026/333209/07, South Africa. Contact: ", /*#__PURE__*/React.createElement("a", {
    href: "mailto:credoafricaidentity@gmail.com"
  }, "credoafricaidentity@gmail.com"), "."), /*#__PURE__*/React.createElement("p", null, "This notice is being updated to describe the web and WhatsApp services accurately. It is not a certificate of POPIA compliance or a legal opinion. Credo is reviewing its consent, retention, deletion, operator and cross-border data arrangements before wider onboarding."), /*#__PURE__*/React.createElement("h2", null, "1. Information currently processed"), /*#__PURE__*/React.createElement("ul", null, /*#__PURE__*/React.createElement("li", null, /*#__PURE__*/React.createElement("strong", null, "Web account and profile:"), " sign-in email or phone handled through Supabase Auth, full name, business name, business category, trading location and years operating."), /*#__PURE__*/React.createElement("li", null, /*#__PURE__*/React.createElement("strong", null, "Business activity across web and WhatsApp:"), " sales and weekly sales amounts, expenses, inventory item names and categories, stock quantities and movements, supplier names, purchase quantities and costs, physical counts, variances, dates and notes. WhatsApp phone number is also processed for the messaging service. Image and receipt uploads are paused in this branch pending consent and retention controls."), /*#__PURE__*/React.createElement("li", null, /*#__PURE__*/React.createElement("strong", null, "WhatsApp images:"), " earlier versions of the WhatsApp bot requested an ID or passport image, a selfie holding the document, stall/shop and owner-at-stall photos, and optional supplier receipt images. The current branch pauses image and receipt uploads while consent and retention controls are completed.")), /*#__PURE__*/React.createElement("h2", null, "2. Why information is used"), /*#__PURE__*/React.createElement("p", null, "Information is used to create and manage accounts and business profiles, record merchant-submitted sales, expenses, stock, supplier purchases and physical counts, operate the current service and maintain security. Merchant-submitted records are not independently verified merely because they are recorded. The current web release does not generate a validated trust score or make lending decisions."), /*#__PURE__*/React.createElement("h2", null, "3. Consent and lawful basis"), /*#__PURE__*/React.createElement("p", null, "Credo is formalising a versioned consent process for its web and WhatsApp channels. Do not submit identity documents, selfies or other sensitive images until Credo has presented the approved notice and consent process. Use of the service must not be treated as consent to future institutional sharing."), /*#__PURE__*/React.createElement("h2", null, "4. Retention and deletion"), /*#__PURE__*/React.createElement("p", null, "A complete, verified retention and deletion schedule for account data, WhatsApp records and uploaded images is still being finalised. Credo will not claim a fixed retention period until the schedule and deletion controls have been verified."), /*#__PURE__*/React.createElement("h2", null, "5. Service providers and data location"), /*#__PURE__*/React.createElement("p", null, "The current product uses Supabase for authentication, database and storage services, and Twilio for WhatsApp messaging and media delivery. The exact hosting region, sub-processors and cross-border transfer arrangements are being verified. This notice does not claim that all data is stored in the European Union."), /*#__PURE__*/React.createElement("h2", null, "6. Requests and questions"), /*#__PURE__*/React.createElement("p", null, "For questions or to request access, correction or deletion of information, contact ", /*#__PURE__*/React.createElement("a", {
    href: "mailto:credoafricaidentity@gmail.com"
  }, "credoafricaidentity@gmail.com"), ". Credo is formalising its request-handling procedure and will respond in accordance with applicable law."), /*#__PURE__*/React.createElement("h2", null, "7. Updates"), /*#__PURE__*/React.createElement("p", null, "This notice must be reviewed by South African privacy counsel and updated after the consent, retention, operator and cross-border arrangements are confirmed."));
}
function TermsPage() {
  const goHome = () => window.location.hash = '';
  return /*#__PURE__*/React.createElement("div", {
    className: "legal-page"
  }, /*#__PURE__*/React.createElement("a", {
    className: "back-link",
    onClick: goHome
  }, "Back to Home"), /*#__PURE__*/React.createElement("h1", null, "Terms of Service (Under Review)"), /*#__PURE__*/React.createElement("p", null, /*#__PURE__*/React.createElement("strong", null, "Last reviewed:"), " 18 December 2026"), /*#__PURE__*/React.createElement("p", null, "These draft terms describe the current Credo service operated by K2026333209 T/a Credo Africa (Pty) Ltd, Reg No. K2026/333209/07. Contact: ", /*#__PURE__*/React.createElement("a", {
    href: "mailto:credoafricaidentity@gmail.com"
  }, "credoafricaidentity@gmail.com"), "."), /*#__PURE__*/React.createElement("h2", null, "1. Eligibility"), /*#__PURE__*/React.createElement("p", null, "The current service is intended for adults who own or operate a business in South Africa."), /*#__PURE__*/React.createElement("h2", null, "2. Account and information"), /*#__PURE__*/React.createElement("p", null, "You are responsible for providing accurate information and protecting access to your account. Do not submit another person\\'s identity documents or business records without authority."), /*#__PURE__*/React.createElement("h2", null, "3. What Credo currently provides"), /*#__PURE__*/React.createElement("p", null, "Credo provides account access, basic business profiles, web-based sales and expense entry, inventory and stock management, supplier-purchase recording and physical counts, plus WhatsApp-based business activity recording. Merchant-submitted records are not independently verified merely because they are recorded. The current release does not generate a validated trust score, make credit decisions, lend money or guarantee access to finance."), /*#__PURE__*/React.createElement("h2", null, "4. Data and privacy"), /*#__PURE__*/React.createElement("p", null, "Use of the service is subject to the ", /*#__PURE__*/React.createElement("a", {
    href: "#privacy"
  }, "Privacy Notice"), ". The privacy notice, consent flow and retention controls are under review. Do not submit sensitive images until the approved notice and consent process is presented."), /*#__PURE__*/React.createElement("h2", null, "5. Acceptable use"), /*#__PURE__*/React.createElement("p", null, "Do not impersonate another person, submit information you are not authorised to provide, interfere with the service or attempt to access another merchant\\'s information."), /*#__PURE__*/React.createElement("h2", null, "6. Service status"), /*#__PURE__*/React.createElement("p", null, "Credo is in development and controlled testing. Features may be changed, limited or withdrawn while they are validated. No lending, payment or insurance product is offered by these terms."), /*#__PURE__*/React.createElement("h2", null, "7. Governing law and review"), /*#__PURE__*/React.createElement("p", null, "These draft terms are intended for review under the laws of the Republic of South Africa and must be approved by qualified legal counsel before broader commercial use."));
}
function DataCompliancePage() {
  const goHome = () => window.location.hash = '';
  return /*#__PURE__*/React.createElement("div", {
    className: "legal-page"
  }, /*#__PURE__*/React.createElement("a", {
    className: "back-link",
    onClick: goHome
  }, "Back to Home"), /*#__PURE__*/React.createElement("h1", null, "Data Protection Status"), /*#__PURE__*/React.createElement("p", null, /*#__PURE__*/React.createElement("strong", null, "Credo does not currently declare full POPIA compliance."), " This page is a transparent product-status notice, not a compliance certificate, legal opinion or substitute for a privacy notice."), /*#__PURE__*/React.createElement("h2", null, "Current product"), /*#__PURE__*/React.createElement("ul", null, /*#__PURE__*/React.createElement("li", null, "Web account creation and sign-in using supported email, phone and Google Auth methods."), /*#__PURE__*/React.createElement("li", null, "Basic owner and business profile fields."), /*#__PURE__*/React.createElement("li", null, "Web and WhatsApp recording of merchant-submitted sales, weekly sales, expenses, inventory, supplier purchases, stock movements and physical counts."), /*#__PURE__*/React.createElement("li", null, "Earlier versions of WhatsApp onboarding requested identity-document and selfie images, business photos and receipt images. The current branch pauses image and receipt uploads pending consent and retention controls.")), /*#__PURE__*/React.createElement("h2", null, "Open data-protection work"), /*#__PURE__*/React.createElement("ul", null, /*#__PURE__*/React.createElement("li", null, "Versioned consent notices and auditable consent records for each channel."), /*#__PURE__*/React.createElement("li", null, "Verified retention, deletion, backup-expiry and legal-hold procedures."), /*#__PURE__*/React.createElement("li", null, "Confirmation of Supabase and Twilio operator terms, hosting regions and cross-border arrangements."), /*#__PURE__*/React.createElement("li", null, "Documented access, correction, deletion, objection and complaint handling."), /*#__PURE__*/React.createElement("li", null, "Independent review of the identity-image collection and security controls.")), /*#__PURE__*/React.createElement("p", null, "These items must be completed and reviewed before Credo represents the platform as fully POPIA compliant or expands sensitive-data collection. No validated credit score or lending decision is generated by the current web release."), /*#__PURE__*/React.createElement("h2", null, "Contact"), /*#__PURE__*/React.createElement("p", null, "For data-protection questions, contact ", /*#__PURE__*/React.createElement("a", {
    href: "mailto:credoafricaidentity@gmail.com"
  }, "credoafricaidentity@gmail.com"), ". Complaints may also be directed to the ", /*#__PURE__*/React.createElement("a", {
    href: "https://inforegulator.org.za/",
    target: "_blank",
    rel: "noreferrer"
  }, "Information Regulator of South Africa"), "."));
}

// ── PUBLIC LANDING (unchanged) ───────────
function PublicLanding({
  onStartOnboarding
}) {
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("nav", null, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 10
    }
  }, /*#__PURE__*/React.createElement(CredoLogo, {
    size: 28
  }))), /*#__PURE__*/React.createElement("div", {
    style: {
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '6rem 2rem 4rem',
      position: 'relative',
      overflow: 'hidden'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      inset: 0,
      backgroundImage: `linear-gradient(${C.border} 1px,transparent 1px),linear-gradient(90deg,${C.border} 1px,transparent 1px)`,
      backgroundSize: '64px 64px',
      opacity: 0.25
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'absolute',
      top: '20%',
      left: '50%',
      transform: 'translateX(-50%)',
      width: 700,
      height: 400,
      borderRadius: '50%',
      background: 'radial-gradient(ellipse,rgba(0,232,122,0.07),transparent 70%)'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: 'relative',
      zIndex: 1,
      textAlign: 'center',
      maxWidth: 820
    }
  }, /*#__PURE__*/React.createElement(CredoLogo, {
    size: 48,
    showTagline: true
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 8,
      background: C.surface,
      border: `1px solid ${C.border}`,
      borderRadius: 100,
      padding: '5px 16px',
      margin: '1.5rem 0',
      fontSize: 11,
      color: C.green,
      fontWeight: 600,
      letterSpacing: '0.1em'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 6,
      height: 6,
      borderRadius: '50%',
      background: C.green,
      animation: 'pulse 2s infinite'
    }
  }), "BUILDING AFRICA'S FINANCIAL IDENTITY LAYER"), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontSize: 'clamp(2.4rem,5.5vw,4.2rem)',
      fontFamily: 'DM Serif Display,Georgia,serif',
      fontWeight: 400,
      lineHeight: 1.08,
      margin: '0 0 1.5rem',
      letterSpacing: '-0.02em'
    }
  }, "A stronger business", /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", {
    style: {
      color: C.green
    }
  }, "record of your work"), /*#__PURE__*/React.createElement("br", null), "for Africa's informal economy"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: '1.1rem',
      color: C.muted,
      maxWidth: 560,
      margin: '0 auto 2.5rem',
      lineHeight: 1.75
    }
  }, "Credo is building a clearer record of business activity for informal merchants. The current web app supports secure accounts, basic business profiles, sales and expense entries, inventory, supplier purchases, stock movements and physical counts. WhatsApp can record merchant-submitted sales, weekly sales, expenses and stock spending. These records are not independently verified and do not create a credit score or guarantee access to finance."), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 12,
      justifyContent: 'center',
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onStartOnboarding,
    style: {
      background: C.green,
      color: '#000',
      border: 'none',
      padding: '14px 32px',
      borderRadius: 10,
      fontWeight: 700,
      fontSize: 15,
      cursor: 'pointer'
    }
  }, "Start Onboarding \u2192"), /*#__PURE__*/React.createElement("a", {
    href: "#how",
    style: {
      background: 'transparent',
      color: C.text,
      border: `1px solid ${C.border}`,
      padding: '14px 32px',
      borderRadius: 10,
      fontWeight: 600,
      fontSize: 15,
      textDecoration: 'none'
    }
  }, "How It Works")))), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '3rem 2rem',
      background: C.surface,
      borderTop: '1px solid #26313D',
      borderBottom: '1px solid #26313D'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 860,
      margin: '0 auto',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 11,
      color: C.green,
      letterSpacing: '0.12em',
      fontWeight: 700,
      marginBottom: 12
    }
  }, "CURRENT PRODUCT SCOPE"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))',
      gap: '1.5rem'
    }
  }, [{
    title: 'Secure account',
    desc: 'Email, phone and supported sign-in methods.'
  }, {
    title: 'Business profile',
    desc: 'Basic owner and business details.'
  }, {
    title: 'Web activity',
    desc: 'Record sales and expenses for your own business.'
  }, {
    title: 'WhatsApp records',
    desc: 'Merchant-submitted sales, weekly sales, expenses and stock spending.'
  }].map(item => /*#__PURE__*/React.createElement("div", {
    key: item.title
  }, /*#__PURE__*/React.createElement("strong", null, item.title), /*#__PURE__*/React.createElement("p", {
    style: {
      fontSize: 13,
      color: C.muted,
      marginTop: 6
    }
  }, item.desc)))))), /*#__PURE__*/React.createElement("div", {
    id: "how",
    style: {
      padding: '6rem 2rem',
      maxWidth: 980,
      margin: '0 auto'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: 'center',
      marginBottom: '3.5rem'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 11,
      color: C.green,
      letterSpacing: '0.12em',
      marginBottom: '1rem',
      fontWeight: 700
    }
  }, "SYSTEM ARCHITECTURE"), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'DM Serif Display,Georgia,serif',
      fontSize: '2.4rem',
      fontWeight: 400
    }
  }, "Three layers. One ecosystem.")), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit,minmax(250px,1fr))',
      gap: '1.5rem'
    }
  }, [{
    num: "01",
    title: "Business Activity Records",
    desc: "Record sales, expenses, inventory, supplier purchases and physical counts in the web portal, with weekly sales and stock spending through WhatsApp.",
    color: C.green
  }, {
    num: "02",
    title: "Evidence Quality",
    desc: "Credo is developing ways to distinguish self-reported activity from independently confirmed evidence. The current release does not generate a validated trust score.",
    color: C.gold
  }, {
    num: "03",
    title: "Institutional Connections",
    desc: "Future integrations may let merchants share records with institutions under a clear lawful basis. Credo does not currently lend or offer financial products.",
    color: C.blue
  }].map(l => /*#__PURE__*/React.createElement("div", {
    key: l.num,
    className: "card",
    style: {
      borderTop: `3px solid ${l.color}`
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 10,
      color: l.color,
      fontWeight: 700,
      letterSpacing: '0.12em',
      marginBottom: '1rem'
    }
  }, "LAYER ", l.num), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: 'DM Serif Display,Georgia,serif',
      fontSize: '1.15rem',
      marginBottom: '0.75rem'
    }
  }, l.title), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 13,
      color: C.muted,
      lineHeight: 1.7
    }
  }, l.desc))))), /*#__PURE__*/React.createElement("div", {
    id: "contact",
    style: {
      padding: '5rem 2rem',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'DM Serif Display,Georgia,serif',
      fontSize: '2rem',
      fontWeight: 400,
      marginBottom: '1rem'
    }
  }, "Ready to build your financial identity?"), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      maxWidth: 480,
      margin: '0 auto 2rem'
    }
  }, "Contact Credo to learn about the product and its current pilot status."), /*#__PURE__*/React.createElement("a", {
    href: "https://wa.me/27705151771",
    target: "_blank",
    style: {
      background: C.green,
      color: '#000',
      border: 'none',
      padding: '14px 32px',
      borderRadius: 10,
      fontWeight: 700,
      fontSize: 15,
      textDecoration: 'none'
    }
  }, "WhatsApp 070 515 1771")), /*#__PURE__*/React.createElement("div", {
    className: "main-footer"
  }, /*#__PURE__*/React.createElement("span", null, "\xA9 2026 K2026333209 T/a Credo Africa (Pty) Ltd | Reg. K2026/333209/07"), /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("a", {
    href: "#privacy"
  }, "Privacy"), " \xB7 ", /*#__PURE__*/React.createElement("a", {
    href: "#terms"
  }, "Terms"), " \xB7 ", /*#__PURE__*/React.createElement("a", {
    href: "#data-compliance"
  }, "Data Protection Status")), /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("a", {
    href: "mailto:credoafricaidentity@gmail.com"
  }, "credoafricaidentity@gmail.com"), " \xB7 +27 70 515 1771")));
}

// ── FILE UPLOAD ──────────────────────────
function FileUpload({
  label,
  accept,
  multiple,
  file,
  files,
  onChange
}) {
  const [previews, setPreviews] = useState([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);
  const handleFileSelect = e => {
    const selected = e.target.files;
    if (!selected.length) return;
    if (multiple) {
      onChange(Array.from(selected));
    } else {
      onChange(selected[0]);
    }
  };
  useEffect(() => {
    const fileList = multiple ? files : file ? [file] : [];
    if (fileList && fileList.length) {
      Promise.all(fileList.map(f => new Promise(res => {
        const reader = new FileReader();
        reader.onload = e => res(e.target.result);
        reader.readAsDataURL(f);
      }))).then(setPreviews);
    } else {
      setPreviews([]);
    }
  }, [file, files, multiple]);
  return /*#__PURE__*/React.createElement("div", {
    style: {
      marginBottom: '1rem'
    }
  }, /*#__PURE__*/React.createElement("label", {
    style: {
      fontSize: 13,
      fontWeight: 600,
      marginBottom: 8,
      display: 'block'
    }
  }, label), /*#__PURE__*/React.createElement("div", {
    className: `upload-area ${dragging ? 'dragging' : ''}`,
    onDragOver: e => {
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop: e => {
      e.preventDefault();
      setDragging(false);
      const dt = e.dataTransfer;
      if (dt.files.length) {
        if (multiple) onChange(Array.from(dt.files));else onChange(dt.files[0]);
      }
    },
    onClick: () => inputRef.current.click()
  }, /*#__PURE__*/React.createElement("input", {
    ref: inputRef,
    type: "file",
    accept: accept,
    multiple: multiple,
    onChange: handleFileSelect,
    style: {
      display: 'none'
    }
  }), previews.length ? /*#__PURE__*/React.createElement("div", {
    className: "upload-preview",
    style: {
      justifyContent: 'center'
    }
  }, previews.map((src, i) => /*#__PURE__*/React.createElement("img", {
    key: i,
    src: src,
    alt: ""
  }))) : /*#__PURE__*/React.createElement("div", {
    style: {
      color: C.muted
    }
  }, "\uD83D\uDCC1 Drag & drop or tap to upload")));
}
const inputStyle = {
  background: C.surface2,
  border: `1px solid ${C.border}`,
  color: C.text,
  padding: '10px',
  borderRadius: 6,
  fontSize: 14,
  width: '100%',
  outline: 'none'
};
const primaryBtn = {
  background: C.green,
  color: '#000',
  border: 'none',
  padding: '10px 24px',
  borderRadius: 8,
  fontWeight: 700,
  cursor: 'pointer'
};
const secondaryBtn = {
  background: 'transparent',
  color: C.muted,
  border: `1px solid ${C.border}`,
  padding: '10px 24px',
  borderRadius: 8,
  cursor: 'pointer'
};

// ── AUTHENTICATION ───────────────────────
function AuthScreen({
  onCancel
}) {
  const [method, setMethod] = useState('phone');
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [resetEmailMode, setResetEmailMode] = useState(false);
  const [emailActionSent, setEmailActionSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const actionLock = useRef(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const runAuthAction = async action => {
    if (actionLock.current) return null;
    actionLock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await action();
      if (result?.error) {
        setError(CredoIdentityAuth.friendlyAuthError(result.error));
        return null;
      }
      return result;
    } catch (err) {
      setError(CredoIdentityAuth.friendlyAuthError(err));
      return null;
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };
  const requestPhoneCode = async event => {
    event.preventDefault();
    const result = await runAuthAction(() => CredoIdentityAuth.requestPhoneOtp(supabaseClient, phone, mode === 'signup'));
    if (result) {
      setOtpSent(true);
      setNotice('If this phone can receive a code, an SMS has been requested. Enter the code to continue.');
    }
  };
  const verifyPhoneCode = async event => {
    event.preventDefault();
    await runAuthAction(() => CredoIdentityAuth.verifyPhoneOtp(supabaseClient, phone, otp));
  };
  const submitEmailPassword = async event => {
    event.preventDefault();
    if (mode === 'signup') {
      const result = await runAuthAction(() => CredoIdentityAuth.signUpWithEmailPassword(supabaseClient, email, password));
      if (result && !result.data?.session) {
        setEmailActionSent(true);
        setNotice('Check your email for a confirmation link before continuing. If you already have an account, sign in with it.');
      }
      return;
    }
    await runAuthAction(() => CredoIdentityAuth.signInWithEmailPassword(supabaseClient, email, password));
  };
  const submitMagicLink = async event => {
    event.preventDefault();
    const result = await runAuthAction(() => CredoIdentityAuth.requestEmailMagicLink(supabaseClient, email, mode === 'signup'));
    if (result) {
      setEmailActionSent(true);
      setNotice('If the address can sign in, a secure email link has been requested. Open it in this browser to continue.');
    }
  };
  const submitResetRequest = async event => {
    event.preventDefault();
    const result = await runAuthAction(() => CredoIdentityAuth.requestPasswordReset(supabaseClient, email));
    if (result) {
      setEmailActionSent(true);
      setNotice('If an account can receive password recovery, instructions will arrive by email.');
    }
  };
  const startGoogle = async () => {
    await runAuthAction(() => CredoIdentityAuth.signInWithGoogle(supabaseClient));
  };
  const selectMethod = nextMethod => {
    setMethod(nextMethod);
    setOtpSent(false);
    setEmailActionSent(false);
    setNotice('');
    setError('');
    setResetEmailMode(false);
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      paddingTop: 80,
      maxWidth: 560,
      margin: '0 auto',
      padding: '2rem 1rem'
    }
  }, /*#__PURE__*/React.createElement(CredoLogo, {
    size: 36,
    showTagline: true
  }), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      marginTop: '1.5rem'
    }
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'DM Serif Display',
      fontSize: '1.6rem',
      marginBottom: 8
    }
  }, resetEmailMode ? 'Reset your password' : mode === 'signup' ? 'Create your account' : 'Sign in to Credo'), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13,
      lineHeight: 1.6,
      marginBottom: '1rem'
    }
  }, "Use one sign-in method for your account. Do not register a new account to recover an existing Credo profile."), !resetEmailMode && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 8,
      flexWrap: 'wrap',
      marginBottom: '1rem'
    }
  }, [['phone', 'Phone OTP'], ['email_password', 'Email + password'], ['email_magic', 'Email link']].map(([value, label]) => /*#__PURE__*/React.createElement("button", {
    key: value,
    type: "button",
    onClick: () => selectMethod(value),
    disabled: busy,
    style: method === value ? primaryBtn : secondaryBtn
  }, label))), !resetEmailMode && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 8,
      marginBottom: '1rem'
    }
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => {
      setMode('signin');
      setOtpSent(false);
      setEmailActionSent(false);
      setNotice('');
      setError('');
    },
    disabled: busy,
    style: mode === 'signin' ? primaryBtn : secondaryBtn
  }, "Sign in"), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => {
      setMode('signup');
      setOtpSent(false);
      setEmailActionSent(false);
      setNotice('');
      setError('');
    },
    disabled: busy,
    style: mode === 'signup' ? primaryBtn : secondaryBtn
  }, "Create account")), method === 'phone' && !resetEmailMode && /*#__PURE__*/React.createElement("form", {
    onSubmit: otpSent ? verifyPhoneCode : requestPhoneCode,
    style: {
      display: 'grid',
      gap: 12
    }
  }, /*#__PURE__*/React.createElement("label", {
    style: {
      fontSize: 13,
      color: C.muted
    }
  }, "Phone number in international format", /*#__PURE__*/React.createElement("input", {
    autoComplete: "tel",
    type: "tel",
    required: true,
    value: phone,
    onChange: e => setPhone(e.target.value),
    placeholder: "+27\u2026",
    style: inputStyle,
    disabled: busy || otpSent
  })), otpSent && /*#__PURE__*/React.createElement("label", {
    style: {
      fontSize: 13,
      color: C.muted
    }
  }, "SMS verification code", /*#__PURE__*/React.createElement("input", {
    autoComplete: "one-time-code",
    inputMode: "numeric",
    required: true,
    value: otp,
    onChange: e => setOtp(e.target.value),
    style: inputStyle,
    disabled: busy
  })), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: busy,
    style: {
      ...primaryBtn,
      opacity: busy ? 0.65 : 1
    }
  }, busy ? 'Please wait…' : otpSent ? 'Verify code' : 'Send SMS code'), otpSent && /*#__PURE__*/React.createElement("button", {
    type: "button",
    disabled: busy,
    onClick: () => setOtpSent(false),
    style: secondaryBtn
  }, "Use another phone number")), method === 'email_password' && !resetEmailMode && /*#__PURE__*/React.createElement("form", {
    onSubmit: submitEmailPassword,
    style: {
      display: 'grid',
      gap: 12
    }
  }, /*#__PURE__*/React.createElement("label", {
    style: {
      fontSize: 13,
      color: C.muted
    }
  }, "Email address", /*#__PURE__*/React.createElement("input", {
    autoComplete: "email",
    type: "email",
    required: true,
    value: email,
    onChange: e => {
      setEmail(e.target.value);
      setEmailActionSent(false);
    },
    style: inputStyle,
    disabled: busy
  })), /*#__PURE__*/React.createElement("label", {
    style: {
      fontSize: 13,
      color: C.muted
    }
  }, "Password", /*#__PURE__*/React.createElement("input", {
    autoComplete: mode === 'signup' ? 'new-password' : 'current-password',
    type: "password",
    required: true,
    value: password,
    onChange: e => setPassword(e.target.value),
    style: inputStyle,
    disabled: busy
  })), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: busy || emailActionSent,
    style: {
      ...primaryBtn,
      opacity: busy || emailActionSent ? 0.65 : 1
    }
  }, busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'), mode === 'signin' && /*#__PURE__*/React.createElement("button", {
    type: "button",
    disabled: busy,
    onClick: () => {
      setResetEmailMode(true);
      setError('');
      setNotice('');
    },
    style: secondaryBtn
  }, "Forgot password?")), (method === 'email_magic' || resetEmailMode) && /*#__PURE__*/React.createElement("form", {
    onSubmit: resetEmailMode ? submitResetRequest : submitMagicLink,
    style: {
      display: 'grid',
      gap: 12
    }
  }, /*#__PURE__*/React.createElement("label", {
    style: {
      fontSize: 13,
      color: C.muted
    }
  }, "Email address", /*#__PURE__*/React.createElement("input", {
    autoComplete: "email",
    type: "email",
    required: true,
    value: email,
    onChange: e => {
      setEmail(e.target.value);
      setEmailActionSent(false);
    },
    style: inputStyle,
    disabled: busy
  })), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: busy || emailActionSent,
    style: {
      ...primaryBtn,
      opacity: busy || emailActionSent ? 0.65 : 1
    }
  }, busy ? 'Please wait…' : resetEmailMode ? 'Send recovery link' : 'Email me a secure sign-in link'), resetEmailMode && /*#__PURE__*/React.createElement("button", {
    type: "button",
    disabled: busy,
    onClick: () => {
      setResetEmailMode(false);
      setEmailActionSent(false);
      setNotice('');
      setError('');
    },
    style: secondaryBtn
  }, "Back to sign in")), !resetEmailMode && /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 16
    }
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: startGoogle,
    disabled: busy,
    style: {
      ...secondaryBtn,
      width: '100%',
      opacity: busy ? 0.65 : 1
    }
  }, "Continue with Google")), notice && /*#__PURE__*/React.createElement("p", {
    role: "status",
    style: {
      marginTop: 14,
      color: C.green,
      fontSize: 13,
      lineHeight: 1.5
    }
  }, notice), error && /*#__PURE__*/React.createElement("p", {
    role: "alert",
    style: {
      marginTop: 14,
      color: C.red,
      fontSize: 13,
      lineHeight: 1.5
    }
  }, error), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: onCancel,
    disabled: busy,
    style: {
      ...secondaryBtn,
      width: '100%',
      marginTop: 16
    }
  }, "Back to Credo")), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 11,
      lineHeight: 1.5,
      marginTop: 12
    }
  }, "Confirmation, SMS delivery, and Google sign-in depend on the approved Supabase Auth provider settings for this environment."));
}
function PasswordReset({
  onComplete,
  onSignOut
}) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const actionLock = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const submit = async event => {
    event.preventDefault();
    if (password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await CredoIdentityAuth.updatePassword(supabaseClient, password);
      if (result?.error) {
        setError(CredoIdentityAuth.friendlyAuthError(result.error));
        return;
      }
      setNotice('Your password has been updated.');
      setTimeout(onComplete, 600);
    } catch (err) {
      setError(CredoIdentityAuth.friendlyAuthError(err));
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      paddingTop: 80,
      maxWidth: 520,
      margin: '0 auto',
      padding: '2rem 1rem'
    }
  }, /*#__PURE__*/React.createElement(CredoLogo, {
    size: 36,
    showTagline: true
  }), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      marginTop: '1.5rem'
    }
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'DM Serif Display',
      fontSize: '1.5rem',
      marginBottom: 12
    }
  }, "Choose a new password"), /*#__PURE__*/React.createElement("form", {
    onSubmit: submit,
    style: {
      display: 'grid',
      gap: 12
    }
  }, /*#__PURE__*/React.createElement("label", {
    style: {
      fontSize: 13,
      color: C.muted
    }
  }, "New password", /*#__PURE__*/React.createElement("input", {
    autoComplete: "new-password",
    type: "password",
    required: true,
    value: password,
    onChange: e => setPassword(e.target.value),
    style: inputStyle,
    disabled: busy
  })), /*#__PURE__*/React.createElement("label", {
    style: {
      fontSize: 13,
      color: C.muted
    }
  }, "Confirm new password", /*#__PURE__*/React.createElement("input", {
    autoComplete: "new-password",
    type: "password",
    required: true,
    value: confirmation,
    onChange: e => setConfirmation(e.target.value),
    style: inputStyle,
    disabled: busy
  })), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: busy,
    style: primaryBtn
  }, busy ? 'Saving…' : 'Update password')), notice && /*#__PURE__*/React.createElement("p", {
    role: "status",
    style: {
      color: C.green,
      marginTop: 12
    }
  }, notice), error && /*#__PURE__*/React.createElement("p", {
    role: "alert",
    style: {
      color: C.red,
      marginTop: 12
    }
  }, error), /*#__PURE__*/React.createElement("button", {
    onClick: onSignOut,
    disabled: busy,
    style: {
      ...secondaryBtn,
      width: '100%',
      marginTop: 14
    }
  }, "Cancel and sign out")));
}

// ── BASIC MERCHANT PROFILE ONBOARDING ────
function MerchantOnboarding({
  session,
  onComplete,
  onSignOut
}) {
  const [formData, setFormData] = useState({
    businessName: '',
    fullName: '',
    category: '',
    location: '',
    yearsOperating: '',
    socialMedia: ''
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitLock = useRef(false);
  const requestId = useRef(null);
  const verifiedPhone = session.user.phone && session.user.phone_confirmed_at ? session.user.phone : null;
  const reconcileExistingOwner = async () => {
    const result = await supabaseClient.from('owners').select('id').maybeSingle();
    if (result.error) throw result.error;
    return Boolean(result.data?.id);
  };
  const submit = async event => {
    event.preventDefault();
    if (submitLock.current) return;
    submitLock.current = true;
    setBusy(true);
    setError('');
    try {
      // A prior attempt may have committed even when the browser lost its response.
      if (await reconcileExistingOwner()) {
        try {
          window.sessionStorage.removeItem(`credo-merchant-bootstrap:${session.user.id}`);
        } catch (_) {}
        onComplete();
        return;
      }
      if (!requestId.current) requestId.current = window.crypto.randomUUID();
      const requestKey = `credo-merchant-bootstrap:${session.user.id}`;
      try {
        const saved = window.sessionStorage.getItem(requestKey);
        if (saved) requestId.current = saved;else window.sessionStorage.setItem(requestKey, requestId.current);
      } catch (_) {/* The request ref still protects retries in this page lifetime. */}
      const result = await supabaseClient.rpc('create_initial_merchant', {
        p_request_id: requestId.current,
        p_full_name: formData.fullName.trim(),
        p_business_name: formData.businessName.trim(),
        p_business_type: formData.category || null,
        p_location: formData.location.trim() || null,
        p_age_years: formData.yearsOperating === '' ? null : Number(formData.yearsOperating)
      });
      if (result.error) {
        // Resolve uncertain outcomes from the authenticated user's RLS-scoped row.
        if (await reconcileExistingOwner()) {
          try {
            window.sessionStorage.removeItem(requestKey);
          } catch (_) {}
          onComplete();
          return;
        }
        if (result.error.code === '23505') {
          setError('We could not safely finish setup. If you may have used Credo before, contact Credo support for a reviewed recovery. No existing owner was linked. You can retry after checking your account.');
        } else {
          setError('Your sign-in succeeded, but profile setup did not finish. Your account is still available. Retry this form; do not create another account.');
        }
        return;
      }
      try {
        window.sessionStorage.removeItem(requestKey);
      } catch (_) {}
      onComplete();
    } catch (_) {
      try {
        if (await reconcileExistingOwner()) {
          try {
            window.sessionStorage.removeItem(`credo-merchant-bootstrap:${session.user.id}`);
          } catch (_) {}
          onComplete();
          return;
        }
      } catch (_) {}
      setError('Your sign-in succeeded, but profile setup did not finish. Your account is still available. Retry this form; do not create another account.');
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      paddingTop: 80,
      maxWidth: 720,
      margin: '0 auto',
      padding: '2rem 1rem'
    }
  }, /*#__PURE__*/React.createElement(CredoLogo, {
    size: 36,
    showTagline: true
  }), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      marginTop: '1.5rem'
    }
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'DM Serif Display',
      fontSize: '1.6rem',
      marginBottom: 8
    }
  }, "Set up your basic business profile"), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13,
      lineHeight: 1.6,
      marginBottom: 16
    }
  }, "This step saves only the basic owner and business fields shown here. No trust score, verification, or document review is created by this submission."), /*#__PURE__*/React.createElement("form", {
    onSubmit: submit,
    style: {
      display: 'grid',
      gap: 12
    }
  }, /*#__PURE__*/React.createElement("input", {
    required: true,
    maxLength: 200,
    placeholder: "Your full name *",
    value: formData.fullName,
    onChange: e => setFormData({
      ...formData,
      fullName: e.target.value
    }),
    style: inputStyle,
    disabled: busy
  }), /*#__PURE__*/React.createElement("input", {
    required: true,
    maxLength: 200,
    placeholder: "Business name *",
    value: formData.businessName,
    onChange: e => setFormData({
      ...formData,
      businessName: e.target.value
    }),
    style: inputStyle,
    disabled: busy
  }), /*#__PURE__*/React.createElement("select", {
    value: formData.category,
    onChange: e => setFormData({
      ...formData,
      category: e.target.value
    }),
    style: inputStyle,
    disabled: busy
  }, /*#__PURE__*/React.createElement("option", {
    value: ""
  }, "Select business category"), /*#__PURE__*/React.createElement("option", null, "Food & Drinks"), /*#__PURE__*/React.createElement("option", null, "Clothing"), /*#__PURE__*/React.createElement("option", null, "Electronics"), /*#__PURE__*/React.createElement("option", null, "Hair & Beauty"), /*#__PURE__*/React.createElement("option", null, "Transport"), /*#__PURE__*/React.createElement("option", null, "Hardware"), /*#__PURE__*/React.createElement("option", null, "Other")), /*#__PURE__*/React.createElement("input", {
    maxLength: 300,
    placeholder: "Trading location",
    value: formData.location,
    onChange: e => setFormData({
      ...formData,
      location: e.target.value
    }),
    style: inputStyle,
    disabled: busy
  }), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0",
    step: "1",
    placeholder: "Years operating",
    value: formData.yearsOperating,
    onChange: e => setFormData({
      ...formData,
      yearsOperating: e.target.value
    }),
    style: inputStyle,
    disabled: busy
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 12,
      border: `1px solid ${C.border}`,
      borderRadius: 8,
      color: C.muted,
      fontSize: 13
    }
  }, /*#__PURE__*/React.createElement("strong", {
    style: {
      color: C.text
    }
  }, "Verified phone"), /*#__PURE__*/React.createElement("br", null), verifiedPhone ? 'Your confirmed Auth phone will be stored on your owner profile.' : 'No confirmed Auth phone is available. Your owner phone will remain blank until a phone is verified.'), /*#__PURE__*/React.createElement("label", {
    style: {
      fontSize: 13,
      color: C.muted
    }
  }, "Social media link \u2014 temporarily unavailable; the current business schema has no matching column.", /*#__PURE__*/React.createElement("input", {
    value: formData.socialMedia,
    onChange: e => setFormData({
      ...formData,
      socialMedia: e.target.value
    }),
    style: inputStyle,
    disabled: true,
    placeholder: "Not collected in this stage"
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 12,
      border: `1px solid ${C.border}`,
      borderRadius: 8,
      color: C.muted,
      fontSize: 13,
      lineHeight: 1.6
    }
  }, /*#__PURE__*/React.createElement("strong", {
    style: {
      color: C.text
    }
  }, "Not collected in Stage 2"), /*#__PURE__*/React.createElement("p", null, "Identity document, selfie with identity document, proof of address, stall image, vendor-at-stall image, and supplier receipts remain disabled until private storage, validation, consent, retention, and deletion controls are reviewed in Stage 6."), /*#__PURE__*/React.createElement("p", {
    style: {
      marginTop: 8
    }
  }, "The legacy Terms acceptance field is retained as unavailable. Formal consent is not recorded by this release. Creating this basic profile does not claim document verification or consent capture.")), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: busy || !formData.fullName.trim() || !formData.businessName.trim(),
    style: {
      ...primaryBtn,
      opacity: busy ? 0.65 : 1
    }
  }, busy ? 'Saving securely…' : 'Create basic profile')), error && /*#__PURE__*/React.createElement("p", {
    role: "alert",
    style: {
      color: C.red,
      fontSize: 13,
      lineHeight: 1.5,
      marginTop: 14
    }
  }, error), /*#__PURE__*/React.createElement("button", {
    onClick: onSignOut,
    disabled: busy,
    style: {
      ...secondaryBtn,
      width: '100%',
      marginTop: 14
    }
  }, "Sign out")));
}
function MerchantPortal({
  session,
  onSignOut
}) {
  const [context, setContext] = useState({
    status: 'loading'
  });
  const [reloadKey, setReloadKey] = useState(0);
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [businessLocation, setBusinessLocation] = useState('');
  const [adding, setAdding] = useState(false);
  const [portalError, setPortalError] = useState('');
  const [selectedBusinessId, setSelectedBusinessId] = useState('');
  const [activityReloadKey, setActivityReloadKey] = useState(0);
  const [activity, setActivity] = useState({
    status: 'idle',
    sales: [],
    expenses: [],
    salesCount: 0,
    expenseCount: 0
  });
  const [entryType, setEntryType] = useState('sale');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [expenseCategory, setExpenseCategory] = useState('stock');
  const [expenseNotes, setExpenseNotes] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);
  const [activityError, setActivityError] = useState('');
  const addLock = useRef(false);
  const addRequestId = useRef(null);
  const entryLock = useRef(false);
  const activityRequestId = useRef(null);
  const activityRequestSignature = useRef(null);
  useEffect(() => {
    let active = true;
    const load = async () => {
      setContext({
        status: 'loading'
      });
      setPortalError('');
      try {
        let ownerResult = await supabaseClient.from('owners').select('id,full_name,phone').maybeSingle();
        if (ownerResult.error) throw ownerResult.error;
        if (!ownerResult.data) {
          if (active) setContext({
            status: 'onboarding'
          });
          return;
        }
        const authUser = session.user;
        if (authUser.phone && authUser.phone_confirmed_at) {
          const sync = await CredoIdentityAuth.syncVerifiedOwnerPhone(supabaseClient);
          if (sync.error) {
            if (active) setContext({
              status: sync.error.code === '23505' ? 'recovery' : 'error'
            });
            return;
          }
          ownerResult = await supabaseClient.from('owners').select('id,full_name,phone').maybeSingle();
          if (ownerResult.error) throw ownerResult.error;
          if (!ownerResult.data) throw new Error('Owner mapping is unavailable.');
        }
        const businessResult = await supabaseClient.from('businesses').select('id,business_name,business_type,location,age_years,created_at').eq('owner_id', ownerResult.data.id).order('created_at', {
          ascending: true
        });
        if (businessResult.error) throw businessResult.error;
        const businesses = businessResult.data || [];
        if (active) {
          setContext({
            status: 'ready',
            owner: ownerResult.data,
            businesses
          });
          setSelectedBusinessId(current => businesses.some(b => b.id === current) ? current : businesses[0]?.id || '');
        }
      } catch (_) {
        if (active) setContext({
          status: 'error'
        });
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [session.user.id, session.user.phone, session.user.phone_confirmed_at, reloadKey]);
  useEffect(() => {
    if (context.status !== 'ready' || !selectedBusinessId) {
      setActivity({
        status: 'idle',
        sales: [],
        expenses: [],
        salesCount: 0,
        expenseCount: 0
      });
      return;
    }
    let active = true;
    const loadActivity = async () => {
      setActivity(current => ({
        ...current,
        status: 'loading'
      }));
      setActivityError('');
      try {
        const [salesResult, expenseResult] = await Promise.all([supabaseClient.from('revenue_entries').select('id,amount,entry_date,source,created_at', {
          count: 'exact'
        }).eq('business_id', selectedBusinessId).order('created_at', {
          ascending: false
        }).limit(10), supabaseClient.from('expense_entries').select('id,amount,expense_date,category,notes,created_at', {
          count: 'exact'
        }).eq('business_id', selectedBusinessId).order('created_at', {
          ascending: false
        }).limit(10)]);
        if (salesResult.error) throw salesResult.error;
        if (expenseResult.error) throw expenseResult.error;
        if (active) setActivity({
          status: 'ready',
          sales: salesResult.data || [],
          expenses: expenseResult.data || [],
          salesCount: salesResult.count || 0,
          expenseCount: expenseResult.count || 0
        });
      } catch (_) {
        if (active) {
          setActivity({
            status: 'error',
            sales: [],
            expenses: [],
            salesCount: 0,
            expenseCount: 0
          });
          setActivityError('Credo could not load this business activity. Retry without creating a new account.');
        }
      }
    };
    loadActivity();
    return () => {
      active = false;
    };
  }, [context.status, selectedBusinessId, activityReloadKey]);
  const addBusiness = async event => {
    event.preventDefault();
    if (addLock.current) return;
    addLock.current = true;
    setAdding(true);
    setPortalError('');
    try {
      if (!addRequestId.current) addRequestId.current = window.crypto.randomUUID();
      const result = await supabaseClient.rpc('create_additional_business', {
        p_request_id: addRequestId.current,
        p_business_name: businessName.trim(),
        p_business_type: businessType || null,
        p_location: businessLocation.trim() || null
      });
      if (result.error) throw result.error;
      addRequestId.current = null;
      setBusinessName('');
      setBusinessType('');
      setBusinessLocation('');
      setReloadKey(value => value + 1);
    } catch (_) {
      setPortalError('The business could not be added. Your account is unchanged; retry the same form or refresh to reconcile its status.');
    } finally {
      addLock.current = false;
      setAdding(false);
    }
  };
  const saveActivity = async event => {
    event.preventDefault();
    if (entryLock.current || !selectedBusinessId) return;
    const amount = Number(entryAmount);
    if (!Number.isFinite(amount) || amount <= 0 || !entryDate) {
      setActivityError('Enter a valid amount greater than zero and a date.');
      return;
    }
    const requestSignature = JSON.stringify({
      type: entryType,
      businessId: selectedBusinessId,
      amount,
      date: entryDate,
      category: entryType === 'expense' ? expenseCategory : null,
      notes: entryType === 'expense' ? expenseNotes.trim() || null : null
    });
    if (!activityRequestId.current || activityRequestSignature.current !== requestSignature) {
      activityRequestId.current = window.crypto.randomUUID();
      activityRequestSignature.current = requestSignature;
    }
    entryLock.current = true;
    setSavingEntry(true);
    setActivityError('');
    try {
      const result = entryType === 'sale' ? await supabaseClient.rpc('create_revenue_entry', {
        p_request_id: activityRequestId.current,
        p_business_id: selectedBusinessId,
        p_amount: amount,
        p_entry_date: entryDate
      }) : await supabaseClient.rpc('create_expense_entry', {
        p_request_id: activityRequestId.current,
        p_business_id: selectedBusinessId,
        p_amount: amount,
        p_expense_date: entryDate,
        p_category: expenseCategory,
        p_notes: expenseNotes.trim() || null
      });
      if (result.error) throw result.error;
      activityRequestId.current = null;
      activityRequestSignature.current = null;
      setEntryAmount('');
      setExpenseNotes('');
      setActivityReloadKey(value => value + 1);
    } catch (_) {
      setActivityError('The entry was not saved. Check the business selection and details, then retry.');
    } finally {
      entryLock.current = false;
      setSavingEntry(false);
    }
  };
  const signOut = async () => {
    const result = await CredoIdentityAuth.signOut(supabaseClient);
    if (result.error) setPortalError(CredoIdentityAuth.friendlyAuthError(result.error));else {
      try {
        window.sessionStorage.removeItem(`credo-merchant-bootstrap:${session.user.id}`);
      } catch (_) {}
      onSignOut();
    }
  };
  const formatMoney = value => new Intl.NumberFormat('en-ZA', {
    style: 'currency',
    currency: 'ZAR'
  }).format(Number(value) || 0);
  const recentRows = [...activity.sales.map(item => ({
    id: item.id,
    kind: 'Sale',
    date: item.entry_date,
    created: item.created_at,
    amount: Number(item.amount),
    detail: 'Business sale'
  })), ...activity.expenses.map(item => ({
    id: item.id,
    kind: 'Expense',
    date: item.expense_date,
    created: item.created_at,
    amount: Number(item.amount),
    detail: item.category || 'Business expense'
  }))].sort((a, b) => String(b.created || b.date).localeCompare(String(a.created || a.date))).slice(0, 15);
  if (context.status === 'loading') return /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '6rem 1rem',
      textAlign: 'center',
      color: C.muted
    }
  }, "Restoring your secure session\u2026");
  if (context.status === 'onboarding') return /*#__PURE__*/React.createElement(MerchantOnboarding, {
    session: session,
    onComplete: () => setReloadKey(value => value + 1),
    onSignOut: signOut
  });
  if (context.status === 'recovery') return /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 600,
      margin: '7rem auto',
      padding: '1.5rem'
    }
  }, /*#__PURE__*/React.createElement(CredoLogo, {
    size: 36
  }), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      marginTop: 20
    }
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'DM Serif Display'
    }
  }, "Account review needed"), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      lineHeight: 1.6,
      marginTop: 12
    }
  }, "We could not safely sync this verified phone to your Credo owner profile. No existing owner was linked. Contact Credo support for a reviewed recovery."), /*#__PURE__*/React.createElement("button", {
    onClick: signOut,
    style: {
      ...secondaryBtn,
      marginTop: 16
    }
  }, "Sign out")));
  if (context.status === 'error') return /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 600,
      margin: '7rem auto',
      padding: '1.5rem'
    }
  }, /*#__PURE__*/React.createElement(CredoLogo, {
    size: 36
  }), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      marginTop: 20
    }
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'DM Serif Display'
    }
  }, "Your account is signed in"), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      lineHeight: 1.6,
      marginTop: 12
    }
  }, "Credo could not load your profile right now. Retry safely; no new account will be created."), /*#__PURE__*/React.createElement("button", {
    onClick: () => setReloadKey(value => value + 1),
    style: {
      ...primaryBtn,
      marginTop: 16
    }
  }, "Retry"), /*#__PURE__*/React.createElement("button", {
    onClick: signOut,
    style: {
      ...secondaryBtn,
      marginTop: 16,
      marginLeft: 8
    }
  }, "Sign out")));
  return /*#__PURE__*/React.createElement("div", {
    style: {
      paddingTop: 80,
      maxWidth: 900,
      margin: '0 auto',
      padding: '2rem 1rem'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 12,
      flexWrap: 'wrap'
    }
  }, /*#__PURE__*/React.createElement(CredoLogo, {
    size: 36,
    showTagline: true
  }), /*#__PURE__*/React.createElement("button", {
    onClick: signOut,
    style: secondaryBtn
  }, "Sign out")), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      marginTop: '1.5rem'
    }
  }, /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: 'DM Serif Display',
      fontSize: '1.8rem'
    }
  }, "Welcome, ", context.owner.full_name), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13,
      marginTop: 8
    }
  }, "Manage your business profile and record everyday sales and expenses. These entries are merchant-submitted and are not independently verified."), context.owner.phone && /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13,
      marginTop: 6
    }
  }, "Verified phone on file."), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'DM Serif Display',
      fontSize: '1.3rem',
      marginTop: 24,
      marginBottom: 12
    }
  }, "Business activity"), context.businesses.length === 0 ? /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted
    }
  }, "Add a business profile before recording activity.") : /*#__PURE__*/React.createElement(React.Fragment, null, context.businesses.length > 1 && /*#__PURE__*/React.createElement("select", {
    value: selectedBusinessId,
    onChange: e => setSelectedBusinessId(e.target.value),
    style: inputStyle
  }, context.businesses.map(b => /*#__PURE__*/React.createElement("option", {
    key: b.id,
    value: b.id
  }, b.business_name))), context.businesses.length === 1 && /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13,
      marginBottom: 10
    }
  }, context.businesses[0].business_name), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))',
      gap: 10,
      margin: '12px 0 18px'
    }
  }, [{
    label: 'Sales records',
    value: activity.salesCount
  }, {
    label: 'Expense records',
    value: activity.expenseCount
  }].map(item => /*#__PURE__*/React.createElement("div", {
    key: item.label,
    style: {
      padding: 14,
      border: `1px solid ${C.border}`,
      borderRadius: 8
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: C.muted
    }
  }, item.label), /*#__PURE__*/React.createElement("strong", {
    style: {
      fontSize: 22
    }
  }, item.value)))), /*#__PURE__*/React.createElement("form", {
    onSubmit: saveActivity,
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))',
      gap: 10,
      alignItems: 'end',
      padding: 14,
      border: `1px solid ${C.border}`,
      borderRadius: 8
    }
  }, /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'grid',
      gap: 6,
      fontSize: 12,
      color: C.muted
    }
  }, "Entry type", /*#__PURE__*/React.createElement("select", {
    value: entryType,
    onChange: e => setEntryType(e.target.value),
    style: inputStyle,
    disabled: savingEntry
  }, /*#__PURE__*/React.createElement("option", {
    value: "sale"
  }, "Sale"), /*#__PURE__*/React.createElement("option", {
    value: "expense"
  }, "Expense"))), /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'grid',
      gap: 6,
      fontSize: 12,
      color: C.muted
    }
  }, "Amount (ZAR)", /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0.01",
    step: "0.01",
    required: true,
    placeholder: "0.00",
    value: entryAmount,
    onChange: e => setEntryAmount(e.target.value),
    style: inputStyle,
    disabled: savingEntry
  })), /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'grid',
      gap: 6,
      fontSize: 12,
      color: C.muted
    }
  }, "Date", /*#__PURE__*/React.createElement("input", {
    type: "date",
    required: true,
    value: entryDate,
    onChange: e => setEntryDate(e.target.value),
    style: inputStyle,
    disabled: savingEntry
  })), entryType === 'expense' && /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'grid',
      gap: 6,
      fontSize: 12,
      color: C.muted
    }
  }, "Expense category", /*#__PURE__*/React.createElement("select", {
    value: expenseCategory,
    onChange: e => setExpenseCategory(e.target.value),
    style: inputStyle,
    disabled: savingEntry
  }, /*#__PURE__*/React.createElement("option", {
    value: "stock"
  }, "Stock"), /*#__PURE__*/React.createElement("option", {
    value: "rent"
  }, "Rent"), /*#__PURE__*/React.createElement("option", {
    value: "transport"
  }, "Transport"), /*#__PURE__*/React.createElement("option", {
    value: "utilities"
  }, "Utilities"), /*#__PURE__*/React.createElement("option", {
    value: "other"
  }, "Other"))), entryType === 'expense' && /*#__PURE__*/React.createElement("label", {
    style: {
      display: 'grid',
      gap: 6,
      fontSize: 12,
      color: C.muted
    }
  }, "Notes (optional)", /*#__PURE__*/React.createElement("input", {
    maxLength: 500,
    value: expenseNotes,
    onChange: e => setExpenseNotes(e.target.value),
    placeholder: "Short description",
    style: inputStyle,
    disabled: savingEntry
  })), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: savingEntry,
    style: {
      ...primaryBtn,
      opacity: savingEntry ? 0.65 : 1
    }
  }, savingEntry ? 'Saving…' : 'Save activity')), activityError && /*#__PURE__*/React.createElement("p", {
    role: "alert",
    style: {
      color: C.red,
      fontSize: 13,
      marginTop: 10
    }
  }, activityError), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 12,
      marginTop: 10
    }
  }, "Sales entries do not automatically reduce stock quantities. Record a separate stock movement when stock is sold or used."), /*#__PURE__*/React.createElement("h3", {
    style: {
      fontSize: 15,
      marginTop: 22,
      marginBottom: 10
    }
  }, "Recent activity"), activity.status === 'loading' ? /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13
    }
  }, "Loading activity\u2026") : activity.status === 'error' ? /*#__PURE__*/React.createElement("button", {
    onClick: () => setActivityReloadKey(v => v + 1),
    style: secondaryBtn
  }, "Retry activity") : recentRows.length === 0 ? /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13
    }
  }, "No activity has been recorded for this business yet.") : /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gap: 8
    }
  }, recentRows.map(row => /*#__PURE__*/React.createElement("div", {
    key: row.kind + '-' + row.id,
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 12,
      padding: '10px 0',
      borderBottom: `1px solid ${C.border}`
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("strong", {
    style: {
      fontSize: 13
    }
  }, row.kind, " \xB7 ", row.detail), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: C.muted,
      marginTop: 3
    }
  }, row.date)), /*#__PURE__*/React.createElement("strong", {
    style: {
      fontSize: 14,
      color: row.kind === 'Sale' ? C.green : C.text
    }
  }, row.kind === 'Sale' ? '+' : '−', formatMoney(row.amount))))), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 12,
      marginTop: 12
    }
  }, "Only the latest 15 entries are shown here. Records are submitted by the merchant; no credit score or lending decision is produced.")), selectedBusinessId && /*#__PURE__*/React.createElement(MerchantStockPanel, {
    businessId: selectedBusinessId
  }), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'DM Serif Display',
      fontSize: '1.2rem',
      marginTop: 28,
      marginBottom: 10
    }
  }, "Your businesses"), context.businesses.length === 0 ? /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted
    }
  }, "No business profiles are available.") : /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gap: 10
    }
  }, context.businesses.map(b => /*#__PURE__*/React.createElement("div", {
    key: b.id,
    style: {
      padding: 14,
      border: `1px solid ${C.border}`,
      borderRadius: 8
    }
  }, /*#__PURE__*/React.createElement("strong", null, b.business_name), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13,
      marginTop: 5
    }
  }, [b.business_type, b.location].filter(Boolean).join(' · ') || 'Business details')))), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'DM Serif Display',
      fontSize: '1.2rem',
      marginTop: 24,
      marginBottom: 10
    }
  }, "Add another business"), /*#__PURE__*/React.createElement("form", {
    onSubmit: addBusiness,
    style: {
      display: 'grid',
      gap: 10
    }
  }, /*#__PURE__*/React.createElement("input", {
    required: true,
    maxLength: 200,
    placeholder: "Business name *",
    value: businessName,
    onChange: e => setBusinessName(e.target.value),
    style: inputStyle,
    disabled: adding
  }), /*#__PURE__*/React.createElement("input", {
    maxLength: 100,
    placeholder: "Business category",
    value: businessType,
    onChange: e => setBusinessType(e.target.value),
    style: inputStyle,
    disabled: adding
  }), /*#__PURE__*/React.createElement("input", {
    maxLength: 300,
    placeholder: "Trading location",
    value: businessLocation,
    onChange: e => setBusinessLocation(e.target.value),
    style: inputStyle,
    disabled: adding
  }), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: adding,
    style: {
      ...primaryBtn,
      opacity: adding ? 0.65 : 1
    }
  }, adding ? 'Saving…' : 'Add business')), portalError && /*#__PURE__*/React.createElement("p", {
    role: "alert",
    style: {
      color: C.red,
      fontSize: 13,
      marginTop: 12
    }
  }, portalError)));
}
function MerchantStockPanel({
  businessId
}) {
  const [stockData, setStockData] = useState({
    status: 'loading',
    balances: [],
    purchases: [],
    movements: [],
    snapshots: []
  });
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState('inventory');
  const [stockError, setStockError] = useState('');
  const [stockMessage, setStockMessage] = useState('');
  const [saving, setSaving] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('');
  const [itemUnit, setItemUnit] = useState('unit');
  const [openingQuantity, setOpeningQuantity] = useState('0');
  const [minimumQuantity, setMinimumQuantity] = useState('0');
  const [purchaseItemId, setPurchaseItemId] = useState('');
  const [purchaseQuantity, setPurchaseQuantity] = useState('');
  const [purchaseCost, setPurchaseCost] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [movementItemId, setMovementItemId] = useState('');
  const [movementType, setMovementType] = useState('sale');
  const [movementQuantity, setMovementQuantity] = useState('');
  const [movementDate, setMovementDate] = useState(new Date().toISOString().slice(0, 10));
  const [movementNotes, setMovementNotes] = useState('');
  const [countItemId, setCountItemId] = useState('');
  const [countQuantity, setCountQuantity] = useState('');
  const [countDate, setCountDate] = useState(new Date().toISOString().slice(0, 10));
  const [countNotes, setCountNotes] = useState('');
  const itemRequestId = useRef(null);
  const itemRequestSignature = useRef(null);
  const purchaseRequestId = useRef(null);
  const purchaseRequestSignature = useRef(null);
  const movementRequestId = useRef(null);
  const movementRequestSignature = useRef(null);
  const countRequestId = useRef(null);
  const countRequestSignature = useRef(null);
  useEffect(() => {
    let active = true;
    const load = async () => {
      setStockData({
        status: 'loading',
        balances: [],
        purchases: [],
        movements: [],
        snapshots: []
      });
      setStockError('');
      try {
        const [balancesResult, purchasesResult, movementsResult, snapshotsResult] = await Promise.all([supabaseClient.from('stock_balances').select('inventory_item_id,business_id,item_name,category,unit,minimum_quantity,is_active,opening_total,purchased_total,reductions_total,adjustments_total,current_quantity,below_minimum,needs_attention').eq('business_id', businessId).order('item_name'), supabaseClient.from('purchase_records').select('id,inventory_item_id,quantity,total_cost,supplier_name,purchase_date,notes,client_request_id,created_at').eq('business_id', businessId).order('created_at', {
          ascending: false
        }).limit(10), supabaseClient.from('stock_movements').select('id,inventory_item_id,movement_type,quantity_delta,movement_date,notes,client_request_id,created_at').eq('business_id', businessId).order('created_at', {
          ascending: false
        }).limit(10), supabaseClient.from('stock_snapshots').select('id,inventory_item_id,counted_quantity,expected_quantity,variance,counted_at,notes,client_request_id,created_at').eq('business_id', businessId).order('created_at', {
          ascending: false
        }).limit(10)]);
        if (balancesResult.error) throw balancesResult.error;
        if (purchasesResult.error) throw purchasesResult.error;
        if (movementsResult.error) throw movementsResult.error;
        if (snapshotsResult.error) throw snapshotsResult.error;
        const balances = balancesResult.data || [];
        const activeItems = balances.filter(item => item.is_active);
        if (active) {
          setStockData({
            status: 'ready',
            balances,
            purchases: purchasesResult.data || [],
            movements: movementsResult.data || [],
            snapshots: snapshotsResult.data || []
          });
          setPurchaseItemId(current => activeItems.some(item => item.inventory_item_id === current) ? current : activeItems[0]?.inventory_item_id || '');
          setMovementItemId(current => activeItems.some(item => item.inventory_item_id === current) ? current : activeItems[0]?.inventory_item_id || '');
          setCountItemId(current => activeItems.some(item => item.inventory_item_id === current) ? current : activeItems[0]?.inventory_item_id || '');
        }
      } catch (_) {
        if (active) {
          setStockData({
            status: 'error',
            balances: [],
            purchases: [],
            movements: [],
            snapshots: []
          });
          setStockError('Stock data could not be loaded. Your saved records have not been changed.');
        }
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [businessId, reloadKey]);
  const activeItems = stockData.balances.filter(item => item.is_active);
  const itemNameFor = id => stockData.balances.find(item => item.inventory_item_id === id)?.item_name || 'Stock item';
  const formatQty = value => Number(value || 0).toLocaleString('en-ZA', {
    maximumFractionDigits: 3
  });
  const formatMoney = value => new Intl.NumberFormat('en-ZA', {
    style: 'currency',
    currency: 'ZAR'
  }).format(Number(value) || 0);
  const stableDateTime = date => new Date(date + 'T12:00:00.000Z').toISOString();
  const reconcile = async (table, requestId, matches) => {
    const result = await supabaseClient.from(table).select('*').eq('business_id', businessId).eq('client_request_id', requestId).maybeSingle();
    if (result.error) throw result.error;
    if (!result.data || !matches(result.data)) throw new Error('This request ID is already associated with different details. Refresh before trying again.');
    return result.data.id;
  };
  const saveItem = async event => {
    event.preventDefault();
    const name = itemName.trim();
    const unit = itemUnit.trim() || 'unit';
    const opening = Number(openingQuantity);
    const minimum = Number(minimumQuantity);
    if (!name || name.length > 120 || !unit || unit.length > 40 || !Number.isFinite(opening) || opening < 0 || !Number.isFinite(minimum) || minimum < 0) {
      setStockError('Enter an item name, valid unit, and non-negative opening and minimum quantities.');
      return;
    }
    const signature = JSON.stringify({
      businessId,
      name,
      category: itemCategory.trim() || null,
      unit,
      opening,
      minimum
    });
    if (!itemRequestId.current || itemRequestSignature.current !== signature) {
      itemRequestId.current = window.crypto.randomUUID();
      itemRequestSignature.current = signature;
    }
    const id = itemRequestId.current;
    setSaving('item');
    setStockError('');
    setStockMessage('');
    try {
      const result = await supabaseClient.from('inventory_items').insert({
        id,
        business_id: businessId,
        item_name: name,
        category: itemCategory.trim() || null,
        unit,
        opening_quantity: opening,
        minimum_quantity: minimum,
        is_active: true
      }).select('id').single();
      if (result.error) {
        if (result.error.code === '23505') {
          const existing = await supabaseClient.from('inventory_items').select('id,business_id,item_name,category,unit,opening_quantity,minimum_quantity').eq('id', id).maybeSingle();
          if (existing.error) throw existing.error;
          const row = existing.data;
          if (!row || row.business_id !== businessId || row.item_name !== name || row.category !== (itemCategory.trim() || null) || row.unit !== unit || Number(row.opening_quantity) !== opening || Number(row.minimum_quantity) !== minimum) throw result.error;
        } else throw result.error;
      }
      itemRequestId.current = null;
      itemRequestSignature.current = null;
      setItemName('');
      setItemCategory('');
      setItemUnit('unit');
      setOpeningQuantity('0');
      setMinimumQuantity('0');
      setStockMessage('Stock item saved.');
      setReloadKey(v => v + 1);
    } catch (_) {
      setStockError('The stock item was not confirmed as saved. Retry the same details or refresh to reconcile.');
    } finally {
      setSaving('');
    }
  };
  const savePurchase = async event => {
    event.preventDefault();
    const quantity = Number(purchaseQuantity),
      cost = Number(purchaseCost);
    const supplier = supplierName.trim() || null,
      notes = purchaseNotes.trim() || null;
    if (!purchaseItemId || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(cost) || cost < 0 || !purchaseDate) {
      setStockError('Choose an item and enter a positive quantity, a non-negative total cost, and a purchase date.');
      return;
    }
    const signature = JSON.stringify({
      businessId,
      item: purchaseItemId,
      quantity,
      cost,
      supplier,
      date: purchaseDate,
      notes
    });
    if (!purchaseRequestId.current || purchaseRequestSignature.current !== signature) {
      purchaseRequestId.current = window.crypto.randomUUID();
      purchaseRequestSignature.current = signature;
    }
    const requestId = purchaseRequestId.current;
    setSaving('purchase');
    setStockError('');
    setStockMessage('');
    try {
      const result = await supabaseClient.from('purchase_records').insert({
        business_id: businessId,
        inventory_item_id: purchaseItemId,
        quantity,
        total_cost: cost,
        supplier_name: supplier,
        purchase_date: purchaseDate,
        notes,
        client_request_id: requestId
      }).select('id').single();
      if (result.error) {
        if (result.error.code === '23505') await reconcile('purchase_records', requestId, row => row.inventory_item_id === purchaseItemId && Number(row.quantity) === quantity && Number(row.total_cost) === cost && row.supplier_name === supplier && row.purchase_date === purchaseDate && row.notes === notes);else throw result.error;
      }
      purchaseRequestId.current = null;
      purchaseRequestSignature.current = null;
      setPurchaseQuantity('');
      setPurchaseCost('');
      setSupplierName('');
      setPurchaseNotes('');
      setStockMessage('Purchase saved and stock ledger updated.');
      setReloadKey(v => v + 1);
    } catch (_) {
      setStockError('The purchase was not confirmed as saved. Retry the same details or refresh to reconcile.');
    } finally {
      setSaving('');
    }
  };
  const saveMovement = async event => {
    event.preventDefault();
    const quantity = Number(movementQuantity),
      notes = movementNotes.trim() || null;
    const adjustment = movementType === 'adjustment_in' || movementType === 'adjustment_out';
    if (!movementItemId || !Number.isFinite(quantity) || quantity <= 0 || !movementDate || adjustment && !notes) {
      setStockError('Choose an item, enter a positive quantity and date, and provide a reason for adjustments.');
      return;
    }
    const delta = movementType === 'adjustment_in' ? quantity : -quantity;
    const movementDateTime = stableDateTime(movementDate);
    const signature = JSON.stringify({
      businessId,
      item: movementItemId,
      type: movementType,
      delta,
      date: movementDateTime,
      notes
    });
    if (!movementRequestId.current || movementRequestSignature.current !== signature) {
      movementRequestId.current = window.crypto.randomUUID();
      movementRequestSignature.current = signature;
    }
    const requestId = movementRequestId.current;
    setSaving('movement');
    setStockError('');
    setStockMessage('');
    try {
      const result = await supabaseClient.from('stock_movements').insert({
        business_id: businessId,
        inventory_item_id: movementItemId,
        movement_type: movementType,
        quantity_delta: delta,
        movement_date: movementDateTime,
        notes,
        client_request_id: requestId
      }).select('id').single();
      if (result.error) {
        if (result.error.code === '23505') await reconcile('stock_movements', requestId, row => row.inventory_item_id === movementItemId && row.movement_type === movementType && Number(row.quantity_delta) === delta && new Date(row.movement_date).getTime() === new Date(movementDateTime).getTime() && row.notes === notes);else throw result.error;
      }
      movementRequestId.current = null;
      movementRequestSignature.current = null;
      setMovementQuantity('');
      setMovementNotes('');
      setStockMessage('Stock movement saved.');
      setReloadKey(v => v + 1);
    } catch (_) {
      setStockError('The stock movement was not confirmed as saved. Retry the same details or refresh to reconcile.');
    } finally {
      setSaving('');
    }
  };
  const saveCount = async event => {
    event.preventDefault();
    const quantity = Number(countQuantity),
      notes = countNotes.trim() || null;
    if (!countItemId || !Number.isFinite(quantity) || quantity < 0 || !countDate) {
      setStockError('Choose an item and enter a non-negative counted quantity and date.');
      return;
    }
    const countedAt = stableDateTime(countDate);
    const signature = JSON.stringify({
      businessId,
      item: countItemId,
      quantity,
      date: countedAt,
      notes
    });
    if (!countRequestId.current || countRequestSignature.current !== signature) {
      countRequestId.current = window.crypto.randomUUID();
      countRequestSignature.current = signature;
    }
    const requestId = countRequestId.current;
    setSaving('count');
    setStockError('');
    setStockMessage('');
    try {
      const result = await supabaseClient.from('stock_snapshots').insert({
        business_id: businessId,
        inventory_item_id: countItemId,
        counted_quantity: quantity,
        counted_at: countedAt,
        notes,
        client_request_id: requestId
      }).select('id').single();
      if (result.error) {
        if (result.error.code === '23505') await reconcile('stock_snapshots', requestId, row => row.inventory_item_id === countItemId && Number(row.counted_quantity) === quantity && new Date(row.counted_at).getTime() === new Date(countedAt).getTime() && row.notes === notes);else throw result.error;
      }
      countRequestId.current = null;
      countRequestSignature.current = null;
      setCountQuantity('');
      setCountNotes('');
      setStockMessage('Physical count saved. Credo posted any variance to the stock ledger.');
      setReloadKey(v => v + 1);
    } catch (_) {
      setStockError('The physical count was not confirmed as saved. Retry the same details or refresh to reconcile.');
    } finally {
      setSaving('');
    }
  };
  const tabButton = (key, label) => /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => {
      setTab(key);
      setStockError('');
      setStockMessage('');
    },
    style: tab === key ? primaryBtn : secondaryBtn
  }, label);
  const selectStyle = {
    ...inputStyle
  };
  const itemOptions = activeItems.map(item => /*#__PURE__*/React.createElement("option", {
    key: item.inventory_item_id,
    value: item.inventory_item_id
  }, item.item_name, " \xB7 ", item.unit));
  return /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 30,
      paddingTop: 24,
      borderTop: `1px solid ${C.border}`
    }
  }, /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: 'DM Serif Display',
      fontSize: '1.35rem'
    }
  }, "Stock and purchasing"), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13,
      lineHeight: 1.6,
      marginTop: 6
    }
  }, "Track quantities, supplier purchases, stock usage and physical counts. Each posting is recorded in an append-only stock ledger."), /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 12,
      lineHeight: 1.5,
      marginTop: 6
    }
  }, "A purchase updates stock quantities but does not automatically create an expense entry. Record the expense separately when you use both ledgers."), stockError && /*#__PURE__*/React.createElement("p", {
    role: "alert",
    style: {
      color: C.red,
      fontSize: 13,
      marginTop: 10
    }
  }, stockError), stockMessage && /*#__PURE__*/React.createElement("p", {
    role: "status",
    style: {
      color: C.green,
      fontSize: 13,
      marginTop: 10
    }
  }, stockMessage), stockData.status === 'loading' && /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13,
      marginTop: 12
    }
  }, "Loading stock records\u2026"), stockData.status === 'error' && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => setReloadKey(v => v + 1),
    style: secondaryBtn
  }, "Retry stock records"), stockData.status === 'ready' && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 8,
      flexWrap: 'wrap',
      margin: '16px 0'
    }
  }, tabButton('inventory', 'Inventory'), tabButton('purchase', 'Purchases'), tabButton('movement', 'Stock movement'), tabButton('count', 'Physical count')), tab === 'inventory' && /*#__PURE__*/React.createElement(React.Fragment, null, stockData.balances.length === 0 ? /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13
    }
  }, "No stock items recorded yet.") : /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))',
      gap: 10,
      marginBottom: 18
    }
  }, stockData.balances.map(item => /*#__PURE__*/React.createElement("div", {
    key: item.inventory_item_id,
    style: {
      padding: 14,
      border: `1px solid ${C.border}`,
      borderRadius: 8,
      background: item.needs_attention ? 'rgba(192,57,43,0.06)' : item.below_minimum ? 'rgba(184,134,11,0.06)' : 'transparent'
    }
  }, /*#__PURE__*/React.createElement("strong", {
    style: {
      fontSize: 14
    }
  }, item.item_name), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: C.muted,
      marginTop: 3
    }
  }, [item.category, item.unit].filter(Boolean).join(' · ')), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 22,
      fontWeight: 700,
      marginTop: 10
    }
  }, formatQty(item.current_quantity), " ", /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 12,
      fontWeight: 400,
      color: C.muted
    }
  }, item.unit)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: item.needs_attention ? C.red : item.below_minimum ? C.gold : C.green,
      marginTop: 5
    }
  }, !item.is_active ? 'Inactive' : item.needs_attention ? 'Negative balance' : item.below_minimum ? 'At or below minimum' : 'In range', " \xB7 Min ", formatQty(item.minimum_quantity))))), /*#__PURE__*/React.createElement("form", {
    onSubmit: saveItem,
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))',
      gap: 10,
      padding: 14,
      border: `1px solid ${C.border}`,
      borderRadius: 8
    }
  }, /*#__PURE__*/React.createElement("strong", {
    style: {
      gridColumn: '1 / -1',
      fontSize: 14
    }
  }, "Add stock item"), /*#__PURE__*/React.createElement("input", {
    required: true,
    maxLength: 120,
    value: itemName,
    onChange: e => setItemName(e.target.value),
    placeholder: "Item name *",
    style: inputStyle,
    disabled: saving === 'item'
  }), /*#__PURE__*/React.createElement("input", {
    maxLength: 80,
    value: itemCategory,
    onChange: e => setItemCategory(e.target.value),
    placeholder: "Category",
    style: inputStyle,
    disabled: saving === 'item'
  }), /*#__PURE__*/React.createElement("input", {
    required: true,
    maxLength: 40,
    value: itemUnit,
    onChange: e => setItemUnit(e.target.value),
    placeholder: "Unit (e.g. kg)",
    style: inputStyle,
    disabled: saving === 'item'
  }), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0",
    step: "0.001",
    value: openingQuantity,
    onChange: e => setOpeningQuantity(e.target.value),
    placeholder: "Opening quantity",
    style: inputStyle,
    disabled: saving === 'item'
  }), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0",
    step: "0.001",
    value: minimumQuantity,
    onChange: e => setMinimumQuantity(e.target.value),
    placeholder: "Minimum quantity",
    style: inputStyle,
    disabled: saving === 'item'
  }), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: saving === 'item',
    style: {
      ...primaryBtn,
      opacity: saving === 'item' ? 0.65 : 1
    }
  }, saving === 'item' ? 'Saving…' : 'Add item'))), tab === 'purchase' && /*#__PURE__*/React.createElement(React.Fragment, null, activeItems.length === 0 ? /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13
    }
  }, "Add an active stock item first.") : /*#__PURE__*/React.createElement("form", {
    onSubmit: savePurchase,
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))',
      gap: 10,
      padding: 14,
      border: `1px solid ${C.border}`,
      borderRadius: 8
    }
  }, /*#__PURE__*/React.createElement("strong", {
    style: {
      gridColumn: '1 / -1',
      fontSize: 14
    }
  }, "Record supplier purchase"), /*#__PURE__*/React.createElement("select", {
    required: true,
    value: purchaseItemId,
    onChange: e => setPurchaseItemId(e.target.value),
    style: selectStyle,
    disabled: saving === 'purchase'
  }, /*#__PURE__*/React.createElement("option", {
    value: ""
  }, "Choose stock item"), itemOptions), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0.001",
    step: "0.001",
    required: true,
    value: purchaseQuantity,
    onChange: e => setPurchaseQuantity(e.target.value),
    placeholder: "Quantity",
    style: inputStyle,
    disabled: saving === 'purchase'
  }), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0",
    step: "0.01",
    required: true,
    value: purchaseCost,
    onChange: e => setPurchaseCost(e.target.value),
    placeholder: "Total cost (ZAR)",
    style: inputStyle,
    disabled: saving === 'purchase'
  }), /*#__PURE__*/React.createElement("input", {
    maxLength: 200,
    value: supplierName,
    onChange: e => setSupplierName(e.target.value),
    placeholder: "Supplier (optional)",
    style: inputStyle,
    disabled: saving === 'purchase'
  }), /*#__PURE__*/React.createElement("input", {
    type: "date",
    required: true,
    value: purchaseDate,
    onChange: e => setPurchaseDate(e.target.value),
    style: inputStyle,
    disabled: saving === 'purchase'
  }), /*#__PURE__*/React.createElement("input", {
    maxLength: 1000,
    value: purchaseNotes,
    onChange: e => setPurchaseNotes(e.target.value),
    placeholder: "Notes (optional)",
    style: inputStyle,
    disabled: saving === 'purchase'
  }), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: saving === 'purchase',
    style: {
      ...primaryBtn,
      opacity: saving === 'purchase' ? 0.65 : 1
    }
  }, saving === 'purchase' ? 'Saving…' : 'Record purchase')), /*#__PURE__*/React.createElement("h3", {
    style: {
      fontSize: 14,
      marginTop: 18,
      marginBottom: 8
    }
  }, "Recent purchases"), stockData.purchases.length === 0 ? /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13
    }
  }, "No purchases recorded.") : stockData.purchases.map(item => /*#__PURE__*/React.createElement("div", {
    key: item.id,
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      gap: 10,
      padding: '9px 0',
      borderBottom: `1px solid ${C.border}`
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("strong", {
    style: {
      fontSize: 13
    }
  }, itemNameFor(item.inventory_item_id), " \xB7 ", formatQty(item.quantity)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: C.muted
    }
  }, item.purchase_date, item.supplier_name ? ' · ' + item.supplier_name : '')), /*#__PURE__*/React.createElement("strong", {
    style: {
      fontSize: 13
    }
  }, formatMoney(item.total_cost))))), tab === 'movement' && /*#__PURE__*/React.createElement(React.Fragment, null, activeItems.length === 0 ? /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13
    }
  }, "Add an active stock item first.") : /*#__PURE__*/React.createElement("form", {
    onSubmit: saveMovement,
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))',
      gap: 10,
      padding: 14,
      border: `1px solid ${C.border}`,
      borderRadius: 8
    }
  }, /*#__PURE__*/React.createElement("strong", {
    style: {
      gridColumn: '1 / -1',
      fontSize: 14
    }
  }, "Record stock movement"), /*#__PURE__*/React.createElement("select", {
    required: true,
    value: movementItemId,
    onChange: e => setMovementItemId(e.target.value),
    style: selectStyle,
    disabled: saving === 'movement'
  }, /*#__PURE__*/React.createElement("option", {
    value: ""
  }, "Choose stock item"), itemOptions), /*#__PURE__*/React.createElement("select", {
    value: movementType,
    onChange: e => setMovementType(e.target.value),
    style: selectStyle,
    disabled: saving === 'movement'
  }, /*#__PURE__*/React.createElement("option", {
    value: "sale"
  }, "Sale"), /*#__PURE__*/React.createElement("option", {
    value: "usage"
  }, "Usage"), /*#__PURE__*/React.createElement("option", {
    value: "waste"
  }, "Waste"), /*#__PURE__*/React.createElement("option", {
    value: "damage"
  }, "Damage"), /*#__PURE__*/React.createElement("option", {
    value: "complimentary"
  }, "Complimentary"), /*#__PURE__*/React.createElement("option", {
    value: "internal_use"
  }, "Internal use"), /*#__PURE__*/React.createElement("option", {
    value: "adjustment_in"
  }, "Adjustment in"), /*#__PURE__*/React.createElement("option", {
    value: "adjustment_out"
  }, "Adjustment out")), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0.001",
    step: "0.001",
    required: true,
    value: movementQuantity,
    onChange: e => setMovementQuantity(e.target.value),
    placeholder: "Quantity",
    style: inputStyle,
    disabled: saving === 'movement'
  }), /*#__PURE__*/React.createElement("input", {
    type: "date",
    required: true,
    value: movementDate,
    onChange: e => setMovementDate(e.target.value),
    style: inputStyle,
    disabled: saving === 'movement'
  }), /*#__PURE__*/React.createElement("input", {
    maxLength: 1000,
    value: movementNotes,
    onChange: e => setMovementNotes(e.target.value),
    placeholder: movementType.startsWith('adjustment') ? 'Reason required' : 'Notes (optional)',
    style: inputStyle,
    disabled: saving === 'movement'
  }), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: saving === 'movement',
    style: {
      ...primaryBtn,
      opacity: saving === 'movement' ? 0.65 : 1
    }
  }, saving === 'movement' ? 'Saving…' : 'Record movement')), /*#__PURE__*/React.createElement("h3", {
    style: {
      fontSize: 14,
      marginTop: 18,
      marginBottom: 8
    }
  }, "Recent movements"), stockData.movements.length === 0 ? /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13
    }
  }, "No stock movements recorded.") : stockData.movements.map(item => /*#__PURE__*/React.createElement("div", {
    key: item.id,
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      gap: 10,
      padding: '9px 0',
      borderBottom: `1px solid ${C.border}`
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("strong", {
    style: {
      fontSize: 13
    }
  }, itemNameFor(item.inventory_item_id), " \xB7 ", item.movement_type.replaceAll('_', ' ')), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: C.muted
    }
  }, String(item.movement_date).slice(0, 10), item.notes ? ' · ' + item.notes : '')), /*#__PURE__*/React.createElement("strong", {
    style: {
      fontSize: 13,
      color: Number(item.quantity_delta) > 0 ? C.green : C.text
    }
  }, Number(item.quantity_delta) > 0 ? '+' : '−', formatQty(Math.abs(Number(item.quantity_delta))))))), tab === 'count' && /*#__PURE__*/React.createElement(React.Fragment, null, activeItems.length === 0 ? /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13
    }
  }, "Add an active stock item first.") : /*#__PURE__*/React.createElement("form", {
    onSubmit: saveCount,
    style: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))',
      gap: 10,
      padding: 14,
      border: `1px solid ${C.border}`,
      borderRadius: 8
    }
  }, /*#__PURE__*/React.createElement("strong", {
    style: {
      gridColumn: '1 / -1',
      fontSize: 14
    }
  }, "Record physical count"), /*#__PURE__*/React.createElement("select", {
    required: true,
    value: countItemId,
    onChange: e => setCountItemId(e.target.value),
    style: selectStyle,
    disabled: saving === 'count'
  }, /*#__PURE__*/React.createElement("option", {
    value: ""
  }, "Choose stock item"), itemOptions), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "0",
    step: "0.001",
    required: true,
    value: countQuantity,
    onChange: e => setCountQuantity(e.target.value),
    placeholder: "Counted quantity",
    style: inputStyle,
    disabled: saving === 'count'
  }), /*#__PURE__*/React.createElement("input", {
    type: "date",
    required: true,
    value: countDate,
    onChange: e => setCountDate(e.target.value),
    style: inputStyle,
    disabled: saving === 'count'
  }), /*#__PURE__*/React.createElement("input", {
    maxLength: 1000,
    value: countNotes,
    onChange: e => setCountNotes(e.target.value),
    placeholder: "Count notes (optional)",
    style: inputStyle,
    disabled: saving === 'count'
  }), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: saving === 'count',
    style: {
      ...primaryBtn,
      opacity: saving === 'count' ? 0.65 : 1
    }
  }, saving === 'count' ? 'Saving…' : 'Save physical count')), /*#__PURE__*/React.createElement("h3", {
    style: {
      fontSize: 14,
      marginTop: 18,
      marginBottom: 8
    }
  }, "Recent physical counts"), stockData.snapshots.length === 0 ? /*#__PURE__*/React.createElement("p", {
    style: {
      color: C.muted,
      fontSize: 13
    }
  }, "No physical counts recorded.") : stockData.snapshots.map(item => /*#__PURE__*/React.createElement("div", {
    key: item.id,
    style: {
      display: 'flex',
      justifyContent: 'space-between',
      gap: 10,
      padding: '9px 0',
      borderBottom: `1px solid ${C.border}`
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("strong", {
    style: {
      fontSize: 13
    }
  }, itemNameFor(item.inventory_item_id), " \xB7 Count ", formatQty(item.counted_quantity)), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: C.muted
    }
  }, "Expected ", formatQty(item.expected_quantity), " \xB7 ", String(item.counted_at).slice(0, 10))), /*#__PURE__*/React.createElement("strong", {
    style: {
      fontSize: 13,
      color: Number(item.variance) === 0 ? C.green : C.gold
    }
  }, "Variance ", Number(item.variance) > 0 ? '+' : '', formatQty(item.variance)))))));
}

// ── HASH ROUTING ─────────────────────────
function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  return hash;
}

// ── APP ──────────────────────────────────
function App() {
  const [session, setSession] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [authEvent, setAuthEvent] = useState('INITIALIZING');
  const [showAuth, setShowAuth] = useState(false);
  const hash = useHash();
  useEffect(() => {
    const {
      data
    } = CredoIdentityAuth.subscribeToAuth(supabaseClient, (event, nextSession) => {
      setAuthEvent(event);
      setSession(nextSession);
      setSessionReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (hash === '#privacy') return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(PrivacyPage, null));
  if (hash === '#terms') return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(TermsPage, null));
  if (hash === '#data-compliance') return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(DataCompliancePage, null));
  if (!sessionReady) return /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '6rem 1rem',
      textAlign: 'center',
      color: C.muted
    }
  }, "Restoring your secure session\u2026");
  if (session && authEvent === 'PASSWORD_RECOVERY') {
    return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(PasswordReset, {
      onComplete: () => setAuthEvent('USER_UPDATED'),
      onSignOut: async () => {
        await CredoIdentityAuth.signOut(supabaseClient);
      }
    }));
  }
  if (session) return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(MerchantPortal, {
    session: session,
    onSignOut: () => {
      setSession(null);
      setAuthEvent('SIGNED_OUT');
    }
  }));
  if (showAuth) return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(AuthScreen, {
    onCancel: () => setShowAuth(false)
  }));
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(PublicLanding, {
    onStartOnboarding: () => setShowAuth(true)
  }));
}
ReactDOM.createRoot(document.getElementById("root")).render(/*#__PURE__*/React.createElement(App, null));
