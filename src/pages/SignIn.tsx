import React, { useState, useEffect } from 'react';
import { COMPANY_URL } from '../components/public/PublicLayout';
import { User } from '../types';
import {
  Mail, Lock, User as UserIcon, ArrowRight, Eye, EyeOff, GraduationCap,
  CheckCircle, RefreshCw, Inbox, BookOpen, ShieldCheck
} from 'lucide-react';
import { registerUser, loginUser, oauthLogin, setToken, resendVerification, requestPasswordReset, verifyResetToken, resetPasswordWithToken } from '../api';
import { Link } from '../utils/router';
import solutionLogo from '../assets/images/mountech_solution_logo.png';
import { isFirebaseConfigured, auth as firebaseAuth, GoogleAuthProvider, OAuthProvider, signInWithPopup } from '../firebase';

interface SignInProps {
  onSignInSuccess: (user: User) => void;
}

export default function SignIn({ onSignInSuccess }: SignInProps) {
  const [isSignUp, setIsSignUp] = useState(() => new URLSearchParams(window.location.search).get('mode') === 'signup');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Email verification workflow states
  const [verificationPending, setVerificationPending] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [sandboxVerifyUrl, setSandboxVerifyUrl] = useState('');
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);

  // Password reset States
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  // Token-based password recovery flow state layers
  const [recoveryStep, setRecoveryStep] = useState<'request' | 'reset'>('request');
  const [recoveryToken, setRecoveryToken] = useState('');
  const [isInvite, setIsInvite] = useState(false);
  const [recoverySandboxLink, setRecoverySandboxLink] = useState('');
  const [recoverySandboxToken, setRecoverySandboxToken] = useState('');

  // Monitor for incoming verification redirect query callback or password reset links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('verified') === 'true') {
      setSuccessMsg('Your email address has been successfully verified! You may log in below.');
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    const rToken = params.get('resetToken');
    if (rToken) {
      setError('');
      setIsInvite(params.get('invite') === '1');
      setIsResettingPassword(true);
      setRecoveryStep('reset');
      setRecoveryToken(rToken);

      verifyResetToken(rToken)
        .then((response) => {
          setResetEmail(response.email);
          setEmail(response.email);
        })
        .catch((err) => {
          setError(err.message || 'This link is invalid or has expired. Request a new one below.');
          setRecoveryStep('request');
        });

      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      setError('Please fill in all required fields.');
      return;
    }

    if (isSignUp && !name.trim()) {
      setError('Name is required for registering an account.');
      return;
    }

    setLoading(true);

    try {
      if (isSignUp) {
        const response = await registerUser(normalizedEmail, name.trim(), password);
        setPendingEmail(normalizedEmail);
        setSandboxVerifyUrl(response.verificationLink || '');
        setVerificationPending(true);
        setSuccessMsg(response.message || 'Mountech registration complete. A verification link is active.');
      } else {
        const response = await loginUser(normalizedEmail, password);
        setToken(response.token);
        onSignInSuccess(response.user);
      }
    } catch (err: any) {
      if (err.message === 'unverified') {
        setPendingEmail(normalizedEmail);
        setVerificationPending(true);
        setSuccessMsg('Your email address requires verification before logging in.');
        
        // Asynchronously call resend to prefetch the verification URL for development convenience
        resendVerification(normalizedEmail)
          .then((res) => {
            if (res.verificationLink) {
              setSandboxVerifyUrl(res.verificationLink);
            }
          })
          .catch(() => {});
      } else {
        setError(err.message || 'Authentication failed. Please verify credentials or try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!pendingEmail) return;
    setResendLoading(true);
    setResendSuccess(false);
    setError('');
    try {
      const response = await resendVerification(pendingEmail);
      if (response.verificationLink) {
        setSandboxVerifyUrl(response.verificationLink);
      }
      setResendSuccess(true);
      setSuccessMsg(response.message || 'A fresh verification link has been sent.');
    } catch (err: any) {
      setError(err.message || 'Failed to submit resend request.');
    } finally {
      setResendLoading(false);
    }
  };

  const handleInstantVerify = async () => {
    if (!sandboxVerifyUrl) return;
    setResendLoading(true);
    setError('');
    try {
      const response = await fetch(sandboxVerifyUrl);
      if (response.ok) {
        setResendSuccess(true);
        setSuccessMsg('Account verified successfully! You can now proceed to log in.');
        setSandboxVerifyUrl('');
      } else {
        setError('Failed to trigger instant server-side verification.');
      }
    } catch (err: any) {
      setError(err.message || 'Error executing verification channel.');
    } finally {
      setResendLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (recoveryStep === 'request') {
      const trimmedEmail = resetEmail.trim();
      if (!trimmedEmail) {
        setError('Please provide your registered scholar email address.');
        return;
      }

      setResetLoading(true);
      try {
        const response = await requestPasswordReset(trimmedEmail);
        setSuccessMsg(response.message || 'A password verification link has been sent to your email.');
        // Store sandbox tokens for simulated testing in local/preview workspaces
        if (response.token && response.resetLink) {
          setRecoverySandboxToken(response.token);
          setRecoverySandboxLink(response.resetLink);
        }
      } catch (err: any) {
        setError(err.message || 'Failed to submit password recovery request.');
      } finally {
        setResetLoading(false);
      }
    } else {
      // recoveryStep === 'reset'
      const trimmedToken = recoveryToken.trim();
      if (!trimmedToken) {
        setError('A password reset security token is required to proceed.');
        return;
      }

      if (!newPassword || newPassword.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }

      setResetLoading(true);
      try {
        const response = await resetPasswordWithToken(trimmedToken, newPassword);
        setSuccessMsg(response.message || 'Your password was successfully updated!');
        
        // Auto-fill login inputs for instant verification
        setEmail(resetEmail);
        setPassword(newPassword);
        
        // Clean up password input fields
        setNewPassword('');
        setRecoveryToken('');
        setRecoverySandboxLink('');
        setRecoverySandboxToken('');

        setTimeout(() => {
          setIsResettingPassword(false);
          setRecoveryStep('request');
          setSuccessMsg('Password saved. You can sign in now.');
        }, 2000);
      } catch (err: any) {
        setError(err.message || 'The password reset request failed. Invalid or expired token.');
      } finally {
        setResetLoading(false);
      }
    }
  };

  const handleOAuthLogin = async (provider: 'Google' | 'LinkedIn') => {
    setLoading(true);
    setError('');
    setSuccessMsg('');

    if (!isFirebaseConfigured()) {
      setError('Firebase integration is pending setup. Please configure the environment variables VITE_FIREBASE_API_KEY, etc. in your hosting console to activate Google/LinkedIn Auth.');
      setLoading(false);
      return;
    }

    try {
      let firebaseProvider;
      if (provider === 'Google') {
        firebaseProvider = new GoogleAuthProvider();
      } else {
        firebaseProvider = new OAuthProvider('linkedin.com');
      }

      console.log(`[FIREBASE OAUTH] launching popup for ${provider}`);
      const result = await signInWithPopup(firebaseAuth, firebaseProvider);
      const fbUser = result.user;

      const nameVal = fbUser.displayName || `${provider} Student`;
      const idToken = await fbUser.getIdToken();

      const res = await oauthLogin(idToken, nameVal, provider);
      setToken(res.token);
      onSignInSuccess(res.user);
    } catch (err: any) {
      console.error(`Firebase Auth Popup failed for ${provider}:`, err);
      if (err.code === 'auth/unauthorized-domain' || err.message?.includes('unauthorized-domain') || err.message?.includes('unauthorized domain')) {
        setError(`Firebase Auth Popup restricted: 'auth/unauthorized-domain'. The current Codespace or dynamic preview host (${window.location.hostname}) is unauthorized because it is not whitelisted inside the Firebase Console's Authorized Domains.`);
      } else {
        setError(err.message || `Authenticating via Firebase ${provider} failed. Please verify configuration or retry.`);
      }
    } finally {
      setLoading(false);
    }
  };

  const openRecovery = () => {
    setIsResettingPassword(true);
    setRecoveryStep('request');
    setResetEmail(email);
    setError('');
    setSuccessMsg('');
  };

  const backToSignIn = () => {
    setVerificationPending(false);
    setIsResettingPassword(false);
    setRecoveryStep('request');
    setIsSignUp(false);
    setIsInvite(false);
    setSandboxVerifyUrl('');
    setError('');
    setSuccessMsg('');
  };

  const switchTab = (signUp: boolean) => {
    setIsSignUp(signUp);
    setError('');
    setSuccessMsg('');
  };

  const label = 'block text-sm font-medium text-slate-700 mb-1.5';
  const input = 'w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#163d63] focus:border-transparent';
  const icon = 'absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400';
  const primary = 'w-full flex items-center justify-center gap-2 rounded-lg bg-[#163d63] py-2.5 text-sm font-semibold text-white hover:bg-[#0f2c49] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#163d63] disabled:opacity-50 cursor-pointer';
  const secondary = 'w-full flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer';
  const textLink = 'text-sm font-semibold text-[#163d63] hover:underline cursor-pointer';
  const spinner = <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />;

  const messages = (
    <>
      {error && (
        <div id="auth-error-alert" role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>
      )}
      {successMsg && (
        <div id="auth-success-alert" role="status" className="mb-4 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">{successMsg}</div>
      )}
    </>
  );

  const roles = [
    { icon: BookOpen, name: 'Students', text: 'Learn, take exams and earn certificates in your courses.' },
    { icon: GraduationCap, name: 'Instructors', text: 'Teach and update the courses assigned to you.' },
    { icon: ShieldCheck, name: 'Admins', text: 'Manage people, courses and payments.' },
  ];

  return (
    <div id="signin-root" className="min-h-screen grid lg:grid-cols-[1.05fr_1fr] bg-white font-sans">
      {/* Brand panel */}
      <aside id="auth-banner-column" className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#0f2c49] p-12 text-white">
        <svg aria-hidden="true" viewBox="0 0 600 200" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-56 w-full text-white/5">
          <path fill="currentColor" d="M0 200 L120 70 L180 125 L300 10 L420 135 L470 90 L600 200 Z" />
        </svg>
        <Link href="/" aria-label="Mountech Academy home" className="relative self-start rounded-2xl bg-white px-5 py-4">
          <img src={solutionLogo} alt="MounTech Solution" className="w-48 h-auto" />
        </Link>
        <div className="relative max-w-md">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-sky-300">Mountech Academy</p>
          <h1 className="text-4xl font-bold leading-tight tracking-tight">Learn by building.<br />Climb without limits.</h1>
          <p className="mt-4 text-sky-100/80">Practical IT and AI training, with one sign-in for everyone.</p>
          <ul className="mt-10 space-y-5">
            {roles.map((r) => (
              <li key={r.name} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10"><r.icon className="w-5 h-5" /></span>
                <span>
                  <span className="block font-semibold">{r.name}</span>
                  <span className="block text-sm text-sky-100/70">{r.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-sky-100/50">MounTech Solution · Elevating Intelligence. Empowering People.</p>
      </aside>

      {/* Form panel */}
      <main id="auth-form-column" className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-sm">
          <div className="flex lg:hidden flex-col items-center text-center mb-8">
            <Link href="/" aria-label="Mountech Academy home"><img src={solutionLogo} alt="MounTech Solution" className="w-40 h-auto" /></Link>
            <span className="mt-3 text-lg font-bold text-slate-900">Mountech Academy</span>
            <span className="text-sm text-slate-600">Learn by building. Climb without limits.</span>
          </div>

          {verificationPending ? (
            <div id="verification-pending-view">
              <Inbox className="w-10 h-10 text-[#163d63] mb-4" />
              <h2 className="text-2xl font-bold text-slate-900">Check your email</h2>
              <p className="mt-2 mb-6 text-sm text-slate-600">
                We sent a verification link to <strong className="text-slate-900">{pendingEmail}</strong>. Open it to activate your account.
              </p>
              {messages}
              <div className="space-y-3">
                {/* Only returned by the server in local development */}
                {sandboxVerifyUrl && (
                  <button type="button" disabled={resendLoading} onClick={handleInstantVerify} className={secondary}>
                    <CheckCircle className="w-4 h-4" /> Instant verify (development)
                  </button>
                )}
                <button type="button" disabled={resendLoading} onClick={handleResend} className={secondary}>
                  <RefreshCw className={`w-4 h-4 ${resendLoading ? 'animate-spin' : ''}`} />
                  {resendLoading ? 'Sending…' : 'Resend email'}
                </button>
                <button type="button" onClick={backToSignIn} className={`${textLink} block mx-auto`}>Back to sign in</button>
              </div>
            </div>
          ) : isResettingPassword ? (
            <div id="password-reset-view">
              <h2 className="text-2xl font-bold text-slate-900">
                {recoveryStep === 'request' ? 'Reset your password' : isInvite ? 'Set your password' : 'Choose a new password'}
              </h2>
              <p className="mt-2 mb-6 text-sm text-slate-600">
                {recoveryStep === 'request'
                  ? "Enter your email and we'll send you a link."
                  : isInvite ? 'Welcome! An account has been created for you. Choose a password to start.' : 'Use at least 6 characters.'}
              </p>
              {messages}
              {recoveryStep === 'request' && recoverySandboxLink && (
                <button
                  type="button"
                  className={`${secondary} mb-4`}
                  onClick={() => {
                    setRecoveryToken(recoverySandboxToken);
                    setRecoveryStep('reset');
                    setError('');
                    setSuccessMsg('');
                  }}
                >
                  Open reset link (development)
                </button>
              )}
              <form onSubmit={handleResetSubmit} className="space-y-4">
                {recoveryStep === 'request' ? (
                  <div>
                    <label htmlFor="reset-input-email" className={label}>Email</label>
                    <div className="relative">
                      <Mail className={icon} />
                      <input id="reset-input-email" type="email" autoComplete="email" required value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} className={input} />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="reset-input-password" className={label}>{resetEmail ? `Password for ${resetEmail}` : 'New password'}</label>
                    <div className="relative">
                      <Lock className={icon} />
                      <input id="reset-input-password" type={showResetPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={`${input} pr-10`} />
                      <button id="toggle-reset-password-btn" type="button" aria-label={showResetPassword ? 'Hide password' : 'Show password'} onClick={() => setShowResetPassword(!showResetPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer">
                        {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}
                <button id="submit-reset-password-button" type="submit" disabled={resetLoading} className={primary}>
                  {resetLoading ? spinner : recoveryStep === 'request' ? 'Send reset link' : 'Save password'}
                </button>
              </form>
              <button type="button" onClick={backToSignIn} className={`${textLink} block mx-auto mt-5`}>Back to sign in</button>
            </div>
          ) : (
            <>
              <h2 id="auth-welcome-header" className="text-2xl font-bold text-slate-900">
                {isSignUp ? 'Create your account' : 'Welcome back'}
              </h2>
              <p className="mt-1 mb-6 text-sm text-slate-600">
                {isSignUp ? 'New accounts start as students.' : 'Sign in to continue to your courses.'}
              </p>

              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 mb-6">
                {[false, true].map((signUp) => (
                  <button
                    key={String(signUp)}
                    id={signUp ? 'tab-create-account' : 'tab-sign-in'}
                    type="button"
                    aria-pressed={isSignUp === signUp}
                    onClick={() => switchTab(signUp)}
                    className={`rounded-md py-2 text-sm font-semibold cursor-pointer ${isSignUp === signUp ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                  >
                    {signUp ? 'Create account' : 'Sign in'}
                  </button>
                ))}
              </div>

              {messages}

              <form onSubmit={handleSubmit} className="space-y-4">
                {isSignUp && (
                  <div>
                    <label htmlFor="input-name" className={label}>Full name</label>
                    <div className="relative">
                      <UserIcon className={icon} />
                      <input id="input-name" type="text" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} className={input} />
                    </div>
                  </div>
                )}
                <div>
                  <label htmlFor="input-email" className={label}>Email</label>
                  <div className="relative">
                    <Mail className={icon} />
                    <input id="input-email" type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
                  </div>
                </div>
                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="input-password" className={label}>Password</label>
                    {!isSignUp && <button type="button" onClick={openRecovery} className="text-xs font-semibold text-[#163d63] hover:underline cursor-pointer">Forgot password?</button>}
                  </div>
                  <div className="relative">
                    <Lock className={icon} />
                    <input id="input-password" type={showPassword ? 'text' : 'password'} autoComplete={isSignUp ? 'new-password' : 'current-password'} required value={password} onChange={(e) => setPassword(e.target.value)} className={`${input} pr-10`} />
                    <button id="toggle-password-btn" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button id="submit-auth-button" type="submit" disabled={loading} className={primary}>
                  {loading ? spinner : <>{isSignUp ? 'Create account' : 'Sign in'} <ArrowRight className="w-4 h-4" /></>}
                </button>
              </form>

              {isFirebaseConfigured() && (
                <>
                  <div className="flex items-center gap-3 my-6 text-xs text-slate-400">
                    <span className="flex-1 border-t border-slate-200" /> or continue with <span className="flex-1 border-t border-slate-200" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <button id="oauth-google" type="button" disabled={loading} onClick={() => handleOAuthLogin('Google')} className={secondary}>Google</button>
                    <button id="oauth-linkedin" type="button" disabled={loading} onClick={() => handleOAuthLogin('LinkedIn')} className={secondary}>LinkedIn</button>
                  </div>
                </>
              )}

              <p className="mt-8 text-center text-xs text-slate-500">Need instructor or admin access? Ask your administrator.</p>
              <p className="mt-2 text-center text-xs"><a href={COMPANY_URL} className="text-slate-600 hover:underline">← mountech.com.np</a></p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
