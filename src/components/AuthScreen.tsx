import { useState, type FormEvent } from 'react';
import { sendApi } from '../sendApi.ts';
import type { Role } from '../types.ts';
import { Problem, card, fieldBox, mainButton, pageTitle, plainButton, quiet } from './parts.tsx';

export interface SessionUser {
  role: Role;
  name: string;
  email?: string;
}

interface Props {
  onSignedIn: (user: SessionUser) => void;
}

// Shown when AUTH_SECRET is enabled on the server and the visitor has no active session cookie.
export function AuthScreen({ onSignedIn }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('creator');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);
    setProblem(null);
    try {
      const user =
        mode === 'login'
          ? await sendApi<SessionUser>('/api/auth/login', undefined, { email: email.trim(), password })
          : await sendApi<SessionUser>('/api/auth/register', undefined, {
              name: name.trim(),
              role,
              email: email.trim(),
              password,
            });
      onSignedIn(user);
    } catch (error) {
      setProblem((error as Error).message);
      setIsSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="ambient-orb absolute -top-28 -right-24 size-96 rounded-full bg-marigold/20 blur-3xl" />
        <div
          className="ambient-orb absolute bottom-0 -left-24 size-88 rounded-full bg-indigo-soft/90 blur-3xl"
          style={{ animationDelay: '-6s' }}
        />
      </div>
      <header className="border-b border-indigo-night/15 bg-cream/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center px-4 py-3 sm:px-8">
          <p translate="no" className="font-display text-2xl leading-none font-bold sm:text-3xl">
            EditSetu
          </p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 sm:px-8">
        <h1 className={pageTitle}>{mode === 'login' ? 'Sign in' : 'Create account'}</h1>
        <p className={`mt-2 ${quiet}`}>
          {mode === 'login'
            ? 'Sign in to find editors or manage your edits and requests.'
            : 'Join EditSetu as a creator or a video editor.'}
        </p>

        <form onSubmit={(event) => void submit(event)} className={`${card} mt-6 grid gap-4`}>
          {mode === 'register' && (
            <>
              <label className="block">
                <span className="font-semibold">Your name</span>
                <input
                  name="name"
                  required
                  maxLength={80}
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={fieldBox}
                />
              </label>

              <fieldset>
                <legend className="font-semibold">I am using EditSetu as</legend>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  {(['creator', 'editor'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={role === option}
                      onClick={() => setRole(option)}
                      className={`${plainButton} px-3 capitalize aria-pressed:border-indigo-night aria-pressed:bg-indigo-soft`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </fieldset>
            </>
          )}

          <label className="block">
            <span className="font-semibold">Email</span>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              spellCheck={false}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={fieldBox}
            />
          </label>

          <label className="block">
            <span className="font-semibold">Password</span>
            {mode === 'register' && <span className={quiet}> (at least 8 characters)</span>}
            <input
              name="password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={fieldBox}
            />
          </label>

          {problem && (
            <Problem>
              <p>{problem}</p>
            </Problem>
          )}

          <button type="submit" disabled={isSubmitting} className={`${mainButton} mt-2 w-full`}>
            {isSubmitting
              ? mode === 'login'
                ? 'Signing in…'
                : 'Creating account…'
              : mode === 'login'
                ? 'Sign in'
                : 'Create account'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setProblem(null);
            setMode(mode === 'login' ? 'register' : 'login');
          }}
          className="mt-5 min-h-12 font-semibold underline underline-offset-4 transition-opacity hover:opacity-75"
        >
          {mode === 'login' ? 'New to EditSetu? Create an account' : 'Already have an account? Sign in'}
        </button>
      </main>
    </div>
  );
}
