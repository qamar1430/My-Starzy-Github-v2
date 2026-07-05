'use client';

import { useState, useEffect, useRef } from 'react';
import { Settings, Database, Play, Download, Github, FileUp, AlertTriangle, Eye, EyeOff, Plus, Trash2, Activity, Globe } from 'lucide-react';
import { db, RepoRecord, SystemLog } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { fetchStarredRepos, fetchRepoDeepContext } from '@/lib/github';
import { analyzeRepositorySmart, AIProvider } from '@/lib/ai';
import { generateMarkdownKB } from '@/lib/export';

const t = (en: string, ar: string, lang: string) => lang === 'ar' ? ar : en;

const PROVIDER_OPTIONS = [
  // ── Unlimited Free ──────────────────────────────────────────────────────────
  { type: 'cerebras',   name: '🚀 Cerebras',        desc: 'UNLIMITED FREE — 18,000 t/s (fastest on earth)',   link: 'https://cloud.cerebras.ai' },
  { type: 'sambanova',  name: '🧠 SambaNova',        desc: 'UNLIMITED FREE — Meta Llama 3.3 70B',              link: 'https://cloud.sambanova.ai' },
  { type: 'huggingface',name: '🤗 HuggingFace',      desc: 'UNLIMITED FREE — serverless inference',            link: 'https://huggingface.co/settings/tokens' },
  { type: 'github',     name: '🐙 GitHub Models',    desc: 'FREE with GitHub — GPT-4o-mini, Llama, Phi-4',    link: 'https://github.com/settings/tokens' },
  // ── Generous Free Tiers ─────────────────────────────────────────────────────
  { type: 'groq',       name: '⚡ Groq',             desc: '14,400 req/day free — 6,000 t/s',                 link: 'https://console.groq.com/keys' },
  { type: 'gemini',     name: '💎 Gemini (Google)',  desc: '1,500 req/day free — Gemini 1.5 Pro/Flash',       link: 'https://aistudio.google.com/app/apikey' },
  { type: 'mistral',    name: '🌊 Mistral AI',       desc: '1M tokens/month free — mistral-small',            link: 'https://console.mistral.ai/api-keys' },
  { type: 'cohere',     name: '🤝 Cohere',           desc: '1,000 req/month free — command-r-plus',           link: 'https://dashboard.cohere.com/api-keys' },
  // ── Free Credits ────────────────────────────────────────────────────────────
  { type: 'openrouter', name: '🌐 OpenRouter',       desc: 'Free models + $1 credit — 29+ models',            link: 'https://openrouter.ai/keys' },
  { type: 'together',   name: '🔥 Together AI',      desc: '$1 free credit — Llama 3 70B quality',            link: 'https://api.together.xyz/settings/api-keys' },
  { type: 'fireworks',  name: '🎆 Fireworks AI',     desc: '$1 free credit — Llama 3.1 70B',                  link: 'https://fireworks.ai/account/api-keys' },
  // ── Local / Custom ──────────────────────────────────────────────────────────
  { type: 'ollama',     name: '🖥️ Ollama',           desc: 'UNLIMITED — runs locally on your machine',        link: 'https://ollama.com/' },
  { type: 'custom',     name: '⚙️ Custom / Llama API', desc: 'Any OpenAI-compatible endpoint',               link: 'https://www.llama-api.com/' },
];

const DEFAULT_PROVIDERS: AIProvider[] = [];

export default function StarKBApp() {
  const [activeTab, setActiveTab] = useState('settings');
  const [lang, setLang] = useState<'en' | 'ar'>('en');
  
  // Settings State
  const [githubToken, setGithubToken] = useState('');
  const [providers, setProviders] = useState<AIProvider[]>(DEFAULT_PROVIDERS);

  useEffect(() => {
    const savedGt = localStorage.getItem('githubToken');
    const savedProv = localStorage.getItem('aiProviders');
    const savedLang = localStorage.getItem('lang') as 'en' | 'ar';
    
    setTimeout(() => {
      if (savedGt) setGithubToken(savedGt);
      if (savedProv) setProviders(JSON.parse(savedProv));
      if (savedLang) setLang(savedLang);
    }, 0);
  }, []);

  const saveGithub = (gt: string) => {
    setGithubToken(gt);
    localStorage.setItem('githubToken', gt);
  };

  const saveProviders = (p: AIProvider[]) => {
    setProviders(p);
    localStorage.setItem('aiProviders', JSON.stringify(p));
  };

  const toggleLang = () => {
    const next = lang === 'en' ? 'ar' : 'en';
    setLang(next);
    localStorage.setItem('lang', next);
  };
  
  const isAr = lang === 'ar';

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className={`flex h-screen bg-bg text-text-primary ${isAr ? 'font-sans' : 'font-sans'}`}>
      {/* Sidebar */}
      <div className={`w-72 bg-[#0d0d0f] border-border flex flex-col p-6 ${isAr ? 'border-l' : 'border-r'}`}>
        <div className="pb-6 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
             <div className="w-6 h-6 bg-accent rounded flex items-center justify-center"></div>
             <div>
               <h1 className="font-bold text-lg tracking-tight">StarKB</h1>
               <p className="text-[10px] text-text-secondary uppercase tracking-widest">{t('AI Architect', 'مهندس الذكاء', lang)}</p>
             </div>
          </div>
          <button
            onClick={toggleLang}
            className="text-text-secondary hover:text-text-primary transition p-2 bg-card-bg rounded-md border border-border focus-visible:ring-2 focus-visible:outline-none"
            title={t('Switch Language', 'تغيير اللغة', lang)}
            aria-label={t('Switch Language', 'تغيير اللغة', lang)}
          >
            <Globe size={14} />
          </button>
        </div>
        
        <nav className="pt-6 flex flex-col gap-2 flex-grow">
          <SidebarBtn icon={Settings} label={t('0. AI Routing & Keys', '0. التوجيه ومفاتيح AI', lang)} active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} isAr={isAr} />
          <SidebarBtn icon={Github} label={t('1. Ingest Stars', '1. جلب المشاريع', lang)} active={activeTab === 'ingest'} onClick={() => setActiveTab('ingest')} isAr={isAr} />
          <SidebarBtn icon={Play} label={t('2. AI Deep Analysis', '2. مسح وتحليل AI', lang)} active={activeTab === 'analysis'} onClick={() => setActiveTab('analysis')} isAr={isAr} />
          <SidebarBtn icon={Database} label={t('3. Knowledge Base', '3. قاعدة المعرفة', lang)} active={activeTab === 'db'} onClick={() => setActiveTab('db')} isAr={isAr} />
          <SidebarBtn icon={Download} label={t('4. Export DB', '4. التصدير والنشر', lang)} active={activeTab === 'export'} onClick={() => setActiveTab('export')} isAr={isAr} />
          <SidebarBtn icon={Activity} label={t('5. System Logs', '5. سجل النظام', lang)} active={activeTab === 'logs'} onClick={() => setActiveTab('logs')} isAr={isAr} />
        </nav>

        <div className="mt-auto pt-5 border-t border-border">
          <h3 className="text-[11px] uppercase tracking-[0.1em] text-text-secondary mb-3 font-semibold">{t('System Persistence', 'حالة النظام', lang)}</h3>
          <div className="flex items-center gap-2 text-[12px] text-success">
            <span className="w-2 h-2 bg-current rounded-full"></span>
            {t('IndexedDB Connected', 'قاعدة البيانات متصلة', lang)}
          </div>
          <div className="text-[11px] text-text-secondary mt-1">
            {t('Smart Router Enabled', 'الموجه الذكي مفعل', lang)}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-auto p-8 relative bg-[#111113]">
        {activeTab === 'settings' && (
          <SettingsTab githubToken={githubToken} providers={providers} onSaveDocs={saveGithub} onSaveProviders={saveProviders} lang={lang} />
        )}
        {activeTab === 'ingest' && (
           <IngestTab githubToken={githubToken} lang={lang} />
        )}
        {activeTab === 'analysis' && (
           <AnalysisTab providers={providers} githubToken={githubToken} lang={lang} />
        )}
        {activeTab === 'db' && (
           <DatabaseTab lang={lang} />
        )}
        {activeTab === 'export' && (
           <ExportTab lang={lang} />
        )}
        {activeTab === 'logs' && (
           <LogsTab lang={lang} />
        )}
      </main>
    </div>
  );
}

function SidebarBtn({ icon: Icon, label, active, onClick, isAr }: any) {
  return (
    <button 
      onClick={onClick}
      className={`flex items-center gap-3 px-4 py-2.5 rounded-md text-[13px] font-medium transition-colors ${active ? 'bg-accent/10 border-accent/20 border text-accent' : 'text-text-primary border border-transparent hover:border-border hover:bg-bg'} ${isAr ? 'text-right' : 'text-left'}`}
    >
      <Icon size={18} /> {label}
    </button>
  );
}

function SettingsTab({ githubToken, providers, onSaveDocs, onSaveProviders, lang }: any) {
  const [gt, setGt] = useState(githubToken);
  const [localProv, setLocalProv] = useState<AIProvider[]>(providers);
  const [addDrop, setAddDrop] = useState(false);
  const [validationError, setValidationError] = useState('');

  const addProvider = (type: string) => {
    const template = PROVIDER_OPTIONS.find(p => p.type === type);
    if(!template) return;
    
    // eslint-disable-next-line react-hooks/purity
    const newId = Date.now().toString(36);
    
    setLocalProv([...localProv, {
      id: newId,
      type: template.type as any,
      name: template.name,
      apiKey: '',
      isActive: true,
      isExhausted: false,
      errorCount: 0
    }]);
    setAddDrop(false);
  };

  const updateProvider = (id: string, updates: Partial<AIProvider>) => {
    setLocalProv(localProv.map(p => p.id === id ? { ...p, ...updates } : p));
  };

  const removeProvider = (id: string) => {
    setLocalProv(localProv.filter(p => p.id !== id));
  };

  const handleSave = () => {
    // Validate empty spaces
    if (localProv.some(p => p.apiKey && p.apiKey.includes(' '))) {
      setValidationError(t('Warning: Extra spaces detected in an API Key.', 'تحذير: توجد مسافات فارغة في أحد المفاتيح.', lang));
      return;
    }
    setValidationError('');
    onSaveDocs(gt);
    onSaveProviders(localProv);
  };

  return (
    <div className="max-w-4xl mx-auto mt-6 pb-20">
      <h2 className="text-2xl font-bold mb-6 text-text-primary">{t('Application Settings', 'إعدادات التطبيق', lang)}</h2>
      
      {/* GitHub Section */}
      <div className="bg-card-bg p-6 border border-border rounded-lg flex flex-col gap-4 mb-8">
        <h3 className="font-bold text-[15px] border-b border-border pb-3">{t('Source Requirements', 'متطلبات المصدر', lang)}</h3>
        <div>
          <label className="block text-[13px] text-text-secondary mb-2">{t('GitHub Personal Access Token', 'مفتاح جيت هب الشخصي (PAT)', lang)}</label>
          <PasswordInput value={gt} onChange={(v: string) => setGt(v)} placeholder="ghp_..." lang={lang} />
          <p className="text-[11px] text-text-secondary mt-2">
            {t('Required to bypass standard API rate limits and fetch deep README contents.', 'مطلوب لتخطي حدود الحظر وجلب محتويات الريدمي بدقة عالية.', lang)}
          </p>
        </div>
      </div>

      {/* Smart AI Router Section */}
      <div className="bg-card-bg p-6 border border-border rounded-lg flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="font-bold text-[15px]">{t('Smart AI Load Balancer', 'موجه الأحمال الذكي للذكاء الاصطناعي', lang)}</h3>
            <p className="text-[11px] text-text-secondary mt-1">
              {t('Add multiple providers. The system will auto-fallback if one exhausts limits.', 'أضف منافذ مفاتيح متعددة. سيتخطى النظام تلقائياً أي مزود يتوقف وينتقل للتالي.', lang)}
            </p>
          </div>
          
          <div className="relative">
             <button
               onClick={() => setAddDrop(!addDrop)}
               className="bg-bg border border-border hover:bg-border transition px-3 py-2 rounded-md text-[12px] flex items-center gap-2 focus-visible:ring-2 focus-visible:outline-none"
               aria-expanded={addDrop}
               aria-haspopup="menu"
             >
               <Plus size={14} /> {t('Add Provider', 'إضافة مزود', lang)}
             </button>
             {addDrop && (
               <div className={`absolute top-full mt-2 w-64 bg-card-bg border border-border rounded-lg shadow-xl z-50 overflow-hidden ${lang === 'ar' ? 'left-0' : 'right-0'}`}>
                 {PROVIDER_OPTIONS.map(opt => (
                   <button key={opt.type} onClick={() => addProvider(opt.type)} className="w-full text-start px-4 py-3 hover:bg-bg border-b border-border/50 flex flex-col last:border-0 transition">
                      <span className="text-[13px] font-bold text-accent">{opt.name}</span>
                      <span className="text-[10px] text-text-secondary">{opt.desc}</span>
                   </button>
                 ))}
               </div>
             )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
          {localProv.map(p => {
             const defaultOpt = PROVIDER_OPTIONS.find(o => o.type === p.type);
             return (
               <div key={p.id} className="border border-border bg-bg p-4 rounded-lg relative group transition hover:border-accent/50">
                 <button
                   onClick={() => removeProvider(p.id)}
                   className={`absolute top-3 right-3 ${lang === 'ar' ? 'left-3 right-auto' : ''} text-error/50 hover:text-error transition focus-visible:ring-2 focus-visible:outline-none rounded`}
                   title={t('Remove Provider', 'حذف المزود', lang)}
                   aria-label={t('Remove Provider', 'حذف المزود', lang)}
                 >
                   <Trash2 size={16} />
                 </button>
                 <div className="flex items-center gap-2 mb-3">
                    <span className="w-2 h-2 rounded-full bg-success"></span>
                    <span className="font-bold text-[13px]">{p.name} <span className="text-text-secondary font-normal text-[11px]">({p.type})</span></span>
                 </div>
                 
                 <div className="mb-3">
                   <PasswordInput value={p.apiKey} onChange={(v: string) => updateProvider(p.id, { apiKey: v })} placeholder={`API Key...`} lang={lang} />
                 </div>

                 {['custom', 'ollama', 'huggingface'].includes(p.type) && (
                   <div className="mb-3">
                     <label className="text-[10px] text-text-secondary mb-1 block">Base URL / Endpoint Override</label>
                     <input type="text" value={p.baseUrl || ''} onChange={e => updateProvider(p.id, { baseUrl: e.target.value })} placeholder="https://..." className="w-full px-3 py-2 border border-border rounded bg-card-bg text-[12px] text-white focus:outline-none focus:border-accent" />
                   </div>
                 )}

                 {defaultOpt?.link && (
                    <a href={defaultOpt.link} target="_blank" rel="noreferrer" className="text-[11px] text-accent hover:underline flex items-center gap-1 mt-2">
                      <Globe size={12} /> {t('Get free key', 'احصل على المفتاح مجاناً', lang)}
                    </a>
                 )}
               </div>
             )
          })}
          
          {localProv.length === 0 && (
             <div className="col-span-full py-8 text-center border border-border border-dashed rounded-lg text-text-secondary text-[13px]">
               {t('No AI Providers mapped yet. Click "Add Provider" above.', 'لا يوجد مزودي ذكاء اصطناعي. انقر للإضافة من الأعلى.', lang)}
             </div>
          )}
        </div>

        {validationError && <div className="text-error text-[12px] mt-2">{validationError}</div>}

        <button 
          onClick={handleSave}
          className="mt-6 bg-accent text-white px-6 py-3 rounded-md text-[13px] font-bold border border-transparent hover:opacity-90 transition self-start"
        >
          {t('Save Configuration Globally', 'حفظ الإعدادات بالمتصفح', lang)}
        </button>
      </div>
    </div>
  );
}

function PasswordInput({ value, onChange, placeholder, lang = 'en' }: any) {
  const [show, setShow] = useState(false);

  const labelText = show
    ? t('Hide password', 'إخفاء كلمة المرور', lang)
    : t('Show password', 'إظهار كلمة المرور', lang);

  return (
    <div className="relative w-full">
      <input 
        type={show ? "text" : "password"} 
        value={value} 
        onChange={e => onChange(e.target.value.trim())} 
        className="w-full px-3 py-2.5 pr-10 border border-border rounded-md bg-bg text-[13px] text-white focus:outline-none focus:ring-1 focus:ring-accent"
        placeholder={placeholder}
        dir="ltr"
      />
      <button 
        type="button" 
        onClick={() => setShow(!show)} 
        className="absolute top-1/2 -translate-y-1/2 right-3 text-text-secondary hover:text-white transition focus-visible:ring-2 focus-visible:outline-none rounded"
        title={labelText}
        aria-label={labelText}
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  )
}

function IngestTab({ githubToken, lang }: { githubToken: string, lang: string }) {
  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  
  const reposCount = useLiveQuery(() => db.repos.count(), []);

  const handleSync = async () => {
    if (!githubToken) {
      setError(t("Please set your GitHub PAT in Settings first.", "يرجى تعيين مفتاح جيت هب في الإعدادات أولاً.", lang));
      return;
    }
    setSyncing(true);
    setError('');
    setProgress(0);
    try {
      await fetchStarredRepos(githubToken, (c) => setProgress(c));
    } catch(err: any) {
      setError(err.message || 'Failed to sync');
    } finally {
      setSyncing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSyncing(true);
    setError('');
    setProgress(0);

    try {
      const text = await file.text();
      const lines = text.split('\n');
      const recordsToPut: RepoRecord[] = [];
      const idSet = new Set<string>();

      for (const line of lines) {
        const match = line.match(/github\.com\/([\w.-]+)\/([\w.-]+)/);
        if (match) {
          const owner = match[1];
          let name = match[2];
          name = name.replace(/[)'"\]\s]*$/, '');

          const id = `${owner}/${name}`;
          if(!idSet.has(id)) {
            idSet.add(id);
            recordsToPut.push({
               id, name, owner, html_url: `https://github.com/${id}`,
               description: line.substring(0, 200), pushedAt: '', defaultBranch: 'main', status: 'pending', lastCommitSha: ''
            });
          }
        }
      }

      if (recordsToPut.length > 0) {
        const existing = await db.repos.bulkGet(recordsToPut.map((r: any) => r.id));
        const toPut = recordsToPut.map((r: any, i: number) => existing[i] || r);
        await db.repos.bulkPut(toPut);
        setProgress(toPut.length);
      } else {
        setError(t('No GitHub repositories found in the file.', 'لم يُعثر على أي روابط.', lang));
      }
    } catch (err: any) {
       setError(err.message || 'Error');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto mt-10">
      <h2 className="text-2xl font-bold mb-6 text-text-primary">{t('Ingest Starred Repositories', 'المشاريع المفضلة والجلب', lang)}</h2>
      
      <div className="grid grid-cols-2 gap-6">
        <div className="bg-card-bg border border-border rounded-lg p-6 flex flex-col items-center text-center">
          <Github size={48} className="text-text-secondary mb-4" />
          <h3 className="font-bold text-lg text-text-primary">{t('Sync from API', 'جلب تلقائي بالواجهة', lang)}</h3>
          <p className="text-[13px] text-text-secondary mb-6 flex-grow">{t('Directly fetch your starred repositories using the API.', 'يفحص ويجلب كل النجمات من حساب جيت هب الخاص بك.', lang)}</p>
          
          {error && <div className="text-error text-[12px] mb-4">{error}</div>}
          
          <button disabled={syncing} onClick={handleSync} className="bg-accent text-white px-4 py-2.5 rounded-md font-medium text-[13px] hover:opacity-90 transition w-full disabled:opacity-50">
            {syncing ? `${t('Syncing...', 'جار الجلب...', lang)} (${progress})` : t('Start Sync', 'بدء الجلب', lang)}
          </button>
        </div>
        
        <div className="bg-bg border border-border border-dashed rounded-lg p-6 flex flex-col items-center text-center justify-center relative cursor-pointer hover:bg-card-bg transition">
          <FileUp size={48} className="text-text-secondary mb-4" />
          <h3 className="font-bold text-lg text-text-primary">{t('Upload MD File', 'رفع ملف نصي', lang)}</h3>
          <p className="text-[13px] text-text-secondary mb-6">{t('Parse a Markdown list of stars.', 'استخراج الروابط من ملفك.', lang)}</p>
          
          <input type="file" accept=".md,.txt" onChange={handleFileUpload} className="absolute inset-0 opacity-0 cursor-pointer" disabled={syncing} />
          <button disabled={syncing} className="border border-border text-text-primary bg-transparent px-4 py-2.5 rounded-md font-medium text-[13px] transition w-full disabled:opacity-50 relative pointer-events-none">
            {syncing ? t('Parsing...', 'استخراج...', lang) : t('Select File', 'اختيار ملف', lang)}
          </button>
        </div>
      </div>

      <div className="mt-8 p-4 bg-card-bg border border-border rounded-md text-text-secondary flex items-center justify-between text-[13px]">
        <div>
          <strong className="text-text-primary">{t('Current Target Data:', 'المشاريع المسجلة حالياً:', lang)}</strong> {reposCount ?? 0} {t('repos.', 'مشروع.', lang)}
        </div>
      </div>
    </div>
  );
}

function AnalysisTab({ providers, githubToken, lang }: { providers: AIProvider[], githubToken: string, lang: string }) {
  const [running, setRunning] = useState(false);
  const [analyzedCount, setAnalyzedCount] = useState(0);
  const [currentRepo, setCurrentRepo] = useState<string | null>(null);
  const [stopSignal, setStopSignal] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const stats = useLiveQuery(async () => {
    const total = await db.repos.count();
    const analyzed = await db.repos.where('status').equals('analyzed').count();
    const pending = total - analyzed;
    return { total, analyzed, pending };
  }, []);

  const addLog = async (type: 'info' | 'error' | 'warning' | 'success', providerName: string | undefined, message: string) => {
     await db.logs.add({ timestamp: Date.now(), type, provider: providerName, message });
  };

  const runAnalysis = async () => {
    if (!providers || providers.length === 0) {
       setErrorMsg(t("No AI providers configured in Settings.", "لم يتم تجهيز موجه الذكاء الاصطناعي والمفاتيح.", lang));
       return;
    }
    
    setRunning(true);
    setStopSignal(false);
    setErrorMsg('');
    setAnalyzedCount(0);
    await addLog('info', 'SYSTEM', 'Analysis Batch Initialized.');

    try {
      while (!stopSignal) {
        const pendingRepos = await db.repos.where('status').anyOf(['pending', 'failed']).limit(1).toArray();
        if (pendingRepos.length === 0) break; 

        const repo = pendingRepos[0];
        setCurrentRepo(repo.id);

        try {
          await db.repos.update(repo.id, { status: 'analyzing' });
          
          // Step 1: Deep fetching (metrics + extra files like Dockerfile/package.json)
          let deepRepo = repo;
          if (githubToken) {
            await addLog('info', 'SYSTEM', `Fetching deep context for ${repo.id}...`);
            // Required casting below because fetchRepoDeepContext might update local DB and return the full object
            deepRepo = await fetchRepoDeepContext(repo, githubToken);
          }

          // Smart AI Call
          await addLog('info', 'SYSTEM', `Dispatching to AI router: ${repo.id}`);
          const { result } = await analyzeRepositorySmart(deepRepo, providers, addLog);

          await db.repos.update(repo.id, { status: 'analyzed', analysisResult: result, error: undefined });
          setAnalyzedCount(prev => prev + 1);

        } catch (e: any) {
          const errMsg = e.message || JSON.stringify(e);
          await db.repos.update(repo.id, { status: 'failed', error: errMsg });
          
          if(errMsg.includes('Exhausted') || errMsg.includes('across all available providers')) {
             setErrorMsg(t("API Limits exhausted across ALL providers. Paused.", "توقفت العملية بسبب انتهاء الحدود لجميع المفاتيح المضافة.", lang));
             await addLog('error', 'SYSTEM', 'FATAL LIMIT EXHAUSTION ACROSS ALL FALLBACK PROVIDERS.');
             break;
          }
        }
        
        await new Promise(r => setTimeout(r, 4500)); // Standard Throttling (15-20 RPM protection base limit)
      }
    } finally {
      setRunning(false);
      setCurrentRepo(null);
      await addLog('info', 'SYSTEM', 'Analysis Batch Stopped.');
    }
  };

  return (
    <div className="max-w-3xl mx-auto mt-10">
      <h2 className="text-2xl font-bold mb-6 text-text-primary">{t('AI Deep Analysis Context', 'المحرك الذكي وتحليل المشاريع', lang)}</h2>
      
      <div className="bg-[#111113] border border-border rounded-lg p-0 mb-6 flex flex-col shadow-xl">
        <div className="grid grid-cols-4 p-5 gap-4 border-b border-border">
          <div className="bg-card-bg p-3 rounded-lg border border-border flex flex-col items-center">
            <span className="text-[12px] text-text-secondary block mb-1">{t('Total', 'إجمالي', lang)}</span>
            <span className="text-[20px] font-bold block text-text-primary">{stats?.total ?? 0}</span>
          </div>
          <div className="bg-success/5 p-3 rounded-lg border border-success/20 flex flex-col items-center">
            <span className="text-[12px] text-success/80 block mb-1">{t('Analyzed', 'مُحلل', lang)}</span>
            <span className="text-[20px] font-bold block text-success">{stats?.analyzed ?? 0}</span>
          </div>
          <div className="bg-warning/5 p-3 rounded-lg border border-warning/20 flex flex-col items-center">
            <span className="text-[12px] text-warning/80 block mb-1">{t('Pending', 'قيد الانتظار', lang)}</span>
            <span className="text-[20px] font-bold block text-warning">{stats?.pending ?? 0}</span>
          </div>
          <div className="flex items-center justify-center">
            {!running ? (
               <button onClick={runAnalysis} className="bg-accent text-white px-4 py-2.5 rounded-md text-[13px] font-bold hover:opacity-90 flex items-center justify-center gap-2 w-full h-full border-t border-white/20 shadow-lg">
                 <Play size={16} /> {t('Start Routing', 'بدء خط الإنتاج', lang)}
               </button>
            ) : (
               <button onClick={() => setStopSignal(true)} className="bg-error text-white px-4 py-2.5 rounded-md text-[13px] font-bold hover:opacity-90 w-full h-full shadow-[0_0_15px_rgba(239,68,68,0.4)] animate-pulse">
                 {t('STOP NOW!', 'إيقاف حاد', lang)}
               </button>
            )}
          </div>
        </div>

        <div className="p-6">
          {errorMsg && (
            <div className="p-3 mb-4 bg-error/10 text-error border border-error/20 rounded-md flex items-center gap-2 text-[13px]">
              <AlertTriangle size={16} /> {errorMsg}
            </div>
          )}

          {running && (
             <div className="bg-card-bg p-5 border border-accent/30 rounded-lg shadow-inner">
               <div className="text-[13px] font-medium mb-3 flex items-center gap-3 text-text-primary">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-accent"></span>
                  </span>
                  {t('Deep Analyzing Model:', 'الهدف الخاضع للتحليل والمحاكمة:', lang)} <span className="font-mono text-accent bg-accent/10 px-2 py-0.5 rounded">{currentRepo}</span>
               </div>
               <p className="text-[12px] text-text-secondary leading-relaxed">
                 {t(`The Smart Router is distributing load among ${providers.length} registered API keys natively...`, `الموجه الذكي يقوم بموازنة الطلبات على نطاق ${providers.length} من النماذج الحية...`, lang)} <br/>
                 Batch Count: {analyzedCount} successful entries handled.
               </p>
             </div>
          )}
          {!running && !errorMsg && (
             <p className="text-[13px] text-text-secondary">
               {t('Ready to begin. Active connections map to your configured endpoints. Fallback handles rate-limits automatically (10k tokens/min offset defaults).', 'النظام مستعد. عند الإطلاق سيتم استخدام مفاتيحك الذكية ومعالجة إجهاد الاتصال (Rate limits) تلقائياً بالتحويل العكسي المستمر.', lang)}
             </p>
          )}
        </div>
      </div>
    </div>
  );
}

function DatabaseTab({ lang }: { lang: string }) {
  const [search, setSearch] = useState('');
  
  const repos = useLiveQuery(async () => {
    let collection = db.repos.orderBy('id');
    const result = await collection.toArray();
    if(search) {
       return result.filter(r => r.id.toLowerCase().includes(search.toLowerCase()) || r.description?.toLowerCase().includes(search.toLowerCase()));
    }
    return result;
  }, [search]);

  return (
    <div className="max-w-6xl mx-auto py-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-text-primary">{t('Local Storage View', 'تحليل البيانات الخارقة', lang)}</h2>
        <input 
          type="text" value={search} onChange={e => setSearch(e.target.value)} 
          placeholder={t("Filter contexts...", "فلترة المعرفة...", lang)} 
          className="px-4 py-2.5 bg-card-bg border border-border text-[13px] text-white rounded-md min-w-[300px] focus:outline-none focus:ring-1 focus:ring-accent"
          dir="ltr"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {repos?.map(r => (
          <div key={r.id} className="bg-card-bg border border-border rounded-lg p-5 flex flex-col justify-between hover:border-accent/30 transition">
            <div>
              <div className="flex justify-between items-start mb-2">
                <a href={r.html_url} target="_blank" rel="noreferrer" className="font-bold text-text-primary hover:text-accent transition break-words">{r.id}</a>
                <span className={`text-[10px] px-2 py-1 rounded-md font-bold uppercase ${r.status === 'analyzed' ? 'bg-success/10 text-success' : r.status === 'failed' ? 'bg-error/10 text-error' : 'bg-text-secondary/10 text-text-secondary'}`}>
                  {r.status}
                </span>
              </div>
              <p className="text-[12px] text-text-secondary line-clamp-2 mb-4 leading-relaxed" dir="auto">{r.description}</p>
              
              {r.status === 'analyzed' && r.analysisResult && (
                <div className="text-[12px] text-text-secondary space-y-1 mb-4 border-t border-border/50 pt-3">
                  <div><span className="font-medium text-text-primary opacity-70">Domain:</span> {r.analysisResult.basic?.domain}</div>
                  <div className="line-clamp-1"><span className="font-medium text-text-primary opacity-70">Idea:</span> {r.analysisResult.smart_idea?.smart_idea}</div>
                  <div><span className="font-medium text-text-primary opacity-70">Risk:</span> {r.analysisResult.security?.security_risk_level}</div>
                </div>
              )}
              {r.status === 'failed' && (
                 <div className="text-[11px] text-error/80 mb-4 line-clamp-3 bg-error/5 p-2 rounded border border-error/10" dir="ltr">ERR: {r.error}</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ExportTab({ lang }: { lang: string }) {
  const repos = useLiveQuery(() => db.repos.toArray(), []);

  const handleExport = () => {
    if(!repos) return;
    const md = generateMarkdownKB(repos);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `STARKNOWLEDGE_BASE_OUT.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJSON = () => {
    if(!repos) return;
    const analyzed = repos.filter(r => r.status === 'analyzed' && r.analysisResult);
    const blob = new Blob([JSON.stringify(analyzed, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `STARKNOWLEDGE_BASE_OUT.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-2xl mx-auto mt-10">
      <h2 className="text-2xl font-bold mb-6 text-text-primary">{t('Master Context Export', 'استخراج قاعدة البيانات الكلية', lang)}</h2>
      <div className="bg-card-bg border border-border rounded-lg p-8 text-center flex flex-col items-center">
        <Database size={40} className="text-accent mb-4" />
        <p className="text-[14px] text-text-secondary mb-8 max-w-md">
          {t('Injects all analyzed components into a unified structural representation mapping file.', 'يتم تجميع كافة السجلات المُعالجة في ملف نصوص ضخم ومهيكل، ومطابق لأنظمة وكلاء الذكاء الاصطناعي (RAG).', lang)}
        </p>

        <div className="flex gap-4 w-full">
          <button onClick={handleExport} className="flex-1 bg-accent text-white px-4 py-3.5 rounded-md text-[13px] font-bold hover:opacity-90 transition shadow-lg shadow-accent/20">
             {t('Download Extracted Markdown', 'تحميل القاعدة بالكامل (MD)', lang)}
          </button>
          
          <button onClick={handleExportJSON} className="flex-1 bg-bg border border-border hover:border-accent/40 text-text-primary px-4 py-3.5 rounded-md text-[13px] font-bold transition">
             {t('Download Raw Payload', 'تحميل البيانات الخام (JSON)', lang)}
          </button>
        </div>
      </div>
    </div>
  );
}

function LogsTab({ lang }: { lang: string }) {
  const logs = useLiveQuery(() => db.logs.orderBy('timestamp').reverse().limit(100).toArray(), []);
  
  return (
    <div className="max-w-4xl mx-auto mt-6 pb-12">
       <div className="flex items-center justify-between mb-6">
         <h2 className="text-2xl font-bold text-text-primary">{t('System Audit & Error Stream', 'مراقب النظام الحي والسجلات', lang)}</h2>
         <button onClick={() => db.logs.clear()} className="px-3 py-1.5 border border-error/40 text-error text-[11px] font-bold rounded hover:bg-error/10 transition">
            {t('Clear Cache', 'تنظيف الذاكرة', lang)}
         </button>
       </div>
       <div className="bg-[#0b0b0e] border border-border rounded-lg h-[600px] overflow-y-auto font-mono text-[11px] p-4 flex flex-col gap-1.5" dir="ltr">
         {!logs || logs.length === 0 ? (
           <div className="text-text-secondary m-auto opacity-50"># NO LOGS FOUND IN STREAM</div>
         ) : logs.map(l => (
            <div key={l.id} className="flex gap-3 px-2 py-1.5 hover:bg-white/5 rounded transition text-text-secondary">
               <span className="text-white/40 shrink-0">[{new Date(l.timestamp).toISOString().split('T')[1].slice(0, 8)}]</span>
               <span className={`w-16 shrink-0 font-bold ${l.type === 'error' ? 'text-error' : l.type === 'success' ? 'text-success' : l.type === 'warning' ? 'text-warning' : 'text-accent'}`}>
                 {l.type.toUpperCase()}
               </span>
               <span className="text-white/60 shrink-0 w-24">[{l.provider || 'SYS'}]</span>
               <span className="break-words text-text-primary">{l.message}</span>
            </div>
         ))}
       </div>
    </div>
  )
}
