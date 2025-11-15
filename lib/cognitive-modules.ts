import { CognitiveModule, ModuleType } from './types';

export const COGNITIVE_MODULES: Record<ModuleType, CognitiveModule> = {
  ReaksiyonZamani: {
    type: 'ReaksiyonZamani',
    name: 'Basit Reaksiyon Zamanı',
    description: 'Görsel uyaranlara tepki hızınızı ölçün',
    instructions: 'Hedef uyaran göründüğünde mümkün olduğunca hızlı tıklayın veya dokunun.',
    duration: 5,
    trialCount: 30,
    isStandardizedTest: false,
  },
  SeciciDikkat: {
    type: 'SeciciDikkat',
    name: 'Seçici Dikkat',
    description: 'Dikkat dağıtıcıları görmezden gelerek belirli renk-şekil kombinasyonlarına odaklanın',
    instructions: 'Sadece belirtilen hedef kombinasyonu gördüğünüzde (örn. kırmızı daire) yanıt verin. Diğer tüm uyaranları görmezden gelin.',
    duration: 8,
    trialCount: 60,
    isStandardizedTest: false,
  },
  YanitBaskilama: {
    type: 'YanitBaskilama',
    name: 'Yanıt Engelleme',
    description: 'Uygunsuz yanıtları engelleme yeteneğinizi geliştirin',
    instructions: 'Git uyaranlarına yanıt verin ancak Gitme uyaranları için yanıtınızı engelleyin.',
    duration: 7,
    trialCount: 80,
    isStandardizedTest: false,
  },
  CiftHedef: {
    type: 'CiftHedef',
    name: 'Çift Hedef Ayrımı',
    description: 'Aynı anda birden fazla uyaran göründüğünde hızlı kararlar verin',
    instructions: 'İki uyaran göründüğünde, mevcut kurala göre sadece doğru hedefe yanıt verin.',
    duration: 10,
    trialCount: 50,
    isStandardizedTest: false,
  },
  ZamanSikistirmali: {
    type: 'ZamanSikistirmali',
    name: 'Zaman Baskısı Modu',
    description: 'Sıkı zaman kısıtlamaları altında bilişsel görevleri gerçekleştirin',
    instructions: '600ms içinde yanıtları tamamlayın. Geç yanıtlar yanlış olarak işaretlenecektir.',
    duration: 6,
    trialCount: 40,
    isStandardizedTest: false,
  },
  StroopTesti: {
    type: 'StroopTesti',
    name: 'Stroop Renk-Kelime Testi',
    description: 'Bilişsel müdahale ve seçici dikkat standardize testi',
    instructions: 'Kelimenin rengini söyleyin, kelimenin ne dediğini değil. Mümkün olduğunca hızlı ve doğru yanıt verin.',
    duration: 10,
    trialCount: 100,
    isStandardizedTest: true,
  },
  GitGitmeTesti: {
    type: 'GitGitmeTesti',
    name: 'Git/Gitme Testi',
    description: 'Yanıt engelleme ve dürtü kontrolü standardize testi',
    instructions: 'Git uyaranları için (sık) boşluk tuşuna basın ve Gitme uyaranları için (nadir) yanıtları engelleyin.',
    duration: 8,
    trialCount: 120,
    isStandardizedTest: true,
  },
  FlankerTesti: {
    type: 'FlankerTesti',
    name: 'Flanker Dikkat Görevi',
    description: 'Seçici dikkat ve bilişsel kontrol standardize testi',
    instructions: 'Çevredeki flanker oklarını görmezden gelerek merkezi okun yönünü belirtin.',
    duration: 12,
    trialCount: 150,
    isStandardizedTest: true,
  },
};

export const getTrainingModules = () => {
  return Object.values(COGNITIVE_MODULES).filter(module => !module.isStandardizedTest);
};

export const getStandardizedTests = () => {
  return Object.values(COGNITIVE_MODULES).filter(module => module.isStandardizedTest);
};