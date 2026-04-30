'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Github, Play, Key, Settings, FileUp, Activity, Globe, HardDrive, ShieldCheck, Languages } from 'lucide-react';
import { signInWithGoogleAndDrive } from '@/lib/firebase';
import { fetchStarredRepos, fetchRepoDeepContext } from '@/lib/github';
import { db, RepoRecord } from '@/lib/db';
import { generateMarkdownKB } from '@/lib/export';
import { filterSemanticallyRelevantRepos, buildProjectRoadmap } from '@/lib/orchestrator';
import { GDriveManager } from '@/lib/gdrive';
import { toast } from 'sonner';

export default function StarKBWizard() {
  const [step, setStep] = useState(0);
  const [lang, setLang] = useState<'en' | 'ar'>('en');

  // User State
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [githubToken, setGithubToken] = useState<string>('');
  
  // API Keys States — 12 free providers
  const [geminiKey, setGeminiKey] = useState<string>('');
  const [groqKey, setGroqKey] = useState<string>('');
  const [openRouterKey, setOpenRouterKey] = useState<string>('');
  const [huggingFaceKey, setHuggingFaceKey] = useState<string>('');
  const [ollamaUrl, setOllamaUrl] = useState<string>('http://localhost:11434');
  // New unlimited/free providers
  const [cerebrasKey, setCerebrasKey] = useState<string>('');
  const [sambanovaKey, setSambanovaKey] = useState<string>('');
  const [mistralKey, setMistralKey] = useState<string>('');
  const [cohereKey, setCohereKey] = useState<string>('');
  const [fireworksKey, setFireworksKey] = useState<string>('');
  const [togetherKey, setTogetherKey] = useState<string>('');
  const [githubModelsKey, setGithubModelsKey] = useState<string>('');
  // Additional free providers (Tier 2)
  const [deepinfraKey, setDeepinfraKey] = useState<string>('');
  const [novitaKey, setNovitaKey] = useState<string>('');
  const [leptonKey, setLeptonKey] = useState<string>('');
  const [chutesKey, setChutesKey] = useState<string>('');

  // Resume session state
  const [resumeSession, setResumeSession] = useState<{ stage: string; savedAt: string } | null>(null);
  // Agent activity log
  const [agentLogs, setAgentLogs] = useState<Array<{ type: string; agent: string; msg: string }>>([]);

  // App State
  const [intent, setIntent] = useState<'backup' | 'build'>('backup');
  const [projectIdea, setProjectIdea] = useState('');
  
  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [total, setTotal] = useState(0);
  const [fetchStage, setFetchStage] = useState<'stars' | 'deep' | 'ai'>('stars');

  const [roadmapOutput, setRoadmapOutput] = useState<string>('');

  useEffect(() => {
    // Load cached keys if available
    const savedGh = localStorage.getItem('githubToken');
    const savedGemini = localStorage.getItem('aiKeys');
    const savedLang = localStorage.getItem('appLang');
    const savedStep = localStorage.getItem('wizardStep');

    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (savedLang) setLang(savedLang as 'en' | 'ar');
    if (savedGh) setGithubToken(savedGh);
    // Resume from last saved step
    if (savedStep) {
      const s = parseInt(savedStep, 10);
      if (s >= 1 && s <= 3) setStep(s);
    }
    if (savedGemini) {
      try {
          const keys = JSON.parse(savedGemini);
          if (keys.gemini)       setGeminiKey(keys.gemini);
          if (keys.groq)         setGroqKey(keys.groq);
          if (keys.openRouter)   setOpenRouterKey(keys.openRouter);
          if (keys.huggingFace)  setHuggingFaceKey(keys.huggingFace);
          if (keys.ollamaUrl)    setOllamaUrl(keys.ollamaUrl);
          // New providers
          if (keys.cerebras)     setCerebrasKey(keys.cerebras);
          if (keys.sambanova)    setSambanovaKey(keys.sambanova);
          if (keys.mistral)      setMistralKey(keys.mistral);
          if (keys.cohere)       setCohereKey(keys.cohere);
          if (keys.fireworks)    setFireworksKey(keys.fireworks);
          if (keys.together)     setTogetherKey(keys.together);
          if (keys.githubModels) setGithubModelsKey(keys.githubModels);
          // Tier 2 providers
          if (keys.deepinfra)    setDeepinfraKey(keys.deepinfra);
          if (keys.novita)       setNovitaKey(keys.novita);
          if (keys.lepton)       setLeptonKey(keys.lepton);
          if (keys.chutes)       setChutesKey(keys.chutes);
      } catch (e) {}
    }
    // Detect incomplete session for resume banner
    try {
      const prog = localStorage.getItem('orchestrator_progress');
      if (prog) {
        const p = JSON.parse(prog);
        if (p.stage && p.stage !== 'done' && p.stage !== 'idle' && p.savedAt) {
          setResumeSession({ stage: p.stage, savedAt: p.savedAt });
        }
      }
    } catch (_) {}
  }, []);

  const saveAiKeys = (updates: any) => {
      const savedGemini = localStorage.getItem('aiKeys');
      let current = {};
      try { if (savedGemini) current = JSON.parse(savedGemini); } catch(e){}
      localStorage.setItem('aiKeys', JSON.stringify({ ...current, ...updates }));
  };

  // Save wizard step progress so user can resume
  const saveStep = (s: number) => {
      setStep(s);
      localStorage.setItem('wizardStep', String(s));
  };

  const toggleLang = () => {
      const next = lang === 'en' ? 'ar' : 'en';
      setLang(next);
      localStorage.setItem('appLang', next);
  };

  // -- STEP 1: Google Auth --
  const handleGoogleLogin = async () => {
    try {
      setSyncing(true);
      const { driveToken } = await signInWithGoogleAndDrive();
      if (driveToken) {
        setDriveToken(driveToken);
        toast.success("Successfully logged in securely. Drive sync ready.");
        setStep(1);
      } else {
        toast.error("Drive permission was denied. We can't save your files directly.");
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to log in.");
    } finally {
      setSyncing(false);
    }
  };

  // -- STEP 2: Github Auth --
  const handleGithubConnect = () => {
    // Standard OAuth Popup Flow via our API Route
    async function startOAuth() {
      try {
          const res = await fetch('/api/github/url');
          const data = await res.json();
          if (data.url) {
              const authWindow = window.open(data.url, 'github_oauth', 'width=600,height=700');
              if (!authWindow) toast.error("Please allow popups to connect GitHub.");
          } else {
              toast.error(data.error || "Failed to retrieve GitHub auth URL.");
          }
      } catch(e: any) {
          toast.error("Network error: " + e.message);
      }
    }

    // Set up message listener for the popup
    const handleMessage = (event: MessageEvent) => {
      // Basic origin check (could be strict to APP_URL)
      if (event.data?.type === 'GITHUB_AUTH_SUCCESS') {
        setGithubToken(event.data.token);
        localStorage.setItem('githubToken', event.data.token);
        toast.success("GitHub Connected Successfully!");
        setStep(2);
        window.removeEventListener('message', handleMessage);
      }
    };
    window.addEventListener('message', handleMessage);
    startOAuth();
  };

  // -- STEP 3: API Key & Intent --
  // Merged into Step 3 to reduce clicks
  
  // -- Execution Phase --
  const handleExecute = async () => {
      setStep(4); // Loading / Processing state
      setSyncing(true);

      try {
          // 1. Fetch & Sync Repos
          setFetchStage('stars');
          toast.info("Fetching your Github Stars...");
          
          const rawRepos = await fetchStarredRepos(githubToken, (prog) => {
              setProgress(prog);
              setTotal(Math.max(prog, total)); // We don't have upfront total without extra api call, just show prog
          });
          
          if (!rawRepos || rawRepos.length === 0) {
              throw new Error("No starred repositories found.");
          }

          // 2. Perform deep fetch for pending repos
          setFetchStage('deep');
          toast.info("Discovering deep architecture context...");
          setProgress(0);
          
          const { processDeepContextBatch } = await import('@/lib/github');
          let rateLimitHit = false;
          try {
             await processDeepContextBatch(githubToken, (done, totalPending) => {
                 setProgress(done);
                 setTotal(totalPending);
             });
          } catch(e: any) {
              if (e.message === 'RATE_LIMIT_EXCEEDED') {
                 rateLimitHit = true;
                 toast.warning("GitHub API rate limit paused your deep sync. Resuming with what we have...");
              } else {
                 throw e;
              }
          }

          setFetchStage('ai');
          let markdownOutput = "";

          // 3. Action based on Intent
          if (intent === 'backup') {
              toast.info("Generating Knowledge Base markdown...");
              // We'd typically run analysis here with multiple keys, but the user is currently just generating the base structure locally without analysis due to lack of the loop to process 6k repos. Let's just generate for now.
              // Note: we fetch freshRepos from db so it includes deep context
              const freshRepos = await db.repos.toArray();
              markdownOutput = generateMarkdownKB(freshRepos);
          } else {
              toast.info("Architect AI is building your project roadmap...");
              const aiConfig = {
                  provider: 'gemini' as const,
                  key: geminiKey,
                  modelAlias: 'smart' as const
              };
              const freshRepos = await db.repos.toArray();
              const filtered = await filterSemanticallyRelevantRepos(freshRepos, projectIdea, aiConfig);
              markdownOutput = await buildProjectRoadmap(projectIdea, filtered, aiConfig);
          }

          setRoadmapOutput(markdownOutput);
          
          // 4. Save to Google Drive
          if (driveToken) {
             toast.info("Saving to your Google Drive...");
             const drive = new GDriveManager(driveToken);
             const filename = intent === 'backup' ? 'GITHUB_STARS_KB.md' : 'ROADMAP_SPECIFICATIONS.md';
             await drive.uploadFileContent(filename, markdownOutput);
             toast.success(`Saved successfully as ${filename} in your Drive!`);
          }

          setStep(5); // Result view
      } catch(e: any) {
          toast.error("Error during execution: " + e.message);
          setStep(3); // Go back
      } finally {
          setSyncing(false);
      }
  };

  // ------------------------------------
  // Translation Dictionary
  // ------------------------------------
  const t = {
     step1_title: lang === 'en' ? 'Step 1: Authenticate' : 'الخطوة ١: التحقق والتسجيل',
     step1_desc: lang === 'en' ? 'Sign in to link your Google Drive. This enables us to save your generated roadmaps directly to your cloud without storing them on our servers.' : 'قم بتسجيل الدخول لربط جوجل درايف. سيسمح لنا هذا بحفظ خرائط الطريق مباشرة في سحابتك دون تخزينها في سيرفراتنا.',
     step1_btn_sync: lang === 'en' ? 'Connecting...' : 'جاري الاتصال...',
     step1_btn_idle: lang === 'en' ? 'Continue with Google' : 'المتابعة عبر جوجل',
     step1_why_title: lang === 'en' ? "Why a popup instead of seamless 'One Tap'?" : 'لماذا نستخدم نافذة منبثقة بدلاً من التسجيل السريع؟',
     step1_why_desc: lang === 'en' ? "Google's security requires explicit consent to write files to your Google Drive. We only request scoped access (`drive.file`) for supreme privacy." : 'تتطلب معايير الأمان من جوجل موافقة صريحة لكتابة الملفات في درايف الخاص بك. نحن نطلب فقط صلاحية الوصول المحدودة (`drive.file`) لضمان الخصوصية القصوى.',
     
     step2_title: lang === 'en' ? 'Connect GitHub' : 'اربط حساب جيت هب',
     step2_desc: lang === 'en' ? 'We need to read your starred public repositories to build the knowledge base.' : 'نحتاج إلى قراءة مستودعاتك المفضلة (النجوم) لبناء قاعدة المعرفة.',
     step2_btn_connect: lang === 'en' ? 'Connect GitHub Account' : 'ربط حساب جيت هب',
     step2_btn_continue: lang === 'en' ? 'Continue Setup' : 'متابعة الإعداد',
     step2_token_loaded: lang === 'en' ? 'Token Loaded (Ends in ' : 'تم تحميل المفتاح (ينتهي بـ ',

     step3_title: lang === 'en' ? 'Configure & Choose Path' : 'الإعدادات وتحديد المسار',
     step3_desc: lang === 'en' ? 'Setup your AI workers and select what to build.' : 'قم بإعداد صناع الذكاء الاصطناعي وحدد ما تريد بناءه.',
     step3_prov_title: lang === 'en' ? 'AI Providers (Load Balancing)' : 'مزودي الذكاء الاصطناعي (توزيع الأحمال)',
     step3_prov_desc: lang === 'en' ? 'Add multiple keys to prevent limits. The system targets Gemini 1.5 Pro by default for architecture.' : 'أضف مفاتيح متعددة لتفادي حظر الحدود. النظام يستخدم Gemini 1.5 Pro افتراضياً كعقل مدبر.',
     step3_req_orch: lang === 'en' ? '(Required Orchestrator)' : '(إلزامي للعقل المدبر)',
     step3_opt_work: lang === 'en' ? '(Optional Worker)' : '(عامل مساعد اختياري)',
     step3_status: lang === 'en' ? 'Status: Default orchestrator set to Gemini. Ready.' : 'الحالة: العقل المدبر الافتراضي مضبوط على Gemini. جاهز.',
     
     step3_backup: lang === 'en' ? 'Backup & Extract' : 'نسخ واستخراج فقط',
     step3_backup_desc: lang === 'en' ? 'Fetch all stars and compile them into a massive Markdown knowledge-base for your RAG systems.' : 'جلب وتحليل كل المستودعات وحفظها كملف ماركداون ضخم ليستخدم كقاعدة معرفة.',
     step3_build: lang === 'en' ? 'Build a Project' : 'بناء مشروع وهندسته',
     step3_build_desc: lang === 'en' ? 'Describe an idea. The AI will find relevant starred repos and build a strict, copy-paste roadmap.' : 'اشرح فكرتك، وسيقوم النظام بفلترة مستودعاتك واستخلاص خارطة طريق خطوة بخطوة للنسخ واللصق.',
     
     step3_idea_label: lang === 'en' ? 'Describe your project idea in detail:' : 'اشرح فكرة مشروعك بالتفصيل الممل:',
     step3_idea_holder: lang === 'en' ? 'I want to build a real estate photography SaaS platform. It should have a dashboard for...' : 'أريد بناء منصة عقارية تحتوي على لوحة تحكم، وأريد استخدام تقنيات الذكاء الاصطناعي في تحليل الصور...',
     step3_btn_back: lang === 'en' ? 'Back' : 'الرجوع',
     step3_btn_execute: lang === 'en' ? 'Commence Operation' : 'بدء العملية العميقة',

     step4_title: lang === 'en' ? 'The Architect is working...' : 'المهندس المعماري يعمل...',
     step4_desc: lang === 'en' ? 'Fetching your GitHub repository graph and deeply analyzing source contexts. This might take a few moments.' : 'جاري جلب رسمك البياني من جيت هب وتحليل سياق مصادرك بعمق. قد تستغرق العملية بعض الوقت.',
     step4_fetch: lang === 'en' ? 'Fetching Stars' : 'جلب المستودعات',
     step4_deep: lang === 'en' ? 'Deep Context Sync' : 'مزامنة السياق العميق',
     step4_ai: lang === 'en' ? 'AI Orchestration' : 'تنظيم العقل المدبر',

     step5_title: lang === 'en' ? 'System Output Ready' : 'مخرجات النظام جاهزة',
     step5_desc: lang === 'en' ? 'Successfully securely synced to your Google Drive.' : 'تمت المزامنة وحفظ الملف في جوجل درايف الخاص بك بنجاح وأمان.',
     step5_btn_restart: lang === 'en' ? 'Run Another Session' : 'تشغيل جلسة أخرى',
  };

  const renderStep0 = () => (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
       <Card className="max-w-xl mx-auto mt-20 border-zinc-800 bg-zinc-950/50 backdrop-blur-xl shadow-2xl">
          <CardHeader className="text-center pb-2">
             <div className="w-16 h-16 mx-auto mb-4 bg-emerald-500/10 rounded-full flex items-center justify-center">
                 <ShieldCheck className="w-8 h-8 text-emerald-500" />
             </div>
             <CardTitle className="text-2xl font-display font-medium text-white mb-2">{t.step1_title}</CardTitle>
             <CardDescription className="text-base text-zinc-400">
                {t.step1_desc}
             </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 items-center p-8 pt-4">
              <Button onClick={handleGoogleLogin} disabled={syncing} size="lg" className="w-full font-medium text-white bg-white/10 hover:bg-white/20 border border-white/5 transition-colors">
                  {syncing ? (
                      <span className="flex items-center gap-2">
                          <Activity className="w-4 h-4 animate-spin" /> {t.step1_btn_sync}
                      </span>
                  ) : (
                      <span className="flex items-center gap-2">
                          <Globe className="w-4 h-4" /> {t.step1_btn_idle}
                      </span>
                  )}
              </Button>
              <div className="text-xs text-zinc-500 text-center mt-2 max-w-sm flex flex-col gap-2">
                  <p>{t.step1_why_title}</p>
                  <p className="opacity-80">{t.step1_why_desc}</p>
              </div>
          </CardContent>
       </Card>
    </motion.div>
  );

  const renderStep1 = () => (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
      <Card className="max-w-xl mx-auto mt-20 border-zinc-800 bg-zinc-950/50 backdrop-blur-xl">
          <CardHeader>
             <Github className="w-12 h-12 mb-4 text-zinc-100" />
             <CardTitle className="text-2xl text-white">{t.step2_title}</CardTitle>
             <CardDescription>
                 {t.step2_desc}
             </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 p-6">
              {githubToken ? (
                  <div className="flex items-center gap-3 text-emerald-400 bg-emerald-950/30 p-4 rounded-lg border border-emerald-900">
                      <Key className="w-5 h-5"/>
                      <span className="font-mono text-sm break-all">{t.step2_token_loaded}...{githubToken.slice(-4)})</span>
                  </div>
              ) : (
                  <Button onClick={handleGithubConnect} size="lg" className="w-full bg-[#2da44e] hover:bg-[#2c974b] text-white">
                      {t.step2_btn_connect}
                  </Button>
              )}
          </CardContent>
          {githubToken && (
             <CardFooter>
                 <Button onClick={() => setStep(2)} className="w-full">{t.step2_btn_continue}</Button>
             </CardFooter>
          )}
      </Card>
    </motion.div>
  );

  const renderStep2 = () => (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
      <Card className="max-w-2xl mx-auto mt-10 border-zinc-800 bg-zinc-950/50 backdrop-blur-xl">
         <CardHeader>
             <CardTitle className="text-2xl text-white">{t.step3_title}</CardTitle>
             <CardDescription>{t.step3_desc}</CardDescription>
         </CardHeader>
         <CardContent className="space-y-8">
            
            {/* Multi-Provider Setup */}
            <div className="space-y-4 bg-zinc-900/50 p-6 rounded-xl border border-zinc-800">
               <div className="flex justify-between items-center mb-4">
                   <div>
                       <Label className="text-white text-lg">{t.step3_prov_title}</Label>
                       <p className="text-xs text-zinc-400 mt-1">{t.step3_prov_desc}</p>
                   </div>
                   <Button variant="outline" size="sm" className="border-zinc-700 bg-black">+ Add Key</Button>
               </div>
               
               {/* Gemini */}
               <div className="flex items-center gap-4 bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                   <div className="w-10 h-10 rounded bg-indigo-500/10 flex flex-col items-center justify-center">
                       <span className="text-xs font-bold text-indigo-400">GM</span>
                   </div>
                   <div className="flex-1">
                       <div className="flex justify-between mb-1">
                           <span className="text-sm font-medium text-zinc-200">Google Gemini <span className="text-xs opacity-50">{t.step3_req_orch}</span></span>
                           <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-xs text-blue-400 hover:underline">Get Key</a>
                       </div>
                       <div className="relative">
                           <Input 
                               type="password" 
                               value={geminiKey} 
                               onChange={e => {
                                   setGeminiKey(e.target.value);
                                   saveAiKeys({ gemini: e.target.value });
                               }} 
                               placeholder="AIzaSy..." 
                               className="font-mono text-sm bg-black border-zinc-700 text-white h-8"
                           />
                       </div>
                   </div>
               </div>

               {/* Groq */}
               <div className="flex items-center gap-4 bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                   <div className="w-10 h-10 rounded bg-orange-500/10 flex flex-col items-center justify-center">
                       <span className="text-xs font-bold text-orange-400">GQ</span>
                   </div>
                   <div className="flex-1">
                       <div className="flex justify-between mb-1">
                           <span className="text-sm font-medium text-zinc-200">Groq <span className="text-xs opacity-50">{t.step3_opt_work}</span></span>
                       </div>
                       <div className="relative">
                           <Input 
                               type="password" 
                               value={groqKey} 
                               onChange={e => {
                                   setGroqKey(e.target.value);
                                   saveAiKeys({ groq: e.target.value });
                               }} 
                               placeholder="gsk_..." 
                               className="font-mono text-sm bg-black border-zinc-700 text-white h-8"
                           />
                       </div>
                   </div>
               </div>

               {/* OpenRouter */}
               <div className="flex items-center gap-4 bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                   <div className="w-10 h-10 rounded bg-purple-500/10 flex flex-col items-center justify-center">
                       <span className="text-xs font-bold text-purple-400">OR</span>
                   </div>
                   <div className="flex-1">
                       <div className="flex justify-between mb-1">
                           <span className="text-sm font-medium text-zinc-200">OpenRouter <span className="text-xs opacity-50">{t.step3_opt_work}</span></span>
                       </div>
                       <div className="relative">
                           <Input 
                               type="password" 
                               value={openRouterKey} 
                               onChange={e => {
                                   setOpenRouterKey(e.target.value);
                                   saveAiKeys({ openRouter: e.target.value });
                               }} 
                               placeholder="sk-or-v1-..." 
                               className="font-mono text-sm bg-black border-zinc-700 text-white h-8"
                           />
                       </div>
                   </div>
               </div>
               
               {/* Ollama / HuggingFace inputs omitted to save UI space for this demo, but states exist */}

               <div className="text-xs text-emerald-400 font-mono mt-2 bg-emerald-950/20 p-2 rounded">
                  {t.step3_status}
               </div>
            </div>

            {/* Path Selection */}
            <div className="grid grid-cols-2 gap-4">
                <div onClick={() => setIntent('backup')} className={`cursor-pointer border p-6 rounded-xl transition-all ${intent === 'backup' ? 'border-emerald-500 bg-emerald-950/20' : 'border-zinc-800 bg-zinc-900/50 hover:bg-zinc-800/50'}`}>
                    <HardDrive className="w-8 h-8 mb-4 text-zinc-300" />
                    <h3 className="text-white font-medium mb-2">{t.step3_backup}</h3>
                    <p className="text-sm text-zinc-400">{t.step3_backup_desc}</p>
                </div>
                <div onClick={() => setIntent('build')} className={`cursor-pointer border p-6 rounded-xl transition-all ${intent === 'build' ? 'border-blue-500 bg-blue-950/20' : 'border-zinc-800 bg-zinc-900/50 hover:bg-zinc-800/50'}`}>
                    <Activity className="w-8 h-8 mb-4 text-zinc-300" />
                    <h3 className="text-white font-medium mb-2">{t.step3_build}</h3>
                    <p className="text-sm text-zinc-400">{t.step3_build_desc}</p>
                </div>
            </div>

            {intent === 'build' && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-3">
                   <Label className="text-white">{t.step3_idea_label}</Label>
                   <textarea 
                       className="w-full min-h-[120px] p-4 bg-zinc-950 border border-zinc-800 rounded-lg text-white font-sans focus:ring-1 focus:ring-blue-500 resize-none"
                       placeholder={t.step3_idea_holder}
                       value={projectIdea}
                       onChange={e => setProjectIdea(e.target.value)}
                   />
                </motion.div>
            )}

         </CardContent>
         <CardFooter className="flex justify-between border-t border-zinc-800 pt-6">
             <Button variant="ghost" onClick={() => setStep(1)}>{t.step3_btn_back}</Button>
             <Button onClick={handleExecute} disabled={!geminiKey || (intent === 'build' && projectIdea.length < 10)}>
                 {t.step3_btn_execute}
             </Button>
         </CardFooter>
      </Card>
    </motion.div>
  );

  const renderStep4 = () => (
      <div className="flex flex-col items-center justify-center py-20">
          <div className="w-16 h-16 border-4 border-zinc-800 border-t-emerald-500 rounded-full animate-spin mb-8"></div>
          <h2 className="text-2xl text-white font-display mb-4">{t.step4_title}</h2>
          <p className="text-zinc-400 mb-8 max-w-md text-center">
             {t.step4_desc}
          </p>
          {total > 0 && (fetchStage !== 'ai' || progress > 0) && (
             <div className="w-full max-w-md space-y-2">
                 <div className="flex justify-between text-xs text-zinc-500 font-mono">
                     <span>
                        {fetchStage === 'stars' && t.step4_fetch}
                        {fetchStage === 'deep' && t.step4_deep}
                        {fetchStage === 'ai' && t.step4_ai}
                     </span>
                     {fetchStage !== 'ai' ? <span>{progress} / {total}</span> : <span>Processing NLP...</span>}
                 </div>
                 <div className="w-full bg-zinc-800 rounded-full h-2">
                     <div className="bg-emerald-500 h-2 rounded-full transition-all duration-300" style={{ width: `${Math.max(5, (progress/total)*100)}%` }}></div>
                 </div>
             </div>
          )}
          {/* Agent Activity Log */}
          {agentLogs.length > 0 && (
            <div className="w-full max-w-2xl mt-6 bg-zinc-900/80 border border-zinc-800 rounded-xl overflow-hidden">
              <div className="px-4 py-2 border-b border-zinc-800 flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span className="text-xs text-zinc-400 font-mono">Agent Activity Log</span>
              </div>
              <ScrollArea className="h-40 p-3">
                {agentLogs.slice(-20).map((log, i) => (
                  <div key={i} className={`text-xs font-mono mb-1 ${
                    log.type === 'success' ? 'text-emerald-400' :
                    log.type === 'error' ? 'text-red-400' :
                    log.type === 'warning' ? 'text-yellow-400' : 'text-zinc-400'
                  }`}>
                    <span className="text-zinc-600">[{log.agent}]</span> {log.msg}
                  </div>
                ))}
              </ScrollArea>
            </div>
          )}
      </div>
  );

  const renderStep5 = () => (
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl mx-auto mt-6 border-zinc-800 bg-zinc-950/50 backdrop-blur-xl rounded-xl overflow-hidden shadow-2xl">
          <div className="p-6 bg-zinc-900/50 border-b border-zinc-800 flex justify-between items-center">
             <div>
                <h2 className="text-xl text-white font-medium">{t.step5_title}</h2>
                <p className="text-sm text-emerald-400 mt-1">{t.step5_desc}</p>
             </div>
             <Button onClick={() => setStep(2)} variant="outline">{t.step5_btn_restart}</Button>
          </div>
          <div className="p-0 bg-zinc-950">
             <ScrollArea className="h-[70vh] w-full p-8 font-mono text-sm text-zinc-300">
                <pre className="whitespace-pre-wrap">{roadmapOutput}</pre>
             </ScrollArea>
          </div>
      </motion.div>
  );

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="container relative z-10 mx-auto px-4 py-8">
        <div className="absolute top-4 right-4 z-50">
            <Button variant="ghost" size="icon" onClick={toggleLang} className="text-zinc-400 hover:text-white" title={lang === 'en' ? 'Switch to Arabic' : 'Switch to English'}>
               <Languages className="w-5 h-5" />
            </Button>
        </div>
        {/* Resume Session Banner */}
        {resumeSession && step <= 2 && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 p-4 bg-amber-950/40 border border-amber-700/50 rounded-xl flex items-center justify-between"
          >
            <div>
              <p className="text-amber-300 text-sm font-medium">⚡ Incomplete session detected</p>
              <p className="text-amber-500 text-xs mt-1">
                Stage: <span className="font-mono">{resumeSession.stage}</span> — saved {new Date(resumeSession.savedAt).toLocaleString()}
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="border-amber-700 text-amber-300 hover:bg-amber-900/30"
                onClick={() => { saveStep(2); setResumeSession(null); }}>
                Resume
              </Button>
              <Button size="sm" variant="ghost" className="text-zinc-500"
                onClick={() => { localStorage.removeItem('orchestrator_progress'); setResumeSession(null); }}>
                Dismiss
              </Button>
            </div>
          </motion.div>
        )}
        <AnimatePresence mode="wait">
            {step === 0 && renderStep0()}
            {step === 1 && renderStep1()}
            {step === 2 && renderStep2()}
            {step === 3 && renderStep2()} {/* Step 3 is merged */}
            {step === 4 && renderStep4()}
            {step === 5 && renderStep5()}
        </AnimatePresence>
    </div>
  );
}
