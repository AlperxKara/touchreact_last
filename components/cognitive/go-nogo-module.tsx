'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { GameLayout } from './game-layout';
import { Feedback } from '@/components/ui/feedback';
import { useStore } from '@/lib/store';
import { Trial, Session, SessionSummary } from '@/lib/types';
import { calculateSessionSummary, calculateDetailedAnalysis } from '@/lib/utils/data-analysis';
import { saveSessionToFirestore, saveTrialsToFirestore, updateSessionSummary, updateDetailedAnalysis } from '@/lib/firebase-helpers';
import { useTestConfig } from '@/hooks/use-test-config';

interface GoNoGoStimulus {
  type: 'go' | 'nogo';
  color: string;
  position: { x: number; y: number };
  isDelayedDecision?: boolean;
  delayedDecisionTime?: number | null;
}

export function GoNoGoModule() {
  const [gamePhase, setGamePhase] = useState<'instructions' | 'active' | 'complete'>('instructions');
  const [currentStimulus, setCurrentStimulus] = useState<GoNoGoStimulus | null>(null);
  const [startTime, setStartTime] = useState<number>(0);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'correct' | 'incorrect'>('correct');
  const [currentReactionTime, setCurrentReactionTime] = useState<number>(0);
  const [forceUpdate, setForceUpdate] = useState(0);
  const currentTrialRef = useRef(0);
  
  const { gameState, setGameState, trials, addTrial, clearTrials, currentParticipant, currentUser } = useStore();
  const { config: testConfig, isLoaded } = useTestConfig();
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hasSavedRef = useRef(false);

  // Test tamamlandığında bir kez kayıt yap
  const saveSessionData = useCallback(async () => {
    if (hasSavedRef.current) {
      console.log('⏭️ Kayıt zaten yapıldı, ikinci kez kaydetme atlandı.');
      return;
    }
    try {
      const summary = calculateSessionSummary(trials);
      const detailedAnalysis = calculateDetailedAnalysis(trials, 'YanitBaskilama');

      // Geçerli denemeleri filtrele
      const validTrials = trials.filter(trial => {
        const isValid = trial &&
          typeof trial.id === 'number' &&
          trial.stimulus &&
          typeof trial.correct === 'boolean' &&
          trial.timestamp;
        return isValid;
      });

      // Undefined temizleyen özet/analiz
      const cleanSummary = {
        totalTrials: summary.totalTrials || 0,
        correctTrials: summary.correctTrials || 0,
        meanReactionTime: summary.meanReactionTime || 0,
        accuracy: summary.accuracy || 0,
        fastestResponse: summary.fastestResponse || 0,
        slowestResponse: summary.slowestResponse || 0,
        standardDeviation: summary.standardDeviation || 0
      };
      const cleanDetailedAnalysis = {
        ...detailedAnalysis,
        responseInhibitionAnalysis: detailedAnalysis.responseInhibitionAnalysis ? {
          totalGoTrials: detailedAnalysis.responseInhibitionAnalysis.totalGoTrials || 0,
          totalNoGoTrials: detailedAnalysis.responseInhibitionAnalysis.totalNoGoTrials || 0,
          goCorrectResponses: detailedAnalysis.responseInhibitionAnalysis.goCorrectResponses || 0,
          goIncorrectResponses: detailedAnalysis.responseInhibitionAnalysis.goIncorrectResponses || 0,
          noGoCorrectSuppressions: detailedAnalysis.responseInhibitionAnalysis.noGoCorrectSuppressions || 0,
          noGoIncorrectResponses: detailedAnalysis.responseInhibitionAnalysis.noGoIncorrectResponses || 0,
          goAccuracyPercentage: detailedAnalysis.responseInhibitionAnalysis.goAccuracyPercentage || 0,
          noGoAccuracyPercentage: detailedAnalysis.responseInhibitionAnalysis.noGoAccuracyPercentage || 0,
          averageGoResponseTime: detailedAnalysis.responseInhibitionAnalysis.averageGoResponseTime || 0,
          averageNoGoSuppressionTime: detailedAnalysis.responseInhibitionAnalysis.averageNoGoSuppressionTime || 0,
          commissionErrorRate: detailedAnalysis.responseInhibitionAnalysis.commissionErrorRate || 0,
          omissionErrorRate: detailedAnalysis.responseInhibitionAnalysis.omissionErrorRate || 0,
          falseAlarmRate: detailedAnalysis.responseInhibitionAnalysis.falseAlarmRate || 0
        } : undefined
      } as typeof detailedAnalysis;

      // Katılımcı hazırla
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
        moduleType: 'YanitBaskilama',
        phase: 'Ön-test',
        startedAt: new Date(),
        completedAt: new Date(),
        trials: validTrials,
        summary: cleanSummary,
        detailedAnalysis: cleanDetailedAnalysis
      };

      const sessionId = await saveSessionToFirestore(session);
      if (validTrials.length > 0) {
        await saveTrialsToFirestore(sessionId, validTrials);
      }
      await updateSessionSummary(sessionId, summary);
      await updateDetailedAnalysis(sessionId, 'YanitBaskilama', validTrials);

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
      console.log('🚀 Go/No-Go modülü başlatılıyor...');
      
      // Config bilgilerini logla
      const stepByStepMode = testConfig.responseInhibition.stepByStepMode;
      const stepByStepSequence = testConfig.responseInhibition.stepByStepSequence;
      const totalTrials = testConfig.responseInhibition.totalTrials;
      
      console.log('📋 Config bilgileri:', {
        stepByStepMode,
        hasSequence: !!stepByStepSequence,
        sequenceLength: stepByStepSequence?.length,
        totalTrials,
        sequence: stepByStepSequence
      });
      
      // Adım adım mod kontrolü
      if (stepByStepMode && stepByStepSequence && stepByStepSequence.length > 0) {
        console.log('✅ Adım adım mod aktif - Sequence hazır:', {
          length: stepByStepSequence.length,
          first3: stepByStepSequence.slice(0, 3),
          last3: stepByStepSequence.slice(-3)
        });
      } else {
        console.log('🎲 Random mod aktif - Sequence yok veya boş');
      }
      
      setGameState({
        currentTrial: 0,
        totalTrials: testConfig.responseInhibition.totalTrials,
        isActive: false,
        score: 0,
        streak: 0,
      });
      currentTrialRef.current = 0;
      clearTrials();
      
      // Adım adım mod için sequence'i güncelle
      if (testConfig.responseInhibition.stepByStepMode && testConfig.responseInhibition.stepByStepSequence) {
        console.log('🔄 Adım adım mod sequence güncellendi:', testConfig.responseInhibition.stepByStepSequence);
      } else {
        console.log('⚠️ Adım adım mod aktif değil veya sequence boş:', {
          stepByStepMode: testConfig.responseInhibition.stepByStepMode,
          sequenceLength: testConfig.responseInhibition.stepByStepSequence?.length
        });
      }
    }
  }, [setGameState, clearTrials, testConfig, isLoaded]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const generateStimulus = useCallback((trialNumber: number): GoNoGoStimulus => {
    console.log('🎯 generateStimulus başladı - Trial:', trialNumber);
    
    // localStorage'dan direkt config oku
    let directConfig = null;
    try {
      const rawConfig = localStorage.getItem('test-config');
      if (rawConfig) {
        directConfig = JSON.parse(rawConfig);
        console.log('🔍 localStorage direkt config:', directConfig);
      }
    } catch (error) {
      console.error('❌ localStorage okuma hatası:', error);
    }
    
    // Config kontrolü - önce localStorage, sonra hook
    const stepByStepMode = directConfig?.responseInhibition?.stepByStepMode ?? testConfig.responseInhibition.stepByStepMode;
    const stepByStepSequence = directConfig?.responseInhibition?.stepByStepSequence ?? testConfig.responseInhibition.stepByStepSequence;
    
    console.log('🔍 Config karşılaştırması:', {
      hookConfig: {
        stepByStepMode: testConfig.responseInhibition.stepByStepMode,
        sequenceLength: testConfig.responseInhibition.stepByStepSequence?.length,
        sequence: testConfig.responseInhibition.stepByStepSequence
      },
      localStorageConfig: {
        stepByStepMode: directConfig?.responseInhibition?.stepByStepMode,
        sequenceLength: directConfig?.responseInhibition?.stepByStepSequence?.length,
        sequence: directConfig?.responseInhibition?.stepByStepSequence
      },
      finalConfig: {
        stepByStepMode,
        sequenceLength: stepByStepSequence?.length,
        sequence: stepByStepSequence
      }
    });
    
    let stimulusType: 'go' | 'nogo';
    
    // Adım adım mod kontrolü
    if (stepByStepMode && stepByStepSequence && stepByStepSequence.length > 0) {
      // Sequence'den stimulus tipini al
      stimulusType = stepByStepSequence[trialNumber] || 'go';
      console.log('✅ Adım adım mod - Sequence kullanılıyor:', {
        trialNumber,
        stimulusType,
        sequenceValue: stepByStepSequence[trialNumber],
        fullSequence: stepByStepSequence
      });
    } else {
      // Random mod - %75 Go, %25 No-Go oranı
      stimulusType = Math.random() < 0.75 ? 'go' : 'nogo';
      console.log('🎲 Random mod kullanılıyor (%75 Go - %25 No-Go):', {
        stimulusType,
        reason: !stepByStepMode ? 'step by step mode disabled' :
                !stepByStepSequence ? 'no sequence' :
                stepByStepSequence.length === 0 ? 'empty sequence' : 'unknown'
      });
    }
    
    // Mobil cihazlar için merkezi pozisyon (responsive)
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const centerX = isMobile ? 200 : 400;
    const centerY = isMobile ? 200 : 250;
    
    return {
      type: stimulusType,
      color: stimulusType === 'go' 
        ? (isLoaded ? testConfig.responseInhibition.goColor : 'green')
        : (isLoaded ? testConfig.responseInhibition.nogoColor : 'red'),
      position: { x: centerX, y: centerY }
    };
  }, [isLoaded, testConfig]);

  const processTrial = useCallback((clickedOnTarget: boolean, stimulus: GoNoGoStimulus, currentTrialNumber?: number) => {
    // currentTrialNumber parametresi varsa onu kullan, yoksa ref'ten al
    const currentTrial = currentTrialNumber !== undefined ? currentTrialNumber : currentTrialRef.current;
    
    console.log('processTrial called:', { clickedOnTarget, stimulusType: stimulus.type, currentTrial, currentTrialNumber });
    
    const responseTime = startTime ? Date.now() - startTime : 0;
    setCurrentReactionTime(clickedOnTarget ? responseTime : 0);
    
    // Doğru yanıt mantığı
    let isCorrect = false;
    if (stimulus.type === 'go' && clickedOnTarget) {
      isCorrect = true; // Go'ya tıklamak doğru
    } else if (stimulus.type === 'nogo' && !clickedOnTarget) {
      isCorrect = true; // No-Go'ya tıklamamak doğru
    }
    
    console.log('Trial result:', { isCorrect, stimulusType: stimulus.type, clickedOnTarget });
    
    const newTrial = currentTrial + 1;
    
    const trial: Trial = {
      id: newTrial,
      stimulus: `${stimulus.type}_${stimulus.color}`,
      responseTimeMs: clickedOnTarget ? responseTime : 0,
      correct: isCorrect,
      response: clickedOnTarget ? 'click' : 'no_response',
      timestamp: Date.now(),
      userId: currentUser?.id || '',
      stimulusData: { stimulus: stimulus },
      detailedData: {
        responseInhibition: {
          stimulusType: stimulus.type,
          stimulusColor: stimulus.color,
          stimulusPosition: stimulus.position,
          responseType: isCorrect ? 
            (stimulus.type === 'go' ? 'correct_go' : 'correct_nogo') :
            (stimulus.type === 'go' ? 'incorrect_go' : 'incorrect_nogo'),
          inhibitionTime: stimulus.type === 'nogo' ? responseTime : undefined
        }
      }
    };
    
    addTrial(trial);
    
    // State güncelleme - TÜM state'i güncelle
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
    
    // Ref'i güncelle
    currentTrialRef.current = newTrial;
    
    console.log('State updated:', { 
      oldTrial: currentTrial, 
      newTrial, 
      totalTrials: gameState.totalTrials,
      isCorrect 
    });
    
    setFeedbackType(isCorrect ? 'correct' : 'incorrect');
    setShowFeedback(true);
    setCurrentStimulus(null);
    
    // Force update için
    setForceUpdate(prev => prev + 1);
    
    // Timers'ı temizle
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    
    // Feedback'i kapat, ardından 800-1200ms boş ekrandan sonra bir sonraki trial'a geç
    setShowFeedback(false);
    const isi = 800 + Math.random() * 400;
    console.log('🕒 Go/No-Go ISI:', Math.round(isi), 'ms');
    setTimeout(() => {
      console.log('Checking test completion:', { newTrial, totalTrials: gameState.totalTrials });
      
      if (newTrial >= gameState.totalTrials) {
        console.log('Test completed!');
        setGamePhase('complete');
        setGameState({ isActive: false, currentTrial: newTrial });
      } else {
        console.log('Moving to next trial:', newTrial + 1);
        presentStimulus();
      }
    }, isi);
  }, [startTime, gameState, addTrial, setGameState, currentUser, isLoaded, testConfig]);

  const presentStimulus = useCallback(() => {
    console.log('presentStimulus called, gamePhase:', gamePhase);
    console.log('🔍 Trial bilgileri:', {
      gameStateCurrentTrial: gameState.currentTrial,
      currentTrialRef: currentTrialRef.current
    });
    const stimulus = generateStimulus(currentTrialRef.current);
    console.log('Generated stimulus:', stimulus);
    setCurrentStimulus(stimulus);
    setStartTime(Date.now());
    
    // Mevcut timers'ı temizle
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    
    // Config'den süreleri al
    // No-Go için ekrandan kalkma süresi 1000ms (sabit)
    const nogoDisplayDuration = 1000; // No-Go için 1000ms sabit
    const stimulusDisplayDuration = isLoaded ? (testConfig.responseInhibition.stimulusDisplayDuration || 2000) : 2000;
    
    if (stimulus.type === 'nogo') {
      // No-Go: 1000ms sonra otomatik olarak doğru yanıt (arka planda)
      timeoutRef.current = setTimeout(() => {
        console.log('No-Go timeout triggered (1000ms)');
        // Closure sorunu için currentTrialRef.current değerini sakla
        const currentTrial = currentTrialRef.current;
        console.log('Processing No-Go timeout - tıklanmadı = doğru, currentTrial:', currentTrial);
        processTrial(false, stimulus, currentTrial); // Tıklanmadı = doğru (No-Go için)
      }, nogoDisplayDuration);
    } else {
      // Go: Tıklanana kadar bekle, otomatik ilerleme yok
      // (Go için kullanıcı tıklayana kadar beklenir)
      console.log('Go stimulus presented - waiting for click');
    }
  }, [generateStimulus, processTrial, gamePhase, isLoaded, testConfig]);

  const handleResponse = useCallback((clickedOnTarget: boolean) => {
    if (!currentStimulus || gamePhase !== 'active') return;
    
    // Timers'ı temizle (kullanıcı tıkladı, timeout'a gerek yok)
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    
    const currentTrial = currentTrialRef.current;
    const reactionTime = Date.now() - startTime;
    
    processTrial(clickedOnTarget, currentStimulus, currentTrial);
  }, [currentStimulus, gamePhase, processTrial, startTime]);

  const startTest = () => {
    console.log('startTest called, setting gamePhase to active');
    setGamePhase('active');
    setGameState({ isActive: true });
    
    setTimeout(() => {
      console.log('Starting first stimulus, gamePhase:', gamePhase);
      presentStimulus();
    }, 500);
  };

  const renderContent = () => {
    switch (gamePhase) {
      case 'instructions':
        return (
          <div className="flex items-center justify-center min-h-96 px-2 sm:px-4">
            <Card className="p-4 sm:p-8 text-center max-w-3xl w-full">
              <h2 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4">Yanıt Baskılama Modülü (Go/No-Go)</h2>
              <div className="text-left space-y-3 sm:space-y-4 mb-4 sm:mb-6">
                <div className="bg-blue-50 dark:bg-blue-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-blue-600 mb-1 sm:mb-2 text-sm sm:text-base">Hedeflenen Bilişsel İşlev:</h3>
                  <p className="text-blue-800 dark:text-blue-200 text-sm sm:text-base">Yanıt baskılama, dürtü kontrolü, inhibisyon</p>
                </div>
                
                <div className="bg-green-50 dark:bg-green-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-green-600 mb-1 sm:mb-2 text-sm sm:text-base">Modül Açıklaması:</h3>
                  <p className="text-green-800 dark:text-green-200 text-sm sm:text-base">Bazı hedeflerde hiç dokunulmaması gereken durumlar (No-Go hedefleri)</p>
                </div>
                
                <div className="bg-slate-50 dark:bg-slate-800 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold mb-1 sm:mb-2 text-sm sm:text-base">Nasıl Oynanır:</h3>
                  <ul className="space-y-1 sm:space-y-2 text-xs sm:text-sm">
                    <li>• <span className="text-green-600 font-semibold">Yeşil kare</span> görürsen → TIKLAYIN (Go)</li>
                    <li>• <span className="text-red-600 font-semibold">Kırmızı kare</span> görürsen → TIKLAMAYIN (No-Go)</li>
                    <li>• Yeşil kareye hızlı tıklayın</li>
                    <li>• Kırmızı kareye hiç dokunmayın</li>
                    <li>• Kırmızı kare 1.5 saniye sonra otomatik olarak kaybolacak</li>
                    <li>• Toplam {isLoaded ? testConfig.responseInhibition.totalTrials : 30} deneme yapılacak</li>
                  </ul>
                </div>
                
                <div className="bg-yellow-50 dark:bg-yellow-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-yellow-600 mb-1 sm:mb-2 text-sm sm:text-base">Önemli:</h3>
                  <p className="text-yellow-800 dark:text-yellow-200 text-sm sm:text-base">
                    Kırmızı kareye tıklamak hata sayılır. Sadece yeşil kareye tıklayın!
                  </p>
                </div>
                
                <div className="bg-purple-50 dark:bg-purple-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-purple-600 mb-1 sm:mb-2 text-sm sm:text-base">Toplanacak Veriler:</h3>
                  <ul className="space-y-1 sm:space-y-2 text-xs sm:text-sm">
                    <li>• Go hedeflerinde doğru tepkilerin sayısı ve oranı (%)</li>
                    <li>• No-Go hedeflerinde yanlış tepkilerin sayısı ve oranı (% false alarm)</li>
                    <li>• Go hedeflerinde ortalama reaksiyon süresi (ms)</li>
                    <li>• No-Go hedeflerinde beklenen yanıt baskılama süresi (ms)</li>
                    <li>• Commission ve omission hata oranları</li>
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
            <div className="text-center w-full max-w-md sm:max-w-lg">
              <div className="mb-4 sm:mb-6">
                <h3 className="text-base sm:text-lg font-semibold mb-2">Kural:</h3>
                <div className="flex items-center justify-center space-x-2 sm:space-x-4 flex-wrap gap-2">
                  <div className="flex items-center space-x-1 sm:space-x-2">
                    <div className="w-6 h-6 sm:w-8 sm:h-8 bg-green-500 rounded-none border-2 border-white shadow-lg"></div>
                    <span className="text-green-600 font-semibold text-sm sm:text-base">Yeşil → TIKLA</span>
                  </div>
                  <div className="flex items-center space-x-1 sm:space-x-2">
                    <div className="w-6 h-6 sm:w-8 sm:h-8 bg-red-500 rounded-none border-2 border-white shadow-lg"></div>
                    <span className="text-red-600 font-semibold text-sm sm:text-base">Kırmızı → TIKLAMA</span>
                  </div>
                </div>
              </div>
              
              <div className="w-full max-w-sm sm:max-w-md mx-auto">
                {currentStimulus && (
                  <div
                    className="relative w-full aspect-square border-2 border-dashed border-slate-300 rounded-lg bg-slate-50 flex items-center justify-center cursor-pointer"
                    onClick={() => handleResponse(false)} // Ekrana tıklama = yanlış
                    onTouchStart={(e) => {
                      if (e.cancelable) {
                        e.preventDefault();
                      }
                      handleResponse(false); // Ekrana tıklama = yanlış
                    }}
                  >
                    <div
                      className={`w-20 h-20 sm:w-32 sm:h-32 flex items-center justify-center rounded-none cursor-pointer shadow-lg border-4 border-white touch-manipulation select-none ${currentStimulus.type === 'go' ? 'bg-green-500' : 'bg-red-500'}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleResponse(true); // Hedefe tıklama
                      }}
                      onTouchStart={(e) => {
                        if (e.cancelable) {
                          e.preventDefault();
                        }
                        e.stopPropagation();
                        handleResponse(true); // Hedefe tıklama
                      }}
                    />
                  </div>
                )}
                
                
                <div className="text-xs sm:text-sm text-slate-500 mt-3 sm:mt-4 text-center">
                  {currentStimulus?.type === 'go' ? 'Yeşil kareye tıklayın!' : 'Kırmızı kareye tıklamayın!'}
                </div>
              </div>
            </div>
          </div>
        );
        
      case 'complete':
        const summary = calculateSessionSummary(trials);
        const detailedAnalysis = calculateDetailedAnalysis(trials, 'YanitBaskilama');
        const goTrials = trials.filter(t => t.stimulusData?.stimulus?.type === 'go');
        const nogoTrials = trials.filter(t => t.stimulusData?.stimulus?.type === 'nogo');
        
        const goCorrect = goTrials.filter(t => t.correct).length;
        const goIncorrect = goTrials.filter(t => !t.correct).length;
        const nogoCorrect = nogoTrials.filter(t => t.correct).length;
        const nogoIncorrect = nogoTrials.filter(t => !t.correct).length;
        
        const goAccuracy = goTrials.length > 0 ? (goCorrect / goTrials.length) * 100 : 0;
        const nogoAccuracy = nogoTrials.length > 0 ? (nogoCorrect / nogoTrials.length) * 100 : 0;
        const falseAlarmPercentage = nogoTrials.length > 0 ? (nogoIncorrect / nogoTrials.length) * 100 : 0;
        
        const goRTs = goTrials.filter(t => t.correct && t.responseTimeMs && t.responseTimeMs < 2000)
          .map(t => t.responseTimeMs!);
        const avgGoRT = goRTs.length > 0 
          ? goRTs.reduce((a, b) => a + b, 0) / goRTs.length 
          : 0;
        
        // Kayıt üst seviyede useEffect ile tetikleniyor
        
        return (
          <div className="flex items-center justify-center min-h-96">
            <Card className="p-8 text-center max-w-2xl">
              <h2 className="text-2xl font-bold mb-6">Yanıt Baskılama Testi Tamamlandı!</h2>
              <div className="space-y-3 text-left">
                <div className="flex justify-between">
                  <span>Go Doğru Tepkiler:</span>
                  <span className="font-semibold">{goCorrect} ({goAccuracy.toFixed(1)}%)</span>
                </div>
                <div className="flex justify-between">
                  <span>No-Go Doğru Baskılama:</span>
                  <span className="font-semibold">{nogoCorrect} ({nogoAccuracy.toFixed(1)}%)</span>
                </div>
                <div className="flex justify-between">
                  <span>No-Go Yanlış Tepkiler (False Alarm):</span>
                  <span className="font-semibold">{nogoIncorrect} ({falseAlarmPercentage.toFixed(1)}%)</span>
                </div>
                <div className="flex justify-between">
                  <span>Go Ortalama RT (Sadece Doğru):</span>
                  <span className="font-semibold">{avgGoRT.toFixed(0)}ms</span>
                </div>
              </div>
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
      title="Yanıt Baskılama Modülü (Go/No-Go)"
      showProgress={gamePhase === 'active'}
      showReactionTime={gamePhase === 'active' && currentReactionTime > 0}
      reactionTime={currentReactionTime}
      forceUpdate={forceUpdate}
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