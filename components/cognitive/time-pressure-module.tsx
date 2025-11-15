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

interface TimePressureStimulus {
  targetColor: string;
  targetShape: string;
  distractorColor: string;
  distractorShape: string;
  correctPosition: 'left' | 'right';
  timeLimit: number;
}

const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'] as const;
const SHAPES = ['circle', 'square', 'triangle', 'diamond'] as const;

const COLOR_STYLES = {
  red: 'bg-red-500',
  blue: 'bg-blue-500',
  green: 'bg-green-500',
  yellow: 'bg-yellow-500',
  purple: 'bg-purple-500',
  orange: 'bg-orange-500',
} as const;

const SHAPE_STYLES = {
  circle: 'rounded-full',
  square: 'rounded-lg',
  triangle: 'triangle',
  diamond: 'diamond',
} as const;

export function TimePressureModule() {
  const [gamePhase, setGamePhase] = useState<'instructions' | 'active' | 'complete'>('instructions');
  const [currentStimulus, setCurrentStimulus] = useState<TimePressureStimulus | null>(null);
  const [startTime, setStartTime] = useState<number>(0);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'correct' | 'incorrect'>('correct');
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [currentReactionTime, setCurrentReactionTime] = useState<number>(0);
  const [forceUpdate, setForceUpdate] = useState(0);
  const currentTrialRef = useRef(0);
  const [currentTimeLimit, setCurrentTimeLimit] = useState<number>(1000); // Adaptif zaman limiti - başlangıç 1000ms
  const correctStreakRef = useRef(0); // Doğru yanıt serisi sayacı (her 3 doğruda -50ms için)
  
  const { gameState, setGameState, trials, addTrial, clearTrials, currentParticipant, currentUser } = useStore();
  const { config: testConfig, isLoaded } = useTestConfig();
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const countdownRef = useRef<NodeJS.Timeout | null>(null);
  const hasSavedRef = useRef(false);

  // Test tamamlandığında bir kez kayıt yap
  const saveSessionData = useCallback(async () => {
    if (hasSavedRef.current) {
      console.log('⏭️ Kayıt zaten yapıldı, ikinci kez kaydetme atlandı.');
      return;
    }
    try {
      const summary = calculateSessionSummary(trials);
      const detailedAnalysis = calculateDetailedAnalysis(trials, 'ZamanSikistirmali');

      const validTrials = trials.filter(trial => {
        const isValid = trial && typeof trial.id === 'number' && trial.stimulus && typeof trial.correct === 'boolean' && trial.timestamp;
        return isValid;
      });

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
        timePressureAnalysis: detailedAnalysis.timePressureAnalysis ? {
          totalTrials: detailedAnalysis.timePressureAnalysis.totalTrials || 0,
          correctResponses: detailedAnalysis.timePressureAnalysis.correctResponses || 0,
          incorrectResponses: detailedAnalysis.timePressureAnalysis.incorrectResponses || 0,
          timeoutResponses: detailedAnalysis.timePressureAnalysis.timeoutResponses || 0,
          accuracyPercentage: detailedAnalysis.timePressureAnalysis.accuracyPercentage || 0,
          timeoutPercentage: detailedAnalysis.timePressureAnalysis.timeoutPercentage || 0,
          withinTimeLimitAccuracy: detailedAnalysis.timePressureAnalysis.withinTimeLimitAccuracy || 0,
          averageResponseTime: detailedAnalysis.timePressureAnalysis.averageResponseTime || 0,
          averageCorrectResponseTime: detailedAnalysis.timePressureAnalysis.averageCorrectResponseTime || 0,
          averageIncorrectResponseTime: detailedAnalysis.timePressureAnalysis.averageIncorrectResponseTime || 0,
          outsideTimeLimitRate: detailedAnalysis.timePressureAnalysis.outsideTimeLimitRate || 0,
          speedAccuracyScore: detailedAnalysis.timePressureAnalysis.speedAccuracyScore || 0,
          responseTimeDistribution: detailedAnalysis.timePressureAnalysis.responseTimeDistribution || [],
          accuracyByTimePressure: detailedAnalysis.timePressureAnalysis.accuracyByTimePressure || {
            fastResponses: { count: 0, accuracy: 0 },
            mediumResponses: { count: 0, accuracy: 0 },
            slowResponses: { count: 0, accuracy: 0 }
          }
        } : undefined
      } as typeof detailedAnalysis;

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
          demographics: { age: 25, gender: 'other' as any, education: 'bachelor' as any, esportsExperienceYears: 0, weeklyHours: 0 },
          group: 'Deney' as const,
          createdAt: new Date(),
          sessions: [],
        };
      }

      const session: Session = {
        id: `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        participantId: participantToUse!.id,
        userId: currentUser!.id,
        moduleType: 'ZamanSikistirmali',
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
      await updateSessionSummary(sessionId, cleanSummary);
      await updateDetailedAnalysis(sessionId, 'ZamanSikistirmali', validTrials);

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
      console.log('🔄 Zaman Sıkıştırmalı config güncellendi:', testConfig.timePressure);
      
      // İlk zaman limitini config'den al
      const initialTimeLimit = testConfig.timePressure.timeLimit || 1000;
      setCurrentTimeLimit(initialTimeLimit);
      correctStreakRef.current = 0; // Sayacı sıfırla
      
      setGameState({
        currentTrial: 0,
        totalTrials: testConfig.timePressure.totalTrials,
        isActive: false,
        score: 0,
        streak: 0,
      });
      currentTrialRef.current = 0;
      clearTrials();
    }
  }, [setGameState, clearTrials, testConfig, isLoaded]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      if (countdownRef.current) {
        clearInterval(countdownRef.current);
      }
    };
  }, []);

  const generateStimulus = useCallback((): TimePressureStimulus => {
    // Adaptif zaman limitini kullan (currentTimeLimit state'inden)
    const timeLimit = currentTimeLimit;
    // Adım adım mod aktifse sequence'den oku
    if (isLoaded && testConfig.timePressure.stepByStepMode && testConfig.timePressure.stepByStepSequence && testConfig.timePressure.stepByStepSequence.length > 0) {
      const stepIdx = currentTrialRef.current % testConfig.timePressure.stepByStepSequence.length;
      const step = testConfig.timePressure.stepByStepSequence[stepIdx]!;
      // Distractor ve pozisyonu otomatik belirle
      const availableColors = COLORS.filter(c => c !== (step.targetColor as any));
      const availableShapes = SHAPES.filter(s => s !== (step.targetShape as any));
      const distractorColor = availableColors[Math.floor(Math.random() * availableColors.length)];
      const distractorShape = availableShapes[Math.floor(Math.random() * availableShapes.length)];
      const correctPosition: 'left' | 'right' = Math.random() < 0.5 ? 'left' : 'right';
      return {
        targetColor: step.targetColor as any,
        targetShape: step.targetShape as any,
        distractorColor,
        distractorShape,
        correctPosition,
        timeLimit
      };
    }
    // Rastgele üretim
    const targetColor = COLORS[Math.floor(Math.random() * COLORS.length)];
    const targetShape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    const availableColors = COLORS.filter(color => color !== targetColor);
    const availableShapes = SHAPES.filter(shape => shape !== targetShape);
    const distractorColor = availableColors[Math.floor(Math.random() * availableColors.length)];
    const distractorShape = availableShapes[Math.floor(Math.random() * availableShapes.length)];
    const correctPosition: 'left' | 'right' = Math.random() < 0.5 ? 'left' : 'right';
    
    console.log('🎯 Yeni stimulus oluşturuldu:', {
      targetColor,
      targetShape,
      distractorColor,
      distractorShape,
      correctPosition,
      timeLimit
    });
    
    return {
      targetColor,
      targetShape,
      distractorColor,
      distractorShape,
      correctPosition,
      timeLimit
    };
  }, [currentTimeLimit]);

  const processTrial = useCallback((clickedPosition: 'left' | 'right' | 'timeout', stimulus: TimePressureStimulus, currentTrialNumber?: number) => {
    const currentTrial = currentTrialNumber !== undefined ? currentTrialNumber : currentTrialRef.current;
    
    console.log('processTrial called:', { clickedPosition, stimulus, currentTrial });
    
    const responseTime = startTime ? Date.now() - startTime : 0;
    setCurrentReactionTime(clickedPosition !== 'timeout' ? responseTime : 0);
    
    // Doğru yanıt mantığı
    let isCorrect = false;
    let responseType = 'timeout';
    
    if (clickedPosition === 'timeout') {
      isCorrect = false;
      responseType = 'timeout';
    } else {
      isCorrect = clickedPosition === stimulus.correctPosition;
      responseType = isCorrect ? 'correct' : 'incorrect';
    }
    
    console.log('Trial result:', { isCorrect, clickedPosition, correctPosition: stimulus.correctPosition, responseType });
    
    // Adaptif zaman limiti güncellemesi
    if (isCorrect) {
      // Doğru yanıt: sayacı artır
      correctStreakRef.current += 1;
      
      // Her 3 doğruda -50ms
      if (correctStreakRef.current >= 3) {
        setCurrentTimeLimit(prevLimit => {
          const newLimit = Math.max(prevLimit - 50, 800); // Minimum 800ms
          console.log('⏱️ Zaman limiti güncellendi (3 doğru):', { 
            önceki: prevLimit, 
            yeni: newLimit,
            doğruSerisi: correctStreakRef.current
          });
          return newLimit;
        });
        correctStreakRef.current = 0; // Sayacı sıfırla
      } else {
        console.log('⏱️ Doğru yanıt - seri sayacı:', correctStreakRef.current, '/3');
      }
    } else {
      // Yanlış yanıt veya timeout: +100ms ve sayacı sıfırla
      correctStreakRef.current = 0;
      setCurrentTimeLimit(prevLimit => {
        const newLimit = Math.min(prevLimit + 100, 1200); // Maximum 1200ms
        console.log('⏱️ Zaman limiti güncellendi (yanlış/timeout):', { 
          önceki: prevLimit, 
          yeni: newLimit,
          isTimeout: clickedPosition === 'timeout',
          isIncorrect: !isCorrect && clickedPosition !== 'timeout'
        });
        return newLimit;
      });
    }
    
    const newTrial = currentTrial + 1;
    
    const trial: Trial = {
      id: newTrial,
      stimulus: `${stimulus.targetColor}_${stimulus.targetShape}`,
      responseTimeMs: clickedPosition !== 'timeout' ? responseTime : stimulus.timeLimit,
      correct: isCorrect,
      response: clickedPosition,
      timestamp: Date.now(),
      userId: currentUser?.id || '',
      stimulusData: { stimulus: stimulus },
      detailedData: {
        timePressure: {
          targetColor: stimulus.targetColor,
          targetShape: stimulus.targetShape,
          distractorColor: stimulus.distractorColor,
          distractorShape: stimulus.distractorShape,
          correctPosition: stimulus.correctPosition,
          timeLimit: stimulus.timeLimit,
          responseType: responseType as 'correct' | 'timeout' | 'late',
          timeRemaining: Math.max(0, stimulus.timeLimit - responseTime)
        }
      }
    };
    
    addTrial(trial);
    
    // State güncelleme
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
    setForceUpdate(prev => prev + 1);
    
    // Timers'ı temizle
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    
    // Feedback'i kapat, ardından 800-1200ms boş ekrandan sonra bir sonraki trial'a geç
    setShowFeedback(false);
    const isi = 800 + Math.random() * 400;
    console.log('🕒 Zaman Sıkıştırmalı ISI:', Math.round(isi), 'ms');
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
  }, [startTime, gameState, addTrial, setGameState, currentUser]);

  const presentStimulus = useCallback(() => {
    console.log('presentStimulus called, gamePhase:', gamePhase);
    const stimulus = generateStimulus();
    console.log('Generated stimulus:', stimulus);
    setCurrentStimulus(stimulus);
    setStartTime(Date.now());
    
    // Mevcut timers'ı temizle
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    
    // Zaman sınırı timeout'u
    setTimeLeft(stimulus.timeLimit);
    
    timeoutRef.current = setTimeout(() => {
      console.log('Time limit reached');
      const currentTrial = currentTrialRef.current;
      processTrial('timeout', stimulus, currentTrial);
    }, stimulus.timeLimit);
    
    // Countdown timer
    countdownRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 100) {
          clearInterval(countdownRef.current!);
          return 0;
        }
        return prev - 100;
      });
    }, 100);
  }, [generateStimulus, gamePhase, processTrial]);

  const handleResponse = useCallback((clickedPosition: 'left' | 'right') => {
    if (!currentStimulus || gamePhase !== 'active') return;
    
    const currentTrial = currentTrialRef.current;
    processTrial(clickedPosition, currentStimulus, currentTrial);
  }, [currentStimulus, gamePhase, processTrial]);

  const startTest = () => {
    console.log('startTest called, setting gamePhase to active');
    setGamePhase('active');
    setGameState({ isActive: true });
    
    setTimeout(() => {
      console.log('Starting first stimulus, gamePhase:', gamePhase);
      presentStimulus();
    }, 500);
  };

  const renderShape = (color: string, shape: string, size: string = 'w-16 h-16') => {
    const colorClass = COLOR_STYLES[color as keyof typeof COLOR_STYLES];
    const shapeClass = SHAPE_STYLES[shape as keyof typeof SHAPE_STYLES];
    
    return (
      <div className={`${size} ${colorClass} ${shapeClass} flex items-center justify-center text-white font-bold text-lg`}>
        {shape === 'triangle' && '▲'}
        {shape === 'diamond' && '◆'}
        {shape === 'circle' && '●'}
        {shape === 'square' && '■'}
      </div>
    );
  };

  const renderContent = () => {
    switch (gamePhase) {
      case 'instructions':
        return (
          <div className="flex items-center justify-center min-h-96 px-2 sm:px-4">
            <Card className="p-4 sm:p-8 text-center max-w-3xl w-full">
              <h2 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4">Zaman Sıkıştırmalı Modül</h2>
              <div className="text-left space-y-3 sm:space-y-4 mb-4 sm:mb-6">
                <div className="bg-blue-50 dark:bg-blue-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-blue-600 mb-1 sm:mb-2 text-sm sm:text-base">Hedeflenen Bilişsel İşlev:</h3>
                  <p className="text-blue-800 dark:text-blue-200 text-sm sm:text-base">Hızlı karar verme, zaman baskısı altında doğru seçim yapma</p>
                </div>
                
                <div className="bg-green-50 dark:bg-green-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-green-600 mb-1 sm:mb-2 text-sm sm:text-base">Modül Açıklaması:</h3>
                  <p className="text-green-800 dark:text-green-200 text-sm sm:text-base">İki şekil yan yana görünüyor → hedef şekle hızlıca tıklama, süre sınırı var</p>
                </div>
                
                <div className="bg-slate-50 dark:bg-slate-800 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold mb-1 sm:mb-2 text-sm sm:text-base">Nasıl Oynanır:</h3>
                  <ul className="space-y-1 sm:space-y-2 text-xs sm:text-sm">
                    <li>• Ekranda 2 şekil yan yana görünecek</li>
                    <li>• Hedef şekil belirtilecek (renk + şekil)</li>
                    <li>• Hedef şekle hızlıca tıklayın (sol veya sağ)</li>
                    <li>• Süre sınırı: {isLoaded ? testConfig.timePressure.timeLimit : 2000}ms</li>
                    <li>• Toplam {isLoaded ? testConfig.timePressure.totalTrials : 20} deneme yapılacak</li>
                  </ul>
                </div>
                
                <div className="bg-yellow-50 dark:bg-yellow-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-yellow-600 mb-1 sm:mb-2 text-sm sm:text-base">Örnek:</h3>
                  <p className="text-yellow-800 dark:text-yellow-200 text-sm sm:text-base">
                    Eğer hedef "Kırmızı Kare" ise ve sol taraftaysa, sol taraftaki kırmızı kareye tıklayın.
                    Sağ taraftaki farklı şekle (örneğin mavi daire) dokunmayın.
                  </p>
                </div>
                
                <div className="bg-purple-50 dark:bg-purple-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-purple-600 mb-1 sm:mb-2 text-sm sm:text-base">Toplanacak Veriler:</h3>
                  <ul className="space-y-1 sm:space-y-2 text-xs sm:text-sm">
                    <li>• Doğru hedefe verilen doğru tepkilerin sayısı ve oranı (%)</li>
                    <li>• Yanlış hedefe verilen tepkilerin sayısı ve oranı (% false alarm)</li>
                    <li>• Ortalama reaksiyon süresi (ms) — doğru seçimler için</li>
                    <li>• Zaman baskısı altında karar verme performansı</li>
                    <li>• Timeout oranı (süre dolmadan tepki verememe)</li>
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
        if (!currentStimulus) return null;
        
        return (
          <div className="flex flex-col items-center justify-center min-h-96 space-y-4 sm:space-y-8 px-2 sm:px-4">
            {/* Hedef gösterimi */}
            <div className="text-center">
              <h3 className="text-lg sm:text-xl font-bold mb-3 sm:mb-4">Hedef:</h3>
              <div className="flex items-center justify-center space-x-2 sm:space-x-4">
                {renderShape(currentStimulus.targetColor, currentStimulus.targetShape, 'w-16 h-16 sm:w-20 sm:h-20')}
                <span className="text-base sm:text-lg font-semibold">
                  {currentStimulus.targetColor.charAt(0).toUpperCase() + currentStimulus.targetColor.slice(1)} {currentStimulus.targetShape.charAt(0).toUpperCase() + currentStimulus.targetShape.slice(1)}
                </span>
              </div>
            </div>
            
            {/* Kalan süre */}
            <div className="text-center">
              <div className="text-lg sm:text-2xl font-bold text-red-600">
                Kalan Süre: {(timeLeft / 1000).toFixed(1)}s
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2 sm:h-3 mt-2">
                <div 
                  className={`h-2 sm:h-3 rounded-full transition-all duration-100 ${
                    timeLeft > currentStimulus.timeLimit * 0.6 ? 'bg-green-500' : 
                    timeLeft > currentStimulus.timeLimit * 0.3 ? 'bg-yellow-500' : 'bg-red-500'
                  }`}
                  style={{ 
                    width: `${(timeLeft / currentStimulus.timeLimit) * 100}%` 
                  }}
                ></div>
              </div>
            </div>
            
            {/* Stimulus çifti */}
            <div className="flex items-center justify-center space-x-8 sm:space-x-16">
              {/* Sol şekil */}
              <motion.div
                key={`left-${forceUpdate}`}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="cursor-pointer touch-manipulation select-none min-h-[80px] min-w-[80px] sm:min-h-[96px] sm:min-w-[96px] flex items-center justify-center"
                onClick={() => handleResponse('left')}
                onTouchStart={(e) => {
                  if (e.cancelable) {
                    e.preventDefault();
                  }
                  handleResponse('left');
                }}
              >
                {renderShape(
                  currentStimulus.correctPosition === 'left' 
                    ? currentStimulus.targetColor 
                    : currentStimulus.distractorColor,
                  currentStimulus.correctPosition === 'left' 
                    ? currentStimulus.targetShape 
                    : currentStimulus.distractorShape,
                  'w-16 h-16 sm:w-24 sm:h-24'
                )}
              </motion.div>
              
              {/* Sağ şekil */}
              <motion.div
                key={`right-${forceUpdate}`}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="cursor-pointer touch-manipulation select-none min-h-[80px] min-w-[80px] sm:min-h-[96px] sm:min-w-[96px] flex items-center justify-center"
                onClick={() => handleResponse('right')}
                onTouchStart={(e) => {
                  if (e.cancelable) {
                    e.preventDefault();
                  }
                  handleResponse('right');
                }}
              >
                {renderShape(
                  currentStimulus.correctPosition === 'right' 
                    ? currentStimulus.targetColor 
                    : currentStimulus.distractorColor,
                  currentStimulus.correctPosition === 'right' 
                    ? currentStimulus.targetShape 
                    : currentStimulus.distractorShape,
                  'w-16 h-16 sm:w-24 sm:h-24'
                )}
              </motion.div>
            </div>
          </div>
        );

      case 'complete':
        const summary = calculateSessionSummary(trials);
        const detailedAnalysis = calculateDetailedAnalysis(trials, 'ZamanSikistirmali');
        
        // Kayıt üst seviyede useEffect ile tetikleniyor
            console.log('Store\'dan alınan katılımcı:', currentParticipant);
            console.log('Store\'dan alınan kullanıcı:', currentUser);
            console.log('Deneme sayısı:', trials.length);
            
            // Katılımcı yoksa geçici bir katılımcı oluştur
            let participantToUse = currentParticipant;
            if (!currentParticipant) {
              console.warn('⚠️ Katılımcı bulunamadı, geçici katılımcı oluşturuluyor...');
              
              if (!currentUser) {
                console.error('❌ Kullanıcı da bulunamadı - kaydetme işlemi iptal edildi');
                alert('❌ Kullanıcı bilgileri bulunamadı! Lütfen tekrar giriş yapın.');
                window.location.href = '/';
                return;
              }
              
              // Geçici katılımcı oluştur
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
              
              console.log('📝 Geçici katılımcı oluşturuldu:', participantToUse);
            }

            // Denemeleri temizle ve doğrula
            const validTrials = trials.filter(trial => {
              const isValid = trial && 
                typeof trial.id === 'number' && 
                trial.stimulus && 
                typeof trial.correct === 'boolean' &&
                trial.timestamp;
              
              if (!isValid) {
                console.warn('⚠️ Geçersiz deneme bulundu:', trial);
              }
              return isValid;
            });

            console.log(`📊 ${validTrials.length}/${trials.length} geçerli deneme bulundu`);

            // Summary ve detailedAnalysis verilerini temizle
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
              // Undefined değerleri temizle
              timePressureAnalysis: detailedAnalysis.timePressureAnalysis ? {
                totalTrials: detailedAnalysis.timePressureAnalysis.totalTrials || 0,
                correctResponses: detailedAnalysis.timePressureAnalysis.correctResponses || 0,
                incorrectResponses: detailedAnalysis.timePressureAnalysis.incorrectResponses || 0,
                timeoutResponses: detailedAnalysis.timePressureAnalysis.timeoutResponses || 0,
                accuracyPercentage: detailedAnalysis.timePressureAnalysis.accuracyPercentage || 0,
                timeoutPercentage: detailedAnalysis.timePressureAnalysis.timeoutPercentage || 0,
                withinTimeLimitAccuracy: detailedAnalysis.timePressureAnalysis.withinTimeLimitAccuracy || 0,
                averageResponseTime: detailedAnalysis.timePressureAnalysis.averageResponseTime || 0,
                averageCorrectResponseTime: detailedAnalysis.timePressureAnalysis.averageCorrectResponseTime || 0,
                averageIncorrectResponseTime: detailedAnalysis.timePressureAnalysis.averageIncorrectResponseTime || 0,
                outsideTimeLimitRate: detailedAnalysis.timePressureAnalysis.outsideTimeLimitRate || 0,
                speedAccuracyScore: detailedAnalysis.timePressureAnalysis.speedAccuracyScore || 0,
                responseTimeDistribution: detailedAnalysis.timePressureAnalysis.responseTimeDistribution || [],
                accuracyByTimePressure: detailedAnalysis.timePressureAnalysis.accuracyByTimePressure || {
                  fastResponses: { count: 0, accuracy: 0 },
                  mediumResponses: { count: 0, accuracy: 0 },
                  slowResponses: { count: 0, accuracy: 0 }
                }
              } : undefined
            };

            // Kayıt üst seviyede useEffect ile tetikleniyor
        
        const correctTrials = trials.filter(t => t.correct);
        const timeoutTrials = trials.filter(t => t.response === 'timeout');
        const avgRT = correctTrials.length > 0 
          ? correctTrials.reduce((sum, t) => sum + (t.responseTimeMs || 0), 0) / correctTrials.length 
          : 0;
        
        return (
          <div className="flex items-center justify-center min-h-96">
            <Card className="p-8 text-center max-w-2xl">
              <h2 className="text-2xl font-bold mb-6">Zaman Sıkıştırmalı Testi Tamamlandı!</h2>
              <div className="space-y-4 text-left">
                <div className="border-b pb-2">
                  <div className="font-semibold text-green-600 mb-2">Performans Özeti:</div>
                  <div className="flex justify-between">
                    <span>Toplam Deneme:</span>
                    <span className="font-semibold">{gameState.totalTrials}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Doğru Cevap:</span>
                    <span className="font-semibold">{gameState.score} ({gameState.totalTrials > 0 ? ((gameState.score / gameState.totalTrials) * 100).toFixed(1) : 0}%)</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Yanlış Cevap:</span>
                    <span className="font-semibold">{gameState.totalTrials - gameState.score - timeoutTrials.length} ({gameState.totalTrials > 0 ? (((gameState.totalTrials - gameState.score - timeoutTrials.length) / gameState.totalTrials) * 100).toFixed(1) : 0}%)</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Timeout (Süre Doldu):</span>
                    <span className="font-semibold">{timeoutTrials.length} ({gameState.totalTrials > 0 ? ((timeoutTrials.length / gameState.totalTrials) * 100).toFixed(1) : 0}%)</span>
                  </div>
                </div>
                
                <div className="border-b pb-2">
                  <div className="font-semibold text-blue-600 mb-2">Zaman Analizi:</div>
                  <div className="flex justify-between">
                    <span>Ortalama RT (Doğru):</span>
                    <span className="font-semibold">{avgRT.toFixed(0)}ms</span>
                  </div>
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
      title="Zaman Sıkıştırmalı Modül"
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