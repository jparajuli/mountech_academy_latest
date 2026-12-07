// Minimal client-side routing over the browser history; no router library.
import React, { useEffect, useState } from 'react';

const RETURN_KEY = 'mountech_return_to';
const DAY = 24 * 60 * 60 * 1000;

export function navigate(to: string, { replace = false } = {}) {
  window.history[replace ? 'replaceState' : 'pushState'](null, '', to);
  window.dispatchEvent(new Event('popstate'));
}

export function usePath(): string {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener('popstate', update);
    update();
    return () => window.removeEventListener('popstate', update);
  }, []);
  return path;
}

/** Only paths on this site may be used as a place to return to. */
export function safeNext(next: string | null | undefined): string | null {
  return next && /^\/(?![\/\\])/.test(next) && !/[\\\s]/.test(next) && !next.startsWith('/signin') ? next : null;
}

// Kept in the browser so it survives the email verification step of a new account
export function rememberReturnTo(next: string | null) {
  try {
    if (next) localStorage.setItem(RETURN_KEY, JSON.stringify({ next, at: Date.now() }));
    else localStorage.removeItem(RETURN_KEY);
  } catch {}
}

export function takeReturnTo(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(RETURN_KEY) || 'null');
    localStorage.removeItem(RETURN_KEY);
    return saved && Date.now() - saved.at < DAY ? safeNext(saved.next) : null;
  } catch {
    return null;
  }
}

/** A real link (new tab and keyboard work) that changes page without reloading. */
export function Link({ href, onClick, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      {...rest}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(href);
        const hash = href.split('#')[1];
        if (!hash) window.scrollTo({ top: 0 });
      }}
    />
  );
}
