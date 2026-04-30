'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import StarKBWizard from '@/components/StarKBWizard';
import LandingPage from '@/components/LandingPage';
import { Toaster } from "@/components/ui/sonner"

export default function Home() {
  const [showWizard, setShowWizard] = useState(false);

  return (
    <>
      <AnimatePresence mode="wait">
        {!showWizard ? (
          <motion.div key="landing" exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.3 }}>
            <LandingPage onStart={() => setShowWizard(true)} />
          </motion.div>
        ) : (
          <motion.div key="wizard" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <StarKBWizard />
          </motion.div>
        )}
      </AnimatePresence>
      <Toaster theme="dark" />
    </>
  );
}
