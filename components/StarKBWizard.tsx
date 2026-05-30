'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Github, Play, Activity, Globe, HardDrive, ShieldCheck,
  Languages, SkipForward, CheckCircle2, AlertCircle
} from 'lucide-react';
import { signInWithGoogleAndDrive } from '@/lib/firebase';
import { fetchStarredRepos } from '@/lib/github';
import { db } from '@/lib/db';
import { generateMarkdownKB } from '@/lib/export';
import { filterSemanticallyRelevantRepos, buildProjectRoadmap } from '@/lib/orchestrator';
import { GDriveManager } from '@/lib/gdrive';
import { toast } from 'sonner';

export default function StarKBWizard() {
  const [step, setStep] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('wizardStep');
      if (saved) {
        const s = parseInt(saved, 10);
        if (s >= 1 && s <= 3) return s;
      }
    }
    return 0;
  });
  const [lang, setLang] = useState<'en' | 'ar'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('appLang');
      if (saved === 'en' || saved === 'ar') return saved;
    }
    return 'en';
  });

  // ── User State ────────────────────────────────────────────────────────────
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [githubToken, setGithubToken] = useState<string>(() => {
    if (typeof window !== 'undefined') return localStorage.getItem('githubToken') || '';
    return '';
  });

  // ── AI Provider Keys — 16 free providers ─────────────────────────────────
  const [geminiKey,      setGeminiKey]      = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').gemini || '') : '');
  const [groqKey,        setGroqKey]        = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').groq || '') : '');
  const [openRouterKey,  setOpenRouterKey]  = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').openRouter || '') : '');
  const [huggingFaceKey, setHuggingFaceKey] = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').huggingFace || '') : '');
  const [ollamaUrl,      setOllamaUrl]      = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').ollamaUrl || 'http://localhost:11434') : 'http://localhost:11434');
  const [cerebrasKey,    setCerebrasKey]    = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').cerebras || '') : '');
  const [sambanovaKey,   setSambanovaKey]   = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').sambanova || '') : '');
  const [mistralKey,     setMistralKey]     = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').mistral || '') : '');
  const [cohereKey,      setCohereKey]      = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').cohere || '') : '');
  const [fireworksKey,   setFireworksKey]   = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').fireworks || '') : '');
  const [togetherKey,    setTogetherKey]    = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').together || '') : '');
  const [githubModelsKey,setGithubModelsKey]= useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').githubModels || '') : '');
  const [deepinfraKey,   setDeepinfraKey]   = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').deepinfra || '') : '');
  const [novitaKey,      setNovitaKey]      = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').novita || '') : '');
  const [leptonKey,      setLeptonKey]      = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').lepton || '') : '');
  const [chutesKey,      setChutesKey]      = useState(() => typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('aiKeys') || '{}').chutes || '') : '');

  // ── App State ─────────────────────────────────────────────────────────────
  const [resumeSession, setResumeSession] = useState<{ stage: string; savedAt: string } | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const prog = localStorage.getItem('orchestrator_progress');
        if (prog) {
          const p = JSON.parse(prog);
          if (p.stage && p.stage !== 'done' && p.stage !== 'idle' && p.savedAt) {
            return { stage: p.stage, savedAt: p.savedAt };
          }
        }
      } catch (_) {}
    }
    return null;
  });
  const [agentLogs,     setAgentLogs]     = useState<Array<{ type: string; agent: string; msg: string }>>([]);
  const [intent,        setIntent]        = useState<'backup' | 'build'>('backup');
  const [projectIdea,   setProjectIdea]   = useState('');
  const [isExecuting,   setIsExecuting]   = useState(false);
  const [syncing,       setSyncing]       = useState(false);
  const [progress,      setProgress]      = useState(0);
  const [total,         setTotal]         = useState(0);
  const [fetchStage,    setFetchStage]    = useState<'stars' | 'deep' | 'ai'>('stars');
  const [roadmapOutput, setRoadmapOutput] = useState('');

  // ── Derived ───────────────────────────────────────────────────────────────
  const hasAnyKey = !!(
    geminiKey || groqKey || openRouterKey || cerebrasKey || sambanovaKey ||
    mistralKey || cohereKey || fireworksKey || togetherKey || githubModelsKey ||
    deepinfraKey || novitaKey || leptonKey || chutesKey || huggingFaceKey
  );

  // ── Persist helpers ───────────────────────────────────────────────────────
  const saveStep = (s: number) => {
    setStep(s);
    localStorage.setItem('wizardStep', String(s));
  };

  const saveAiKeys = (updates: Record<string, string>) => {
    try {
      const raw = localStorage.getItem('aiKeys');
      const current = raw ? JSON.parse(raw) : {};
      localStorage.setItem('aiKeys', JSON.stringify({ ...current, ...updates }));
    } catch (_) {}
  };

  const toggleLang = () => {
    const next = lang === 'en' ? 'ar' : 'en';
    setLang(next);
    localStorage.setItem('appLang', next);
  };

  // ── Load saved state on mount ─────────────────────────────────────────────
  useEffect(() => {
    const savedGh   = localStorage.getItem('githubToken');
    const savedKeys = localStorage.getItem('aiKeys');
    const savedLang = localStorage.getItem('appLang');
    const savedStep = localStorage.getItem('wizardStep');

  }, []);

  // ── Step 0: Google Auth (optional) ───────────────────────────────────────
  const handleGoogleLogin = async () => {
    try {
      setSyncing(true);
      const { driveToken: token } = await signInWithGoogleAndDrive();
      if (token) {
        setDriveToken(token);
        toast.success(lang === 'ar' ? 'تم تسجيل الدخول. Drive جاهز.' : 'Logged in. Drive sync ready.');
        saveStep(1);
      } else {
        toast.error(lang === 'ar' ? 'تم رفض إذن Drive.' : 'Drive permission was denied.');
      }
    } catch (error: any) {
      toast.error(error.message || (lang === 'ar' ? 'فشل تسجيل الدخول.' : 'Failed to log in.'));
    } finally {
      setSyncing(false);
    }
  };

  // ── Step 1: GitHub Auth ───────────────────────────────────────────────────
  const handleGithubConnect = () => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'GITHUB_AUTH_SUCCESS') {
        setGithubToken(event.data.token);
        localStorage.setItem('githubToken', event.data.token);
        toast.success(lang === 'ar' ? 'تم ربط GitHub بنجاح!' : 'GitHub Connected!');
        saveStep(2);
        window.removeEventListener('message', handleMessage);
      }
    };
    window.addEventListener('message', handleMessage);
    fetch('/api/github/url')
      .then(r => r.json())
      .then(data => {
        if (data.url) window.open(data.url, 'github_oauth', 'width=600,height=700');
        else toast.error(data.error || 'Failed to get GitHub auth URL.');
      })
      .catch(e => toast.error('Network error: ' + e.message));
  };

  // ── Execution ─────────────────────────────────────────────────────────────
  const handleExecute = async () => {
    if (isExecuting) return;
    setIsExecuting(true);
    saveStep(4);
    setSyncing(true);
    try {
      setFetchStage('stars');
      toast.info(lang === 'ar' ? 'جاري جلب مستودعاتك...' : 'Fetching your GitHub Stars...');
      const rawRepos = await fetchStarredRepos(githubToken, (p) => { setProgress(p); setTotal(t => Math.max(t, p)); });
      if (!rawRepos?.length) throw new Error(lang === 'ar' ? 'لم يتم العثور على مستودعات.' : 'No starred repositories found.');

      setFetchStage('deep');
      toast.info(lang === 'ar' ? 'تحليل السياق العميق...' : 'Discovering deep architecture context...');
      setProgress(0);
      try {
        const { processDeepContextBatch } = await import('@/lib/github');
        await processDeepContextBatch(githubToken, (done, tot) => { setProgress(done); setTotal(tot); });
      } catch (e: any) {
        if (e.message === 'RATE_LIMIT_EXCEEDED') {
          toast.warning(lang === 'ar' ? 'تم الوصول لحد GitHub API. نكمل بما لدينا...' : 'GitHub rate limit hit. Continuing with available data...');
        } else throw e;
      }

      setFetchStage('ai');
      let markdownOutput = '';
      if (intent === 'backup') {
        toast.info(lang === 'ar' ? 'جاري توليد قاعدة المعرفة...' : 'Generating Knowledge Base...');
        const freshRepos = await db.repos.toArray();
        markdownOutput = generateMarkdownKB(freshRepos);
      } else {
        toast.info(lang === 'ar' ? 'المهندس المعماري يبني خارطة طريقك...' : 'Architect AI is building your roadmap...');
        const bestKey = cerebrasKey || sambanovaKey || groqKey || geminiKey || mistralKey || openRouterKey;
        const bestProvider = cerebrasKey ? 'cerebras' : sambanovaKey ? 'sambanova' : groqKey ? 'groq' :
          geminiKey ? 'gemini' : mistralKey ? 'mistral' : 'openrouter';
        const aiConfig = { provider: bestProvider as any, key: bestKey, modelAlias: 'smart' as const };
        const freshRepos = await db.repos.toArray();
        const filtered = await filterSemanticallyRelevantRepos(freshRepos, projectIdea, aiConfig);
        markdownOutput = await buildProjectRoadmap(projectIdea, filtered, aiConfig);
      }
      setRoadmapOutput(markdownOutput);

      if (driveToken) {
        toast.info(lang === 'ar' ? 'جاري الحفظ في Google Drive...' : 'Saving to Google Drive...');
        const drive = new GDriveManager(driveToken);
        const filename = intent === 'backup' ? 'GITHUB_STARS_KB.md' : 'ROADMAP_SPECIFICATIONS.md';
        await drive.uploadFileContent(filename, markdownOutput);
        toast.success(lang === 'ar' ? `تم الحفظ: ${filename}` : `Saved as ${filename} in Drive!`);
      }
      saveStep(5);
    } catch (e: any) {
      toast.error((lang === 'ar' ? 'خطأ: ' : 'Error: ') + e.message);
      saveStep(3);
    } finally {
      setSyncing(false);
      setIsExecuting(false);
    }
  };

  // ── Translations ──────────────────────────────────────────────────────────
  const t = {
    step0_title:        lang === 'en' ? 'Step 1: Authenticate'                    : 'الخطوة ١: التحقق والتسجيل',
    step0_desc:         lang === 'en' ? 'Sign in to link Google Drive for cloud saving. You can skip this step and save locally only.'
                                      : 'سجّل دخولك لربط Google Drive للحفظ السحابي. يمكنك تخطي هذه الخطوة والحفظ محلياً فقط.',
    step0_btn_google:   lang === 'en' ? 'Continue with Google'                    : 'المتابعة عبر جوجل',
    step0_btn_syncing:  lang === 'en' ? 'Connecting...'                           : 'جاري الاتصال...',
    step0_btn_skip:     lang === 'en' ? 'Skip — Save locally only'                : 'تخطي — الحفظ محلياً فقط',
    step0_why_title:    lang === 'en' ? 'Why Google Drive?'                       : 'لماذا Google Drive؟',
    step0_why_desc:     lang === 'en' ? 'We only request scoped access (drive.file) to save your generated files. Nothing else is read.'
                                      : 'نطلب فقط صلاحية محدودة (drive.file) لحفظ ملفاتك. لا نقرأ أي شيء آخر.',

    step1_title:        lang === 'en' ? 'Connect GitHub'                          : 'ربط حساب GitHub',
    step1_desc:         lang === 'en' ? 'We need read access to your starred repositories to build the knowledge base.'
                                      : 'نحتاج صلاحية قراءة مستودعاتك المفضّلة لبناء قاعدة المعرفة.',
    step1_btn_connect:  lang === 'en' ? 'Connect GitHub Account'                  : 'ربط حساب GitHub',
    step1_btn_continue: lang === 'en' ? 'Continue Setup'                          : 'متابعة الإعداد',
    step1_token_loaded: lang === 'en' ? 'Token loaded (ends in …'                 : 'تم تحميل المفتاح (ينتهي بـ …',

    step2_title:        lang === 'en' ? 'Configure & Choose Path'                 : 'الإعدادات وتحديد المسار',
    step2_desc:         lang === 'en' ? 'Add at least one AI provider key and select your goal.'
                                      : 'أضف مفتاح مزوّد AI واحد على الأقل وحدد هدفك.',
    step2_prov_title:   lang === 'en' ? 'AI Providers — Free & Unlimited'         : 'مزودو الذكاء الاصطناعي — مجاني وغير محدود',
    step2_prov_desc:    lang === 'en' ? 'Add multiple keys for load balancing. System auto-rotates on rate limits.'
                                      : 'أضف مفاتيح متعددة لتوزيع الأحمال. النظام يتبدّل تلقائياً عند الوصول للحدود.',
    step2_backup:       lang === 'en' ? 'Backup & Extract'                        : 'نسخ واستخراج فقط',
    step2_backup_desc:  lang === 'en' ? 'Compile all starred repos into a Markdown knowledge base.'
                                      : 'تجميع كل المستودعات في ملف Markdown ضخم.',
    step2_build:        lang === 'en' ? 'Build a Project'                         : 'بناء مشروع وهندسته',
    step2_build_desc:   lang === 'en' ? 'Describe an idea. AI finds relevant repos and builds a copy-paste roadmap.'
                                      : 'اشرح فكرتك، والنظام يبني خارطة طريق جاهزة للنسخ واللصق.',
    step2_idea_label:   lang === 'en' ? 'Describe your project idea in detail:'   : 'اشرح فكرة مشروعك بالتفصيل:',
    step2_idea_holder:  lang === 'en' ? 'I want to build a SaaS platform that...' : 'أريد بناء منصة تحتوي على...',
    step2_btn_back:     lang === 'en' ? 'Back'                                    : 'الرجوع',
    step2_btn_execute:  lang === 'en' ? 'Commence Operation'                      : 'بدء العملية العميقة',
    step2_btn_running:  lang === 'en' ? 'Running...'                              : 'جاري التنفيذ...',
    step2_no_key:       lang === 'en' ? 'Add at least one AI key above to proceed.'
                                      : 'أضف مفتاح AI واحد على الأقل للمتابعة.',

    step4_title:        lang === 'en' ? 'The Architect is working...'             : 'المهندس المعماري يعمل...',
    step4_desc:         lang === 'en' ? 'Fetching your GitHub graph and deeply analyzing source contexts.'
                                      : 'جاري جلب رسمك البياني من GitHub وتحليل سياق مصادرك بعمق.',
    step4_fetch:        lang === 'en' ? 'Fetching Stars'                          : 'جلب المستودعات',
    step4_deep:         lang === 'en' ? 'Deep Context Sync'                       : 'مزامنة السياق العميق',
    step4_ai:           lang === 'en' ? 'AI Orchestration'                        : 'تنظيم العقل المدبر',

    step5_title:        lang === 'en' ? 'System Output Ready'                     : 'مخرجات النظام جاهزة',
    step5_desc:         lang === 'en' ? (driveToken ? 'Synced to your Google Drive.' : 'Generated locally (no Drive connected).')
                                      : (driveToken ? 'تمت المزامنة مع Google Drive.' : 'تم التوليد محلياً (لا يوجد Drive مربوط).'),
    step5_btn_restart:  lang === 'en' ? 'Run Another Session'                     : 'تشغيل جلسة أخرى',

    resume_title:       lang === 'en' ? 'Incomplete session detected'             : 'تم اكتشاف جلسة غير مكتملة',
    resume_stage:       lang === 'en' ? 'Stage:'                                  : 'المرحلة:',
    resume_btn:         lang === 'en' ? 'Resume'                                  : 'استئناف',
    resume_dismiss:     lang === 'en' ? 'Dismiss'                                 : 'تجاهل',
  };

  // ── Provider Row Component ────────────────────────────────────────────────
  const ProviderRow = ({
    abbr, color, name, badge, value, onChange, placeholder, getKeyUrl,
  }: {
    abbr: string; color: string; name: string; badge?: string;
    value: string; onChange: (v: string) => void;
    placeholder: string; getKeyUrl?: string;
  }) => (
    <div className="flex items-center gap-3 bg-zinc-950 p-3 rounded-lg border border-zinc-800">
      <div className={`w-9 h-9 rounded flex items-center justify-center shrink-0 ${color}`}>
        <span className="text-xs font-bold">{abbr}</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex justify-between items-center mb-1">
          <span className="text-sm font-medium text-zinc-200 truncate">
            {name}
            {badge && <span className="text-xs text-zinc-500 ml-1.5">{badge}</span>}
          </span>
          {getKeyUrl && (
            <a href={getKeyUrl} target="_blank" rel="noreferrer"
              className="text-xs text-blue-400 hover:text-blue-300 hover:underline shrink-0 ml-2">
              Get Key ↗
            </a>
          )}
        </div>
        <Input
          type="password"
          value={value}
          onChange={e => { onChange(e.target.value); }}
          placeholder={placeholder}
          className="font-mono text-xs bg-black border-zinc-700 text-white h-7 placeholder:text-zinc-600 focus:border-zinc-500"
        />
      </div>
      {value && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
    </div>
  );

  // ── Step 0 ────────────────────────────────────────────────────────────────
  const renderStep0 = () => (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
      <Card className="max-w-xl mx-auto mt-20 border-zinc-800 bg-zinc-950/50 backdrop-blur-xl shadow-2xl">
        <CardHeader className="text-center pb-2">
          <div className="w-16 h-16 mx-auto mb-4 bg-emerald-500/10 rounded-full flex items-center justify-center">
            <ShieldCheck className="w-8 h-8 text-emerald-500" />
          </div>
          <CardTitle className="text-2xl font-medium text-white mb-2">{t.step0_title}</CardTitle>
          <CardDescription className="text-base text-zinc-400">{t.step0_desc}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 items-center p-8 pt-4">
          {/* Google Sign-in */}
          <Button
            onClick={handleGoogleLogin}
            disabled={syncing}
            size="lg"
            className="w-full font-medium text-white bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 hover:border-zinc-500 transition-colors"
          >
            {syncing ? (
              <span className="flex items-center gap-2">
                <Activity className="w-4 h-4 animate-spin" /> {t.step0_btn_syncing}
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Globe className="w-4 h-4" /> {t.step0_btn_google}
              </span>
            )}
          </Button>

          {/* ── SKIP BUTTON — fixes Firebase unauthorized-domain error ── */}
          <Button
            onClick={() => saveStep(1)}
            size="lg"
            className="w-full text-zinc-300 bg-transparent hover:bg-zinc-800 border border-zinc-700 hover:border-zinc-500 hover:text-white transition-colors"
          >
            <SkipForward className="w-4 h-4 mr-2" /> {t.step0_btn_skip}
          </Button>

          <div className="text-xs text-zinc-600 text-center mt-2 max-w-sm space-y-1">
            <p className="font-medium text-zinc-500">{t.step0_why_title}</p>
            <p>{t.step0_why_desc}</p>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );

  // ── Step 1 ────────────────────────────────────────────────────────────────
  const renderStep1 = () => (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
      <Card className="max-w-xl mx-auto mt-20 border-zinc-800 bg-zinc-950/50 backdrop-blur-xl">
        <CardHeader>
          <Github className="w-12 h-12 mb-4 text-zinc-100" />
          <CardTitle className="text-2xl text-white">{t.step1_title}</CardTitle>
          <CardDescription className="text-zinc-400">{t.step1_desc}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 p-6">
          {/* Direct Token Input — no OAuth popup needed */}
          <div className="flex flex-col gap-2">
            <Label className="text-zinc-300 text-sm font-medium">
              {lang === 'ar' ? 'أدخل GitHub Personal Access Token' : 'GitHub Personal Access Token'}
            </Label>
            <div className="flex gap-2 items-center">
              <Input
                type="password"
                value={githubToken}
                onChange={e => {
                  setGithubToken(e.target.value);
                  localStorage.setItem('githubToken', e.target.value);
                }}
                placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                className="font-mono text-sm bg-zinc-900 border-zinc-700 text-white placeholder:text-zinc-600 focus:border-blue-500 flex-1"
              />
              {githubToken && <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />}
            </div>
            <a
              href="https://github.com/settings/tokens/new?scopes=read:user,public_repo&description=StarKB"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-blue-400 hover:text-blue-300 hover:underline w-fit"
            >
              {lang === 'ar' ? '← أنشئ Token جديد على GitHub ↗' : '← Create a new token on GitHub ↗'}
            </a>
            <p className="text-xs text-zinc-600">
              {lang === 'ar'
                ? 'الصلاحيات المطلوبة: read:user, public_repo — لا نحتاج write أبداً'
                : 'Required scopes: read:user, public_repo — we never need write access'}
            </p>
          </div>

          {githubToken && (
            <div className="flex items-center gap-3 text-emerald-400 bg-emerald-950/30 p-3 rounded-lg border border-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="text-sm">
                {lang === 'ar' ? `Token محفوظ (…${githubToken.slice(-4)})` : `Token saved (…${githubToken.slice(-4)})`}
              </span>
            </div>
          )}
        </CardContent>
        {githubToken && (
          <CardFooter>
            <Button
              onClick={() => saveStep(2)}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors"
            >
              {t.step1_btn_continue}
            </Button>
          </CardFooter>
        )}
      </Card>
    </motion.div>
  );

  // ── Step 2 ────────────────────────────────────────────────────────────────
  const renderStep2 = () => (
    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}>
      <Card className="max-w-2xl mx-auto mt-10 border-zinc-800 bg-zinc-950/50 backdrop-blur-xl">
        <CardHeader>
          <CardTitle className="text-2xl text-white">{t.step2_title}</CardTitle>
          <CardDescription className="text-zinc-400">{t.step2_desc}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">

          {/* ── AI Providers ── */}
          <div className="space-y-3 bg-zinc-900/50 p-5 rounded-xl border border-zinc-800">
            <div className="mb-3">
              <Label className="text-white text-base font-medium">{t.step2_prov_title}</Label>
              <p className="text-xs text-zinc-500 mt-1">{t.step2_prov_desc}</p>
            </div>

            <p className="text-xs text-emerald-500 font-mono uppercase tracking-wider">🟢 Tier 1 — Truly Unlimited</p>
            <ProviderRow abbr="CB" color="bg-purple-500/15 text-purple-400" name="Cerebras" badge="(fastest — unlimited)"
              value={cerebrasKey} onChange={v => { setCerebrasKey(v); saveAiKeys({ cerebras: v }); }}
              placeholder="csk-..." getKeyUrl="https://cloud.cerebras.ai" />
            <ProviderRow abbr="SN" color="bg-red-500/15 text-red-400" name="SambaNova" badge="(unlimited free)"
              value={sambanovaKey} onChange={v => { setSambanovaKey(v); saveAiKeys({ sambanova: v }); }}
              placeholder="sn-..." getKeyUrl="https://cloud.sambanova.ai" />
            <ProviderRow abbr="GQ" color="bg-orange-500/15 text-orange-400" name="Groq" badge="(very fast)"
              value={groqKey} onChange={v => { setGroqKey(v); saveAiKeys({ groq: v }); }}
              placeholder="gsk_..." getKeyUrl="https://console.groq.com/keys" />

            <p className="text-xs text-blue-400 font-mono uppercase tracking-wider mt-2">🔵 Tier 2 — Generous Free Tier</p>
            <ProviderRow abbr="GM" color="bg-indigo-500/15 text-indigo-400" name="Google Gemini" badge="(recommended)"
              value={geminiKey} onChange={v => { setGeminiKey(v); saveAiKeys({ gemini: v }); }}
              placeholder="AIzaSy..." getKeyUrl="https://aistudio.google.com/app/apikey" />
            <ProviderRow abbr="MS" color="bg-sky-500/15 text-sky-400" name="Mistral AI"
              value={mistralKey} onChange={v => { setMistralKey(v); saveAiKeys({ mistral: v }); }}
              placeholder="..." getKeyUrl="https://console.mistral.ai" />
            <ProviderRow abbr="OR" color="bg-violet-500/15 text-violet-400" name="OpenRouter"
              value={openRouterKey} onChange={v => { setOpenRouterKey(v); saveAiKeys({ openRouter: v }); }}
              placeholder="sk-or-v1-..." getKeyUrl="https://openrouter.ai/keys" />
            <ProviderRow abbr="GH" color="bg-zinc-500/15 text-zinc-300" name="GitHub Models"
              value={githubModelsKey} onChange={v => { setGithubModelsKey(v); saveAiKeys({ githubModels: v }); }}
              placeholder="ghp_..." getKeyUrl="https://github.com/settings/tokens" />

            <p className="text-xs text-yellow-500 font-mono uppercase tracking-wider mt-2">🟡 Tier 3 — Free Credits</p>
            <ProviderRow abbr="CO" color="bg-teal-500/15 text-teal-400" name="Cohere"
              value={cohereKey} onChange={v => { setCohereKey(v); saveAiKeys({ cohere: v }); }}
              placeholder="..." getKeyUrl="https://dashboard.cohere.com/api-keys" />
            <ProviderRow abbr="FW" color="bg-pink-500/15 text-pink-400" name="Fireworks AI"
              value={fireworksKey} onChange={v => { setFireworksKey(v); saveAiKeys({ fireworks: v }); }}
              placeholder="fw_..." getKeyUrl="https://fireworks.ai/account/api-keys" />
            <ProviderRow abbr="TG" color="bg-cyan-500/15 text-cyan-400" name="Together AI"
              value={togetherKey} onChange={v => { setTogetherKey(v); saveAiKeys({ together: v }); }}
              placeholder="..." getKeyUrl="https://api.together.xyz/settings/api-keys" />

            {/* Status indicator */}
            <div className={`text-xs font-mono mt-2 p-2.5 rounded-lg flex items-center gap-2 ${
              hasAnyKey
                ? 'bg-emerald-950/30 text-emerald-400 border border-emerald-900/50'
                : 'bg-red-950/30 text-red-400 border border-red-900/50'
            }`}>
              {hasAnyKey
                ? <><CheckCircle2 className="w-3.5 h-3.5" /> {lang === 'en' ? 'Ready — AI provider configured.' : 'جاهز — تم إعداد مزوّد AI.'}</>
                : <><AlertCircle className="w-3.5 h-3.5" /> {t.step2_no_key}</>
              }
            </div>
          </div>

          {/* ── Path Selection ── */}
          <div className="grid grid-cols-2 gap-4">
            {[
              { id: 'backup' as const, icon: <HardDrive className="w-7 h-7 mb-3 text-zinc-300" />, title: t.step2_backup, desc: t.step2_backup_desc, active: 'border-emerald-500 bg-emerald-950/20' },
              { id: 'build'  as const, icon: <Activity  className="w-7 h-7 mb-3 text-zinc-300" />, title: t.step2_build,  desc: t.step2_build_desc,  active: 'border-blue-500 bg-blue-950/20' },
            ].map(opt => (
              <div
                key={opt.id}
                onClick={() => setIntent(opt.id)}
                className={`cursor-pointer border p-5 rounded-xl transition-all ${
                  intent === opt.id
                    ? opt.active
                    : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-600 hover:bg-zinc-800/50'
                }`}
              >
                {opt.icon}
                <h3 className="text-white font-medium mb-1 text-sm">{opt.title}</h3>
                <p className="text-xs text-zinc-500">{opt.desc}</p>
              </div>
            ))}
          </div>

          {intent === 'build' && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-2">
              <Label className="text-white text-sm">{t.step2_idea_label}</Label>
              <textarea
                className="w-full min-h-[100px] p-3 bg-zinc-950 border border-zinc-800 rounded-lg text-white text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 resize-none placeholder:text-zinc-600 outline-none transition-colors"
                placeholder={t.step2_idea_holder}
                value={projectIdea}
                onChange={e => setProjectIdea(e.target.value)}
              />
            </motion.div>
          )}
        </CardContent>

        <CardFooter className="flex justify-between border-t border-zinc-800 pt-5 gap-3">
          <Button
            onClick={() => saveStep(1)}
            className="text-zinc-400 bg-transparent hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 hover:border-zinc-500 transition-colors"
          >
            {t.step2_btn_back}
          </Button>
          <Button
            onClick={handleExecute}
            disabled={!hasAnyKey || isExecuting || (intent === 'build' && projectIdea.length < 10)}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {isExecuting ? (
              <span className="flex items-center gap-2">
                <Activity className="w-4 h-4 animate-spin" /> {t.step2_btn_running}
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Play className="w-4 h-4" /> {t.step2_btn_execute}
              </span>
            )}
          </Button>
        </CardFooter>
      </Card>
    </motion.div>
  );

  // ── Step 4: Running ───────────────────────────────────────────────────────
  const renderStep4 = () => (
    <div className="flex flex-col items-center justify-center py-20">
      <div className="w-16 h-16 border-4 border-zinc-800 border-t-emerald-500 rounded-full animate-spin mb-8" />
      <h2 className="text-2xl text-white font-medium mb-4">{t.step4_title}</h2>
      <p className="text-zinc-400 mb-8 max-w-md text-center">{t.step4_desc}</p>
      {total > 0 && (
        <div className="w-full max-w-md space-y-2">
          <div className="flex justify-between text-xs text-zinc-500 font-mono">
            <span>
              {fetchStage === 'stars' && t.step4_fetch}
              {fetchStage === 'deep'  && t.step4_deep}
              {fetchStage === 'ai'    && t.step4_ai}
            </span>
            {fetchStage !== 'ai' ? <span>{progress} / {total}</span> : <span>Processing...</span>}
          </div>
          <div className="w-full bg-zinc-800 rounded-full h-2">
            <div
              className="bg-emerald-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${Math.max(5, (progress / total) * 100)}%` }}
            />
          </div>
        </div>
      )}
      {agentLogs.length > 0 && (
        <div className="w-full max-w-2xl mt-6 bg-zinc-900/80 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-4 py-2 border-b border-zinc-800 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <span className="text-xs text-zinc-400 font-mono">
              {lang === 'ar' ? 'سجل نشاط الوكلاء' : 'Agent Activity Log'}
            </span>
          </div>
          <ScrollArea className="h-40 p-3">
            {agentLogs.slice(-20).map((log, i) => (
              <div key={i} className={`text-xs font-mono mb-1 ${
                log.type === 'success' ? 'text-emerald-400' :
                log.type === 'error'   ? 'text-red-400'     :
                log.type === 'warning' ? 'text-yellow-400'  : 'text-zinc-400'
              }`}>
                <span className="text-zinc-600">[{log.agent}]</span> {log.msg}
              </div>
            ))}
          </ScrollArea>
        </div>
      )}
    </div>
  );

  // ── Step 5: Output ────────────────────────────────────────────────────────
  const renderStep5 = () => (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-5xl mx-auto mt-6 border border-zinc-800 bg-zinc-950/50 backdrop-blur-xl rounded-xl overflow-hidden shadow-2xl"
    >
      <div className="p-6 bg-zinc-900/50 border-b border-zinc-800 flex justify-between items-center">
        <div>
          <h2 className="text-xl text-white font-medium">{t.step5_title}</h2>
          <p className="text-sm text-emerald-400 mt-1">{t.step5_desc}</p>
        </div>
        <Button
          onClick={() => saveStep(2)}
          className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 hover:border-zinc-500 transition-colors"
        >
          {t.step5_btn_restart}
        </Button>
      </div>
      <ScrollArea className="h-[70vh] w-full p-8 font-mono text-sm text-zinc-300 bg-zinc-950">
        <pre className="whitespace-pre-wrap">{roadmapOutput}</pre>
      </ScrollArea>
    </motion.div>
  );

  // ── Main Render ───────────────────────────────────────────────────────────
  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="container relative z-10 mx-auto px-4 py-8">

      {/* ── Language Toggle ── */}
      <div className="fixed top-4 right-4 z-50">
        <button
          onClick={toggleLang}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 hover:border-zinc-500 hover:bg-zinc-800 transition-colors"
          title={lang === 'en' ? 'Switch to Arabic' : 'Switch to English'}
        >
          <Languages className="w-3.5 h-3.5 text-zinc-400" />
          <span className={`text-xs font-semibold transition-colors ${lang === 'en' ? 'text-white' : 'text-zinc-500'}`}>EN</span>
          <span className="text-zinc-600 text-xs">|</span>
          <span className={`text-xs font-semibold transition-colors ${lang === 'ar' ? 'text-white' : 'text-zinc-500'}`}>عربي</span>
        </button>
      </div>

      {/* ── Resume Session Banner ── */}
      {resumeSession && step <= 2 && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 p-4 bg-amber-950/40 border border-amber-700/50 rounded-xl flex items-center justify-between gap-4"
        >
          <div>
            <p className="text-amber-300 text-sm font-medium">⚡ {t.resume_title}</p>
            <p className="text-amber-600 text-xs mt-1">
              {t.resume_stage} <span className="font-mono">{resumeSession.stage}</span>
              {' — '}{new Date(resumeSession.savedAt).toLocaleString()}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <Button
              size="sm"
              onClick={() => { saveStep(2); setResumeSession(null); }}
              className="bg-amber-700 hover:bg-amber-600 text-white text-xs transition-colors"
            >
              {t.resume_btn}
            </Button>
            <Button
              size="sm"
              onClick={() => { localStorage.removeItem('orchestrator_progress'); setResumeSession(null); }}
              className="text-zinc-400 bg-transparent hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 text-xs transition-colors"
            >
              {t.resume_dismiss}
            </Button>
          </div>
        </motion.div>
      )}

      <AnimatePresence mode="wait">
        {step === 0 && renderStep0()}
        {step === 1 && renderStep1()}
        {(step === 2 || step === 3) && renderStep2()}
        {step === 4 && renderStep4()}
        {step === 5 && renderStep5()}
      </AnimatePresence>
    </div>
  );
}
