import { Trial, SessionSummary, DetailedAnalysis } from '../types';

export function calculateSessionSummary(trials: Trial[]): SessionSummary {
  const completedTrials = trials.filter(trial => trial.responseTimeMs !== undefined);
  const correctTrials = trials.filter(trial => trial.correct);
  
  const reactionTimes = completedTrials
    .map(trial => trial.responseTimeMs!)
    .filter(rt => rt > 0 && rt < 5000); // Filter out invalid RTs
  
  const meanReactionTime = reactionTimes.length > 0 
    ? reactionTimes.reduce((sum, rt) => sum + rt, 0) / reactionTimes.length 
    : 0;
  
  const accuracy = trials.length > 0 ? (correctTrials.length / trials.length) * 100 : 0;
  
  const standardDeviation = calculateStandardDeviation(reactionTimes);
  
  return {
    totalTrials: trials.length,
    correctTrials: correctTrials.length,
    meanReactionTime: Math.round(meanReactionTime),
    accuracy: Math.round(accuracy * 100) / 100,
    fastestResponse: Math.min(...reactionTimes) || 0,
    slowestResponse: Math.max(...reactionTimes) || 0,
    standardDeviation: Math.round(standardDeviation * 100) / 100,
  };
}

function calculateStandardDeviation(values: number[]): number {
  if (values.length === 0) return 0;
  
  const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
  const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
  const variance = squaredDiffs.reduce((sum, diff) => sum + diff, 0) / values.length;
  
  return Math.sqrt(variance);
}

// Araştırma gereksinimlerine uygun detaylı analiz fonksiyonları

// 1. Reaksiyon Zamanı Modülü Analizi
export function calculateReactionTimeAnalysis(trials: Trial[]): DetailedAnalysis['reactionTimeAnalysis'] {
  const validTrials = trials.filter(trial => trial.responseTimeMs && trial.responseTimeMs > 0 && trial.responseTimeMs < 5000);
  const correctTrials = validTrials.filter(trial => trial.correct);
  
  const reactionTimes = correctTrials.map(trial => trial.responseTimeMs!);
  
  // Reaksiyon süresi dağılımı (100ms aralıklarla)
  const responseTimeDistribution = [];
  for (let i = 0; i <= 20; i++) {
    const min = i * 100;
    const max = (i + 1) * 100;
    const count = reactionTimes.filter(rt => rt >= min && rt < max).length;
    const percentage = reactionTimes.length > 0 ? (count / reactionTimes.length) * 100 : 0;
    responseTimeDistribution.push({
      range: `${min}-${max}ms`,
      count,
      percentage: Math.round(percentage * 100) / 100
    });
  }
  
  return {
    totalTrials: trials.length,
    correctResponses: correctTrials.length,
    averageReactionTime: Math.round(reactionTimes.reduce((sum, rt) => sum + rt, 0) / reactionTimes.length || 0),
    fastestReactionTime: Math.min(...reactionTimes) || 0,
    slowestReactionTime: Math.max(...reactionTimes) || 0,
    reactionTimeStandardDeviation: Math.round(calculateStandardDeviation(reactionTimes) * 100) / 100,
    accuracyPercentage: Math.round((correctTrials.length / trials.length) * 100 * 100) / 100,
    responseTimeDistribution
  };
}

// 2. Seçici Dikkat Modülü Analizi
export function calculateSelectiveAttentionAnalysis(trials: Trial[]): DetailedAnalysis['selectiveAttentionAnalysis'] {
  const targetTrials = trials.filter(trial => trial.detailedData?.selectiveAttention);
  const correctTargetTrials = targetTrials.filter(trial => trial.correct);
  const incorrectTargetTrials = targetTrials.filter(trial => !trial.correct);
  
  const correctRTs = correctTargetTrials
    .filter(trial => trial.responseTimeMs && trial.responseTimeMs > 0 && trial.responseTimeMs < 5000)
    .map(trial => trial.responseTimeMs!);
  
  const incorrectRTs = incorrectTargetTrials
    .filter(trial => trial.responseTimeMs && trial.responseTimeMs > 0 && trial.responseTimeMs < 5000)
    .map(trial => trial.responseTimeMs!);
  
  // Dikkat dağıtıcı tıklamaları say
  const distractorClicks = trials.filter(trial => 
    trial.detailedData?.selectiveAttention?.responseType === 'distractor_click'
  ).length;
  
  // Kaçırılan hedefleri say
  const missedTargets = trials.filter(trial => 
    trial.detailedData?.selectiveAttention?.responseType === 'no_response'
  ).length;
  
  return {
    totalTrials: trials.length,
    correctTargetResponses: correctTargetTrials.length,
    incorrectTargetResponses: incorrectTargetTrials.length,
    distractorClicks,
    missedTargets,
    targetAccuracyPercentage: Math.round((correctTargetTrials.length / targetTrials.length) * 100 * 100) / 100,
    distractorSuppressionPercentage: Math.round(((targetTrials.length - distractorClicks) / targetTrials.length) * 100 * 100) / 100,
    averageCorrectResponseTime: Math.round(correctRTs.reduce((sum, rt) => sum + rt, 0) / correctRTs.length || 0),
    averageIncorrectResponseTime: Math.round(incorrectRTs.reduce((sum, rt) => sum + rt, 0) / incorrectRTs.length || 0),
    responseTimeByAccuracy: {
      correct: {
        mean: Math.round(correctRTs.reduce((sum, rt) => sum + rt, 0) / correctRTs.length || 0),
        std: Math.round(calculateStandardDeviation(correctRTs) * 100) / 100,
        min: Math.min(...correctRTs) || 0,
        max: Math.max(...correctRTs) || 0
      },
      incorrect: {
        mean: Math.round(incorrectRTs.reduce((sum, rt) => sum + rt, 0) / incorrectRTs.length || 0),
        std: Math.round(calculateStandardDeviation(incorrectRTs) * 100) / 100,
        min: Math.min(...incorrectRTs) || 0,
        max: Math.max(...incorrectRTs) || 0
      }
    }
  };
}

// 3. Yanıt Baskılama Modülü Analizi
export function calculateResponseInhibitionAnalysis(trials: Trial[]): DetailedAnalysis['responseInhibitionAnalysis'] {
  const goTrials = trials.filter(trial => trial.detailedData?.responseInhibition?.stimulusType === 'go');
  const noGoTrials = trials.filter(trial => trial.detailedData?.responseInhibition?.stimulusType === 'nogo');
  
  const goCorrect = goTrials.filter(trial => trial.correct).length;
  const goIncorrect = goTrials.filter(trial => !trial.correct).length;
  const noGoCorrect = noGoTrials.filter(trial => trial.correct).length;
  const noGoIncorrect = noGoTrials.filter(trial => !trial.correct).length;
  
  const goRTs = goTrials
    .filter(trial => trial.correct && trial.responseTimeMs && trial.responseTimeMs > 0 && trial.responseTimeMs < 5000)
    .map(trial => trial.responseTimeMs!);
  
  const noGoSuppressionTimes = noGoTrials
    .filter(trial => trial.correct && trial.detailedData?.responseInhibition?.inhibitionTime)
    .map(trial => trial.detailedData!.responseInhibition!.inhibitionTime!);
  
  return {
    totalGoTrials: goTrials.length,
    totalNoGoTrials: noGoTrials.length,
    goCorrectResponses: goCorrect,
    goIncorrectResponses: goIncorrect,
    noGoCorrectSuppressions: noGoCorrect,
    noGoIncorrectResponses: noGoIncorrect,
    goAccuracyPercentage: Math.round((goCorrect / goTrials.length) * 100 * 100) / 100,
    noGoAccuracyPercentage: Math.round((noGoCorrect / noGoTrials.length) * 100 * 100) / 100,
    averageGoResponseTime: Math.round(goRTs.reduce((sum, rt) => sum + rt, 0) / goRTs.length || 0),
    averageNoGoSuppressionTime: Math.round(noGoSuppressionTimes.reduce((sum, time) => sum + time, 0) / noGoSuppressionTimes.length || 0),
    commissionErrorRate: Math.round((noGoIncorrect / noGoTrials.length) * 100 * 100) / 100, // No-Go'ya yanlış tepki
    omissionErrorRate: Math.round((goIncorrect / goTrials.length) * 100 * 100) / 100, // Go'ya tepki vermeme
    falseAlarmRate: Math.round((noGoIncorrect / noGoTrials.length) * 100 * 100) / 100 // No-Go'da yanlış tepki oranı
  };
}

// 4. Çift Hedef Modülü Analizi
export function calculateDualTargetAnalysis(trials: Trial[]): DetailedAnalysis['dualTargetAnalysis'] {
  const validTrials = trials.filter(trial => trial.detailedData?.dualTarget);
  const correctTrials = validTrials.filter(trial => trial.correct);
  const incorrectTrials = validTrials.filter(trial => !trial.correct);
  
  const correctRTs = correctTrials
    .filter(trial => trial.responseTimeMs && trial.responseTimeMs > 0 && trial.responseTimeMs < 5000)
    .map(trial => trial.responseTimeMs!);
  
  const incorrectRTs = incorrectTrials
    .filter(trial => trial.responseTimeMs && trial.responseTimeMs > 0 && trial.responseTimeMs < 5000)
    .map(trial => trial.responseTimeMs!);
  
  // Pozisyon analizi
  const leftSelections = validTrials.filter(trial => 
    trial.detailedData?.dualTarget?.selectedPosition === 'left'
  ).length;
  const rightSelections = validTrials.filter(trial => 
    trial.detailedData?.dualTarget?.selectedPosition === 'right'
  ).length;
  
  const leftCorrect = validTrials.filter(trial => 
    trial.detailedData?.dualTarget?.selectedPosition === 'left' && trial.correct
  ).length;
  const rightCorrect = validTrials.filter(trial => 
    trial.detailedData?.dualTarget?.selectedPosition === 'right' && trial.correct
  ).length;
  
  // Karar verme gecikme süresi (decision delay)
  const decisionTimes = validTrials
    .filter(trial => trial.detailedData?.dualTarget?.decisionTime)
    .map(trial => trial.detailedData!.dualTarget!.decisionTime!);
  
  return {
    totalTrials: validTrials.length,
    correctTargetSelections: correctTrials.length,
    incorrectTargetSelections: incorrectTrials.length,
    accuracyPercentage: Math.round((correctTrials.length / validTrials.length) * 100 * 100) / 100,
    averageCorrectResponseTime: Math.round(correctRTs.reduce((sum, rt) => sum + rt, 0) / correctRTs.length || 0),
    averageIncorrectResponseTime: Math.round(incorrectRTs.reduce((sum, rt) => sum + rt, 0) / incorrectRTs.length || 0),
    decisionDelayTime: Math.round(decisionTimes.reduce((sum, time) => sum + time, 0) / decisionTimes.length || 0),
    responseTimeByAccuracy: {
      correct: {
        mean: Math.round(correctRTs.reduce((sum, rt) => sum + rt, 0) / correctRTs.length || 0),
        std: Math.round(calculateStandardDeviation(correctRTs) * 100) / 100,
        min: Math.min(...correctRTs) || 0,
        max: Math.max(...correctRTs) || 0
      },
      incorrect: {
        mean: Math.round(incorrectRTs.reduce((sum, rt) => sum + rt, 0) / incorrectRTs.length || 0),
        std: Math.round(calculateStandardDeviation(incorrectRTs) * 100) / 100,
        min: Math.min(...incorrectRTs) || 0,
        max: Math.max(...incorrectRTs) || 0
      }
    },
    positionBias: {
      leftSelections,
      rightSelections,
      leftAccuracy: Math.round((leftCorrect / leftSelections) * 100 * 100) / 100,
      rightAccuracy: Math.round((rightCorrect / rightSelections) * 100 * 100) / 100
    }
  };
}

// 5. Zaman Sıkıştırmalı Modül Analizi
export function calculateTimePressureAnalysis(trials: Trial[]): DetailedAnalysis['timePressureAnalysis'] {
  const validTrials = trials.filter(trial => trial.detailedData?.timePressure);
  const correctTrials = validTrials.filter(trial => trial.correct);
  const incorrectTrials = validTrials.filter(trial => !trial.correct);
  const timeoutTrials = validTrials.filter(trial => 
    trial.detailedData?.timePressure?.responseType === 'timeout'
  );
  
  const responseTimes = validTrials
    .filter(trial => trial.responseTimeMs && trial.responseTimeMs > 0 && trial.responseTimeMs < 5000)
    .map(trial => trial.responseTimeMs!);
  
  const correctRTs = correctTrials
    .filter(trial => trial.responseTimeMs && trial.responseTimeMs > 0 && trial.responseTimeMs < 5000)
    .map(trial => trial.responseTimeMs!);
  
  const incorrectRTs = incorrectTrials
    .filter(trial => trial.responseTimeMs && trial.responseTimeMs > 0 && trial.responseTimeMs < 5000)
    .map(trial => trial.responseTimeMs!);
  
  // Reaksiyon süresi dağılımı
  const responseTimeDistribution = [];
  for (let i = 0; i <= 12; i++) {
    const min = i * 50;
    const max = (i + 1) * 50;
    const count = responseTimes.filter(rt => rt >= min && rt < max).length;
    const percentage = responseTimes.length > 0 ? (count / responseTimes.length) * 100 : 0;
    responseTimeDistribution.push({
      range: `${min}-${max}ms`,
      count,
      percentage: Math.round(percentage * 100) / 100
    });
  }
  
  // Zaman baskısına göre doğruluk analizi
  const fastResponses = validTrials.filter(trial => 
    trial.responseTimeMs && trial.responseTimeMs < 300
  );
  const mediumResponses = validTrials.filter(trial => 
    trial.responseTimeMs && trial.responseTimeMs >= 300 && trial.responseTimeMs <= 600
  );
  const slowResponses = validTrials.filter(trial => 
    trial.responseTimeMs && trial.responseTimeMs > 600
  );
  
  // Zaman sınırı içi doğruluk (timeout olmayan doğru yanıtlar)
  const withinTimeLimitTrials = validTrials.filter(trial => 
    trial.detailedData?.timePressure?.responseType !== 'timeout'
  );
  const withinTimeLimitCorrect = withinTimeLimitTrials.filter(trial => trial.correct).length;
  const withinTimeLimitAccuracy = withinTimeLimitTrials.length > 0 
    ? (withinTimeLimitCorrect / withinTimeLimitTrials.length) * 100 
    : 0;

  // Zaman sınırı dışı oranı
  const outsideTimeLimitRate = validTrials.length > 0 
    ? (timeoutTrials.length / validTrials.length) * 100 
    : 0;

  // Hız-doğruluk skoru (speed-accuracy trade-off)
  const speedAccuracyScore = withinTimeLimitAccuracy - (outsideTimeLimitRate * 0.5);

  return {
    totalTrials: validTrials.length,
    correctResponses: correctTrials.length,
    incorrectResponses: incorrectTrials.length,
    timeoutResponses: timeoutTrials.length,
    accuracyPercentage: Math.round((correctTrials.length / validTrials.length) * 100 * 100) / 100,
    timeoutPercentage: Math.round((timeoutTrials.length / validTrials.length) * 100 * 100) / 100,
    withinTimeLimitAccuracy: Math.round(withinTimeLimitAccuracy * 100) / 100,
    outsideTimeLimitRate: Math.round(outsideTimeLimitRate * 100) / 100,
    speedAccuracyScore: Math.round(speedAccuracyScore * 100) / 100,
    averageResponseTime: Math.round(responseTimes.reduce((sum, rt) => sum + rt, 0) / responseTimes.length || 0),
    averageCorrectResponseTime: Math.round(correctRTs.reduce((sum, rt) => sum + rt, 0) / correctRTs.length || 0),
    averageIncorrectResponseTime: Math.round(incorrectRTs.reduce((sum, rt) => sum + rt, 0) / incorrectRTs.length || 0),
    responseTimeDistribution,
    accuracyByTimePressure: {
      fastResponses: {
        count: fastResponses.length,
        accuracy: Math.round((fastResponses.filter(t => t.correct).length / fastResponses.length) * 100 * 100) / 100
      },
      mediumResponses: {
        count: mediumResponses.length,
        accuracy: Math.round((mediumResponses.filter(t => t.correct).length / mediumResponses.length) * 100 * 100) / 100
      },
      slowResponses: {
        count: slowResponses.length,
        accuracy: Math.round((slowResponses.filter(t => t.correct).length / slowResponses.length) * 100 * 100) / 100
      }
    }
  };
}

// Ana detaylı analiz fonksiyonu
export function calculateDetailedAnalysis(trials: Trial[], moduleType: string): DetailedAnalysis {
  const analysis: DetailedAnalysis = {};
  
  switch (moduleType) {
    case 'ReaksiyonZamani':
      analysis.reactionTimeAnalysis = calculateReactionTimeAnalysis(trials);
      break;
    case 'SeciciDikkat':
      analysis.selectiveAttentionAnalysis = calculateSelectiveAttentionAnalysis(trials);
      break;
    case 'YanitBaskilama':
      analysis.responseInhibitionAnalysis = calculateResponseInhibitionAnalysis(trials);
      break;
    case 'CiftHedef':
      analysis.dualTargetAnalysis = calculateDualTargetAnalysis(trials);
      break;
    case 'ZamanSikistirmali':
      analysis.timePressureAnalysis = calculateTimePressureAnalysis(trials);
      break;
  }
  
  return analysis;
}

// Mevcut fonksiyonlar (geriye uyumluluk için)
export function calculateStroopEffect(trials: Trial[]): {
  congruentRT: number;
  incongruentRT: number;
  stroopEffect: number;
  congruentAccuracy: number;
  incongruentAccuracy: number;
} {
  const congruentTrials = trials.filter(trial => 
    trial.stimulusData?.isCongruent === true && trial.responseTimeMs
  );
  const incongruentTrials = trials.filter(trial => 
    trial.stimulusData?.isCongruent === false && trial.responseTimeMs
  );
  
  const congruentRT = congruentTrials.length > 0
    ? congruentTrials.reduce((sum, trial) => sum + trial.responseTimeMs!, 0) / congruentTrials.length
    : 0;
    
  const incongruentRT = incongruentTrials.length > 0
    ? incongruentTrials.reduce((sum, trial) => sum + trial.responseTimeMs!, 0) / incongruentTrials.length
    : 0;
    
  const stroopEffect = incongruentRT - congruentRT;
  
  const congruentAccuracy = congruentTrials.length > 0
    ? (congruentTrials.filter(t => t.correct).length / congruentTrials.length) * 100
    : 0;
    
  const incongruentAccuracy = incongruentTrials.length > 0
    ? (incongruentTrials.filter(t => t.correct).length / incongruentTrials.length) * 100
    : 0;
  
  return {
    congruentRT: Math.round(congruentRT),
    incongruentRT: Math.round(incongruentRT),
    stroopEffect: Math.round(stroopEffect),
    congruentAccuracy: Math.round(congruentAccuracy * 100) / 100,
    incongruentAccuracy: Math.round(incongruentAccuracy * 100) / 100,
  };
}

export function calculateFlankerEffect(trials: Trial[]): {
  congruentRT: number;
  incongruentRT: number;
  neutralRT: number;
  flankerEffect: number;
  congruentAccuracy: number;
  incongruentAccuracy: number;
  neutralAccuracy: number;
} {
  const congruentTrials = trials.filter(trial => 
    trial.stimulusData?.condition === 'congruent' && trial.responseTimeMs
  );
  const incongruentTrials = trials.filter(trial => 
    trial.stimulusData?.condition === 'incongruent' && trial.responseTimeMs
  );
  const neutralTrials = trials.filter(trial => 
    trial.stimulusData?.condition === 'neutral' && trial.responseTimeMs
  );
  
  const congruentRT = congruentTrials.length > 0
    ? congruentTrials.reduce((sum, trial) => sum + trial.responseTimeMs!, 0) / congruentTrials.length
    : 0;
    
  const incongruentRT = incongruentTrials.length > 0
    ? incongruentTrials.reduce((sum, trial) => sum + trial.responseTimeMs!, 0) / incongruentTrials.length
    : 0;
    
  const neutralRT = neutralTrials.length > 0
    ? neutralTrials.reduce((sum, trial) => sum + trial.responseTimeMs!, 0) / neutralTrials.length
    : 0;
    
  const flankerEffect = incongruentRT - congruentRT;
  
  const congruentAccuracy = congruentTrials.length > 0
    ? (congruentTrials.filter(t => t.correct).length / congruentTrials.length) * 100
    : 0;
    
  const incongruentAccuracy = incongruentTrials.length > 0
    ? (incongruentTrials.filter(t => t.correct).length / incongruentTrials.length) * 100
    : 0;
    
  const neutralAccuracy = neutralTrials.length > 0
    ? (neutralTrials.filter(t => t.correct).length / neutralTrials.length) * 100
    : 0;
  
  return {
    congruentRT: Math.round(congruentRT),
    incongruentRT: Math.round(incongruentRT),
    neutralRT: Math.round(neutralRT),
    flankerEffect: Math.round(flankerEffect),
    congruentAccuracy: Math.round(congruentAccuracy * 100) / 100,
    incongruentAccuracy: Math.round(incongruentAccuracy * 100) / 100,
    neutralAccuracy: Math.round(neutralAccuracy * 100) / 100,
  };
}

export function calculateGoNoGoMetrics(trials: Trial[]): {
  goCorrect: number;
  goIncorrect: number;
  goAccuracy: number;
  nogoCorrect: number;
  nogoIncorrect: number;
  nogoAccuracy: number;
  avgGoRT: number;
  commissionErrors: number;
  omissionErrors: number;
} {
  const goTrials = trials.filter(trial => trial.stimulusData?.type === 'go');
  const nogoTrials = trials.filter(trial => trial.stimulusData?.type === 'nogo');
  
  const goCorrect = goTrials.filter(t => t.correct).length;
  const goIncorrect = goTrials.filter(t => !t.correct).length;
  const nogoCorrect = nogoTrials.filter(t => t.correct).length;
  const nogoIncorrect = nogoTrials.filter(t => !t.correct).length;
  
  const goAccuracy = goTrials.length > 0 ? (goCorrect / goTrials.length) * 100 : 0;
  const nogoAccuracy = nogoTrials.length > 0 ? (nogoCorrect / nogoTrials.length) * 100 : 0;
  
  const goRTs = goTrials.filter(t => t.correct && t.responseTimeMs && t.responseTimeMs < 5000)
    .map(t => t.responseTimeMs!);
  const avgGoRT = goRTs.length > 0 
    ? goRTs.reduce((a, b) => a + b, 0) / goRTs.length 
    : 0;
  
  // Commission errors: responding when should not (No-Go trials)
  const commissionErrors = nogoIncorrect;
  // Omission errors: not responding when should (Go trials)
  const omissionErrors = goIncorrect;
  
  return {
    goCorrect,
    goIncorrect,
    goAccuracy: Math.round(goAccuracy * 100) / 100,
    nogoCorrect,
    nogoIncorrect,
    nogoAccuracy: Math.round(nogoAccuracy * 100) / 100,
    avgGoRT: Math.round(avgGoRT),
    commissionErrors,
    omissionErrors,
  };
}

export function calculateDualTargetMetrics(trials: Trial[]): {
  primaryCorrect: number;
  primaryIncorrect: number;
  primaryAccuracy: number;
  secondaryCorrect: number;
  secondaryIncorrect: number;
  secondaryAccuracy: number;
  avgCorrectRT: number;
  decisionDelay: number;
} {
  const primaryTrials = trials.filter(trial => trial.stimulusData?.targetType === 'primary');
  const secondaryTrials = trials.filter(trial => trial.stimulusData?.targetType === 'secondary');
  
  const primaryCorrect = primaryTrials.filter(t => t.correct).length;
  const primaryIncorrect = primaryTrials.filter(t => !t.correct).length;
  const secondaryCorrect = secondaryTrials.filter(t => t.correct).length;
  const secondaryIncorrect = secondaryTrials.filter(t => !t.correct).length;
  
  const primaryAccuracy = primaryTrials.length > 0 ? (primaryCorrect / primaryTrials.length) * 100 : 0;
  const secondaryAccuracy = secondaryTrials.length > 0 ? (secondaryCorrect / secondaryTrials.length) * 100 : 0;
  
  const correctRTs = trials.filter(t => t.correct && t.responseTimeMs && t.responseTimeMs < 5000)
    .map(t => t.responseTimeMs!);
  const avgCorrectRT = correctRTs.length > 0 
    ? correctRTs.reduce((a, b) => a + b, 0) / correctRTs.length 
    : 0;
  
  // Decision delay: difference between primary and secondary target RTs
  const primaryRTs = primaryTrials.filter(t => t.correct && t.responseTimeMs && t.responseTimeMs < 5000)
    .map(t => t.responseTimeMs!);
  const secondaryRTs = secondaryTrials.filter(t => t.correct && t.responseTimeMs && t.responseTimeMs < 5000)
    .map(t => t.responseTimeMs!);
  
  const avgPrimaryRT = primaryRTs.length > 0 
    ? primaryRTs.reduce((a, b) => a + b, 0) / primaryRTs.length 
    : 0;
  const avgSecondaryRT = secondaryRTs.length > 0 
    ? secondaryRTs.reduce((a, b) => a + b, 0) / secondaryRTs.length 
    : 0;
  
  const decisionDelay = avgSecondaryRT - avgPrimaryRT;
  
  return {
    primaryCorrect,
    primaryIncorrect,
    primaryAccuracy: Math.round(primaryAccuracy * 100) / 100,
    secondaryCorrect,
    secondaryIncorrect,
    secondaryAccuracy: Math.round(secondaryAccuracy * 100) / 100,
    avgCorrectRT: Math.round(avgCorrectRT),
    decisionDelay: Math.round(decisionDelay),
  };
}

export function calculateTimePressureMetrics(trials: Trial[]): {
  easyAccuracy: number;
  mediumAccuracy: number;
  hardAccuracy: number;
  avgRT: number;
  timeoutCount: number;
  correctCount: number;
  incorrectCount: number;
} {
  const easyTrials = trials.filter(trial => trial.stimulusData?.difficulty === 'easy');
  const mediumTrials = trials.filter(trial => trial.stimulusData?.difficulty === 'medium');
  const hardTrials = trials.filter(trial => trial.stimulusData?.difficulty === 'hard');
  
  const easyAccuracy = easyTrials.length > 0 
    ? (easyTrials.filter(t => t.correct).length / easyTrials.length) * 100 
    : 0;
  const mediumAccuracy = mediumTrials.length > 0 
    ? (mediumTrials.filter(t => t.correct).length / mediumTrials.length) * 100 
    : 0;
  const hardAccuracy = hardTrials.length > 0 
    ? (hardTrials.filter(t => t.correct).length / hardTrials.length) * 100 
    : 0;
  
  const correctTrials = trials.filter(t => t.correct);
  const incorrectTrials = trials.filter(t => !t.correct);
  const timeoutTrials = trials.filter(t => !t.correct && t.responseTimeMs && t.responseTimeMs >= 2000);
  
  const correctRTs = correctTrials.filter(t => t.responseTimeMs && t.responseTimeMs < 5000)
    .map(t => t.responseTimeMs!);
  const avgRT = correctRTs.length > 0 
    ? correctRTs.reduce((a, b) => a + b, 0) / correctRTs.length 
    : 0;
  
  return {
    easyAccuracy: Math.round(easyAccuracy * 100) / 100,
    mediumAccuracy: Math.round(mediumAccuracy * 100) / 100,
    hardAccuracy: Math.round(hardAccuracy * 100) / 100,
    avgRT: Math.round(avgRT),
    timeoutCount: timeoutTrials.length,
    correctCount: correctTrials.length,
    incorrectCount: incorrectTrials.length,
  };
}