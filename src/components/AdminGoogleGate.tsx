import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { addDoc, collection } from 'firebase/firestore';
import { Lock, LogOut, ShieldAlert } from 'lucide-react';
import { auth, db, googleProvider } from '../services/firebase';

const ALLOWED_ADMIN_EMAILS = ['ahalassociates@gmail.com', 'syleshs2005@gmail.com'];

interface AdminGoogleGateProps {
  children: React.ReactNode;
  onBackToStore: () => void;
}

export const AdminGoogleGate: React.FC<AdminGoogleGateProps> = ({ children, onBackToStore }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u && !ALLOWED_ADMIN_EMAILS.includes((u.email || '').toLowerCase())) {
        try {
          await addDoc(collection(db, 'security_logs'), {
            event: 'unauthorized_admin_signin',
            email: u.email,
            uid: u.uid,
            timestamp: new Date().toISOString(),
          });
        } catch {
          // ignore
        }
        await signOut(auth);
        setError(`Access denied for ${u.email}. Authorized admins only.`);
        setUser(null);
      } else {
        setUser(u);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleGoogleSignIn = async () => {
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      setError(err?.message || 'Google Sign-In failed.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center text-sm">
        Verifying admin session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 text-center">
          <Lock className="w-8 h-8 text-amber-400 mx-auto" />
          <h1 className="text-lg font-bold text-white">Ahal Associates Admin</h1>
          <p className="text-xs text-slate-400">
            Sign in with an authorized Google account to access orders, `.3mf`/`.stl` exports, and storefront config.
          </p>
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300 flex items-center gap-2 text-left">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <button
            onClick={handleGoogleSignIn}
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition"
          >
            Sign in with Google
          </button>
          <button
            onClick={onBackToStore}
            className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
          >
            Back to Storefront
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <div className="bg-slate-900 border-b border-slate-800 px-4 py-1.5 flex items-center justify-between text-xs text-slate-400">
        <span>Signed in as <strong className="text-emerald-400">{user.email}</strong></span>
        <button
          onClick={() => signOut(auth)}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
};
