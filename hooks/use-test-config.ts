import { useState, useEffect } from 'react';
import { loadTestConfig, defaultTestConfig, TestConfig } from '@/lib/test-config';
import { loadTestConfigFromFirestore, saveTestConfigToFirestore } from '@/lib/firebase-helpers';

export function useTestConfig() {
  const [config, setConfig] = useState<TestConfig>(defaultTestConfig);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const loadConfig = async () => {
      try {
        console.log('🔄 Test config yükleniyor...');
        
        // Önce Firestore'dan yüklemeyi dene
        const firestoreConfig = await loadTestConfigFromFirestore();
        
        if (firestoreConfig) {
          console.log('✅ Firestore config yüklendi');
          setConfig(firestoreConfig);
          setIsLoaded(true);
          
          // Firestore config'i localStorage'a da kaydet (fallback için)
          localStorage.setItem('test-config', JSON.stringify(firestoreConfig));
          
          console.log('🔍 Go/No-Go config detayları:', {
            stepByStepMode: firestoreConfig.responseInhibition.stepByStepMode,
            stepByStepSequence: firestoreConfig.responseInhibition.stepByStepSequence,
            sequenceLength: firestoreConfig.responseInhibition.stepByStepSequence?.length,
            totalTrials: firestoreConfig.responseInhibition.totalTrials
          });
        } else {
          // Firestore'da config yoksa localStorage'dan yükle
          console.log('⚠️ Firestore config bulunamadı, localStorage yükleniyor...');
          const localConfig = loadTestConfig();
          setConfig(localConfig);
          setIsLoaded(true);
          
          console.log('🔍 Go/No-Go config detayları (localStorage):', {
            stepByStepMode: localConfig.responseInhibition.stepByStepMode,
            stepByStepSequence: localConfig.responseInhibition.stepByStepSequence,
            sequenceLength: localConfig.responseInhibition.stepByStepSequence?.length,
            totalTrials: localConfig.responseInhibition.totalTrials
          });
        }
      } catch (error) {
        console.error('Test config yüklenirken hata:', error);
        setConfig(defaultTestConfig);
        setIsLoaded(true);
      }
    };

    loadConfig();
    
    // Storage değişikliklerini dinle (diğer sekmelerden gelen değişiklikler)
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'test-config') {
        console.log('🔄 Storage event ile config güncellendi');
        loadConfig();
      }
    };
    
    // Aynı sekmede yapılan değişiklikleri dinle
    const handleCustomStorageChange = () => {
      console.log('🔄 Custom storage event ile config güncellendi');
      loadConfig();
    };
    
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('test-config-changed', handleCustomStorageChange);
    
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('test-config-changed', handleCustomStorageChange);
    };
  }, []);

  const saveConfig = async (newConfig: TestConfig) => {
    try {
      console.log('💾 Config kaydediliyor...');
      
      // Firestore'a kaydet
      await saveTestConfigToFirestore(newConfig);
      
      // localStorage'a da kaydet (fallback için)
      localStorage.setItem('test-config', JSON.stringify(newConfig));
      
      // State'i güncelle
      setConfig(newConfig);
      
      // Custom event tetikle
      window.dispatchEvent(new CustomEvent('test-config-changed'));
      
      console.log('✅ Config başarıyla kaydedildi');
    } catch (error) {
      console.error('❌ Config kaydedilirken hata:', error);
      throw error;
    }
  };

  return { config, isLoaded, saveConfig };
}
