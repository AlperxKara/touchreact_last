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

interface DualTargetStimulus {
  target: { type: 'animal' | 'object'; name: string };
  distractor: { type: 'animal' | 'object'; name: string };
  correctPosition: 'left' | 'right';
}

// Hayvan ve obje listeleri
const ANIMALS = ['aslan', 'kaplan', 'fil', 'zürafa', 'maymun', 'panda', 'kanguru', 'penguen', 'kartal', 'balina', 'yunus', 'köpek', 'kedi', 'at', 'inek', 'koyun', 'tavuk', 'ördek', 'balık', 'kelebek'];
const OBJECTS = ['masa', 'sandalye', 'kitap', 'kalem', 'telefon', 'bilgisayar', 'araba', 'ev', 'kapı', 'pencere', 'çanta', 'ayakkabı', 'gözlük', 'saat', 'çiçek', 'ağaç', 'güneş', 'ay', 'yıldız', 'bulut'];

// Hayvan ve obje emojileri
const ANIMAL_EMOJIS: { [key: string]: string } = {
  aslan: '🦁', kaplan: '🐅', fil: '🐘', zürafa: '🦒', maymun: '🐵', panda: '🐼', 
  kanguru: '🦘', penguen: '🐧', kartal: '🦅', balina: '🐋', yunus: '🐬', köpek: '🐕', 
  kedi: '🐱', at: '🐴', inek: '🐄', koyun: '🐑', tavuk: '🐔', ördek: '🦆', balık: '🐟', kelebek: '🦋'
};

const OBJECT_EMOJIS: { [key: string]: string } = {
  masa: '🪑', sandalye: '🪑', kitap: '📚', kalem: '✏️', telefon: '📱', bilgisayar: '💻', 
  araba: '🚗', ev: '🏠', kapı: '🚪', pencere: '🪟', çanta: '👜', ayakkabı: '👟', 
  gözlük: '👓', saat: '⌚', çiçek: '🌸', ağaç: '🌳', güneş: '☀️', ay: '🌙', yıldız: '⭐', bulut: '☁️'
};

export function DualTargetModule() {
  const [gamePhase, setGamePhase] = useState<'instructions' | 'active' | 'complete'>('instructions');
  const [currentStimulus, setCurrentStimulus] = useState<DualTargetStimulus | null>(null);
  const [startTime, setStartTime] = useState<number>(0);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'correct' | 'incorrect'>('correct');
  const [currentReactionTime, setCurrentReactionTime] = useState<number>(0);
  const [positionSequence, setPositionSequence] = useState<('left' | 'right')[]>([]);
  const currentTrialRef = useRef(0);
  const hasSavedRef = useRef(false);
  
  const { gameState, setGameState, trials, addTrial, clearTrials, currentParticipant, currentUser } = useStore();
  const { config: testConfig, isLoaded } = useTestConfig();
  
  useEffect(() => {
    if (isLoaded) {
      console.log('🔄 Çift Hedef useEffect çalışıyor - Config değişti:', {
        stepByStepMode: testConfig.dualTarget.stepByStepMode,
        stepByStepSequence: testConfig.dualTarget.stepByStepSequence,
        totalTrials: testConfig.dualTarget.totalTrials
      });
      
      setGameState({
        currentTrial: 0,
        totalTrials: testConfig.dualTarget.totalTrials,
        isActive: false,
        score: 0,
        streak: 0,
      });
      currentTrialRef.current = 0;
      clearTrials();
      
      // Config kontrolü - adım adım mod mu yoksa random mod mu?
      const stepByStepMode = testConfig.dualTarget.stepByStepMode;
      const stepByStepSequence = testConfig.dualTarget.stepByStepSequence;
      
      console.log('🎯 Çift Hedef pozisyon sırası oluşturuluyor:', {
        stepByStepMode,
        hasSequence: !!stepByStepSequence,
        sequenceLength: stepByStepSequence?.length,
        totalTrials: testConfig.dualTarget.totalTrials
      });
      
      let sequence: ('left' | 'right')[] = [];
      
      if (stepByStepMode && stepByStepSequence && stepByStepSequence.length > 0) {
        // Adım adım mod: Sequence'i kullan
        sequence = [...stepByStepSequence];
        console.log('✅ Çift Hedef adım adım mod - Sequence kullanılıyor:', {
          sequence: sequence,
          length: sequence.length
        });
      } else {
        // Random mod: Her trial için %50-%50 şansla random seçim
        const totalTrials = testConfig.dualTarget.totalTrials;
        
        // Her trial için bağımsız olarak %50 şansla left, %50 şansla right
        for (let i = 0; i < totalTrials; i++) {
          sequence.push(Math.random() < 0.5 ? 'left' : 'right');
        }
        
        console.log('🎲 Çift Hedef random mod - %50-%50 random seçim:', {
          totalTrials,
          sequence: sequence.join(''),
          leftCount: sequence.filter(pos => pos === 'left').length,
          rightCount: sequence.filter(pos => pos === 'right').length
        });
      }
      
      setPositionSequence(sequence);
      
      // Rastgelelik analizi
      const leftCount = sequence.filter(pos => pos === 'left').length;
      const rightCount = sequence.filter(pos => pos === 'right').length;
      const consecutiveLeft = Math.max(...sequence.join('').split('right').map(s => s.length));
      const consecutiveRight = Math.max(...sequence.join('').split('left').map(s => s.length));
      
      console.log('🎯 Çift Hedef pozisyon sırası oluşturuldu ve state\'e kaydedildi:', {
        mode: stepByStepMode ? 'Adım Adım' : 'Random',
        leftSelections: testConfig.dualTarget.leftSelections,
        rightSelections: testConfig.dualTarget.rightSelections,
        totalTrials: testConfig.dualTarget.totalTrials,
        actualLeftCount: leftCount,
        actualRightCount: rightCount,
        maxConsecutiveLeft: consecutiveLeft,
        maxConsecutiveRight: consecutiveRight,
        sequence: sequence.join(''),
        sequenceArray: sequence
      });
      
      // State güncellendikten sonra bir sonraki render'da kontrol et
      setTimeout(() => {
        console.log('🔍 Çift Hedef positionSequence state kontrolü:', {
          currentPositionSequence: positionSequence,
          newSequence: sequence,
          isEqual: JSON.stringify(positionSequence) === JSON.stringify(sequence)
        });
      }, 100);
    }
  }, [setGameState, clearTrials, testConfig, isLoaded, testConfig.dualTarget.stepByStepMode, testConfig.dualTarget.stepByStepSequence]);

  const generateStimulus = useCallback((trialNumber: number): DualTargetStimulus => {
    console.log('🎯 Çift Hedef generateStimulus başladı - Trial:', trialNumber);
    
    // localStorage'dan direkt config oku (go-no-go testindeki gibi)
    let directConfig = null;
    try {
      const rawConfig = localStorage.getItem('test-config');
      if (rawConfig) {
        directConfig = JSON.parse(rawConfig);
        console.log('🔍 Çift Hedef localStorage direkt config:', directConfig);
      }
    } catch (error) {
      console.error('❌ Çift Hedef localStorage okuma hatası:', error);
    }
    
    // Config kontrolü - önce localStorage, sonra hook
    const stepByStepMode = directConfig?.dualTarget?.stepByStepMode ?? testConfig.dualTarget.stepByStepMode;
    const stepByStepSequence = directConfig?.dualTarget?.stepByStepSequence ?? testConfig.dualTarget.stepByStepSequence;
    
    console.log('🔍 Çift Hedef Config karşılaştırması:', {
      hookConfig: {
        stepByStepMode: testConfig.dualTarget.stepByStepMode,
        sequenceLength: testConfig.dualTarget.stepByStepSequence?.length,
        sequence: testConfig.dualTarget.stepByStepSequence
      },
      localStorageConfig: {
        stepByStepMode: directConfig?.dualTarget?.stepByStepMode,
        sequenceLength: directConfig?.dualTarget?.stepByStepSequence?.length,
        sequence: directConfig?.dualTarget?.stepByStepSequence
      },
      finalConfig: {
        stepByStepMode,
        sequenceLength: stepByStepSequence?.length,
        sequence: stepByStepSequence
      }
    });
    
    // Hayvan ve obje listelerini kullan
    const animals = isLoaded ? testConfig.dualTarget.animals : ANIMALS;
    const objects = isLoaded ? testConfig.dualTarget.objects : OBJECTS;
    
    // Bir hayvan ve bir eşya seç
    const targetAnimal = animals[Math.floor(Math.random() * animals.length)];
    const distractorObject = objects[Math.floor(Math.random() * objects.length)];
    
    const target = {
      type: 'animal' as 'animal' | 'object',
      name: targetAnimal
    };
    
    const distractor = {
      type: 'object' as 'animal' | 'object',
      name: distractorObject
    };
    
    // Pozisyon sırasını belirle
    let correctPosition: 'left' | 'right' = 'left';
    
    // Adım adım mod kontrolü
    if (stepByStepMode && stepByStepSequence && stepByStepSequence.length > 0) {
      // Sequence'den pozisyonu al
      correctPosition = stepByStepSequence[trialNumber] || 'left';
      console.log('✅ Çift Hedef adım adım mod - Sequence kullanılıyor:', {
        trialNumber,
        correctPosition,
        sequenceValue: stepByStepSequence[trialNumber],
        fullSequence: stepByStepSequence
      });
    } else {
      // Random mod: positionSequence state'ini kullan
      correctPosition = positionSequence[trialNumber] || 'left';
      console.log('🎲 Çift Hedef random mod kullanılıyor:', {
        trialNumber,
        correctPosition,
        reason: !stepByStepMode ? 'step by step mode disabled' :
                !stepByStepSequence ? 'no sequence' :
                stepByStepSequence.length === 0 ? 'empty sequence' : 'unknown',
        positionSequence: positionSequence
      });
    }
    
    console.log('🎯 Çift Hedef Stimulus oluşturuldu:', {
      trialNumber,
      correctPosition,
      target: target.name,
      distractor: distractor.name,
      stepByStepMode,
      stepByStepSequence
    });
    
    return {
      target,
      distractor,
      correctPosition
    };
  }, [isLoaded, testConfig, positionSequence]);

  const presentStimulus = useCallback(() => {
    const stimulus = generateStimulus(currentTrialRef.current);
    setCurrentStimulus(stimulus);
    setStartTime(Date.now());
  }, [generateStimulus]);

  const nextTrial = useCallback(() => {
    const nextTrialIndex = currentTrialRef.current + 1;
    
    if (nextTrialIndex >= gameState.totalTrials) {
      setGamePhase('complete');
      setGameState({ isActive: false, currentTrial: nextTrialIndex });
    } else {
      currentTrialRef.current = nextTrialIndex;
      setGameState({ currentTrial: nextTrialIndex });
      setShowFeedback(false);
      setCurrentReactionTime(0); // Reaksiyon süresini sıfırla
      
      // Clear current stimulus immediately to prevent flash
      setCurrentStimulus(null);
      
      const isi = 800 + Math.random() * 400;
      console.log('🕒 Çift Hedef ISI (nextTrial -> presentStimulus):', Math.round(isi), 'ms');
      setTimeout(() => {
        presentStimulus();
      }, isi);
    }
  }, [gameState.totalTrials, setGameState, presentStimulus]);

  // Timeout kaldırıldı: kullanıcı yanıt verene kadar beklenir

  const handleResponse = useCallback((position: 'left' | 'right') => {
    if (!currentStimulus || gamePhase !== 'active') return;
    
    const responseTime = startTime ? Date.now() - startTime : 0;
    
    // Hayvanın hangi pozisyonda olduğunu belirle
    const animalPosition = currentStimulus.target.type === 'animal' 
      ? currentStimulus.correctPosition 
      : currentStimulus.correctPosition === 'left' ? 'right' : 'left';
    
    // Kullanıcı hayvana tıkladı mı?
    const correct = position === animalPosition;
    
    console.log('Çift Hedef response:', { responseTime, correct });
    
    // Anlık reaksiyon süresini güncelle
    setCurrentReactionTime(responseTime);
    
    // Gecikmeli karar kontrolü
    const delayedThreshold = isLoaded ? testConfig.dualTarget.delayedDecisionThreshold : 1000;
    const isDelayedDecision = correct && responseTime >= delayedThreshold;
    
    const trial: Trial = {
      id: currentTrialRef.current + 1,
      stimulus: `dual_target_${currentStimulus.target.type}_${currentStimulus.target.name}`,
      responseTimeMs: responseTime || 0,
      correct,
      response: position,
      timestamp: Date.now(),
      userId: currentUser?.id, // Dashboard filtreleme için eklendi
      stimulusData: { stimulus: currentStimulus },
      detailedData: {
        dualTarget: {
          targetType: currentStimulus.target.type,
          targetName: currentStimulus.target.name,
          distractorType: currentStimulus.distractor.type,
          distractorName: currentStimulus.distractor.name,
          targetPosition: currentStimulus.correctPosition,
          selectedPosition: position,
          decisionTime: responseTime,
          isDelayedDecision: isDelayedDecision,
          delayedDecisionTime: isDelayedDecision ? responseTime : null
        }
      }
    };
    
    addTrial(trial);
    
    if (correct) {
      setGameState({
        score: gameState.score + 1,
        streak: gameState.streak + 1,
      });
      setFeedbackType('correct');
    } else {
      setGameState({ streak: 0 });
      setFeedbackType('incorrect');
    }
    
    setShowFeedback(true);
    
    // Clear current stimulus immediately to prevent flash
    setCurrentStimulus(null);
    
    // Feedback'i kapat, ardından 800-1200ms boş ekrandan sonra bir sonraki trial'a geç
    setShowFeedback(false);
    const isi = 800 + Math.random() * 400;
    console.log('🕒 Çift Hedef ISI (feedback sonrası):', Math.round(isi), 'ms');
    setTimeout(() => {
      nextTrial();
    }, isi);
  }, [currentStimulus, gamePhase, startTime, gameState, addTrial, setGameState, nextTrial, isLoaded, testConfig]);

  const startTest = () => {
    setGamePhase('active');
    setGameState({ isActive: true });
    currentTrialRef.current = 0;
    
    setTimeout(() => {
      presentStimulus();
    }, 500);
  };

  // Test tamamlandığında bir kez kayıt yap
  const saveSessionData = useCallback(async () => {
    if (hasSavedRef.current) {
      console.log('⏭️ Kayıt zaten yapıldı, ikinci kez kaydetme atlandı.');
      return;
    }
    try {
      const summary = calculateSessionSummary(trials);
      const detailedAnalysis = calculateDetailedAnalysis(trials, 'CiftHedef');

      // Katılımcı hazırlığı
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
        moduleType: 'CiftHedef',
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
      await updateDetailedAnalysis(sessionId, 'CiftHedef', trials);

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

  const renderContent = () => {
    switch (gamePhase) {
      case 'instructions':
        return (
          <div className="flex items-center justify-center min-h-96 px-2 sm:px-4">
            <Card className="p-4 sm:p-8 text-center max-w-3xl w-full">
              <h2 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4">Çift Hedef Modülü (Hedef Ayırt Etme)</h2>
              <div className="text-left space-y-3 sm:space-y-4 mb-4 sm:mb-6">
                <div className="bg-blue-50 dark:bg-blue-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-blue-600 mb-1 sm:mb-2 text-sm sm:text-base">Hedeflenen Bilişsel İşlev:</h3>
                  <p className="text-blue-800 dark:text-blue-200 text-sm sm:text-base">Karar verme hızı ve doğruluğu, görsel ayrım</p>
                </div>
                
                <div className="bg-green-50 dark:bg-green-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-green-600 mb-1 sm:mb-2 text-sm sm:text-base">Modül Açıklaması:</h3>
                  <p className="text-green-800 dark:text-green-200 text-sm sm:text-base">Bir hayvan ve bir eşya görünüyor → sadece hayvana dokunma, eşyaya dokunmaktan kaçınma</p>
                </div>
                
                <div className="bg-slate-50 dark:bg-slate-800 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold mb-1 sm:mb-2 text-sm sm:text-base">Nasıl Oynanır:</h3>
                  <ul className="space-y-1 sm:space-y-2 text-xs sm:text-sm">
                    <li>• Ekranda bir hayvan ve bir eşya yan yana görünecek</li>
                    <li>• Sadece hayvana tıklayın (sol veya sağ)</li>
                    <li>• Eşyaya tıklamayın</li>
                    <li>• Hayvanın konumu rastgele değişir</li>
                    <li>• Toplam {isLoaded ? testConfig.dualTarget.totalTrials : 20} deneme yapılacak</li>
                  </ul>
                </div>
                
                <div className="bg-yellow-50 dark:bg-yellow-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-yellow-600 mb-1 sm:mb-2 text-sm sm:text-base">Örnek:</h3>
                  <p className="text-yellow-800 dark:text-yellow-200 text-sm sm:text-base">
                    Eğer sol tarafta "Aslan 🦁" ve sağ tarafta "Masa 🪑" varsa, sadece aslana tıklayın.
                    Masaya dokunmayın.
                  </p>
                </div>
                
                <div className="bg-purple-50 dark:bg-purple-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-purple-600 mb-1 sm:mb-2 text-sm sm:text-base">Toplanacak Veriler:</h3>
                  <ul className="space-y-1 sm:space-y-2 text-xs sm:text-sm">
                    <li>• Doğru hedefe verilen doğru tepkilerin sayısı ve oranı (%)</li>
                    <li>• Yanlış hedefe verilen tepkilerin sayısı ve oranı (% false alarm)</li>
                    <li>• Ortalama reaksiyon süresi (ms) — doğru seçimler için</li>
                    <li>• Karar verme gecikme süresi (gecikmeli doğru seçimler için ms)</li>
                    <li>• Pozisyon yanlılığı analizi</li>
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
          <div className="flex flex-col items-center justify-center min-h-screen px-2 sm:px-4">
            <div className="text-center w-full max-w-lg sm:max-w-2xl mb-6 sm:mb-8">
              <h3 className="text-base sm:text-lg font-semibold mb-2">Hedef: Hayvan</h3>
              <div className="flex items-center justify-center space-x-2">
                <span className="text-3xl sm:text-4xl">🐾</span>
                <span className="text-base sm:text-lg font-bold">Hayvana Tıklayın</span>
              </div>
            </div>
            
            <motion.div
              key={gameState.currentTrial}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="flex items-center justify-center space-x-8 sm:space-x-16 w-full max-w-4xl mx-auto"
            >
                {/* Sol taraf */}
                <div 
                  className="w-40 h-40 sm:w-48 sm:h-48 border-4 border-dashed border-slate-300 rounded-lg bg-slate-50 flex flex-col items-center justify-center cursor-pointer hover:border-blue-400 transition-colors touch-manipulation select-none"
                  onClick={() => handleResponse('left')}
                  onTouchStart={(e) => {
                    if (e.cancelable) {
                      e.preventDefault();
                    }
                    handleResponse('left');
                  }}
                >
                  <div className="flex flex-col items-center justify-center h-full">
                    <span className="text-8xl sm:text-9xl mb-2 sm:mb-3 flex items-center justify-center">
                      {currentStimulus.correctPosition === 'left' 
                        ? (currentStimulus.target.type === 'animal' 
                            ? ANIMAL_EMOJIS[currentStimulus.target.name] || '🐾'
                            : OBJECT_EMOJIS[currentStimulus.target.name] || '📦')
                        : (currentStimulus.distractor.type === 'animal' 
                            ? ANIMAL_EMOJIS[currentStimulus.distractor.name] || '🐾'
                            : OBJECT_EMOJIS[currentStimulus.distractor.name] || '📦')
                      }
                    </span>
                    <span className="text-base sm:text-lg text-center capitalize font-semibold leading-tight">
                      {currentStimulus.correctPosition === 'left' 
                        ? currentStimulus.target.name 
                        : currentStimulus.distractor.name}
                    </span>
                  </div>
                </div>
                
                {/* Sağ taraf */}
                <div 
                  className="w-40 h-40 sm:w-48 sm:h-48 border-4 border-dashed border-slate-300 rounded-lg bg-slate-50 flex flex-col items-center justify-center cursor-pointer hover:border-blue-400 transition-colors touch-manipulation select-none"
                  onClick={() => handleResponse('right')}
                  onTouchStart={(e) => {
                    if (e.cancelable) {
                      e.preventDefault();
                    }
                    handleResponse('right');
                  }}
                >
                  <div className="flex flex-col items-center justify-center h-full">
                    <span className="text-8xl sm:text-9xl mb-2 sm:mb-3 flex items-center justify-center">
                      {currentStimulus.correctPosition === 'right' 
                        ? (currentStimulus.target.type === 'animal' 
                            ? ANIMAL_EMOJIS[currentStimulus.target.name] || '🐾'
                            : OBJECT_EMOJIS[currentStimulus.target.name] || '📦')
                        : (currentStimulus.distractor.type === 'animal' 
                            ? ANIMAL_EMOJIS[currentStimulus.distractor.name] || '🐾'
                            : OBJECT_EMOJIS[currentStimulus.distractor.name] || '📦')
                      }
                    </span>
                    <span className="text-base sm:text-lg text-center capitalize font-semibold leading-tight">
                      {currentStimulus.correctPosition === 'right' 
                        ? currentStimulus.target.name 
                        : currentStimulus.distractor.name}
                    </span>
                  </div>
                </div>
            </motion.div>
            
            <div className="text-xs sm:text-sm text-slate-500 mt-6 sm:mt-8">
              Hedef nesneye tıklayın (sol veya sağ)
            </div>
          </div>
        );
        
      case 'complete':
        const summary = calculateSessionSummary(trials);
        const detailedAnalysis = calculateDetailedAnalysis(trials, 'CiftHedef');
        const correctTrials = trials.filter(t => t.correct);
        const incorrectTrials = trials.filter(t => !t.correct);
        
        const totalTrials = trials.length;
        const correctPercent = totalTrials > 0 ? (correctTrials.length / totalTrials) * 100 : 0;
        const falseAlarmPercent = totalTrials > 0 ? (incorrectTrials.length / totalTrials) * 100 : 0;
        
        // Sadece doğru seçimler için ortalama RT
        const avgRT = correctTrials.length > 0 
          ? correctTrials.reduce((sum, t) => sum + (t.responseTimeMs || 0), 0) / correctTrials.length 
          : 0;
        
        // Gecikmeli doğru seçimler için ortalama karar verme süresi
        const delayedThreshold = isLoaded ? testConfig.dualTarget.delayedDecisionThreshold : 1000;
        const delayedCorrectTrials = correctTrials.filter(t => (t.responseTimeMs || 0) >= delayedThreshold);
        const avgDelayedDecision = delayedCorrectTrials.length > 0
          ? delayedCorrectTrials.reduce((sum, t) => sum + (t.responseTimeMs || 0), 0) / delayedCorrectTrials.length
          : 0;
        
        // Kayıt üst seviyede useEffect ile tetikleniyor
        
        return (
          <div className="flex items-center justify-center min-h-96">
            <Card className="p-8 text-center max-w-2xl">
              <h2 className="text-2xl font-bold mb-6">Çift Hedef Testi Tamamlandı!</h2>
              <div className="space-y-3 text-left">
                <div className="flex justify-between">
                  <span>Doğru Hedefe Doğru Tepkiler:</span>
                  <span className="font-semibold">{correctTrials.length} ({correctPercent.toFixed(1)}%)</span>
                </div>
                <div className="flex justify-between">
                  <span>Yanlış Hedefe Tepkiler (False Alarm):</span>
                  <span className="font-semibold">{incorrectTrials.length} ({falseAlarmPercent.toFixed(1)}%)</span>
                </div>
                <div className="flex justify-between">
                  <span>Ortalama RT (Doğru Seçimler):</span>
                  <span className="font-semibold">{avgRT.toFixed(0)}ms</span>
                </div>
                <div className="flex justify-between">
                  <span>Karar Verme Gecikmesi (Gecikmeli Doğrular):</span>
                  <span className="font-semibold">{avgDelayedDecision.toFixed(0)}ms</span>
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
      title="Çift Hedef Modülü (Hedef Ayırt Etme)"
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
