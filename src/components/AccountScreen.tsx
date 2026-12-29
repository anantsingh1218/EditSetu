import { Monitor, Moon, Palette, Shield, Sun, User, Wallet } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Identity } from '../identity.ts';
import { sendApi } from '../sendApi.ts';
import { applyTheme, readSavedTheme, type ThemeMode } from '../theme.ts';
import type { Role } from '../types.ts';
import type { SessionUser } from './AuthScreen.tsx';
import { getInitials } from './EditorDetails.tsx';
import { MyProfile } from './EditorTabs.tsx';
import { WalletCard } from './hire/WalletCard.tsx';
import { LegalFooter } from './LegalFooter.tsx';
import { BackButton, Problem, card, fieldBox, mainButton, pageTitle, plainButton, quiet } from './parts.tsx';

export type AccountSectionId = 'editor' | 'account' | 'wallet' | 'appearance';

interface Props {
  role: Role;
  userName: string;
  userEmail?: string;
  identity: Identity;
  initialSection?: AccountSectionId;
  onBack: () => void;
  onUserUpdated?: (user: SessionUser) => void;
  onSignOut?: () => void;
}

const THEME_OPTIONS: {
  mode: ThemeMode;
  label: string;
  description: string;
  icon: typeof Sun;
  previewBg: string;
  previewCard: string;
  previewBar: string;
}[] = [
  {
    mode: 'light',
    label: 'Light',
    description: 'Warm cream canvas with deep indigo ink.',
    icon: Sun,
    previewBg: '#fbf7ef',
    previewCard: '#ffffff',
    previewBar: '#201c38',
  },
  {
    mode: 'dark',
    label: 'Dark',
    description: 'Midnight indigo canvas that is easy on the eyes.',
    icon: Moon,
    previewBg: '#13111f',
    previewCard: '#1c1930',
    previewBar: '#f4f1ea',
  },
  {
    mode: 'system',
    label: 'System',
    description: 'Automatically matches your device appearance.',
    icon: Monitor,
    previewBg: 'linear-gradient(135deg, #fbf7ef 50%, #13111f 50%)',
    previewCard: 'linear-gradient(135deg, #ffffff 50%, #1c1930 50%)',
    previewBar: '#f4a926',
  },
];

// Unified Profile & Account hub opened from the circular initials avatar in the header.
export function AccountScreen({
  role,
  userName,
  userEmail,
  identity,
  initialSection,
  onBack,
  onUserUpdated,
  onSignOut,
}: Props) {
  const isSessionMode = Boolean(onSignOut && onUserUpdated);

  const sections: { id: AccountSectionId; label: string; icon: typeof User }[] = [
    ...(role === 'editor' ? [{ id: 'editor' as const, label: 'Editor profile', icon: User }] : []),
    ...(isSessionMode ? [{ id: 'account' as const, label: 'Account', icon: Shield }] : []),
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'appearance', label: 'Appearance', icon: Palette },
  ];

  const defaultSection =
    initialSection && sections.some((s) => s.id === initialSection) ? initialSection : sections[0].id;
  const [activeSection, setActiveSection] = useState<AccountSectionId>(defaultSection);

  const [name, setName] = useState(userName);
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameNote, setNameNote] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordNote, setPasswordNote] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(() => readSavedTheme());

  function chooseTheme(mode: ThemeMode) {
    setTheme(mode);
    applyTheme(mode);
  }

  async function saveName(event: FormEvent) {
    event.preventDefault();
    if (!onUserUpdated) return;
    setIsSavingName(true);
    setNameNote(null);
    setNameError(null);
    try {
      const updated = await sendApi<SessionUser>('/api/auth/profile', undefined, { name: name.trim() });
      onUserUpdated(updated);
      setNameNote('Display name updated.');
    } catch (error) {
      setNameError((error as Error).message);
    } finally {
      setIsSavingName(false);
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setIsSavingPassword(true);
    setPasswordNote(null);
    setPasswordError(null);
    try {
      await sendApi('/api/auth/password', undefined, { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordNote('Password updated.');
    } catch (error) {
      setPasswordError((error as Error).message);
    } finally {
      setIsSavingPassword(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pt-5 pb-12 sm:px-8 lg:pt-8">
      <BackButton onClick={onBack}>Back</BackButton>

      {/* Compact identity banner */}
      <div className={`${card} mt-2 flex flex-wrap items-center gap-4`}>
        <span
          aria-hidden="true"
          className="grid size-14 shrink-0 place-items-center rounded-full bg-marigold font-display text-2xl font-bold text-indigo-night"
        >
          {getInitials(userName || 'Account')}
        </span>
        <div className="min-w-0">
          <h1 className={pageTitle}>{userName || 'Your profile'}</h1>
          <p className={quiet}>
            {userEmail ? `${userEmail} · ` : ''}
            <span className="capitalize">{role} account</span>
          </p>
        </div>
      </div>

      {/* Categorised sidebar (desktop) / horizontal tabs (mobile) */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[14rem_1fr] lg:items-start">
        <nav aria-label="Profile sections" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {sections.map((section) => {
            const IconComp = section.icon;
            const isCurrent = activeSection === section.id;
            return (
              <button
                key={section.id}
                type="button"
                aria-current={isCurrent ? 'page' : undefined}
                onClick={() => setActiveSection(section.id)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-2xl px-4 text-left text-base font-semibold transition-colors ${
                  isCurrent
                    ? 'bg-indigo-soft text-indigo-night'
                    : 'text-indigo-night/80 hover:bg-indigo-soft/50 hover:text-indigo-night'
                }`}
              >
                <IconComp aria-hidden="true" className="size-4.5 shrink-0" />
                <span>{section.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="min-w-0">
          {/* Section 1 (Editors): Full portfolio, video-length pricing, languages, software & reviews */}
          {activeSection === 'editor' && role === 'editor' && <MyProfile identity={identity} />}

          {/* Section 2: Account details & password */}
          {activeSection === 'account' && isSessionMode && (
            <div className="grid gap-5">
              <section aria-label="Account details" className={`${card} grid gap-5`}>
                <h2 className="text-2xl">Account details</h2>
                <div>
                  <p className={`text-base font-semibold ${quiet}`}>Email address</p>
                  <p className="mt-1 font-semibold">{userEmail || 'Not set'}</p>
                </div>

                <form
                  onSubmit={(event) => void saveName(event)}
                  className="grid gap-3 border-t border-indigo-night/15 pt-4"
                >
                  <label className="block">
                    <span className="font-semibold">Display name</span>
                    <input
                      name="displayName"
                      required
                      maxLength={80}
                      autoComplete="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      className={fieldBox}
                    />
                  </label>
                  {nameNote && (
                    <p role="status" className="rounded-xl bg-indigo-soft px-3.5 py-2 text-base font-semibold">
                      {nameNote}
                    </p>
                  )}
                  {nameError && (
                    <Problem>
                      <p>{nameError}</p>
                    </Problem>
                  )}
                  <div>
                    <button
                      type="submit"
                      disabled={isSavingName || name.trim() === '' || name.trim() === userName.trim()}
                      className={`${mainButton} min-h-11 px-5 text-base`}
                    >
                      {isSavingName ? 'Saving…' : 'Save name'}
                    </button>
                  </div>
                </form>
              </section>

              <section aria-label="Security" className={`${card} grid gap-4`}>
                <div>
                  <h2 className="text-2xl">Security &amp; password</h2>
                  <p className={`mt-1 text-base ${quiet}`}>
                    Your session is protected with an encrypted HttpOnly cookie.
                  </p>
                </div>

                <form onSubmit={(event) => void changePassword(event)} className="grid gap-3">
                  <label className="block">
                    <span className="font-semibold">Current password</span>
                    <input
                      name="currentPassword"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                      className={fieldBox}
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold">New password</span>
                    <span className={quiet}> (at least 8 characters)</span>
                    <input
                      name="newPassword"
                      type="password"
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      className={fieldBox}
                    />
                  </label>
                  {passwordNote && (
                    <p role="status" className="rounded-xl bg-indigo-soft px-3.5 py-2 text-base font-semibold">
                      {passwordNote}
                    </p>
                  )}
                  {passwordError && (
                    <Problem>
                      <p>{passwordError}</p>
                    </Problem>
                  )}
                  <div>
                    <button
                      type="submit"
                      disabled={isSavingPassword || !currentPassword || newPassword.length < 8}
                      className={`${plainButton} min-h-11 px-5 text-base`}
                    >
                      {isSavingPassword ? 'Updating…' : 'Update password'}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}

          {/* Section 3: Wallet & Escrow */}
          {activeSection === 'wallet' && <WalletCard identity={identity} />}

          {/* Section 4: Appearance (Light / Dark / System) */}
          {activeSection === 'appearance' && (
            <section aria-label="Appearance" className={`${card} grid gap-4`}>
              <div>
                <h2 className="text-2xl">Appearance</h2>
                <p className={`mt-1 text-base ${quiet}`}>
                  Choose how EditSetu looks on this device. Your preference is saved automatically.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {THEME_OPTIONS.map((option) => {
                  const IconComp = option.icon;
                  const isSelected = theme === option.mode;
                  return (
                    <button
                      key={option.mode}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => chooseTheme(option.mode)}
                      className={`flex flex-col rounded-2xl border p-3.5 text-left transition-colors ${
                        isSelected
                          ? 'border-indigo-night bg-indigo-soft/60 ring-2 ring-marigold'
                          : 'border-indigo-night/20 bg-cream/60 hover:border-indigo-night/50'
                      }`}
                    >
                      {/* Mini visual preview swatch */}
                      <div
                        aria-hidden="true"
                        className="mb-3 flex h-16 w-full flex-col justify-between rounded-xl border border-indigo-night/15 p-2.5"
                        style={{ background: option.previewBg }}
                      >
                        <div className="h-2 w-10 rounded-full bg-marigold" />
                        <div
                          className="h-6 w-full rounded-lg border border-black/10 p-1.5"
                          style={{ background: option.previewCard }}
                        >
                          <div className="h-1.5 w-14 rounded-full opacity-70" style={{ background: option.previewBar }} />
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <IconComp aria-hidden="true" className="size-4.5 shrink-0" />
                        <span className="font-display text-lg font-bold">{option.label}</span>
                      </div>
                      <p className={`mt-1 text-sm leading-snug ${quiet}`}>{option.description}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      <div className="mt-10">
        <LegalFooter />
      </div>

      {/* Sign out at the end of the profile screen */}
      {onSignOut && (
        <div className="mt-8 flex justify-end border-t border-indigo-night/15 pt-6">
          <button type="button" onClick={onSignOut} className={`${plainButton} w-full px-6 text-base sm:w-auto`}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
