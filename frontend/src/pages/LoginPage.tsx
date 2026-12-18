import { useState, type FormEvent } from 'react';
import { AlertTriangle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { ApiError } from '@/lib/api';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuth();
  const rawRedirect = searchParams.get('redirect');
  const safeRedirect =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await login({ email: email.trim(), password });
      navigate(safeRedirect, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Unable to sign in right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#090B10] px-4 py-8 text-[#F4F5F7]">
      <div className="w-full max-w-[440px] rounded-xl border border-[#262B38] bg-[#11141C] p-6 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#6366F1] text-sm font-bold text-white">
            DF
          </div>
          <h1 className="mt-3 text-xl font-semibold tracking-tight text-[#F4F5F7]">
            Sign in to DevFlow
          </h1>
          <p className="mt-1 text-xs text-[#8B92A5]">
            Plan, debug, and ship software from one unified workspace.
          </p>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-md border border-[#EF4444]/30 bg-[#EF4444]/12 px-3 py-2.5 text-xs text-[#FCA5A5]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-medium text-[#A1A7B5]">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@example.com"
              className="h-9 w-full rounded-md border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="block text-xs font-medium text-[#A1A7B5]">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="h-9 w-full rounded-md border border-[#262B38] bg-[#0D1017] pl-3 pr-10 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-[#8B92A5] hover:text-[#F4F5F7]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <span>Sign In</span>
            )}
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-[#8B92A5]">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-medium text-[#818CF8] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
