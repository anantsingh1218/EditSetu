import { useState } from 'react';
import { card, linkButton, plainButton, quiet } from './parts.tsx';

// Footer links for Privacy Policy and Terms of Service.
export function LegalFooter() {
  const [open, setOpen] = useState<'privacy' | 'terms' | null>(null);

  return (
    <footer className="border-t border-indigo-night/15 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className={`text-base ${quiet}`} translate="no">
          EditSetu
        </p>
        <div className="flex flex-wrap gap-5">
          <button
            type="button"
            onClick={() => setOpen(open === 'privacy' ? null : 'privacy')}
            className={`${linkButton} text-base`}
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => setOpen(open === 'terms' ? null : 'terms')}
            className={`${linkButton} text-base`}
          >
            Terms of Service
          </button>
        </div>
      </div>

      {open === 'privacy' && (
        <section aria-label="Privacy Policy" className={`${card} mt-4 grid gap-2 text-base`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl">Privacy Policy</h2>
            <button type="button" onClick={() => setOpen(null)} className={`${plainButton} min-h-10 px-3 text-base`}>
              Close
            </button>
          </div>
          <p>
            <strong>Voice recordings:</strong> Audio recorded to describe a job is processed in memory by Google Gemini
            and discarded immediately — EditSetu does not store your voice recordings.
          </p>
          <p>
            <strong>Raw authenticity clips:</strong> Proof clips uploaded by editors to earn a “Verified work” badge are
            deleted immediately after AI verification and are never shown to creators.
          </p>
          <p>
            <strong>Accounts &amp; sessions:</strong> Passwords are stored as salted scrypt hashes, and session cookies
            are encrypted with AES-256-GCM. Only your public profile, reels, jobs, and project messages are stored.
          </p>
        </section>
      )}

      {open === 'terms' && (
        <section aria-label="Terms of Service" className={`${card} mt-4 grid gap-2 text-base`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl">Terms of Service</h2>
            <button type="button" onClick={() => setOpen(null)} className={`${plainButton} min-h-10 px-3 text-base`}>
              Close
            </button>
          </div>
          <p>
            <strong>Original work:</strong> Editors must upload only edits they personally made or have permission to
            showcase. Stolen portfolios may be reported and removed.
          </p>
          <p>
            <strong>Footage ownership:</strong> Creators retain ownership of their raw footage and approved final videos
            upon payment.
          </p>
          <p>
            <strong>Payments:</strong> Direct UPI transfers occur directly between creator and editor. In-app Wallet
            Escrow credits are provided for pilot/demo workflows and are non-transferable outside EditSetu.
          </p>
        </section>
      )}
    </footer>
  );
}
