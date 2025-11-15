export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  createdAt: Date;
  isResearcher?: boolean;
  role: string;
}
export enum UserRole {
  Admin = 'admin',
  Researcher = 'researcher',
  User = 'user'
}

export interface Participant {
  id: string;
  userId: string;
  anonymousId: string;
  demographics: {
    age: number;
    gender: 'Erkek' | 'Kadın' | 'Diğer' | 'Belirtmek istemiyorum';
    education: 'Lise' | 'Üniversite' | 'Lisansüstü' | 'Diğer';
    esportsExperienceYears: number;
    weeklyHours: number;
    primaryGame?: string;
  };
  group: 'Deney' | 'Kontrol';
  createdAt: Date;
  sessions: Session[];
}

export interface Session {
  id: string;
  participantId: string;
  userId?: string; // Dashboard filtreleme için eklendi
  moduleType: ModuleType;
  phase: 'Ön-test' | 'Eğitim' | 'Son-test';
  startedAt: Date;
  completedAt?: Date;
  trials: Trial[];
  summary: SessionSummary;
  // Araştırma için eklenen detaylı analiz verileri
  detailedAnalysis?: DetailedAnalysis;
}

export interface Trial {
  id: number;
  stimulus: string;
  responseTimeMs?: number;
  correct: boolean;
  response?: string;
  timestamp: number;
  userId?: string; // Dashboard filtreleme için eklendi
  stimulusData?: any;
  // Araştırma için eklenen detaylı veriler
  detailedData?: TrialDetailedData;
}

// Araştırma gereksinimlerine uygun detaylı deneme verileri
export interface TrialDetailedData {
  // Reaksiyon Zamanı Modülü için
  reactionTime?: {
    targetPosition: { x: number; y: number };
    stimulusType: string;
    delayBeforeStimulus: number;
    clickedOnTarget?: boolean;
    stimulusVisible?: boolean;
  };
  
  // Seçici Dikkat Modülü için
  selectiveAttention?: {
    targetColor: string;
    targetShape: string;
    distractorCount: number;
    distractorPositions: Array<{ x: number; y: number; color: string; shape: string }>;
    targetPosition: { x: number; y: number };
    responseType: 'correct_target' | 'incorrect_target' | 'distractor_click' | 'no_response';
  };
  
  // Yanıt Baskılama Modülü için
  responseInhibition?: {
    stimulusType: 'go' | 'nogo';
    stimulusColor: string;
    stimulusPosition: { x: number; y: number };
    responseType: 'correct_go' | 'incorrect_go' | 'correct_nogo' | 'incorrect_nogo' | 'no_response';
    inhibitionTime?: number; // No-Go için baskılama süresi
  };
  
  // Çift Hedef Modülü için
  dualTarget?: {
    targetType: 'animal' | 'object';
    targetName: string;
    distractorType: 'animal' | 'object';
    distractorName: string;
    targetPosition: 'left' | 'right';
    selectedPosition: 'left' | 'right';
    decisionTime?: number; // Karar verme gecikme süresi
    isDelayedDecision?: boolean; // Gecikmeli karar verildi mi
    delayedDecisionTime?: number | null; // Gecikmeli karar süresi
  };
  
  // Zaman Sıkıştırmalı Modül için
  timePressure?: {
    targetColor: string;
    targetShape: string;
    distractorColor: string;
    distractorShape: string;
    correctPosition: 'left' | 'right';
    timeLimit: number;
    responseType: 'correct' | 'late' | 'timeout';
    timeRemaining: number;
  };
}

export interface SessionSummary {
  totalTrials: number;
  correctTrials: number;
  meanReactionTime: number;
  accuracy: number;
  fastestResponse?: number;
  slowestResponse?: number;
  standardDeviation?: number;
}

// Araştırma gereksinimlerine uygun detaylı analiz verileri
export interface DetailedAnalysis {
  // Reaksiyon Zamanı Modülü analizi
  reactionTimeAnalysis?: {
    totalTrials: number;
    correctResponses: number;
    averageReactionTime: number;
    fastestReactionTime: number;
    slowestReactionTime: number;
    reactionTimeStandardDeviation: number;
    accuracyPercentage: number;
    responseTimeDistribution: Array<{ range: string; count: number; percentage: number }>;
  };
  
  // Seçici Dikkat Modülü analizi
  selectiveAttentionAnalysis?: {
    totalTrials: number;
    correctTargetResponses: number;
    incorrectTargetResponses: number;
    distractorClicks: number;
    missedTargets: number;
    targetAccuracyPercentage: number;
    distractorSuppressionPercentage: number;
    averageCorrectResponseTime: number;
    averageIncorrectResponseTime: number;
    responseTimeByAccuracy: {
      correct: { mean: number; std: number; min: number; max: number };
      incorrect: { mean: number; std: number; min: number; max: number };
    };
  };
  
  // Yanıt Baskılama Modülü analizi
  responseInhibitionAnalysis?: {
    totalGoTrials: number;
    totalNoGoTrials: number;
    goCorrectResponses: number;
    goIncorrectResponses: number;
    noGoCorrectSuppressions: number;
    noGoIncorrectResponses: number;
    goAccuracyPercentage: number;
    noGoAccuracyPercentage: number;
    averageGoResponseTime: number;
    averageNoGoSuppressionTime: number;
    commissionErrorRate: number; // No-Go'ya yanlış tepki
    omissionErrorRate: number; // Go'ya tepki vermeme
    falseAlarmRate: number; // No-Go'da yanlış tepki oranı
  };
  
  // Çift Hedef Modülü analizi
  dualTargetAnalysis?: {
    totalTrials: number;
    correctTargetSelections: number;
    incorrectTargetSelections: number;
    accuracyPercentage: number;
    averageCorrectResponseTime: number;
    averageIncorrectResponseTime: number;
    decisionDelayTime: number; // Karar verme gecikme süresi
    responseTimeByAccuracy: {
      correct: { mean: number; std: number; min: number; max: number };
      incorrect: { mean: number; std: number; min: number; max: number };
    };
    positionBias: {
      leftSelections: number;
      rightSelections: number;
      leftAccuracy: number;
      rightAccuracy: number;
    };
  };
  
  // Zaman Sıkıştırmalı Modül analizi
  timePressureAnalysis?: {
    totalTrials: number;
    correctResponses: number;
    incorrectResponses: number;
    timeoutResponses: number;
    accuracyPercentage: number;
    timeoutPercentage: number;
    withinTimeLimitAccuracy: number;
    outsideTimeLimitRate: number;
    speedAccuracyScore: number;
    averageResponseTime: number;
    averageCorrectResponseTime: number;
    averageIncorrectResponseTime: number;
    responseTimeDistribution: Array<{ range: string; count: number; percentage: number }>;
    accuracyByTimePressure: {
      fastResponses: { count: number; accuracy: number }; // <300ms
      mediumResponses: { count: number; accuracy: number }; // 300-600ms
      slowResponses: { count: number; accuracy: number }; // >600ms
    };
  };
}

export type ModuleType = 
  | 'ReaksiyonZamani'
  | 'SeciciDikkat' 
  | 'YanitBaskilama'
  | 'CiftHedef'
  | 'ZamanSikistirmali'
  | 'StroopTesti'
  | 'GitGitmeTesti'
  | 'FlankerTesti';

export interface CognitiveModule {
  type: ModuleType;
  name: string;
  description: string;
  instructions: string;
  duration: number; // in minutes
  trialCount: number;
  isStandardizedTest: boolean;
}

export interface GameState {
  currentTrial: number;
  totalTrials: number;
  isActive: boolean;
  score: number;
  streak: number;
  timeRemaining?: number;
}

export interface StroopStimulus {
  word: string;
  color: string;
  isCongruent: boolean;
}

export interface FlankerStimulus {
  direction: 'left' | 'right';
  condition: 'congruent' | 'incongruent' | 'neutral';
  arrows: string;
}

// Araştırma verilerini JSON/CSV formatında dışa aktarmak için
export interface ResearchDataExport {
  participantId: string;
  anonymousId: string;
  demographics: Participant['demographics'];
  group: Participant['group'];
  sessions: Array<{
    moduleType: ModuleType;
    phase: Session['phase'];
    startedAt: Date;
    completedAt?: Date;
    summary: SessionSummary;
    detailedAnalysis?: DetailedAnalysis;
    trials: Array<{
      id: number;
      stimulus: string;
      responseTimeMs?: number;
      correct: boolean;
      response?: string;
      timestamp: number;
      detailedData?: TrialDetailedData;
    }>;
  }>;
  exportDate: Date;
  exportVersion: string;
}
