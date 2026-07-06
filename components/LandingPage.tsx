'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Github, HardDrive, Cpu, ShieldCheck, ArrowRight, Languages } from 'lucide-react';

interface LandingPageProps {
  onStart: () => void;
}

export default function LandingPage({ onStart }: LandingPageProps) {
  const [lang, setLang] = useState<'en' | 'ar'>('en');

  useEffect(() => {
     const savedLang = localStorage.getItem('appLang');
     // eslint-disable-next-line react-hooks/set-state-in-effect
     if (savedLang) setLang(savedLang as 'en' | 'ar');
  }, []);

  const toggleLang = () => {
      const next = lang === 'en' ? 'ar' : 'en';
      setLang(next);
      localStorage.setItem('appLang', next);
  };

  const t = {
     nav_signin: lang === 'en' ? 'Sign In' : 'تسجيل الدخول',
     hero_badge: lang === 'en' ? 'v2.0 Orchestrator Live' : 'الإصدار ٢.٠ متاح الآن',
     hero_title_1: lang === 'en' ? 'Transform Your GitHub Stars \n Into ' : 'حوّل نجمات حسابك في جيت هب \n إلى ',
     hero_title_2: lang === 'en' ? 'Actionable Architecture.' : 'معمارية قابلة للتنفيذ.',
     hero_desc: lang === 'en' ? 'Connect your GitHub, define your vision, and let Architect AI build detailed roadmaps, scaffold projects, and sync deep knowledge bases straight to your Google Drive.' : 'اربط حساب جيت هب، حدد رؤيتك، ودع المهندس المعماري يبني لك خرائط طريق مفصلة ويربطك بقاعدة معرفتك مباشرة عبر جوجل درايف.',
     hero_btn_start: lang === 'en' ? 'Start Building' : 'ابدأ البناء',
     hero_btn_doc: lang === 'en' ? 'View Documentation' : 'عرض التوثيق',
     feat1_title: lang === 'en' ? 'Map-Reduce Processing' : 'معالجة التوزيع والتقليص',
     feat1_desc: lang === 'en' ? 'Uses advanced semantic filtering to scan thousands of repos, summarizing only what aligns perfectly with your goals before hitting the LLM context.' : 'يستخدم فلترة دلالية لمسح آلاف المستودعات وتلخيص فقط ما يطابق أهدافك قبل إرسالها لنموذج الذكاء الاصطناعي.',
     feat2_title: lang === 'en' ? 'Local-First Drive Sync' : 'مزامنة درايف أولاً',
     feat2_desc: lang === 'en' ? 'We respect your data. Generated roadmaps and files are pushed directly to your personal Google Drive utilizing scoped permissions.' : 'نحن نحترم بياناتك. يتم حفظ خرائط الطريق والملفات المتولدة مباشرة في مساحة جوجل درايف الخاصة بك בצلاحيات محدودة.',
     feat3_title: lang === 'en' ? 'Zero-Knowledge Keys' : 'مفاتيح ذات معرفة صفرية',
     feat3_desc: lang === 'en' ? 'Bring your own Gemini API key. Stored only in your local browser state, ensuring absolute privacy and zero backend key-logging.' : 'أحضر مفتاحك الخاص. يتم حفظه فقط في متصفحك المحلي لضمان الخصوصية المطلقة وعدم حفظ أي مفتاح في خوادمنا.',
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: { staggerChildren: 0.1, delayChildren: 0.2 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 }
  };

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-screen bg-[#050505] text-zinc-50 overflow-hidden relative selection:bg-emerald-500/30">
      <div className="absolute inset-0 bg-[url('/noise.png')] opacity-20 pointer-events-none mix-blend-overlay"></div>
      
      {/* Glow Effects */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-emerald-500/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-blue-500/10 blur-[120px] pointer-events-none" />

      {/* Navbar Pattern */}
      <nav className="relative z-10 max-w-7xl mx-auto px-6 py-6 flex items-center justify-between">
         <div className="flex items-center gap-2">
            <Cpu className="w-6 h-6 text-emerald-400" />
            <span className="font-display font-medium tracking-tight text-xl">Architect AI</span>
         </div>
         <div className="flex items-center gap-4">
             <Button
               variant="ghost"
               size="icon"
               onClick={toggleLang}
               className="text-zinc-400 hover:text-white"
               title={lang === 'en' ? 'Switch to Arabic' : 'Switch to English'}
               aria-label={lang === 'en' ? 'Switch to Arabic' : 'Switch to English'}
             >
               <Languages className="w-5 h-5" />
             </Button>
             <Button variant="ghost" onClick={onStart} className="text-zinc-400 hover:text-white transition-colors">
                {t.nav_signin}
             </Button>
         </div>
      </nav>

      {/* Hero Section */}
      <main className="relative z-10 max-w-7xl mx-auto px-6 pt-32 pb-24 text-center">
        <motion.div variants={containerVariants} initial="hidden" animate="visible" className="flex flex-col items-center">
           <motion.div variants={itemVariants} className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-sm text-zinc-300 mb-8 backdrop-blur-md">
              <span className="relative flex h-2 w-2">
                 <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                 <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              {t.hero_badge}
           </motion.div>

           <motion.h1 variants={itemVariants} className="text-5xl md:text-7xl font-display font-medium tracking-tight whitespace-pre-line mb-6">
              {t.hero_title_1}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400">{t.hero_title_2}</span>
           </motion.h1>

           <motion.p variants={itemVariants} className="text-lg md:text-xl text-zinc-400 max-w-2xl mx-auto mb-12">
              {t.hero_desc}
           </motion.p>

           <motion.div variants={itemVariants} className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
              <Button onClick={onStart} size="lg" className="rounded-full bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-medium px-8 h-12 text-base transition-all hover:scale-105">
                 {t.hero_btn_start} <ArrowRight className={`w-4 h-4 ${lang === 'en' ? 'ml-2' : 'mr-2 rotate-180'}`} />
              </Button>
              <Button onClick={onStart} size="lg" variant="outline" className="rounded-full border-zinc-800 text-zinc-300 hover:bg-zinc-900 hover:text-white px-8 h-12 text-base">
                 {t.hero_btn_doc}
              </Button>
           </motion.div>
        </motion.div>

        {/* Feature Grid */}
        <motion.div variants={containerVariants} initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-100px" }} className="grid md:grid-cols-3 gap-6 mt-32 text-left">
           <motion.div variants={itemVariants} className={`p-6 rounded-2xl bg-zinc-900/40 border border-zinc-800/50 backdrop-blur-sm ${lang === 'ar' ? 'text-right' : ''}`}>
              <div className="w-12 h-12 rounded-lg bg-emerald-500/10 flex items-center justify-center mb-6">
                 <Cpu className="w-6 h-6 text-emerald-400" />
              </div>
              <h3 className="text-xl font-medium text-zinc-100 mb-3">{t.feat1_title}</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                 {t.feat1_desc}
              </p>
           </motion.div>

           <motion.div variants={itemVariants} className={`p-6 rounded-2xl bg-zinc-900/40 border border-zinc-800/50 backdrop-blur-sm ${lang === 'ar' ? 'text-right' : ''}`}>
              <div className="w-12 h-12 rounded-lg bg-blue-500/10 flex items-center justify-center mb-6">
                 <HardDrive className="w-6 h-6 text-blue-400" />
              </div>
              <h3 className="text-xl font-medium text-zinc-100 mb-3">{t.feat2_title}</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                 {t.feat2_desc}
              </p>
           </motion.div>

           <motion.div variants={itemVariants} className={`p-6 rounded-2xl bg-zinc-900/40 border border-zinc-800/50 backdrop-blur-sm ${lang === 'ar' ? 'text-right' : ''}`}>
              <div className="w-12 h-12 rounded-lg bg-purple-500/10 flex items-center justify-center mb-6">
                 <ShieldCheck className="w-6 h-6 text-purple-400" />
              </div>
              <h3 className="text-xl font-medium text-zinc-100 mb-3">{t.feat3_title}</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                 {t.feat3_desc}
              </p>
           </motion.div>
        </motion.div>
      </main>
    </div>
  );
}
