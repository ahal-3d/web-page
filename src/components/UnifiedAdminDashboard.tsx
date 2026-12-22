import React, { useEffect, useState } from 'react';
import { Box, Globe, RefreshCw, Trash2, Plus } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { AdminDashboard } from './AdminDashboard';
import type { OrderRecipe } from '../types/storefront';

interface UnifiedAdminDashboardProps {
  onBackToStore: () => void;
  onDownloadOrderModel?: (order: OrderRecipe, ext: '3mf' | 'stl') => void;
}

type WebsiteTab = 'enquiries' | 'portfolio3d' | 'showcase' | 'services' | 'security_logs';

export const UnifiedAdminDashboard: React.FC<UnifiedAdminDashboardProps> = ({
  onBackToStore,
}) => {
  const [branch, setBranch] = useState<'store' | 'website'>('store');
  const [webTab, setWebTab] = useState<WebsiteTab>('enquiries');
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [portfolio, setPortfolio] = useState<any[]>([]);
  const [securityLogs, setSecurityLogs] = useState<any[]>([]);
  const [servicesCon, setServicesCon] = useState<any[]>([]);
  const [servicesEng, setServicesEng] = useState<any[]>([]);
  const [photoToSculptureUrl, setPhotoToSculptureUrl] = useState('');
  const [heroThumbUrl, setHeroThumbUrl] = useState('');
  const [newPortfolioTitle, setNewPortfolioTitle] = useState('');
  const [newPortfolioUrl, setNewPortfolioUrl] = useState('');
  const [newServiceTitle, setNewServiceTitle] = useState('');
  const [serviceTarget, setServiceTarget] = useState<'services_construction' | 'services_engineering'>('services_construction');
  const [statusMsg, setStatusMsg] = useState('');

  const loadWebsiteData = async () => {
    try {
      const [enqSnap, portSnap, secSnap, conSnap, engSnap, ptsDoc, heroDoc] = await Promise.all([
        getDocs(collection(db, 'enquiries')),
        getDocs(collection(db, 'portfolio3d')),
        getDocs(collection(db, 'security_logs')),
        getDocs(collection(db, 'services_construction')),
        getDocs(collection(db, 'services_engineering')),
        getDoc(doc(db, 'showcase', 'photo_to_sculpture')),
        getDoc(doc(db, 'showcase', 'hero_thumbnail')),
      ]);
      setEnquiries(enqSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setPortfolio(portSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setSecurityLogs(secSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setServicesCon(conSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setServicesEng(engSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      if (ptsDoc.exists()) setPhotoToSculptureUrl((ptsDoc.data() as any).url || '');
      if (heroDoc.exists()) setHeroThumbUrl((heroDoc.data() as any).url || '');
    } catch (err) {
      console.error('Failed to load Main Website Firestore data:', err);
    }
  };

  useEffect(() => {
    if (branch === 'website') loadWebsiteData();
  }, [branch]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <div className="bg-slate-900 border-b border-slate-800 px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setBranch('store')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              branch === 'store'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Box className="w-3.5 h-3.5" /> 3D Store
          </button>
          <button
            onClick={() => setBranch('website')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              branch === 'website'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" /> Main Website
          </button>
        </div>
        {statusMsg && <span className="text-xs text-emerald-400 font-semibold">{statusMsg}</span>}
      </div>

      {branch === 'store' ? (
        <div className="flex-1">
          <AdminDashboard onBackToStore={onBackToStore} />
        </div>
      ) : (
        <div className="p-6 max-w-5xl mx-auto w-full space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'enquiries', label: `Enquiries (${enquiries.length})` },
                  { id: 'portfolio3d', label: `Portfolio 3D (${portfolio.length})` },
                  { id: 'showcase', label: 'Showcase URLs' },
                  { id: 'services', label: 'Services' },
                  { id: 'security_logs', label: `Security Logs (${securityLogs.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setWebTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    webTab === t.id ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 border border-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              onClick={loadWebsiteData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-200"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>

          {webTab === 'enquiries' && (
            <div className="space-y-2">
              {enquiries.map((e) => (
                <div key={e.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-white">{e.name || e.email || e.id}</div>
                    <div className="text-xs text-slate-400">{e.message || e.notes || JSON.stringify(e)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={e.status || 'New'}
                      onChange={async (ev) => {
                        await updateDoc(doc(db, 'enquiries', e.id), { status: ev.target.value });
                        loadWebsiteData();
                      }}
                      className="rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-xs text-white"
                    >
                      <option value="New">New</option>
                      <option value="Contacted">Contacted</option>
                      <option value="Closed">Closed</option>
                    </select>
                    <button
                      onClick={async () => {
                        await deleteDoc(doc(db, 'enquiries', e.id));
                        loadWebsiteData();
                      }}
                      className="p-1.5 rounded-lg bg-slate-800 text-rose-400 hover:bg-rose-500/20"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {enquiries.length === 0 && <div className="text-xs text-slate-500">No enquiries in Firestore.</div>}
            </div>
          )}

          {webTab === 'portfolio3d' && (
            <div className="space-y-4">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newPortfolioTitle}
                  onChange={(e) => setNewPortfolioTitle(e.target.value)}
                  placeholder="Title"
                  className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white"
                />
                <input
                  type="url"
                  value={newPortfolioUrl}
                  onChange={(e) => setNewPortfolioUrl(e.target.value)}
                  placeholder="Image URL"
                  className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white"
                />
                <button
                  onClick={async () => {
                    if (!newPortfolioUrl.trim()) return;
                    await addDoc(collection(db, 'portfolio3d'), {
                      title: newPortfolioTitle.trim() || '3D Print',
                      url: newPortfolioUrl.trim(),
                      createdAt: new Date().toISOString(),
                    });
                    setNewPortfolioTitle('');
                    setNewPortfolioUrl('');
                    loadWebsiteData();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {portfolio.map((p) => (
                  <div key={p.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="text-xs font-bold text-white truncate">{p.title || p.id}</div>
                    <div className="flex justify-between items-center">
                      <span className="text-[11px] text-slate-400 truncate max-w-[160px]">{p.url}</span>
                      <button
                        onClick={async () => {
                          await deleteDoc(doc(db, 'portfolio3d', p.id));
                          loadWebsiteData();
                        }}
                        className="text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {webTab === 'showcase' && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">showcase/photo_to_sculpture URL</label>
                <input
                  type="url"
                  value={photoToSculptureUrl}
                  onChange={(e) => setPhotoToSculptureUrl(e.target.value)}
                  className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">showcase/hero_thumbnail URL</label>
                <input
                  type="url"
                  value={heroThumbUrl}
                  onChange={(e) => setHeroThumbUrl(e.target.value)}
                  className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <button
                onClick={async () => {
                  await setDoc(doc(db, 'showcase', 'photo_to_sculpture'), { url: photoToSculptureUrl }, { merge: true });
                  await setDoc(doc(db, 'showcase', 'hero_thumbnail'), { url: heroThumbUrl }, { merge: true });
                  setStatusMsg('Showcase URLs saved!');
                  setTimeout(() => setStatusMsg(''), 2500);
                }}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
              >
                Save Showcase URLs
              </button>
            </div>
          )}

          {webTab === 'services' && (
            <div className="space-y-4">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap gap-2">
                <select
                  value={serviceTarget}
                  onChange={(e) => setServiceTarget(e.target.value as any)}
                  className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white"
                >
                  <option value="services_construction">Construction</option>
                  <option value="services_engineering">Engineering</option>
                </select>
                <input
                  type="text"
                  value={newServiceTitle}
                  onChange={(e) => setNewServiceTitle(e.target.value)}
                  placeholder="Service title..."
                  className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white"
                />
                <button
                  onClick={async () => {
                    if (!newServiceTitle.trim()) return;
                    await addDoc(collection(db, serviceTarget), { title: newServiceTitle.trim() });
                    setNewServiceTitle('');
                    loadWebsiteData();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
                >
                  Add Service
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { label: 'Construction', col: 'services_construction', items: servicesCon },
                  { label: 'Engineering', col: 'services_engineering', items: servicesEng },
                ].map((grp) => (
                  <div key={grp.col} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                    <div className="text-xs font-bold text-amber-300">{grp.label}</div>
                    {grp.items.map((it) => (
                      <div key={it.id} className="flex items-center justify-between text-xs text-slate-200 bg-slate-800/60 px-3 py-1.5 rounded-lg">
                        <span>{it.title || it.id}</span>
                        <button
                          onClick={async () => {
                            await deleteDoc(doc(db, grp.col, it.id));
                            loadWebsiteData();
                          }}
                          className="text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {webTab === 'security_logs' && (
            <div className="space-y-2">
              {securityLogs.map((l) => (
                <div key={l.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 flex justify-between">
                  <span>{l.event} — <strong className="text-rose-300">{l.email}</strong></span>
                  <span className="text-slate-500">{l.timestamp}</span>
                </div>
              ))}
              {securityLogs.length === 0 && <div className="text-xs text-slate-500">No unauthorized login attempts logged.</div>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
