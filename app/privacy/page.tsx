import type { Metadata } from "next";
import { ArrowUpRight, Fingerprint, Mail, UserRound } from "lucide-react";
import PolicyLayout, { PolicySection, policyLinkClass } from "@/app/components/PolicyLayout";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Creative Dimensions handles Google sign-in, shop accounts, orders, and privacy requests.",
  alternates: { canonical: "/privacy" },
};

const supportEmail = "support@creativedimensionslb.com";

const sections = [
  { id: "google-data", title: "Google data we collect" },
  { id: "data-use", title: "How we use Google data" },
  { id: "sharing", title: "Who receives your data" },
  { id: "safeguards", title: "Storage and safeguards" },
  { id: "retention", title: "Retention and deletion" },
  { id: "shop-data", title: "Other shop information" },
  { id: "analytics", title: "Visit statistics" },
  { id: "notifications", title: "Notifications" },
] as const;

const googleData = [
  {
    icon: Fingerprint,
    label: "Account identifier",
    description: "Google’s unique ID for your account, used to recognize your sign-in.",
  },
  {
    icon: Mail,
    label: "Email address",
    description: "Your Google email address and whether Google has verified it.",
  },
  {
    icon: UserRound,
    label: "Basic profile",
    description: "Your name and profile picture when Google provides them.",
  },
];

export default function PrivacyPage() {
  return (
    <PolicyLayout
      title="Privacy Policy"
      description="How Creative Dimensions handles your information when you use Google Sign-In, shop for 3D printed products, or request a custom print."
      updatedOn="2026-12-26"
      sections={sections}
      relatedLink={{ href: "/terms", label: "Terms of Service" }}
    >
      <PolicySection section={sections[0]} index={0}>
        <p>If you choose Sign in with Google, Creative Dimensions requests basic identity information through the <strong className="font-semibold text-[#fff4ec]">OpenID, email and profile</strong> permissions.</p>
        <dl className="divide-y divide-[#3a302d] rounded-xl border border-[#3a302d] bg-[#1c1717] sm:grid sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {googleData.map(({ icon: Icon, label, description }) => (
            <div key={label} className="p-4 sm:p-5">
              <dt className="flex items-center gap-2 text-sm leading-snug font-semibold text-[#fff4ec] sm:block">
                <Icon size={18} aria-hidden="true" className="shrink-0 text-[#ffad92] sm:mb-3" />
                {label}
              </dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-[#cdbfba]">{description}</dd>
            </div>
          ))}
        </dl>
        <p>These permissions cover basic identity data. Your Gmail messages, Drive files and Google password remain in your Google account.</p>
      </PolicySection>

      <PolicySection section={sections[1]} index={1}>
        <p>We use your Google identifier and email to recognize your Creative Dimensions account and sign you in. When available, your name and profile picture appear in the account interface. Your shop account links you to your saved items, addresses and order history.</p>
        <p>Our team uses your account name and email to identify your account when helping you or managing an order. We limit our use and sharing of Google user data to the shop functions described here and handle it in accordance with the <a className={policyLinkClass} href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including its Limited Use requirements.</p>
      </PolicySection>

      <PolicySection section={sections[2]} index={2}>
        <ul className="list-disc space-y-3 pl-5 marker:text-[#ff9e7f]">
          <li><strong className="font-semibold text-[#fff4ec]">Supabase Auth</strong> processes sign-in and stores your linked Google identity and profile information with your authentication record.</li>
          <li><strong className="font-semibold text-[#fff4ec]">Telegram</strong> carries order notifications and invoices to our fulfillment team when you place an order. They can include your account email, including your Google email if you used it to sign in. Your Google account identifier and Google profile picture are used for sign-in and your shop profile.</li>
        </ul>
      </PolicySection>

      <PolicySection section={sections[3]} index={3}>
        <p>Supabase stores shop account and order data. We use HTTPS to protect information in transit. The shop checks your session before granting access to account records, and administrative tools require a separate staff permission check.</p>
      </PolicySection>

      <PolicySection section={sections[4]} index={4}>
        <p>We keep your linked Google information while it is needed for your shop account and sign-in. We may keep order and invoice records longer to fulfill orders, resolve disputes or meet legal obligations.</p>
        <p>You can remove Creative Dimensions from your Google Account’s third-party connections. To request access, correction or deletion of information the shop holds, email <a className={`${policyLinkClass} break-all sm:break-normal`} href={`mailto:${supportEmail}`}>{supportEmail}</a> and include the email associated with your shop account. We may ask you to verify that you control the account before we act on the request. You can also <a className={policyLinkClass} href="/delete-account">delete your account yourself</a>.</p>
      </PolicySection>

      <PolicySection section={sections[5]} index={5}>
        <p>We use the contact, delivery and product details you provide to fulfill orders and answer questions about them. When you contact us through WhatsApp, WhatsApp processes the information you send there.</p>
        <p>We use session cookies to keep you signed in and browser storage to remember your cart.</p>
        <p>When you request a custom order, you can attach photos or 3D files. We store them privately and use them only to quote and make your order.</p>
        <p>When you submit a review, our staff can see the review and any photos you attach. We save resized copies of the photos with embedded metadata, including GPS, removed. Approved reviews and photos can appear publicly on the website and Android app. Please leave out personal or identifying details from the photos.</p>
      </PolicySection>

      <PolicySection section={sections[6]} index={6}>
        <p>To understand how people find and use the shop, our own website keeps simple visit statistics. It sets a cookie with a random visitor ID (no name or email) and records the pages and products you view, cart and checkout steps, orders you place, and where the visit came from, such as a search engine, social app, AI assistant or shared link. If you are signed in, these statistics are linked to your shop account. We keep them in our own database for up to 12 months. We do not sell them or share them with advertisers or other third parties.</p>
      </PolicySection>

      <PolicySection section={sections[7]} index={7}>
        <p>When you enable push alerts, we store a device push token and, for browsers, the keys used to encrypt delivery. Your browser’s push service or Firebase Cloud Messaging delivers the alerts. Your signed-in inbox keeps notification history for six months, including which messages you’ve read.</p>
        <p>Promotional push alerts are optional. You can turn them off under Promos &amp; sales in your notification settings. If you enabled sales alerts as a guest on the website, use the footer to turn them off.</p>
      </PolicySection>

      <div className="flex flex-col gap-4 rounded-2xl border border-[#49342e] bg-[#211918] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="font-semibold text-[#fff4ec]">Privacy questions?</h2>
          <p className="mt-1 text-sm leading-relaxed text-[#d5c7c1]">Contact Creative Dimensions about your data.</p>
        </div>
        <a href={`mailto:${supportEmail}`} className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-[#ffad92] px-4 py-2 text-sm font-semibold text-[#27150f] transition hover:bg-[#ffc5b1] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffad92]">
          Email us <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </div>
    </PolicyLayout>
  );
}
