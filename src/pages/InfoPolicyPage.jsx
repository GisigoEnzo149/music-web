import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useStoreData } from '../contexts/StoreDataContext';
import { updatePageMeta } from '../lib/formatters';

const DEFAULT_POLICIES = {
  privacy: {
    title: 'Privacy Policy',
    body: `A$AP Sky collects only the customer information strictly necessary to fulfill beat licenses, sound kit deliveries, and studio booking requests (name, email address, country, and phone number where applicable).\n\nPayment card numbers and CVV codes are never stored on A$AP Sky servers. Customer records are never sold to third parties.\n\n[Legal Notice: Have qualified legal counsel review this policy prior to commercial launch in Rwanda.]`,
  },
  terms: {
    title: 'Terms & Conditions',
    body: `By purchasing a beat license, digital sound kit, or requesting a studio session on A$AP Sky, you agree to abide by the specific usage, streaming, distribution, and credit terms attached to your selected product tier.\n\nUnauthorized redistribution, resale of raw sound kit samples, or claiming authorship of underlying compositions is strictly prohibited.\n\n[Legal Notice: Subject to final review under applicable Rwandan commercial and copyright law.]`,
  },
  refunds: {
    title: 'Refund Policy',
    body: `Because digital beat files and sound kit archives are non-returnable downloadable assets, verified digital orders whose files have been downloaded are generally non-refundable, except in cases of duplicate billing or verified technical defect.\n\nUnapproved studio booking requests incur no charges. Approved refunds are processed strictly through official payment provider operations.`,
  },
  licensing: {
    title: 'Beat Licensing Information',
    body: `A$AP Sky offers flexible multi-tier licensing:\n\n• Basic Lease — MP3 delivery for independent releases, mixtapes, and initial streaming runs.\n• Premium WAV Lease — Untagged 24-Bit WAV + MP3 master for higher streaming & video monetization caps.\n• Unlimited Pro — WAV + Tracked-Out Stems + MP3 with unlimited streams and monetized distribution.\n• Exclusive Rights — Full commercial exclusivity; once sold, the beat is immediately removed from future public licensing.\n\nRequired Producer Credit: "Prod. by A$AP Sky".`,
  },
  faq: {
    title: 'Frequently Asked Questions',
    body: `Q: Do I need to create an account to purchase beats or kits?\nA: No. A$AP Sky supports streamlined guest checkout using your email address.\n\nQ: How do I receive my untagged WAV/ZIP files?\nA: Immediately once your payment is verified by the payment gateway, time-limited encrypted download links and license documentation are generated for your order.\n\nQ: Is submitting a studio booking an automatic appointment?\nA: Submitting the booking form creates a Pending request with a unique reference. A$AP Sky confirms room and engineer availability before approving the session.`,
  },
};

export default function InfoPolicyPage() {
  const { slug } = useParams();
  const { siteContent } = useStoreData();

  const savedPolicies = siteContent?.policies || {};
  const entry = savedPolicies[slug] || DEFAULT_POLICIES[slug] || DEFAULT_POLICIES.licensing;

  useEffect(() => {
    updatePageMeta({
      title: entry.title,
      description: `${entry.title} — A$AP Sky Music Production & Engineering.`,
    });
  }, [entry.title]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-8">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-xs font-mono-tech uppercase tracking-wider text-secondary-app hover:text-primary-app"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Return Home</span>
      </Link>

      <div className="p-8 sm:p-12 rounded-3xl bg-surface-app border border-subtle-app space-y-6">
        <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400">
          A$AP SKY // DOCUMENTATION
        </div>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold">{entry.title}</h1>
        <div className="prose max-w-none text-sm sm:text-base text-secondary-app whitespace-pre-line leading-relaxed">
          {entry.body}
        </div>
        <div className="pt-6 border-t border-subtle-app flex items-start gap-2.5 text-xs text-muted-app">
          <ShieldAlert className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
          <span>
            Policy content is managed through the A$AP Sky administration platform. Ensure final legal language is reviewed by professional counsel where applicable.
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {Object.keys(DEFAULT_POLICIES).map((key) => (
          <Link
            key={key}
            to={`/info/${key}`}
            className={`px-4 py-2 rounded-full text-xs font-semibold border ${
              key === slug
                ? 'bg-violet-600 text-white border-violet-500'
                : 'bg-surface-app border-subtle-app text-secondary-app hover:text-primary-app'
            }`}
          >
            {(savedPolicies[key] || DEFAULT_POLICIES[key]).title}
          </Link>
        ))}
      </div>
    </div>
  );
}
