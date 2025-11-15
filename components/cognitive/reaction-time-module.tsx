'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { GameLayout } from './game-layout';
import { Feedback } from '@/components/ui/feedback';
import { useStore } from '@/lib/store';
import { Trial, Session, SessionSummary } from '@/lib/types';
import { calculateSessionSummary, calculateDetailedAnalysis } from '@/lib/utils/data-analysis';
import { saveSessionToFirestore, saveTrialsToFirestore, updateSessionSummary, updateDetailedAnalysis } from '@/lib/firebase-helpers';
import { useTestConfig } from '@/hooks/use-test-config';

export function ReactionTimeModule() {
  const [gamePhase, setGamePhase] = useState<'instructions' | 'active' | 'complete'>('instructions');
  const [showStimulus, setShowStimulus] = useState(false);
  const [startTime, setStartTime] = useState<number>(0);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'correct' | 'incorrect'>('correct');
  const [stimulusPosition, setStimulusPosition] = useState({ x: 0, y: 0 });
  const [delayBeforeStimulus, setDelayBeforeStimulus] = useState<number>(0);
  const [isWaitingForResponse, setIsWaitingForResponse] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [currentReactionTime, setCurrentReactionTime] = useState<number>(0);
  
  const { gameState, setGameState, trials, addTrial, clearTrials, currentParticipant, currentUser } = useStore();
  const { config: testConfig, isLoaded } = useTestConfig();
  const countdownRef = useRef<NodeJS.Timeout | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const currentTrialRef = useRef(0);
  const hasSavedRef = useRef(false);

  // Test tamamlandığında bir kez kayıt yap
  const saveSessionData = useCallback(async () => {
    if (hasSavedRef.current) {
      console.log('⏭️ Kayıt zaten yapıldı, ikinci kez kaydetme atlandı.');
      return;
    }
    try {
      const summary = calculateSessionSummary(trials);
      const detailedAnalysis = calculateDetailedAnalysis(trials, 'ReaksiyonZamani');

      // Katılımcı yoksa geçici katılımcı oluştur
      let participantToUse = currentParticipant;
      if (!currentParticipant) {
        if (!currentUser) {
          alert('❌ Kullanıcı bilgileri bulunamadı! Lütfen tekrar giriş yapın.');
          window.location.href = '/';
          return;
        }
        participantToUse = {
          id: `temp_participant_${Date.now()}`,
          userId: currentUser.id,
          anonymousId: `TEMP_${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
          demographics: {
            age: 25,
            gender: 'other' as any,
            education: 'bachelor' as any,
            esportsExperienceYears: 0,
            weeklyHours: 0,
          },
          group: 'Deney' as const,
          createdAt: new Date(),
          sessions: [],
        };
      }

      const session: Session = {
        id: `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        participantId: participantToUse!.id,
        userId: currentUser!.id,
        moduleType: 'ReaksiyonZamani',
        phase: 'Ön-test',
        startedAt: new Date(),
        completedAt: new Date(),
        trials: [],
        summary,
        detailedAnalysis
      };

      const sessionId = await saveSessionToFirestore(session);
      if (trials.length > 0) {
        await saveTrialsToFirestore(sessionId, trials);
      }
      await updateSessionSummary(sessionId, summary);
      await updateDetailedAnalysis(sessionId, 'ReaksiyonZamani', trials);

      hasSavedRef.current = true;
      window.dispatchEvent(new CustomEvent('test-completed'));
      alert('✅ Test sonuçları başarıyla kaydedildi!');
    } catch (error) {
      console.error('❌ Oturum kaydedilirken hata:', error);
      alert('❌ Test sonuçları kaydedilirken bir hata oluştu. Lütfen tekrar deneyin.');
    }
  }, [trials, currentParticipant, currentUser]);

  useEffect(() => {
    if (gamePhase === 'complete') {
      void saveSessionData();
    }
  }, [gamePhase, saveSessionData]);
  
  useEffect(() => {
    if (isLoaded) {
      currentTrialRef.current = 0;
      setGameState({
        currentTrial: 0,
        totalTrials: testConfig.reactionTime.totalTrials,
        isActive: false,
        score: 0,
        streak: 0,
      });
      clearTrials();
    }
  }, [setGameState, clearTrials, testConfig, isLoaded]);

  useEffect(() => {
    return () => {
      if (countdownRef.current) {
        clearInterval(countdownRef.current);
      }
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const generateRandomPosition = useCallback(() => {
    // Test alanı içinde rastgele konum (stimulus boyutunu kullan)
    const stimulusSize = isLoaded ? testConfig.reactionTime.stimulusSize : 20;
    const screenRegions = 9; // Sabit 3x3 grid
    
    // Mobil cihazlar için responsive alan boyutu
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const areaSize = isMobile ? 300 : 384; // Mobilde daha küçük alan
    
    // Ekranı bölgelere böl (3x3 grid için 9 bölge)
    const regionsPerRow = Math.sqrt(screenRegions);
    const regionWidth = areaSize / regionsPerRow;
    const regionHeight = areaSize / regionsPerRow;
    
    // Rastgele bölge seç
    const randomRegion = Math.floor(Math.random() * screenRegions);
    const regionX = (randomRegion % regionsPerRow) * regionWidth;
    const regionY = Math.floor(randomRegion / regionsPerRow) * regionHeight;
    
    // Bölge içinde rastgele konum
    const minX = regionX + stimulusSize / 2;
    const maxX = regionX + regionWidth - stimulusSize / 2;
    const minY = regionY + stimulusSize / 2;
    const maxY = regionY + regionHeight - stimulusSize / 2;
    
    return {
      x: Math.floor(Math.random() * (maxX - minX + 1)) + minX,
      y: Math.floor(Math.random() * (maxY - minY + 1)) + minY
    };
  }, [testConfig, isLoaded]);

  const processTrial = useCallback((clickedOnTarget: boolean = false, currentTrialNumber?: number) => {
    const currentTrial = currentTrialNumber !== undefined ? currentTrialNumber : currentTrialRef.current;
    const responseTime = Date.now() - startTime;
    const isCorrect = clickedOnTarget; // Sadece hedefe tıklanırsa doğru
    const isMissed = !clickedOnTarget && responseTime === 0; // Hiç tıklanmadıysa missed trial
    const newTrial = currentTrial + 1;
    
    console.log('processTrial called:', { clickedOnTarget, currentTrial, currentTrialNumber, responseTime });
    
    // Anlık reaksiyon süresini güncelle (yanlış tıklamalarda da göster)
    setCurrentReactionTime(responseTime > 0 ? responseTime : 0);
    
    // Response tipini belirle
    let responseType: string;
    if (clickedOnTarget) {
      responseType = 'click';
    } else if (responseTime > 0) {
      responseType = 'wrong_click'; // Yanlış yere tıklama
    } else {
      responseType = 'no_response'; // Hiç tıklanmama
    }
    
    const trial: Trial = {
      id: newTrial,
      stimulus: 'blue_circle',
      // Yanlış tıklamalarda da responseTime değerini kaydet
      responseTimeMs: responseTime > 0 ? responseTime : 0,
      correct: isCorrect,
      response: responseType,
      timestamp: Date.now(),
      userId: currentUser?.id, // Dashboard filtreleme için eklendi
      stimulusData: { position: stimulusPosition },
      detailedData: {
        reactionTime: {
          targetPosition: stimulusPosition,
          stimulusType: 'blue_circle',
          delayBeforeStimulus: delayBeforeStimulus,
          ...(clickedOnTarget !== undefined && { clickedOnTarget }),
          ...(showStimulus !== undefined && { stimulusVisible: showStimulus })
        }
      }
    };
    
    addTrial(trial);
    
    // currentTrialRef'i güncelle
    currentTrialRef.current = newTrial;
    
    // Progress bar'ın güncellenmesi için currentTrial'ı hemen güncelle
    const newGameState = {
      ...gameState,
      currentTrial: newTrial,
      ...(isCorrect ? {
        score: gameState.score + 1,
        streak: gameState.streak + 1,
      } : {
        streak: 0,
      })
    };
    
    setGameState(newGameState);
    setFeedbackType(isCorrect ? 'correct' : 'incorrect');
    
    console.log('State updated:', {
      oldTrial: currentTrial,
      newTrial,
      totalTrials: gameState.totalTrials,
      isCorrect
    });
    
    // Clear countdown timer
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    
    // Clear timeout timer
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    
    setShowFeedback(true);
    setShowStimulus(false);
    setIsWaitingForResponse(false);
    
    setTimeout(() => {
      setShowFeedback(false);
      if (newTrial >= gameState.totalTrials) {
        setGamePhase('complete');
        setGameState({ isActive: false, currentTrial: newTrial });
      } else {
        // Start next trial
        setShowStimulus(false);
        setIsWaitingForResponse(false);
        
        const minDelay = 800;
        const maxDelay = 1200;
        const delay = Math.random() * (maxDelay - minDelay) + minDelay;
        console.log('🕒 Reaksiyon Zamanı ISI (feedback sonrası):', Math.round(delay), 'ms');
        setDelayBeforeStimulus(delay);
        
        setTimeout(() => {
          const position = generateRandomPosition();
          setStimulusPosition(position);
          setShowStimulus(true);
          setStartTime(Date.now());
          setIsWaitingForResponse(true);
          
          // Reaksiyon Zamanı modülünde timeout yok - kullanıcı tıklayana kadar bekleyecek
          setTimeLeft(0); // Timer gösterilmiyor
        }, delay);
      }
    }, 500);
  }, [startTime, stimulusPosition, delayBeforeStimulus, gameState, addTrial, setGameState, showStimulus, isLoaded, testConfig, generateRandomPosition]);

  const handleResponse = useCallback((clickedOnTarget: boolean = false) => {
    if (!isWaitingForResponse) return;
    const currentTrial = currentTrialRef.current;
    processTrial(clickedOnTarget, currentTrial);
  }, [isWaitingForResponse, processTrial]);

  const startTrial = useCallback(() => {
    console.log('startTrial called, currentTrialRef:', currentTrialRef.current);
    setShowStimulus(false);
    setIsWaitingForResponse(false);
    setCurrentReactionTime(0); // Reaksiyon süresini sıfırla
    
    // Boş ekran süresi (rastgele 800-1200ms)
    const minDelay = 800;
    const maxDelay = 1200;
    const delay = Math.random() * (maxDelay - minDelay) + minDelay;
    console.log('🕒 Reaksiyon Zamanı ISI (başlangıç):', Math.round(delay), 'ms');
    setDelayBeforeStimulus(delay);
    
    setTimeout(() => {
      const position = generateRandomPosition();
      setStimulusPosition(position);
      setShowStimulus(true);
      setStartTime(Date.now());
      setIsWaitingForResponse(true);
      
      // Reaksiyon Zamanı modülünde timeout yok - kullanıcı tıklayana kadar bekleyecek
      setTimeLeft(0); // Timer gösterilmiyor
    }, delay);
  }, [generateRandomPosition, testConfig, isLoaded, processTrial]);

  const startTest = () => {
    console.log('startTest called, setting gamePhase to active');
    setGamePhase('active');
    setGameState({ isActive: true });
    startTrial();
  };

  const renderContent = () => {
    switch (gamePhase) {
      case 'instructions':
        return (
          <div className="flex items-center justify-center min-h-96 px-2 sm:px-4">
            <Card className="p-4 sm:p-8 text-center max-w-3xl w-full">
              <h2 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4">Reaksiyon Zamanı Modülü</h2>
              <div className="text-left space-y-3 sm:space-y-4 mb-4 sm:mb-6">
                <div className="bg-blue-50 dark:bg-blue-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-blue-600 mb-1 sm:mb-2 text-sm sm:text-base">Hedeflenen Bilişsel İşlev:</h3>
                  <p className="text-blue-800 dark:text-blue-200 text-sm sm:text-base">Basit dikkat ve reaksiyon süresi (Simple RT)</p>
                </div>
                
                <div className="bg-green-50 dark:bg-green-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-green-600 mb-1 sm:mb-2 text-sm sm:text-base">Modül Açıklaması:</h3>
                  <p className="text-green-800 dark:text-green-200 text-sm sm:text-base">Ekranda bir hedef belirdiğinde en hızlı şekilde dokunma</p>
                </div>
                
                <div className="bg-slate-50 dark:bg-slate-800 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold mb-1 sm:mb-2 text-sm sm:text-base">Nasıl Oynanır:</h3>
                  <ul className="space-y-1 sm:space-y-2 text-xs sm:text-sm">
                    <li>• Ekranda mavi daire rastgele bir konumda belirecek</li>
                    <li>• Daire görünür görünmez tıklayın</li>
                    <li>• Ne kadar hızlı tıklarsanız o kadar iyi</li>
                    <li>• Her tıklamanın reaksiyon zamanı ms cinsinden kaydedilecek</li>
                    <li>• Toplam {isLoaded ? testConfig.reactionTime.totalTrials : 20} deneme yapılacak</li>
                  </ul>
                </div>
                
                <div className="bg-yellow-50 dark:bg-yellow-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-yellow-600 mb-1 sm:mb-2 text-sm sm:text-base">Toplanacak Veriler:</h3>
                  <ul className="space-y-1 sm:space-y-2 text-xs sm:text-sm">
                    <li>• Reaksiyon süresi (ms) — her bir hedef için ayrı ayrı</li>
                    <li>• Ortalama reaksiyon süresi (ms)</li>
                    <li>• Doğru yanıt sayısı</li>
                    <li>• Hedef konumları ve gecikme süreleri</li>
                  </ul>
                </div>
              </div>
              <Button onClick={startTest} size="lg" className="w-full sm:w-auto touch-manipulation min-h-[48px]">
                Teste Başla
              </Button>
            </Card>
          </div>
        );
        
      case 'active':
        return (
          <div className="flex items-center justify-center min-h-96 px-2 sm:px-4">
            <div className="text-center w-full max-w-sm sm:max-w-md">
              <div className="mb-4 sm:mb-6">
                <h3 className="text-base sm:text-lg font-semibold mb-2">Hedef:</h3>
                <div className="flex items-center justify-center space-x-2">
                  <div className="w-6 h-6 sm:w-8 sm:h-8 bg-blue-500 rounded-full border-2 border-white shadow-lg"></div>
                  <span className="text-base sm:text-lg font-bold">Mavi Daire</span>
                </div>
              </div>
              
              <div 
                className="relative w-full max-w-sm sm:max-w-md mx-auto aspect-square border-2 border-dashed border-slate-300 rounded-lg bg-slate-50 cursor-pointer"
                onClick={() => handleResponse(false)}
              >
                {showStimulus && (
                  <motion.div
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="absolute bg-blue-500 rounded-full cursor-pointer shadow-lg touch-manipulation select-none"
                    style={{
                      width: isLoaded ? `${testConfig.reactionTime.stimulusSize}px` : '20px',
                      height: isLoaded ? `${testConfig.reactionTime.stimulusSize}px` : '20px',
                      left: stimulusPosition.x,
                      top: stimulusPosition.y,
                      transform: 'translate(-50%, -50%)'
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleResponse(true);
                    }}
                    onTouchStart={(e) => {
                      if (e.cancelable) {
                        e.preventDefault();
                      }
                      e.stopPropagation();
                      handleResponse(true);
                    }}
                  />
                )}
              </div>
              
              
              <div className="text-xs sm:text-sm text-slate-500 mt-3 sm:mt-4">
                Mavi daire görünür görünmez tıklayın
              </div>
            </div>
          </div>
        );
        
      case 'complete':
        const summary = calculateSessionSummary(trials);
        const detailedAnalysis = calculateDetailedAnalysis(trials, 'ReaksiyonZamani');
        const correctTrialsAll = trials.filter(t => t.correct);
        const validCorrectTrials = correctTrialsAll.filter(t => (t.responseTimeMs || 0) > 0);
        const avgRT = validCorrectTrials.length > 0 
          ? validCorrectTrials.reduce((sum, t) => sum + (t.responseTimeMs || 0), 0) / validCorrectTrials.length 
          : 0;
        const fastestRT = validCorrectTrials.length > 0 ? Math.min(...validCorrectTrials.map(t => t.responseTimeMs || 0)) : 0;
        
        // Kayıt üst seviyede useEffect ile tetikleniyor
        
        const slowestRT = validCorrectTrials.length > 0 
          ? Math.max(...validCorrectTrials.map(t => t.responseTimeMs || 0))
          : 0;
        
        return (
          <div className="flex items-center justify-center min-h-96">
            <Card className="p-8 text-center max-w-4xl">
              <h2 className="text-2xl font-bold mb-6">Reaksiyon Zamanı Testi Tamamlandı!</h2>
              
              {/* İstatistikler */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="bg-green-50 dark:bg-green-900 p-4 rounded-lg">
                  <div className="text-sm text-green-600 dark:text-green-400 mb-1">En Hızlı RT</div>
                  <div className="text-2xl font-bold text-green-700 dark:text-green-300">{fastestRT}ms</div>
                </div>
                <div className="bg-blue-50 dark:bg-blue-900 p-4 rounded-lg">
                  <div className="text-sm text-blue-600 dark:text-blue-400 mb-1">Ortalama RT</div>
                  <div className="text-2xl font-bold text-blue-700 dark:text-blue-300">{avgRT.toFixed(0)}ms</div>
                </div>
                <div className="bg-red-50 dark:bg-red-900 p-4 rounded-lg">
                  <div className="text-sm text-red-600 dark:text-red-400 mb-1">En Yavaş RT</div>
                  <div className="text-2xl font-bold text-red-700 dark:text-red-300">{slowestRT}ms</div>
                </div>
              </div>
              
              {/* Genel Bilgiler */}
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-lg">
                  <div className="text-sm text-slate-600 dark:text-slate-400 mb-1">Toplam Deneme</div>
                  <div className="text-xl font-bold">{gameState.currentTrial}</div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-lg">
                  <div className="text-sm text-slate-600 dark:text-slate-400 mb-1">Doğru Yanıtlar</div>
                  <div className="text-xl font-bold">{correctTrialsAll.length}</div>
                </div>
              </div>
              
              {/* Bireysel Reaksiyon Zamanları (yanlışlar dahil gösterim) */}
              {trials.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-lg font-semibold mb-4">Bireysel Reaksiyon Zamanları</h3>
                  <div className="max-h-60 overflow-y-auto">
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                      {trials.map((trial, index) => (
                        <div key={trial.id || index} className={`p-2 rounded text-center ${trial.correct ? 'bg-slate-100 dark:bg-slate-700' : 'bg-red-50 dark:bg-red-900'}`}>
                          <div className="text-xs text-slate-600 dark:text-slate-400">#{index + 1}</div>
                          <div className={`font-semibold ${trial.correct ? '' : 'text-red-700 dark:text-red-300'}`}>{(trial.responseTimeMs ?? 0) > 0 ? `${trial.responseTimeMs}ms` : '-'}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <Button onClick={() => window.history.back()} className="mt-6 w-full">
                Panele Dön
              </Button>
            </Card>
          </div>
        );
        
      default:
        return null;
    }
  };

  return (
    <GameLayout
      title="Reaksiyon Zamanı Modülü"
      showProgress={gamePhase === 'active'}
      showReactionTime={gamePhase === 'active' && currentReactionTime > 0}
      reactionTime={currentReactionTime}
      isTestActive={gamePhase === 'active'}
    >
      {renderContent()}
      
      <AnimatePresence>
        {showFeedback && (
          <Feedback
            type={feedbackType}
            show={showFeedback}
            onComplete={() => setShowFeedback(false)}
          />
        )}
      </AnimatePresence>
    </GameLayout>
  );
}
