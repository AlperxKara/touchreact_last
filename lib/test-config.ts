// Test ayarları konfigürasyonu
export interface TestConfig {
  // Reaksiyon Zamanı Modülü
  reactionTime: {
    totalTrials: number;
    stimulusSize: number; // piksel
  };
  
  // Seçici Dikkat Modülü
  selectiveAttention: {
    totalTrials: number;
    distractorCount: number;
    responseTimeout: number; // ms
    selectedTargetColor: string; // admin panelinden seçilen hedef renk
    selectedTargetShape: string; // admin panelinden seçilen hedef şekil
  };
  
  // Yanıt Baskılama Modülü
  responseInhibition: {
    totalTrials: number;
    goColor: string;
    nogoColor: string;
    responseTimeout: number; // ms
    nogoDisplayDuration: number; // ms - No-Go stimulus'unun ekranda kalma süresi
    stimulusDisplayDuration: number; // ms - Genel stimulus ekranda kalma süresi
    stepByStepMode: boolean; // adım adım mod
    stepByStepSequence: ('go' | 'nogo')[]; // adım adım sıralama
  };
  
  // Çift Hedef Modülü
  dualTarget: {
    totalTrials: number;
    animals: string[]; // 20 hayvan
    objects: string[]; // 20 obje
    leftSelections: number; // sol seçim sayısı
    rightSelections: number; // sağ seçim sayısı
    stepByStepMode: boolean; // adım adım mod
    stepByStepSequence: ('left' | 'right')[]; // adım adım sıralama
    delayedDecisionThreshold: number; // ms - gecikmeli doğru karar eşiği
  };
  
  // Zaman Sıkıştırmalı Modül
  timePressure: {
    totalTrials: number;
    stimulusSize: number; // piksel
    timeLimit: number; // ms
    stepByStepMode?: boolean;
    stepByStepSequence?: Array<{
      targetColor: string;
      targetShape: string;
    }>;
  };
  
  // Hızlı Karar Modülü
  quickDecision: {
    totalTrials: number; // toplam deneme sayısı
    responseTimeout: number; // ms
    targetColor: string; // hedefin rengi
    targetShape: string; // hedefin şekli
  };
  
  // Genel Ayarlar
  general: {
    screenWidth: number;
    screenHeight: number;
    backgroundColor: string;
    feedbackDuration: number; // ms
    dailyLimitEnabled: boolean; // kullanıcı başına 24 saatlik test limiti
    dailyLimitHours: number; // varsayılan 24
  };
}

// Varsayılan test ayarları
export const defaultTestConfig: TestConfig = {
  reactionTime: {
    totalTrials: 20,
    stimulusSize: 20
  },
  
  selectiveAttention: {
    totalTrials: 25,
    distractorCount: 5,
    responseTimeout: 5000,
    selectedTargetColor: 'red', // varsayılan hedef renk
    selectedTargetShape: 'circle' // varsayılan hedef şekil
  },
  
  responseInhibition: {
    totalTrials: 30,
    goColor: 'green',
    nogoColor: 'red',
    responseTimeout: 2000,
    nogoDisplayDuration: 1500, // No-Go stimulus'unun ekranda kalma süresi (ms)
    stimulusDisplayDuration: 2000, // Genel stimulus ekranda kalma süresi (ms)
    stepByStepMode: false, // varsayılan adım adım mod kapalı
    stepByStepSequence: Array.from({ length: 30 }, (_, i) => i % 2 === 0 ? 'go' : 'nogo') // varsayılan alternatif sıralama
  },
  
  dualTarget: {
    totalTrials: 20,
    animals: ['aslan', 'kaplan', 'fil', 'zürafa', 'maymun', 'panda', 'kanguru', 'penguen', 'kartal', 'balina', 'yunus', 'köpek', 'kedi', 'at', 'inek', 'koyun', 'tavuk', 'ördek', 'balık', 'kelebek'],
    objects: ['masa', 'sandalye', 'kitap', 'kalem', 'telefon', 'bilgisayar', 'araba', 'ev', 'kapı', 'pencere', 'çanta', 'ayakkabı', 'gözlük', 'saat', 'çiçek', 'ağaç', 'güneş', 'ay', 'yıldız', 'bulut'],
    leftSelections: 10, // sol seçim sayısı
    rightSelections: 10, // sağ seçim sayısı
    stepByStepMode: false, // varsayılan adım adım mod kapalı
    stepByStepSequence: Array.from({ length: 20 }, (_, i) => i % 2 === 0 ? 'left' : 'right'), // varsayılan alternatif sıralama
    delayedDecisionThreshold: 1000 // 1 saniye - gecikmeli doğru karar eşiği
  },
  
  timePressure: {
    totalTrials: 80,
    stimulusSize: 25,
    timeLimit: 1000, // 1 saniye - başlangıç değeri
    stepByStepMode: false,
    stepByStepSequence: []
  },
  
  quickDecision: {
    totalTrials: 5,
    responseTimeout: 1000,
    targetColor: 'red',
    targetShape: 'square',
  },
  
  general: {
    screenWidth: 800,
    screenHeight: 600,
    backgroundColor: '#f0f0f0',
    feedbackDuration: 1000,
    dailyLimitEnabled: true,
    dailyLimitHours: 24
  }
};

// Test ayarlarını localStorage'dan yükle
export const loadTestConfig = (): TestConfig => {
  if (typeof window === 'undefined') return defaultTestConfig;
  
  try {
    const saved = localStorage.getItem('test-config');
    if (saved) {
      return { ...defaultTestConfig, ...JSON.parse(saved) };
    }
  } catch (error) {
    console.error('Test ayarları yüklenirken hata:', error);
  }
  
  return defaultTestConfig;
};

// Test ayarlarını localStorage'a kaydet
export const saveTestConfig = (config: TestConfig): void => {
  if (typeof window === 'undefined') return;
  
  try {
    localStorage.setItem('test-config', JSON.stringify(config));
    console.log('Test ayarları kaydedildi');
    
    // Custom event tetikle - aynı sekmedeki diğer componentlerin güncellenmesi için
    window.dispatchEvent(new CustomEvent('test-config-changed'));
    console.log('🔄 Test config değişiklik eventi tetiklendi');
  } catch (error) {
    console.error('Test ayarları kaydedilirken hata:', error);
  }
};

// Test ayarlarını sıfırla
export const resetTestConfig = (): void => {
  if (typeof window === 'undefined') return;
  
  try {
    localStorage.removeItem('test-config');
    console.log('Test ayarları sıfırlandı');
  } catch (error) {
    console.error('Test ayarları sıfırlanırken hata:', error);
  }
};
