'use client';

import { ReactNode, useEffect } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress-bar';
import { useStore } from '@/lib/store';
import { useRouter } from 'next/navigation';

interface GameLayoutProps {
  children: ReactNode;
  title: string;
  instructions?: string;
  showProgress?: boolean;
  onPause?: () => void;
  onResume?: () => void;
  isPaused?: boolean;
  showReactionTime?: boolean;
  reactionTime?: number;
  forceUpdate?: number;
  isTestActive?: boolean;
}

export function GameLayout({
  children,
  title,
  instructions,
  showProgress = true,
  onPause,
  onResume,
  isPaused = false,
  showReactionTime = false,
  reactionTime = 0,
  forceUpdate = 0,
  isTestActive = false,
}: GameLayoutProps) {
  const router = useRouter();
  const { gameState } = useStore();
  
  // Progress bar hesaplaması: currentTrial 0'dan başlar, totalTrials kadar olur
  // Örnek: 10 trial varsa, currentTrial 0-9 arası olur, progress 0-100% arası
  const progressValue = gameState.totalTrials > 0 
    ? Math.min((gameState.currentTrial / gameState.totalTrials) * 100, 100)
    : 0;
  
  // Progress bar'ın hemen güncellenmesi için debug log
  console.log('GameLayout - currentTrial:', gameState.currentTrial, 'totalTrials:', gameState.totalTrials, 'progress:', progressValue);

  // Test aktifken sayfa yenilemeyi ve geri gitmeyi engelle
  useEffect(() => {
    if (!isTestActive) return;

    // Sayfa yenileme/çıkış engelleme (tarayıcılar tam engellemeye izin vermez, ama uyarı gösterir)
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
      return '';
    };

    // Browser geri butonu engelleme - direkt engelle, uyarı gösterme
    const handlePopState = (e: PopStateEvent) => {
      // History'ye tekrar ekle (geri gitmeyi tamamen engelle)
      window.history.pushState(null, '', window.location.href);
    };

    // History'ye bir state ekle (geri butonunu engellemek için)
    window.history.pushState(null, '', window.location.href);

    // Event listener'ları ekle
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('popstate', handlePopState);

    // Cleanup
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isTestActive, router]);

  const handleExit = () => {
    // Test aktifken exit butonu çalışmasın
    if (isTestActive) {
      return;
    }
    
    if (window.confirm('Are you sure you want to exit? Your progress will be lost.')) {
      router.push('/dashboard');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
      {/* Header */}
      <motion.header 
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm border-b border-slate-200 dark:border-slate-700 px-2 sm:px-4 py-3 sm:py-4"
      >
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
            {!isTestActive && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleExit}
                className="text-slate-600 dark:text-slate-400 touch-manipulation min-h-[44px] min-w-[44px] p-2"
              >
                <ArrowLeft className="w-4 h-4 sm:mr-2" />
                <span className="hidden sm:inline">Exit</span>
              </Button>
            )}
            <h1 className="text-lg sm:text-xl font-semibold text-slate-800 dark:text-slate-200 truncate">
              {title}
            </h1>
          </div>
          
          <div className="flex items-center gap-2 sm:gap-4">
            {gameState.isActive && (onPause || onResume) && (
              <Button
                variant="outline"
                size="sm"
                onClick={isPaused ? onResume : onPause}
                className="min-w-20 touch-manipulation min-h-[44px]"
              >
                {isPaused ? (
                  <>
                    <Play className="w-4 h-4 mr-1 sm:mr-2" />
                    <span className="hidden sm:inline">Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-4 h-4 mr-1 sm:mr-2" />
                    <span className="hidden sm:inline">Pause</span>
                  </>
                )}
              </Button>
            )}
            
            <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">
              {showReactionTime ? (
                <>RT: <span className="font-semibold">{reactionTime}ms</span></>
              ) : (
                <>RT: <span className="font-semibold">--ms</span></>
              )}
            </div>
          </div>
        </div>
        
        {showProgress && gameState.totalTrials > 0 && (
          <div className="max-w-6xl mx-auto mt-3 sm:mt-4">
            <ProgressBar 
              progress={progressValue} 
              showPercentage 
              className="w-full max-w-md"
            />
            <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 sm:mt-2">
              Trial {gameState.currentTrial} of {gameState.totalTrials}
            </div>
          </div>
        )}
      </motion.header>

      {/* Instructions */}
      {instructions && (
        <motion.div 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="max-w-4xl mx-auto px-2 sm:px-4 py-4 sm:py-6"
        >
          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3 sm:p-4">
            <p className="text-sm sm:text-base text-blue-800 dark:text-blue-200 leading-relaxed">
              {instructions}
            </p>
          </div>
        </motion.div>
      )}

      {/* Game Content */}
      <motion.main 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
        className="flex-1"
      >
        {children}
      </motion.main>
    </div>
  );
}