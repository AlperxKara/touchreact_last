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

interface SelectiveAttentionStimulus {
  color: string;
  shape: string;
  isTarget: boolean;
  position: { x: number; y: number };
}

const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'] as const;
const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'star', 'hexagon'] as const;

const COLOR_STYLES = {
  red: 'bg-red-500',
  blue: 'bg-blue-500',
  green: 'bg-green-500',
  yellow: 'bg-yellow-500',
  purple: 'bg-purple-500',
  orange: 'bg-orange-500',
};

const SHAPE_STYLES = {
  circle: 'rounded-full',
  square: 'rounded-none',
  triangle: 'triangle',
  diamond: 'diamond',
  star: 'star',
  hexagon: 'hexagon',
};

export function SelectiveAttentionModule() {
  const [gamePhase, setGamePhase] = useState<'instructions' | 'active' | 'complete'>('instructions');
  const [currentStimuli, setCurrentStimuli] = useState<SelectiveAttentionStimulus[]>([]);
  const [targetColor, setTargetColor] = useState<string>('');
  const [targetShape, setTargetShape] = useState<string>('');
  const [startTime, setStartTime] = useState<number>(0);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'correct' | 'incorrect'>('correct');
  const [currentReactionTime, setCurrentReactionTime] = useState<number>(0);
  const [lastTargetPosition, setLastTargetPosition] = useState<{ x: number; y: number } | null>(null); // Son hedef pozisyonunu takip et
  const [usedZones, setUsedZones] = useState<number[]>([]); // Kullanılan bölgeleri takip et
  const [timeLeft, setTimeLeft] = useState<number>(0); // Geri sayım için
  const countdownRef = useRef<NodeJS.Timeout | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const currentTrialRef = useRef(0);
  const hasSavedRef = useRef(false);
  
  const { gameState, setGameState, trials, addTrial, clearTrials, currentParticipant, currentUser } = useStore();
  const { config: testConfig, isLoaded } = useTestConfig();
  
  useEffect(() => {
    if (isLoaded) {
      setGameState({
        currentTrial: 0,
        totalTrials: testConfig.selectiveAttention.totalTrials,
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

  // Test tamamlandığında bir kez kayıt yap
  const saveSessionData = useCallback(async () => {
    if (hasSavedRef.current) {
      console.log('⏭️ Kayıt zaten yapıldı, ikinci kez kaydetme atlandı.');
      return;
    }
    try {
      const summary = calculateSessionSummary(trials);
      const detailedAnalysis = calculateDetailedAnalysis(trials, 'SeciciDikkat');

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
        moduleType: 'SeciciDikkat',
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
      await updateDetailedAnalysis(sessionId, 'SeciciDikkat', trials);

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

  const processTrial = useCallback((clickedOnTarget: boolean, stimulus: SelectiveAttentionStimulus, currentTrialNumber?: number, isTimeout: boolean = false) => {
    // currentTrialNumber parametresi varsa onu kullan, yoksa ref'ten al
    const currentTrial = currentTrialNumber !== undefined ? currentTrialNumber : currentTrialRef.current;
    
    console.log('processTrial called:', { clickedOnTarget, currentTrial, currentTrialNumber, isTimeout });
    
    const responseTime = startTime ? Date.now() - startTime : 0;
    setCurrentReactionTime(clickedOnTarget ? responseTime : 0);
    
    const isCorrect = clickedOnTarget; // Sadece hedefe tıklanırsa doğru
    const newTrial = currentTrial + 1;
    
    // Timeout durumunu özel olarak işaretle
    let actualResponseTime: number;
    let actualResponse: string;
    let responseTypeValue: 'no_response' | 'correct_target' | 'incorrect_target' | 'distractor_click';
    
    if (isTimeout) {
      // Timeout durumu: responseTime timeout süresi kadar olacak
      const responseTimeout = isLoaded ? testConfig.selectiveAttention.responseTimeout : 5000;
      actualResponseTime = responseTime >= responseTimeout ? responseTimeout : responseTime;
      actualResponse = 'timeout';
      responseTypeValue = 'no_response';
    } else if (clickedOnTarget) {
      // Doğru hedefe tıklama
      actualResponseTime = responseTime;
      actualResponse = 'correct_target';
      responseTypeValue = 'correct_target';
    } else if (responseTime > 0) {
      // Yanlış hedefe tıklama (responseTime > 0 ama clickedOnTarget = false)
      actualResponseTime = responseTime;
      actualResponse = 'wrong_target';
      responseTypeValue = 'distractor_click';
    } else {
      // Hiç tıklama yok (bu durum normalde olmamalı ama güvenlik için)
      actualResponseTime = 0;
      actualResponse = 'no_response';
      responseTypeValue = 'no_response';
    }
    
    const trial: Trial = {
      id: newTrial,
      stimulus: `target_${targetColor}_${targetShape}_with_distractors`,
      responseTimeMs: actualResponseTime,
      correct: isCorrect,
      response: actualResponse,
      timestamp: Date.now(),
      userId: currentUser?.id,
      stimulusData: { stimuli: currentStimuli, targetColor, targetShape },
      detailedData: {
        selectiveAttention: {
          targetColor,
          targetShape,
          distractorCount: currentStimuli.filter(s => !s.isTarget).length,
          distractorPositions: currentStimuli.filter(s => !s.isTarget).map(s => ({
            x: s.position.x,
            y: s.position.y,
            color: s.color,
            shape: s.shape
          })),
          targetPosition: currentStimuli.find(s => s.isTarget)?.position || { x: 0, y: 0 },
          responseType: responseTypeValue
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
    setCurrentStimuli([]);
    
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
    console.log('🕒 Seçici Dikkat ISI:', Math.round(isi), 'ms');
    setTimeout(() => {
      console.log('Checking test completion:', { newTrial, totalTrials: gameState.totalTrials });
      
      if (newTrial >= gameState.totalTrials) {
        console.log('Test completed!');
        setGamePhase('complete');
        setGameState({ isActive: false, currentTrial: newTrial });
      } else {
        console.log('Moving to next trial:', newTrial + 1);
        presentStimuli();
      }
    }, isi);
  }, [startTime, gameState, addTrial, setGameState, currentUser, currentStimuli, targetColor, targetShape, isLoaded, testConfig]);

  const generateStimuli = useCallback((): SelectiveAttentionStimulus[] => {
    if (!targetColor || !targetShape) return [];
    
    const stimuli: SelectiveAttentionStimulus[] = [];
    
    // Mobil cihazlar için responsive boyutlar
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const boxWidth = isMobile ? 300 : 384;
    const boxHeight = isMobile ? 300 : 384;
    const margin = isMobile ? 20 : 30; // Daha küçük margin - daha geniş alan
    const shapeSize = isMobile ? 48 : 64; // Şekil boyutu (w-12 h-12 = 48px, w-16 h-16 = 64px)
    const minDistance = shapeSize + 20; // Şekil boyutu + 20px güvenlik mesafesi
    const maxAttempts = 50; // Pozisyon bulma için daha fazla deneme
    
    // 5 şekil oluştur (1 hedef + 4 distractor)
    const totalShapes = 5;
    const positions: { x: number; y: number }[] = [];
    
    // Hedef şekli ekle (ekranı 12 bölgeye ayırarak garantili dağılım)
    const zones = [
      // Köşeler
      { x: margin + 0.1 * (boxWidth - 2 * margin), y: margin + 0.1 * (boxHeight - 2 * margin) }, // Sol üst
      { x: margin + 0.9 * (boxWidth - 2 * margin), y: margin + 0.1 * (boxHeight - 2 * margin) }, // Sağ üst
      { x: margin + 0.1 * (boxWidth - 2 * margin), y: margin + 0.9 * (boxHeight - 2 * margin) }, // Sol alt
      { x: margin + 0.9 * (boxWidth - 2 * margin), y: margin + 0.9 * (boxHeight - 2 * margin) }, // Sağ alt
      
      // Kenarlar
      { x: margin + 0.1 * (boxWidth - 2 * margin), y: margin + 0.5 * (boxHeight - 2 * margin) }, // Sol orta
      { x: margin + 0.9 * (boxWidth - 2 * margin), y: margin + 0.5 * (boxHeight - 2 * margin) }, // Sağ orta
      { x: margin + 0.5 * (boxWidth - 2 * margin), y: margin + 0.1 * (boxHeight - 2 * margin) }, // Üst orta
      { x: margin + 0.5 * (boxWidth - 2 * margin), y: margin + 0.9 * (boxHeight - 2 * margin) }, // Alt orta
      
      // İç bölgeler
      { x: margin + 0.3 * (boxWidth - 2 * margin), y: margin + 0.3 * (boxHeight - 2 * margin) }, // Sol üst iç
      { x: margin + 0.7 * (boxWidth - 2 * margin), y: margin + 0.3 * (boxHeight - 2 * margin) }, // Sağ üst iç
      { x: margin + 0.3 * (boxWidth - 2 * margin), y: margin + 0.7 * (boxHeight - 2 * margin) }, // Sol alt iç
      { x: margin + 0.7 * (boxWidth - 2 * margin), y: margin + 0.7 * (boxHeight - 2 * margin) }  // Sağ alt iç
    ];
    
    // Kullanılmayan bölgeleri bul
    let availableZones = zones.map((_, index) => index);
    if (usedZones && usedZones.length >= zones.length) {
      setUsedZones([]);
      availableZones = zones.map((_, index) => index);
    } else if (usedZones) {
      availableZones = zones.map((_, index) => index).filter(index => !usedZones.includes(index));
    }
    
    // Rastgele bölge seç
    const selectedZoneIndex = availableZones[Math.floor(Math.random() * availableZones.length)];
    const selectedZone = zones[selectedZoneIndex];
    
    // Kullanılan bölgeyi kaydet
    setUsedZones(prev => [...(prev || []), selectedZoneIndex]);
    
    // Seçilen bölge etrafında rastgele varyasyon
    const targetPosition = {
      x: selectedZone.x + (Math.random() - 0.5) * 30, // ±15px rastgele
      y: selectedZone.y + (Math.random() - 0.5) * 30
    };
    
    // Son pozisyonu kaydet
    setLastTargetPosition(targetPosition);
    
    const targetStimulus: SelectiveAttentionStimulus = {
      color: targetColor,
      shape: targetShape,
      isTarget: true,
      position: targetPosition,
    };
    stimuli.push(targetStimulus);
    positions.push(targetPosition);
    
    // 4 distractor şekli ekle - gelişmiş çakışma kontrolü ile
    for (let i = 0; i < 4; i++) {
      let validPosition: { x: number; y: number } | null = null;
      let attempts = 0;
      
      // Pozisyon bulma algoritması
      while (attempts < maxAttempts && !validPosition) {
        const candidatePosition = {
          x: margin + Math.random() * (boxWidth - 2 * margin),
          y: margin + Math.random() * (boxHeight - 2 * margin)
        };
        
        // Çakışma kontrolü - tüm mevcut pozisyonlarla karşılaştır
        const hasCollision = positions.some(pos => {
          const distance = Math.sqrt(
            Math.pow(pos.x - candidatePosition.x, 2) + 
            Math.pow(pos.y - candidatePosition.y, 2)
          );
          return distance < minDistance;
        });
        
        if (!hasCollision) {
          validPosition = candidatePosition;
        }
        
        attempts++;
      }
      
      // Eğer geçerli pozisyon bulunamazsa, en az çakışan pozisyonu kullan
      if (!validPosition) {
        console.warn(`Distractor ${i + 1} için ideal pozisyon bulunamadı, en az çakışan pozisyon kullanılıyor`);
        
        let bestPosition = { x: margin + Math.random() * (boxWidth - 2 * margin), y: margin + Math.random() * (boxHeight - 2 * margin) };
        let minCollisionDistance = Infinity;
        
        // 20 rastgele pozisyon dene ve en az çakışanı seç
        for (let j = 0; j < 20; j++) {
          const testPosition = {
            x: margin + Math.random() * (boxWidth - 2 * margin),
            y: margin + Math.random() * (boxHeight - 2 * margin)
          };
          
          const minDistanceToOthers = Math.min(
            ...positions.map(pos => 
              Math.sqrt(
                Math.pow(pos.x - testPosition.x, 2) + 
                Math.pow(pos.y - testPosition.y, 2)
              )
            )
          );
          
          if (minDistanceToOthers > minCollisionDistance) {
            minCollisionDistance = minDistanceToOthers;
            bestPosition = testPosition;
          }
        }
        
        validPosition = bestPosition;
      }
      
      // Rastgele renk ve şekil seç (hedef ile aynı olabilir - dikkat dağıtıcı olması için)
      const distractorColor = COLORS[Math.floor(Math.random() * COLORS.length)];
      const distractorShape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
      
      const distractorStimulus: SelectiveAttentionStimulus = {
        color: distractorColor,
        shape: distractorShape,
        isTarget: false,
        position: validPosition,
      };
      
      stimuli.push(distractorStimulus);
      positions.push(validPosition);
    }
    
    return stimuli;
  }, [targetColor, targetShape]);

  // New function that can be called with specific target values
  const generateStimuliWithTarget = useCallback((color: string, shape: string): SelectiveAttentionStimulus[] => {
    const stimuli: SelectiveAttentionStimulus[] = [];
    
    // Mobil cihazlar için responsive boyutlar
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const boxWidth = isMobile ? 300 : 384;
    const boxHeight = isMobile ? 300 : 384;
    const margin = isMobile ? 20 : 30; // Daha küçük margin - daha geniş alan
    const shapeSize = isMobile ? 48 : 64; // Şekil boyutu (w-12 h-12 = 48px, w-16 h-16 = 64px)
    const minDistance = shapeSize + 20; // Şekil boyutu + 20px güvenlik mesafesi
    const maxAttempts = 50; // Pozisyon bulma için daha fazla deneme
    
    // 5 şekil oluştur (1 hedef + 4 distractor)
    const positions: { x: number; y: number }[] = [];
    
    // Hedef şekli ekle (ekranı 12 bölgeye ayırarak garantili dağılım)
    const zones = [
      // Köşeler
      { x: margin + 0.1 * (boxWidth - 2 * margin), y: margin + 0.1 * (boxHeight - 2 * margin) }, // Sol üst
      { x: margin + 0.9 * (boxWidth - 2 * margin), y: margin + 0.1 * (boxHeight - 2 * margin) }, // Sağ üst
      { x: margin + 0.1 * (boxWidth - 2 * margin), y: margin + 0.9 * (boxHeight - 2 * margin) }, // Sol alt
      { x: margin + 0.9 * (boxWidth - 2 * margin), y: margin + 0.9 * (boxHeight - 2 * margin) }, // Sağ alt
      
      // Kenarlar
      { x: margin + 0.1 * (boxWidth - 2 * margin), y: margin + 0.5 * (boxHeight - 2 * margin) }, // Sol orta
      { x: margin + 0.9 * (boxWidth - 2 * margin), y: margin + 0.5 * (boxHeight - 2 * margin) }, // Sağ orta
      { x: margin + 0.5 * (boxWidth - 2 * margin), y: margin + 0.1 * (boxHeight - 2 * margin) }, // Üst orta
      { x: margin + 0.5 * (boxWidth - 2 * margin), y: margin + 0.9 * (boxHeight - 2 * margin) }, // Alt orta
      
      // İç bölgeler
      { x: margin + 0.3 * (boxWidth - 2 * margin), y: margin + 0.3 * (boxHeight - 2 * margin) }, // Sol üst iç
      { x: margin + 0.7 * (boxWidth - 2 * margin), y: margin + 0.3 * (boxHeight - 2 * margin) }, // Sağ üst iç
      { x: margin + 0.3 * (boxWidth - 2 * margin), y: margin + 0.7 * (boxHeight - 2 * margin) }, // Sol alt iç
      { x: margin + 0.7 * (boxWidth - 2 * margin), y: margin + 0.7 * (boxHeight - 2 * margin) }  // Sağ alt iç
    ];
    
    // Kullanılmayan bölgeleri bul
    let availableZones = zones.map((_, index) => index);
    if (usedZones && usedZones.length >= zones.length) {
      setUsedZones([]);
      availableZones = zones.map((_, index) => index);
    } else if (usedZones) {
      availableZones = zones.map((_, index) => index).filter(index => !usedZones.includes(index));
    }
    
    // Rastgele bölge seç
    const selectedZoneIndex = availableZones[Math.floor(Math.random() * availableZones.length)];
    const selectedZone = zones[selectedZoneIndex];
    
    // Kullanılan bölgeyi kaydet
    setUsedZones(prev => [...(prev || []), selectedZoneIndex]);
    
    // Seçilen bölge etrafında rastgele varyasyon
    const targetPosition = {
      x: selectedZone.x + (Math.random() - 0.5) * 30, // ±15px rastgele
      y: selectedZone.y + (Math.random() - 0.5) * 30
    };
    
    // Son pozisyonu kaydet
    setLastTargetPosition(targetPosition);
    
    const targetStimulus: SelectiveAttentionStimulus = {
      color: color,
      shape: shape,
      isTarget: true,
      position: targetPosition,
    };
    stimuli.push(targetStimulus);
    positions.push(targetPosition);
    
    // 4 distractor şekli ekle - gelişmiş çakışma kontrolü ile
    for (let i = 0; i < 4; i++) {
      let validPosition: { x: number; y: number } | null = null;
      let attempts = 0;
      
      // Pozisyon bulma algoritması
      while (attempts < maxAttempts && !validPosition) {
        const candidatePosition = {
          x: margin + Math.random() * (boxWidth - 2 * margin),
          y: margin + Math.random() * (boxHeight - 2 * margin)
        };
        
        // Çakışma kontrolü - tüm mevcut pozisyonlarla karşılaştır
        const hasCollision = positions.some(pos => {
          const distance = Math.sqrt(
            Math.pow(pos.x - candidatePosition.x, 2) + 
            Math.pow(pos.y - candidatePosition.y, 2)
          );
          return distance < minDistance;
        });
        
        if (!hasCollision) {
          validPosition = candidatePosition;
        }
        
        attempts++;
      }
      
      // Eğer geçerli pozisyon bulunamazsa, en az çakışan pozisyonu kullan
      if (!validPosition) {
        console.warn(`Distractor ${i + 1} için ideal pozisyon bulunamadı, en az çakışan pozisyon kullanılıyor`);
        
        let bestPosition = { x: margin + Math.random() * (boxWidth - 2 * margin), y: margin + Math.random() * (boxHeight - 2 * margin) };
        let minCollisionDistance = Infinity;
        
        // 20 rastgele pozisyon dene ve en az çakışanı seç
        for (let j = 0; j < 20; j++) {
          const testPosition = {
            x: margin + Math.random() * (boxWidth - 2 * margin),
            y: margin + Math.random() * (boxHeight - 2 * margin)
          };
          
          const minDistanceToOthers = Math.min(
            ...positions.map(pos => 
              Math.sqrt(
                Math.pow(pos.x - testPosition.x, 2) + 
                Math.pow(pos.y - testPosition.y, 2)
              )
            )
          );
          
          if (minDistanceToOthers > minCollisionDistance) {
            minCollisionDistance = minDistanceToOthers;
            bestPosition = testPosition;
          }
        }
        
        validPosition = bestPosition;
      }
      
      // Rastgele renk ve şekil seç (hedef ile aynı olmamalı)
      const availableColors = COLORS.filter(c => c !== color);
      const availableShapes = SHAPES.filter(s => s !== shape);
      
      const distractorColor = availableColors[Math.floor(Math.random() * availableColors.length)];
      const distractorShape = availableShapes[Math.floor(Math.random() * availableShapes.length)];
      
      const distractorStimulus: SelectiveAttentionStimulus = {
        color: distractorColor,
        shape: distractorShape,
        isTarget: false,
        position: validPosition,
      };
      
      stimuli.push(distractorStimulus);
      positions.push(validPosition);
    }
    
    return stimuli;
  }, []);


  const presentStimuli = useCallback(() => {
    console.log('presentStimuli called, gamePhase:', gamePhase);
    console.log('🔍 Trial bilgileri:', {
      gameStateCurrentTrial: gameState.currentTrial,
      currentTrialRef: currentTrialRef.current
    });
    
    // Admin panelinden gelen konfigürasyonu direkt kullan
    const configuredTargetColor = isLoaded ? testConfig.selectiveAttention.selectedTargetColor : 'red';
    const configuredTargetShape = isLoaded ? testConfig.selectiveAttention.selectedTargetShape : 'circle';
    
    console.log('🎯 Hedef bilgileri:', {
      targetColor,
      targetShape,
      configuredTargetColor,
      configuredTargetShape
    });
    
    const stimuli = generateStimuliWithTarget(configuredTargetColor, configuredTargetShape);
    if (stimuli.length === 0) return;
    
    console.log('Generated stimuli:', stimuli.length);
    setCurrentStimuli(stimuli);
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
    
    // Set countdown timer from admin config
    const responseTimeout = isLoaded ? testConfig.selectiveAttention.responseTimeout : 5000;
    setTimeLeft(responseTimeout);
    
    // Start countdown timer
    countdownRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 100) {
          clearInterval(countdownRef.current!);
          return 0;
        }
        return prev - 100;
      });
    }, 100);
    
    // Auto-advance after configured timeout
    timeoutRef.current = setTimeout(() => {
      console.log('Timeout triggered in presentStimuli');
      // Closure sorunu için currentTrialRef.current değerini sakla
      const currentTrial = currentTrialRef.current;
      console.log('Processing timeout - no response, currentTrial:', currentTrial);
      // Hedef stimulus'u bul (ilk hedef olan)
      const targetStimulus = stimuli.find(s => s.isTarget);
      if (targetStimulus) {
        processTrial(false, targetStimulus, currentTrial, true); // Timeout durumu
      }
    }, responseTimeout);
  }, [generateStimuliWithTarget, gamePhase, isLoaded, testConfig, processTrial]);


  const handleResponse = useCallback((stimulus: SelectiveAttentionStimulus) => {
    if (gamePhase !== 'active') return;
    
    const currentTrial = currentTrialRef.current;
    const correct = stimulus.isTarget;
    
    console.log('handleResponse called:', { correct, currentTrial });
    processTrial(correct, stimulus, currentTrial);
  }, [gamePhase, processTrial]);

  const startTest = () => {
    console.log('startTest called, setting gamePhase to active');
    setGamePhase('active');
    setGameState({ isActive: true });
    
    // Use admin panel configured target instead of random
    const configuredTargetColor = isLoaded ? testConfig.selectiveAttention.selectedTargetColor : 'red';
    const configuredTargetShape = isLoaded ? testConfig.selectiveAttention.selectedTargetShape : 'circle';
    
    console.log('Starting test with configured target:', { configuredTargetColor, configuredTargetShape });
    
    // Son pozisyonu ve kullanılan bölgeleri sıfırla
    setLastTargetPosition(null);
    setUsedZones([]);
    
    setTargetColor(configuredTargetColor);
    setTargetShape(configuredTargetShape);
    
    setTimeout(() => {
      console.log('Starting first stimulus, gamePhase:', gamePhase);
      presentStimuli();
    }, 500);
  };

  const renderContent = () => {
    switch (gamePhase) {
      case 'instructions':
        return (
          <div className="flex items-center justify-center min-h-96 px-2 sm:px-4">
            <Card className="p-4 sm:p-8 text-center max-w-3xl w-full">
              <h2 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4">Seçici Dikkat Modülü (Renk & Şekil)</h2>
              <div className="text-left space-y-3 sm:space-y-4 mb-4 sm:mb-6">
                <div className="bg-blue-50 dark:bg-blue-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-blue-600 mb-1 sm:mb-2 text-sm sm:text-base">Hedeflenen Bilişsel İşlev:</h3>
                  <p className="text-blue-800 dark:text-blue-200 text-sm sm:text-base">Seçici dikkat, uyaran ayırt etme</p>
                </div>
                
                <div className="bg-green-50 dark:bg-green-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-green-600 mb-1 sm:mb-2 text-sm sm:text-base">Modül Açıklaması:</h3>
                  <p className="text-green-800 dark:text-green-200 text-sm sm:text-base">Sadece belirlenen renk/şekil kombinasyonuna dokunma, diğerlerine dokunmama</p>
                </div>
                
                <div className="bg-slate-50 dark:bg-slate-800 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold mb-1 sm:mb-2 text-sm sm:text-base">Nasıl Oynanır:</h3>
                  <ul className="space-y-1 sm:space-y-2 text-xs sm:text-sm">
                    <li>• Ekranda 5 farklı nesne belirecek</li>
                    <li>• Sadece belirlenen hedef renk/şekil kombinasyonuna tıklayın</li>
                    <li>• Diğer nesnelere tıklamayın</li>
                    <li>• Hedef her denemede rastgele seçilir</li>
                    <li>• Toplam {isLoaded ? testConfig.selectiveAttention.totalTrials : 30} deneme yapılacak</li>
                  </ul>
                </div>
                
                <div className="bg-yellow-50 dark:bg-yellow-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-yellow-600 mb-1 sm:mb-2 text-sm sm:text-base">Hedef:</h3>
                  <p className="text-yellow-800 dark:text-yellow-200 text-sm sm:text-base">
                    {isLoaded ? `${testConfig.selectiveAttention.selectedTargetColor === 'red' ? 'Kırmızı' : 
                     testConfig.selectiveAttention.selectedTargetColor === 'blue' ? 'Mavi' : 
                     testConfig.selectiveAttention.selectedTargetColor === 'green' ? 'Yeşil' : 
                     testConfig.selectiveAttention.selectedTargetColor === 'yellow' ? 'Sarı' : 
                     testConfig.selectiveAttention.selectedTargetColor === 'purple' ? 'Mor' : 'Turuncu'} ${testConfig.selectiveAttention.selectedTargetShape === 'circle' ? 'daire' : 
                     testConfig.selectiveAttention.selectedTargetShape === 'square' ? 'kare' : 
                     testConfig.selectiveAttention.selectedTargetShape === 'triangle' ? 'üçgen' : 
                     testConfig.selectiveAttention.selectedTargetShape === 'diamond' ? 'elmas' : 
                     testConfig.selectiveAttention.selectedTargetShape === 'star' ? 'yıldız' : 'altıgen'}ye dokunun` : 'Kırmızı daireye dokunun'}
                  </p>
                </div>
                
                <div className="bg-purple-50 dark:bg-purple-900 p-3 sm:p-4 rounded-lg">
                  <h3 className="font-semibold text-purple-600 mb-1 sm:mb-2 text-sm sm:text-base">Toplanacak Veriler:</h3>
                  <ul className="space-y-1 sm:space-y-2 text-xs sm:text-sm">
                    <li>• Doğru tepkilerin sayısı ve oranı (%)</li>
                    <li>• Yanlış tepkilerin sayısı ve oranı (%)</li>
                    <li>• Ortalama reaksiyon süresi (ms) — sadece doğru tepkiler için</li>
                    <li>• Kaçırılan hedef sayısı</li>
                    <li>• Dikkat dağıtıcı tıklama sayısı</li>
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
                  <div className={`w-6 h-6 sm:w-8 sm:h-8 ${COLOR_STYLES[targetColor as keyof typeof COLOR_STYLES]} ${SHAPE_STYLES[targetShape as keyof typeof SHAPE_STYLES]} shadow-lg`}></div>
                  <span className="text-base sm:text-lg font-bold">
                    {targetColor === 'red' ? 'Kırmızı' : 
                     targetColor === 'blue' ? 'Mavi' : 
                     targetColor === 'green' ? 'Yeşil' : 
                     targetColor === 'yellow' ? 'Sarı' : 
                     targetColor === 'purple' ? 'Mor' : 'Turuncu'} {' '}
                    {targetShape === 'circle' ? 'Daire' : 
                     targetShape === 'square' ? 'Kare' : 
                     targetShape === 'triangle' ? 'Üçgen' : 
                     targetShape === 'diamond' ? 'Elmas' : 
                     targetShape === 'star' ? 'Yıldız' : 'Altıgen'}
                  </span>
                </div>
              </div>
              
              {currentStimuli.length > 0 && (
                <motion.div
                  key={gameState.currentTrial}
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="relative w-full max-w-sm sm:max-w-md mx-auto aspect-square border-2 border-dashed border-slate-300 rounded-lg bg-slate-50"
                >
                  {currentStimuli.map((stimulus, index) => {
                    const colorClass = COLOR_STYLES[stimulus.color as keyof typeof COLOR_STYLES];
                    const shapeClass = SHAPE_STYLES[stimulus.shape as keyof typeof SHAPE_STYLES];
                    const fullClassName = `absolute w-12 h-12 sm:w-16 sm:h-16 ${colorClass} ${shapeClass} cursor-pointer shadow-lg touch-manipulation select-none`;
                    
                    console.log('Rendering stimulus:', {
                      color: stimulus.color,
                      shape: stimulus.shape,
                      colorClass,
                      shapeClass,
                      fullClassName,
                      isTarget: stimulus.isTarget
                    });
                    
                    return (
                      <motion.div
                        key={`${stimulus.color}-${stimulus.shape}-${index}`}
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ delay: 0 }} // Tüm şekiller aynı anda görünsün
                        className={fullClassName}
                        style={{
                          left: stimulus.position.x,
                          top: stimulus.position.y,
                          transform: 'translate(-50%, -50%)'
                        }}
                        onClick={() => handleResponse(stimulus)}
                        onTouchStart={(e) => {
                          if (e.cancelable) {
                            e.preventDefault();
                          }
                          handleResponse(stimulus);
                        }}
                      />
                    );
                  })}
                </motion.div>
              )}
              
              {/* Countdown Timer */}
              {currentStimuli.length > 0 && (
                <div className="mt-3 sm:mt-4">
                  <div className="text-xs sm:text-sm text-slate-600 mb-2">Kalan Süre:</div>
                  <div className="w-full bg-slate-200 rounded-full h-2 sm:h-3">
                    <div 
                      className={`h-2 sm:h-3 rounded-full transition-all duration-100 ${
                        timeLeft > 3000 ? 'bg-green-500' : 
                        timeLeft > 1500 ? 'bg-yellow-500' : 'bg-red-500'
                      }`}
                      style={{ 
                        width: `${(timeLeft / (isLoaded ? testConfig.selectiveAttention.responseTimeout : 5000)) * 100}%` 
                      }}
                    ></div>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {(timeLeft / 1000).toFixed(1)}s
                  </div>
                </div>
              )}
              
              <div className="text-xs sm:text-sm text-slate-500 mt-3 sm:mt-4">
                Sadece hedef renk/şekil kombinasyonuna tıklayın
              </div>
            </div>
          </div>
        );
        
      case 'complete':
        const summary = calculateSessionSummary(trials);
        const detailedAnalysis = calculateDetailedAnalysis(trials, 'SeciciDikkat');
        
        // Tüm denemeler hedef uyaran içerir (her denemede bir hedef var)
        const targetCorrect = trials.filter(t => t.correct).length;
        
        // Yanlış tepkiler: sadece dikkat dağıtıcıya tıklayanlar (timeout değil)
        const wrongClicks = trials.filter(t => 
          t.response === 'wrong_target' || 
          t.detailedData?.selectiveAttention?.responseType === 'distractor_click'
        ).length;
        
        // Timeout: hiç yanıt vermeyenler (hedef gösterildi ama tıklanmadı)
        const timeoutTrials = trials.filter(t => 
          t.response === 'timeout' || 
          t.response === 'no_response' ||
          t.detailedData?.selectiveAttention?.responseType === 'no_response'
        ).length;
        
        // Kaçırılan hedefler: sadece timeout olanlar (yanlış tıklamalar ayrı sayılıyor)
        const missedTargets = timeoutTrials;
        
        const totalTrials = trials.length;
        const wrongPercentage = totalTrials > 0 ? (wrongClicks / totalTrials) * 100 : 0;
        const targetAccuracy = totalTrials > 0 ? (targetCorrect / totalTrials) * 100 : 0;
        
        // Sadece doğru tıklamalar için ortalama RT hesapla
        const correctTrials = trials.filter(t => t.correct && t.responseTimeMs && t.responseTimeMs < (isLoaded ? testConfig.selectiveAttention.responseTimeout : 5000));
        const avgTargetRT = correctTrials.length > 0 
          ? correctTrials.reduce((sum, t) => sum + (t.responseTimeMs || 0), 0) / correctTrials.length 
          : 0;
        
        // Kayıt üst seviyede useEffect ile tetikleniyor
        
        return (
          <div className="flex items-center justify-center min-h-96">
            <Card className="p-8 text-center max-w-2xl">
              <h2 className="text-2xl font-bold mb-6">Seçici Dikkat Testi Tamamlandı!</h2>
              <div className="space-y-3 text-left">
                <div className="flex justify-between">
                  <span>Doğru Tepkiler:</span>
                  <span className="font-semibold">{targetCorrect} ({targetAccuracy.toFixed(1)}%)</span>
                </div>
                <div className="flex justify-between">
                  <span>Yanlış Tepkiler:</span>
                  <span className="font-semibold">{wrongClicks} ({wrongPercentage.toFixed(1)}%)</span>
                </div>
                <div className="flex justify-between">
                  <span>Ortalama RT (Sadece Doğru):</span>
                  <span className="font-semibold">{avgTargetRT.toFixed(0)}ms</span>
                </div>
                <div className="flex justify-between">
                  <span>Kaçırılan Hedefler:</span>
                  <span className="font-semibold">{missedTargets}</span>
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
      title="Seçici Dikkat Modülü (Renk & Şekil)"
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
