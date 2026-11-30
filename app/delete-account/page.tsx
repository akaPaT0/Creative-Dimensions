import type { Metadata } from "next";
import PolicyLayout, { PolicySection, policyLinkClass } from "@/app/components/PolicyLayout";
import DeleteAccountPanel from "./DeleteAccountPanel";

export const metadata: Metadata = {
  title: "Delete your account",
  description: "How to delete your Creative Dimensions account and what happens to your data.",
  alternates: { canonical: "/delete-account" },
};

const supportEmail = "support@creativedimensionslb.com";
const mailto = `mailto:${supportEmail}?subject=${encodeURIComponent("Delete my Creative Dimensions account")}`;

const sections = [
  { id: "delete", title: "Delete your account" },
  { id: "removed", title: "What we delete" },
  { id: "kept", title: "What we keep" },
  { id: "email", title: "Request by email" },
] as const;

export default function DeleteAccountPage() {
  return (
    <PolicyLayout
      title="Delete your account"
      description="You can delete your Creative Dimensions account at any time, on this page, in the Android app, or by email."
      updatedOn="2026-11-30"
      sections={sections}
      relatedLink={{ href: "/privacy", label: "Privacy Policy" }}
    >
      <PolicySection section={sections[0]} index={0}>
        <p>Sign in, then confirm below. In the Creative Dimensions Android app, go to <strong className="font-semibold text-[#fff4ec]">Account → Delete my account</strong>. Deletion happens straight away and can&apos;t be undone.</p>
        <DeleteAccountPanel />
      </PolicySection>

      <PolicySection section={sections[1]} index={1}>
        <ul className="list-disc space-y-2 pl-5">
          <li>Your sign-in (email and password, or the link to your Google account)</li>
          <li>Your profile: name, username and profile picture</li>
          <li>Saved delivery addresses</li>
          <li>Favourites and wishlist</li>
        </ul>
      </PolicySection>

      <PolicySection section={sections[2]} index={2}>
        <p>Orders you already placed stay in our records for accounting, warranty and dispute purposes. They are no longer linked to any account. Each one keeps the items, prices, the delivery name, phone and address you gave for it, and its order history. To have those details removed too, email us. We&apos;ll remove whatever we&apos;re not required to keep.</p>
        <p>Messages you sent us on WhatsApp, Instagram or email are held by those services and are not affected.</p>
      </PolicySection>

      <PolicySection section={sections[3]} index={3}>
        <p>Can&apos;t sign in? Email <a className={`${policyLinkClass} break-all sm:break-normal`} href={mailto}>{supportEmail}</a> from the address you use for your account and ask us to delete it. We may ask you to confirm you own the account, and we&apos;ll reply within 30 days once it&apos;s done.</p>
      </PolicySection>
    </PolicyLayout>
  );
}
