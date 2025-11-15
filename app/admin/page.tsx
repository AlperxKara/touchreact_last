'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { exportAllResearchData, exportResearchDataToCSV, exportAllSessionsData, getAllUsers, getSessionsByUserId, getTrialsBySessionId, deleteUserSessionsSince, setDailyResetForUser, getDailyResetForUser } from '@/lib/firebase-helpers';
import { ResearchDataExport } from '@/lib/types';
import { TestConfig, defaultTestConfig, loadTestConfig, saveTestConfig, resetTestConfig } from '@/lib/test-config';
import { saveTestConfigToFirestore } from '@/lib/firebase-helpers';
import * as XLSX from 'xlsx';
import { Download, User, Users, FileSpreadsheet } from 'lucide-react';
import { useStore } from '@/lib/store';
import Link from 'next/link';

// Derin birleştirme fonksiyonu:
function deepMerge<T>(target: T, source: Partial<T>): T {
  for (const key in target) {
    if (
      Object.prototype.hasOwnProperty.call(target, key)
      && source[key] !== undefined
    ) {
      if (
        typeof target[key] === 'object'
        && target[key] !== null
        && !Array.isArray(target[key])
      ) {
        // @ts-ignore
        target[key] = deepMerge(target[key], source[key]);
      } else {
        // @ts-ignore
        target[key] = source[key];
      }
    }
  }
  return target;
}

export default function AdminPage() {
  const { currentUser, isResearcher, logout } = useStore();
  const [isLoading, setIsLoading] = useState(false);
  const [exportData, setExportData] = useState<ResearchDataExport[]>([]);
  const [sessionsData, setSessionsData] = useState<any[]>([]);
  const [exportStatus, setExportStatus] = useState<string>('');
  const [debugInfo, setDebugInfo] = useState<string>('');
  const [testConfig, setTestConfig] = useState<TestConfig>(defaultTestConfig);
  const [showConfig, setShowConfig] = useState(false);
  
  // Üye yönetimi için yeni state'ler
  const [participants, setParticipants] = useState<any[]>([]);
  const [selectedParticipant, setSelectedParticipant] = useState<string>('');
  const [participantSessions, setParticipantSessions] = useState<any[]>([]);
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [sessionTrials, setSessionTrials] = useState<any[]>([]);
  const [showParticipantDetails, setShowParticipantDetails] = useState(false);

  // Test ayarlarını yükle
  useEffect(() => {
    const loadConfig = async () => {
      try {
        const { loadTestConfigFromFirestore } = await import('@/lib/firebase-helpers');
        const firestoreConfig = await loadTestConfigFromFirestore();

        if (firestoreConfig) {
          // Derin merge ile eksik alanları tamamla
          setTestConfig(deepMerge({ ...defaultTestConfig }, firestoreConfig));
        } else {
          const localConfig = loadTestConfig();
          setTestConfig(deepMerge({ ...defaultTestConfig }, localConfig));
        }
      } catch (error) {
        const localConfig = loadTestConfig();
        setTestConfig(deepMerge({ ...defaultTestConfig }, localConfig));
      }
    };

    loadConfig();
  }, []);

  // Sayfa yüklendiğinde üyeleri otomatik yükle
  useEffect(() => {
    loadParticipants();
  }, []);

  // Test ayarlarını kaydet
  const handleSaveConfig = async () => {
    try {
      setIsLoading(true);
      
      // Firestore'a kaydet
      await saveTestConfigToFirestore(testConfig);
      
      // localStorage'a da kaydet (fallback için)
      saveTestConfig(testConfig);
      
      setExportStatus('Test ayarları tüm kullanıcılar için başarıyla kaydedildi!');
      setTimeout(() => setExportStatus(''), 3000);
    } catch (error) {
      console.error('Config kaydedilirken hata:', error);
      setExportStatus('Config kaydedilirken hata oluştu!');
      setTimeout(() => setExportStatus(''), 3000);
    } finally {
      setIsLoading(false);
    }
  };

  // Test ayarlarını sıfırla
  const handleResetConfig = () => {
    resetTestConfig();
    setTestConfig(defaultTestConfig);
    setExportStatus('Test ayarları varsayılan değerlere sıfırlandı!');
    setTimeout(() => setExportStatus(''), 3000);
  };

  const handleExportAllData = async () => {
    setIsLoading(true);
    setExportStatus('Veriler dışa aktarılıyor...');
    setDebugInfo('');
    
    try {
      console.log('🔍 Admin: Veri dışa aktarma başlatılıyor...');
      
      // Yeni oturum tabanlı dışa aktarma fonksiyonunu kullan
      const data = await exportAllSessionsData();
      console.log('📊 Admin: exportAllSessionsData sonucu:', data);
      console.log('📊 Admin: Veri uzunluğu:', data.length);
      
      if (data && data.length > 0) {
        console.log('📊 Admin: İlk oturum verisi:', data[0]);
        console.log('📊 Admin: İlk oturum deneme sayısı:', data[0].trials.length);
      }
      
      setSessionsData(data);
      setExportStatus(`${data.length} oturumun verileri başarıyla dışa aktarıldı!`);
      
      // Debug bilgisi ekle
      const debugText = `Dışa aktarılan veri: ${data.length} oturum, ${data.reduce((total: number, s: any) => total + s.trials.length, 0)} deneme`;
      setDebugInfo(debugText);
      
      // JSON dosyasını indir
      const jsonBlob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const jsonUrl = URL.createObjectURL(jsonBlob);
      const jsonLink = document.createElement('a');
      jsonLink.href = jsonUrl;
      jsonLink.download = `sessions_data_${new Date().toISOString().split('T')[0]}.json`;
      jsonLink.click();
      URL.revokeObjectURL(jsonUrl);
      
    } catch (error) {
      console.error('❌ Admin: Veri dışa aktarma hatası:', error);
      setExportStatus(`Veri dışa aktarma sırasında hata oluştu: ${error instanceof Error ? error.message : String(error)}`);
      setDebugInfo(`Hata: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportCSV = async () => {
    if (sessionsData.length === 0) {
      setExportStatus('Önce verileri dışa aktarın!');
      return;
    }
    
    setIsLoading(true);
    setExportStatus('CSV dosyası oluşturuluyor...');
    
    try {
      // Türkçe tablo başlıkları – görseldekiyle birebir
      const headers = [
        'Oturum ID',
        'Modül Türü',
        'Adım',
        'Uyaran',
        'Yanıt Süresi (ms)',
        'Doğruluk',
        'Tarih/Saat',
      ];

      let csvContent = headers.join(',') + '\n';
      
      for (const session of sessionsData) {
        const moduleType = session.moduleType;
        // Her oturum içinde adım numaraları 1'den başlar
        session.trials.forEach((trial: any, index: number) => {
          const accuracy = getAccuracyLabel(trial, moduleType);
          const responseTime = (accuracy === 'Timeout' || (trial.response && String(trial.response).toLowerCase() === 'timeout'))
            ? '-'
            : (trial.responseTimeMs || 0);

          // Tarihi Türkçe insan-okur formatına çevir
          const ts = new Date(trial.timestamp || Date.now()).toLocaleString('tr-TR');

          const row = [
            session.sessionId,
            moduleType,
            index + 1,
            trial.stimulus || 'N/A',
            responseTime,
            accuracy,
            ts,
          ];

          csvContent += row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(',') + '\n';
        });
      }
      
      const csvBlob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const csvUrl = URL.createObjectURL(csvBlob);
      const csvLink = document.createElement('a');
      csvLink.href = csvUrl;
      csvLink.download = `tum_oturumlar_${new Date().toISOString().split('T')[0]}.csv`;
      csvLink.click();
      URL.revokeObjectURL(csvUrl);
      
      setExportStatus('CSV dosyası başarıyla indirildi!');
    } catch (error) {
      console.error('❌ Admin: CSV dışa aktarma hatası:', error);
      setExportStatus(`CSV dışa aktarma sırasında hata oluştu: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setIsLoading(false);
    }
  };

  const getModuleStats = () => {
    if (sessionsData.length === 0) return {};
    
    const stats: Record<string, number> = {};
    sessionsData.forEach((session: any) => {
      const moduleType = session.moduleType;
      stats[moduleType] = (stats[moduleType] || 0) + 1;
    });
    
    return stats;
  };

  const getTotalParticipants = () => {
    if (sessionsData.length === 0) return 0;
    const uniqueParticipants = new Set(sessionsData.map((s: any) => s.participantId));
    return uniqueParticipants.size;
  };

  const getTotalSessions = () => sessionsData.length;

  const getTotalTrials = () => {
    return sessionsData.reduce((total: number, session: any) => total + session.trials.length, 0);
  };

  // Üye listesini yükle
  const loadParticipants = async () => {
    try {
      setIsLoading(true);
      setExportStatus('Üyeler yükleniyor...');
      console.log('🔍 Admin panel: Üyeler yükleniyor...');
      
      // Firebase'deki tüm kullanıcı hesaplarını yükle
      const allUsers = await getAllUsers();
      console.log('📊 Admin panel: Yüklenen kullanıcılar:', allUsers);
      console.log('📊 Admin panel: Kullanıcı sayısı:', allUsers.length);
      
      if (allUsers.length > 0) {
        console.log('📊 Admin panel: İlk kullanıcı:', allUsers[0]);
      }
      
      setParticipants(allUsers);
      
      setExportStatus(`${allUsers.length} üye yüklendi`);
      setTimeout(() => setExportStatus(''), 3000);
    } catch (error) {
      console.error('❌ Üyeler yüklenirken hata:', error);
      setExportStatus(`Üyeler yüklenirken hata oluştu: ${error instanceof Error ? error.message : String(error)}`);
      setTimeout(() => setExportStatus(''), 5000);
    } finally {
      setIsLoading(false);
    }
  };

  // Günlük ilerleme hesaplama (son 24 saat, benzersiz modül sayısı)
  const [dailyProgress, setDailyProgress] = React.useState<Record<string, number>>({});
  const computeDailyProgress = async (users: any[]) => {
    const now = new Date();
    const baseSince = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const result: Record<string, number> = {};
    for (const u of users) {
      try {
        const sessions = await getSessionsByUserId(u.id);
        // Kullanıcı için günlük reset zamanı varsa onu esas al
        let effectiveSince = baseSince;
        try {
          const resetAt = await getDailyResetForUser(u.id);
          if (resetAt && resetAt > effectiveSince) effectiveSince = resetAt;
        } catch {}
        const uniqueModules = new Set(
          sessions
            .filter((s: any) => {
              const ts: any = (s as any).timestamp || s.startedAt;
              let ms = 0;
              if (ts?.seconds) ms = ts.seconds * 1000;
              else if (ts?.toDate) ms = ts.toDate().getTime();
              else if (typeof ts === 'number') ms = ts;
              else ms = new Date(ts || Date.now()).getTime();
              return ms >= effectiveSince.getTime();
            })
            .map((s: any) => s.moduleType)
        );
        result[u.id] = uniqueModules.size;
      } catch (e) {
        result[u.id] = 0;
      }
    }
    setDailyProgress(result);
  };

  // Participants değişince günlük ilerlemeyi yeniden hesapla
  useEffect(() => {
    if (participants && participants.length > 0) {
      void computeDailyProgress(participants);
    }
  }, [participants]);

  // Test tamamlandığında (modüller window event tetikliyor) günlük ilerlemeyi tazele
  useEffect(() => {
    const onTestCompleted = () => {
      if (participants && participants.length > 0) {
        void computeDailyProgress(participants);
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('test-completed', onTestCompleted);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('test-completed', onTestCompleted);
      }
    };
  }, [participants]);

  // Seçili üyenin oturumlarını yükle
  const loadParticipantSessions = async (userId: string) => {
    try {
      setIsLoading(true);
      setExportStatus('Üye oturumları yükleniyor...');
      
      // Kullanıcı ID'si ile oturumları çek
      const sessions = await getSessionsByUserId(userId);
      setParticipantSessions(sessions);
      
      setExportStatus(`${sessions.length} oturum yüklendi`);
      setTimeout(() => setExportStatus(''), 3000);
    } catch (error) {
      console.error('❌ Üye oturumları yüklenirken hata:', error);
      setExportStatus('Üye oturumları yüklenirken hata oluştu');
      setTimeout(() => setExportStatus(''), 3000);
    } finally {
      setIsLoading(false);
    }
  };

  // Seçili oturumun trial'larını yükle
  const loadSessionTrials = async (sessionId: string) => {
    try {
      setIsLoading(true);
      setExportStatus('Test sonuçları yükleniyor...');
      
      const trials = await getTrialsBySessionId(sessionId);
      setSessionTrials(trials);
      
      setExportStatus(`${trials.length} test sonucu yüklendi`);
      setTimeout(() => setExportStatus(''), 3000);
    } catch (error) {
      console.error('❌ Test sonuçları yüklenirken hata:', error);
      setExportStatus('Test sonuçları yüklenirken hata oluştu');
      setTimeout(() => setExportStatus(''), 3000);
    } finally {
      setIsLoading(false);
    }
  };

  // Timeout kontrolü yardımcı fonksiyonu
  const checkTimeout = (trial: any, moduleType: string): boolean => {
    // Reaksiyon Zamanı modülünde timeout yok - her zaman false döndür
    if (moduleType === 'ReaksiyonZamani' || moduleType === 'reactionTime') {
      return false;
    }
    
    const responseTime = trial.responseTimeMs || 0;
    const response = trial.response?.toLowerCase() || '';
    const stimulus = trial.stimulus?.toLowerCase() || '';
    
    // Modül bazlı timeout kontrolü
    switch (moduleType) {
      case 'ZamanSikistirmali':
      case 'timePressure':
        return responseTime >= testConfig.timePressure.timeLimit || response === 'timeout';
      
      case 'SeciciDikkat':
      case 'selectiveAttention':
        // Seçici Dikkat modülünde timeout kontrolü
        // Modül kodunda:
        // - Timeout durumu: response: 'timeout', responseTimeMs >= responseTimeout
        // - Yanlış hedefe tıklama: response: 'wrong_target', responseTimeMs > 0
        // - Doğru hedefe tıklama: response: 'correct_target', responseTimeMs > 0
        if (response === 'timeout') {
          return true; // Açık timeout işareti (modül kodunda timeout durumunda işaretlenir)
        }
        // Yanlış hedefe tıklama durumunda: response === 'wrong_target' -> timeout değil
        if (response === 'wrong_target') {
          return false; // Yanlış hedefe tıklama, timeout değil
        }
        // Eski veriler için fallback: response === 'no_response' VE (responseTime === 0 VEYA süre limiti aşıldı)
        if (response === 'no_response' && (responseTime === 0 || responseTime >= testConfig.selectiveAttention.responseTimeout)) {
          return true; // Gerçek timeout - hiç tıklama yok veya süre limiti aşıldı
        }
        return false; // Diğer durumlar timeout değil
      
      case 'YanitBaskilama':
      case 'responseInhibition':
        return responseTime >= testConfig.responseInhibition.responseTimeout || response === 'timeout';
      
      case 'CiftHedef':
      case 'dualTarget':
        // Çift Hedef: yanıt zaman aşımı ayarı kaldırıldı; timeout değerlendirmesi yapılmaz
        return response === 'timeout';
      
      case 'quickDecision':
        return responseTime >= testConfig.quickDecision.responseTimeout || response === 'timeout';
      
      default:
        return false;
    }
  };

  // Doğruluk değerini belirleme (timeout dahil)
  const getAccuracyLabel = (trial: any, moduleType: string): string => {
    // Reaksiyon Zamanı modülünde timeout kontrolü yok - diğer tüm modüllerde timeout kontrolü yap
    if (moduleType !== 'ReaksiyonZamani' && moduleType !== 'reactionTime') {
      const isTimeout = checkTimeout(trial, moduleType);
      
      if (isTimeout) {
        // Timeout durumunda "Timeout" olarak işaretle
        return 'Timeout';
      }
    }
    
    // CiftHedef için gecikmeli doğru kontrolü (timeout değilse ve doğruysa)
    if ((moduleType === 'CiftHedef' || moduleType === 'dualTarget') && trial.correct) {
      const responseTime = trial.responseTimeMs || 0;
      const delayedThreshold = testConfig.dualTarget.delayedDecisionThreshold || 5000;
      if (responseTime >= delayedThreshold) {
        return 'Gecikmeli Doğru';
      }
    }
    
    // Özel durumlar (timeout kontrolünden sonra)
    if (moduleType === 'YanitBaskilama' || moduleType === 'responseInhibition') {
      const stimulus = trial.stimulus?.toLowerCase() || '';
      const response = trial.response?.toLowerCase() || '';
      // nogo_red'e click yapılırsa yanlış
      if (stimulus.includes('nogo') && (response === 'click' || response)) {
        if (!trial.correct) return 'Yanlış';
      }
    }
    
    return trial.correct ? 'Doğru' : 'Yanlış';
  };

  // Seçili oturum için Excel export (görseldeki tablo formatı)
  const exportSelectedSessionToExcel = () => {
    if (sessionTrials.length === 0) {
      alert('Export edilecek veri bulunmuyor. Lütfen bir oturum seçin.');
      return;
    }

    try {
      // Seçili oturum/meta
      const selectedSessionData = participantSessions.find(s => s.id === selectedSession);
      const participantData = participants.find(p => p.id === selectedParticipant);
      const moduleType = selectedSessionData?.moduleType || 'Bilinmeyen';

      // Tarih formatı yardımcı fonksiyonu
      const formatTimestamp = (timestamp: any): string => {
        if (!timestamp) return '-';
        
        let date: Date;
        
        // Firestore Timestamp kontrolü
        if (timestamp.toDate && typeof timestamp.toDate === 'function') {
          date = timestamp.toDate();
        }
        // Timestamp number kontrolü (milisaniye)
        else if (typeof timestamp === 'number') {
          date = new Date(timestamp);
        }
        // Zaten Date objesi
        else if (timestamp instanceof Date) {
          date = timestamp;
        }
        // Firestore Timestamp objesi (seconds ve nanoseconds)
        else if (timestamp.seconds) {
          date = new Date(timestamp.seconds * 1000 + (timestamp.nanoseconds || 0) / 1000000);
        }
        // String ise parse et
        else if (typeof timestamp === 'string') {
          date = new Date(timestamp);
        }
        else {
          date = new Date();
        }
        
        // Türkçe format: DD.MM.YYYY HH:MM:SS
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        
        return `${day}.${month}.${year} ${hours}:${minutes}:${seconds}`;
      };

      // Başlıklar
      const isDualTarget = moduleType === 'CiftHedef';
      const isTimePressure = moduleType === 'ZamanSikistirmali';
      const excelHeaders = [
        'Oturum ID',
        'Modül Türü',
        'Adım',
        'Uyaran',
        'Yanıt Süresi (ms)',
        'Doğruluk',
        ...(isDualTarget || isTimePressure ? ['Seçim'] : []),
        'Ortalama RT (ms)',
        'Tarih/Saat',
      ];

      // Veri hazırlama
      const excelData: any[] = sessionTrials.map((trial, index) => {
        const accuracy = getAccuracyLabel(trial, moduleType);
        const responseTime = trial.responseTimeMs ?? 0;
        
        // Seçim değerini belirle
        let selectionValue = '-';
        if (isDualTarget) {
          selectionValue = trial.detailedData?.dualTarget?.selectedPosition === 'left' ? 'Sol Seçim' : 
                          trial.detailedData?.dualTarget?.selectedPosition === 'right' ? 'Sağ Seçim' : '-';
        } else if (isTimePressure) {
          // Zaman sıkıştırmalı modülü için trial.response değerini kullan
          const response = trial.response;
          if (response === 'left') {
            selectionValue = 'Sol Seçim';
          } else if (response === 'right') {
            selectionValue = 'Sağ Seçim';
          } else if (response === 'timeout') {
            selectionValue = 'Timeout';
          }
        }
        
        return {
          'Oturum ID': selectedSessionData?.id || '-',
          'Modül Türü': moduleType,
          'Adım': index + 1, // Her oturum için 1'den başlıyor
          'Uyaran': trial.stimulus || '-',
          'Yanıt Süresi (ms)': (accuracy === 'Timeout' || (trial.response && String(trial.response).toLowerCase() === 'timeout')) ? '-' : responseTime,
          'Doğruluk': accuracy,
          ...(isDualTarget || isTimePressure ? { 'Seçim': selectionValue } : {}),
          'Ortalama RT (ms)': '', // Her satırda aynı değer olacak, özet satırında gösterilecek
          'Tarih/Saat': formatTimestamp(trial.timestamp),
        };
      });

      // Ortalama RT hesapla (sadece doğru tepkiler için)
      const correctRTs = sessionTrials
        .filter(t => {
          const acc = getAccuracyLabel(t, moduleType);
          return acc === 'Doğru' && t.responseTimeMs && t.responseTimeMs > 0 && 
                 !(t.response && String(t.response).toLowerCase() === 'timeout');
        })
        .map(t => t.responseTimeMs || 0);
      const avgRT = correctRTs.length > 0
        ? Math.round(correctRTs.reduce((sum, rt) => sum + rt, 0) / correctRTs.length)
        : 0;

      // Özet satırı ekle (ortalama RT için)
      if (avgRT > 0) {
        excelData.push({
          'Oturum ID': '---',
          'Modül Türü': '---',
          'Adım': '---',
          'Uyaran': '*** ÖZET - ORTALAMA RT ***',
          'Yanıt Süresi (ms)': '---',
          'Doğruluk': '---',
          ...(isDualTarget || isTimePressure ? { 'Seçim': '---' } : {}),
          'Ortalama RT (ms)': avgRT,
          'Tarih/Saat': '---',
        });
      }

      // Excel tablosunu oluştur
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet([excelHeaders, ...excelData.map(row => excelHeaders.map(h => (row as any)[h]))], {skipHeader:true});
      
      // Sütun genişlikleri
      ws['!cols'] = [
        { wch: 25 },  // Oturum ID
        { wch: 18 },  // Modül Türü
        { wch: 12 },  // Adım
        { wch: 30 },  // Uyaran (özet satırı için daha geniş)
        { wch: 18 },  // Yanıt Süresi (ms)
        { wch: 12 },  // Doğruluk
        ...(isDualTarget ? [{ wch: 15 }] : []),  // Seçim
        { wch: 18 },  // Ortalama RT (ms)
        { wch: 20 },  // Tarih/Saat
      ];

      // Sheet adını modül ismine göre belirle
      XLSX.utils.book_append_sheet(wb, ws, (moduleType||'Sonuç').toString());

      // Dosya adını oluştur
      const fileName = `TestSonucTablosu_${participantData?.firstName || 'Bilinmeyen'}_${moduleType}_${new Date().toISOString().split('T')[0]}.xlsx`;
      XLSX.writeFile(wb, fileName);
      setExportStatus('Excel dosyası başarıyla indirildi!');
      setTimeout(() => setExportStatus(''), 3000);
    } catch (error) {
      console.error('Excel export hatası:', error);
      setExportStatus('Excel export sırasında hata oluştu');
      setTimeout(() => setExportStatus(''), 3000);
    }
  };

  // Seçili üyenin tüm oturumları için Excel export (görseldeki tablo formatı)
  const exportParticipantAllSessionsToExcel = async () => {
    if (participantSessions.length === 0) {
      alert('Export edilecek oturum bulunmuyor.');
      return;
    }

    try {
      setIsLoading(true);
      setExportStatus('Tüm oturumlar Excel formatında hazırlanıyor...');
      
      // Tarih formatı yardımcı fonksiyonu
      const formatTimestamp = (timestamp: any): string => {
        if (!timestamp) return '-';
        
        let date: Date;
        
        // Firestore Timestamp kontrolü
        if (timestamp.toDate && typeof timestamp.toDate === 'function') {
          date = timestamp.toDate();
        }
        // Timestamp number kontrolü (milisaniye)
        else if (typeof timestamp === 'number') {
          date = new Date(timestamp);
        }
        // Zaten Date objesi
        else if (timestamp instanceof Date) {
          date = timestamp;
        }
        // Firestore Timestamp objesi (seconds ve nanoseconds)
        else if (timestamp.seconds) {
          date = new Date(timestamp.seconds * 1000 + (timestamp.nanoseconds || 0) / 1000000);
        }
        // String ise parse et
        else if (typeof timestamp === 'string') {
          date = new Date(timestamp);
        }
        else {
          date = new Date();
        }
        
        // Türkçe format: DD.MM.YYYY HH:MM:SS
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        
        return `${day}.${month}.${year} ${hours}:${minutes}:${seconds}`;
      };
      
      // Tüm oturumların detaylı verilerini topla
      const allSessionsData: any[] = [];
      
      for (const session of participantSessions) {
        try {
          const trials = await getTrialsBySessionId(session.id);
          const moduleType = session.moduleType || 'Bilinmeyen';
          
          // Bu oturumun trials'larını formatla (her oturum için adım 1'den başlar)
          const isDualTarget = moduleType === 'CiftHedef';
          const isTimePressure = moduleType === 'ZamanSikistirmali';
          const sessionTrials = trials.map((trial, index) => {
            const accuracy = getAccuracyLabel(trial, moduleType);
            const responseTime = trial.responseTimeMs || 0;
            
            // Seçim değerini belirle
            let selectionValue = '-';
            if (isDualTarget) {
              selectionValue = trial.detailedData?.dualTarget?.selectedPosition === 'left' ? 'Sol Seçim' : 
                              trial.detailedData?.dualTarget?.selectedPosition === 'right' ? 'Sağ Seçim' : '-';
            } else if (isTimePressure) {
              // Zaman sıkıştırmalı modülü için trial.response değerini kullan
              const response = trial.response;
              if (response === 'left') {
                selectionValue = 'Sol Seçim';
              } else if (response === 'right') {
                selectionValue = 'Sağ Seçim';
              } else if (response === 'timeout') {
                selectionValue = 'Timeout';
              }
            }
            
            return {
              'Oturum ID': session.id,
              'Modül Türü': moduleType,
              'Adım': index + 1, // Her oturum için 1'den başlıyor
              'Uyaran': trial.stimulus || 'N/A',
              'Yanıt Süresi (ms)': (accuracy === 'Timeout' || (trial.response && String(trial.response).toLowerCase() === 'timeout')) ? '-' : responseTime,
              'Doğruluk': accuracy,
              'Seçim': selectionValue,
              'Ortalama RT (ms)': '', // Her satırda boş, özet satırında gösterilecek
              'Tarih/Saat': formatTimestamp(trial.timestamp),
            };
          });
          
          // Ortalama RT hesapla (sadece doğru tepkiler için)
          const correctRTs = trials
            .filter(t => {
              const acc = getAccuracyLabel(t, moduleType);
              return acc === 'Doğru' && t.responseTimeMs && t.responseTimeMs > 0 && 
                     !(t.response && String(t.response).toLowerCase() === 'timeout');
            })
            .map(t => t.responseTimeMs || 0);
          const sessionAvgRT = correctRTs.length > 0
            ? Math.round(correctRTs.reduce((sum, rt) => sum + rt, 0) / correctRTs.length)
            : 0;
          
          // Oturum verilerini ekle
          allSessionsData.push(...sessionTrials);
          
          // Özet satırı ekle (ortalama RT için)
          if (sessionAvgRT > 0) {
            allSessionsData.push({
              'Oturum ID': session.id,
              'Modül Türü': '---',
              'Adım': '---',
              'Uyaran': '*** ÖZET - ORTALAMA RT ***',
              'Yanıt Süresi (ms)': '---',
              'Doğruluk': '---',
              'Seçim': '---',
              'Ortalama RT (ms)': sessionAvgRT,
              'Tarih/Saat': '---',
            });
          }
        } catch (error) {
          console.warn(`⚠️ Oturum ${session.id} için veri yüklenemedi:`, error);
        }
      }

      if (allSessionsData.length === 0) {
        alert('Export edilecek veri bulunmuyor.');
        return;
      }

      // Başlıklar
      const excelHeaders = [
        'Oturum ID',
        'Modül Türü',
        'Adım',
        'Uyaran',
        'Yanıt Süresi (ms)',
        'Doğruluk',
        'Ortalama RT (ms)',
        'Tarih/Saat',
      ];

      // Workbook oluştur
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet([excelHeaders, ...allSessionsData.map(row => excelHeaders.map(h => (row as any)[h]))], {skipHeader:true});

      // Sütun genişliklerini ayarla
      const colWidths = [
        { wch: 25 },  // Oturum ID
        { wch: 18 },  // Modül Türü
        { wch: 12 },  // Adım
        { wch: 30 },  // Uyaran (özet satırı için daha geniş)
        { wch: 18 },  // Yanıt Süresi (ms)
        { wch: 12 },  // Doğruluk
        { wch: 15 },  // Seçim
        { wch: 18 },  // Ortalama RT (ms)
        { wch: 20 },  // Tarih/Saat
      ];
      ws['!cols'] = colWidths;

      // Sheet'i workbook'a ekle
      XLSX.utils.book_append_sheet(wb, ws, 'Tüm Oturumlar');

      // Dosya adını oluştur
      const participantData = participants.find(p => p.id === selectedParticipant);
      const fileName = `Tum_Oturumlar_${participantData?.firstName || 'Bilinmeyen'}_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Excel dosyasını indir
      XLSX.writeFile(wb, fileName);
      
      console.log('✅ Tüm oturumlar Excel export başarılı:', fileName);
      setExportStatus('Tüm oturumlar Excel dosyası başarıyla indirildi!');
      setTimeout(() => setExportStatus(''), 3000);
    } catch (error) {
      console.error('❌ Tüm oturumlar Excel export hatası:', error);
      setExportStatus('Excel export sırasında hata oluştu');
      setTimeout(() => setExportStatus(''), 3000);
    } finally {
      setIsLoading(false);
    }
  };

  // Authentication kontrolü
  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="p-8 text-center">
          <h1 className="text-2xl font-bold mb-4">Giriş Gerekli</h1>
          <p className="text-muted-foreground mb-4">
            Admin paneline erişmek için giriş yapmanız gerekiyor.
          </p>
          <Link href="/">
            <Button>Ana Sayfaya Dön</Button>
          </Link>
        </Card>
      </div>
    );
  }

  // Veritabanından araştırmacı yetkisini kontrol et
  if (!currentUser.isResearcher) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="p-8 text-center">
          <h1 className="text-2xl font-bold mb-4">Yetki Gerekli</h1>
          <p className="text-muted-foreground mb-4">
            Admin paneline erişmek için araştırmacı yetkisine sahip olmanız gerekiyor.
            <br />
            <strong>Mevcut kullanıcı:</strong> {currentUser.firstName} {currentUser.lastName}
            <br />
            <strong>E-posta:</strong> {currentUser.email}
          </p>
          <div className="flex gap-2 justify-center">
            <Link href="/dashboard">
              <Button variant="outline">Dashboard'a Git</Button>
            </Link>
            <Button onClick={logout} variant="outline">
              Çıkış Yap
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Araştırma Veri Yönetimi</h1>
          <p className="text-muted-foreground">
            Bilişsel performans araştırması verilerini yönetin ve dışa aktarın
          </p>
        </div>
        <Badge variant="outline" className="text-sm">
          Admin Panel
        </Badge>
      </div>

      <Separator />

      {/* İstatistikler */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Toplam Katılımcı</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{getTotalParticipants()}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Toplam Oturum</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{getTotalSessions()}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Toplam Deneme</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{getTotalTrials()}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Dışa Aktarma Durumu</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-sm">
              {sessionsData.length > 0 ? (
                <Badge variant="default" className="text-xs">Hazır</Badge>
              ) : (
                <Badge variant="secondary" className="text-xs">Bekliyor</Badge>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Modül İstatistikleri */}
      {sessionsData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Modül Dağılımı</CardTitle>
            <CardDescription>
              Her modül için tamamlanan oturum sayısı
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {Object.entries(getModuleStats()).map(([moduleType, count]) => (
                <div key={moduleType} className="text-center">
                  <div className="text-2xl font-bold">{count}</div>
                  <div className="text-sm text-muted-foreground">
                    {moduleType === 'ReaksiyonZamani' && 'Reaksiyon Zamanı'}
                    {moduleType === 'SeciciDikkat' && 'Seçici Dikkat'}
                    {moduleType === 'YanitBaskilama' && 'Yanıt Baskılama'}
                    {moduleType === 'CiftHedef' && 'Çift Hedef'}
                    {moduleType === 'ZamanSikistirmali' && 'Zaman Sıkıştırmalı'}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      

      {/* Genel Kontroller - Günlük Limit ve Toplu İndirme */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Genel Kontroller</CardTitle>
          <CardDescription>Günlük test limiti ve tüm kullanıcı verilerini dışa aktarın</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div className="flex items-center space-x-2">
              <input
                id="top-dailyLimitEnabled"
                type="checkbox"
                checked={!!testConfig.general.dailyLimitEnabled}
                onChange={(e) => setTestConfig({
                  ...testConfig,
                  general: { ...testConfig.general, dailyLimitEnabled: e.target.checked }
                })}
                className="rounded border-slate-300"
              />
              <label htmlFor="top-dailyLimitEnabled" className="text-sm">Günlük Test Limiti (saat bazlı)</label>
            </div>
            <div>
              <label className="text-sm font-medium">Limit Süresi (saat)</label>
              <input
                type="number"
                min={1}
                value={testConfig.general.dailyLimitHours}
                onChange={(e) => setTestConfig({
                  ...testConfig,
                  general: { ...testConfig.general, dailyLimitHours: parseInt(e.target.value) || 24 }
                })}
                className="w-full p-2 border rounded mt-1"
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant="default"
                onClick={() => handleSaveConfig()}
              >
                Ayarları Kaydet
              </Button>
              {/* Tüm Kullanıcı Verilerini İndir butonu kaldırıldı */}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Üye Yönetimi ve Excel Export */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="w-5 h-5" />
            Üye Yönetimi ve Excel Export
          </CardTitle>
          <CardDescription>
            Üyeleri listeleyin, test sonuçlarını görüntüleyin ve Excel formatında dışa aktarın
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Üye Listesi */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Üye Listesi</h3>
              <Button onClick={async () => { await loadParticipants(); await computeDailyProgress(participants); }} disabled={isLoading} variant="outline">
                <User className="w-4 h-4 mr-2" />
                Üyeleri Yükle
              </Button>
            </div>

           
            
            {participants.length > 0 ? (
              <div className="border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ad Soyad</TableHead>
                      <TableHead>E-posta</TableHead>
                      <TableHead>Kayıt Tarihi</TableHead>
                      <TableHead>Günlük İlerleme</TableHead>
                      <TableHead>Hakları Sıfırla</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {participants.map((participant) => (
                      <TableRow 
                        key={participant.id}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => {
                          setSelectedParticipant(participant.id);
                          loadParticipantSessions(participant.id);
                          setShowParticipantDetails(true);
                        }}
                      >
                        <TableCell className="font-medium">
                          {participant.firstName} {participant.lastName}
                        </TableCell>
                        <TableCell>{participant.email}</TableCell>
                        <TableCell>
                          {participant.createdAt ? new Date(participant.createdAt).toLocaleDateString('tr-TR') : 'N/A'}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{(dailyProgress[participant.id] || 0)}/5</Badge>
                        </TableCell>
                        <TableCell>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                setIsLoading(true);
                                setExportStatus('Haklar sıfırlanıyor...');
                                await setDailyResetForUser(participant.userId || participant.id);
                                setExportStatus('Sıfırlandı. (Veriler korunuyor)');
                                await computeDailyProgress(participants);
                                setTimeout(() => setExportStatus(''), 2000);
                              } catch (err) {
                                console.error('Sıfırlama hatası:', err);
                                setExportStatus('Sıfırlama sırasında hata oluştu');
                              } finally {
                                setIsLoading(false);
                              }
                            }}
                          >
                            Hakları Sıfırla
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p className="text-lg font-medium mb-2">Henüz üye bulunmuyor</p>
                <p className="text-sm">
                  Firebase'de kayıtlı kullanıcı hesabı bulunamadı. 
                  <br />
                  Lütfen önce kullanıcıların siteye kayıt olmasını bekleyin.
                </p>
                <Button 
                  onClick={loadParticipants} 
                  variant="outline" 
                  className="mt-4"
                  disabled={isLoading}
                >
                  {isLoading ? 'Yükleniyor...' : 'Tekrar Dene'}
                </Button>
              </div>
            )}
          </div>

          {/* Seçili Üye Detayları */}
          {showParticipantDetails && selectedParticipant && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold">
                  {participants.find(p => p.id === selectedParticipant)?.firstName} {participants.find(p => p.id === selectedParticipant)?.lastName} - Test Sonuçları
                </h3>
                <Button 
                  onClick={() => setShowParticipantDetails(false)} 
                  variant="outline" 
                  size="sm"
                >
                  Kapat
                </Button>
              </div>

              {/* Oturum Seçimi */}
              {participantSessions.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-4">
                    <div className="flex-1">
                      <label className="text-sm font-medium mb-2 block">Oturum Seçin</label>
                      <Select value={selectedSession} onValueChange={(value) => {
                        setSelectedSession(value);
                        loadSessionTrials(value);
                      }}>
                        <SelectTrigger>
                          <SelectValue placeholder="Oturum seçin" />
                        </SelectTrigger>
                        <SelectContent>
                          {participantSessions.map((session) => (
                            <SelectItem key={session.id} value={session.id}>
                              {session.moduleType} - {session.startedAt.toLocaleDateString('tr-TR')} ({Math.round(session.summary?.accuracy || 0)}%)
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Excel Export Butonları */}
                  <div className="flex gap-2">
                    <Button 
                      onClick={exportSelectedSessionToExcel}
                      disabled={sessionTrials.length === 0}
                      variant="outline"
                    >
                      <FileSpreadsheet className="w-4 h-4 mr-2" />
                      Seçili Oturumu Excel'e Aktar
                    </Button>
                    <Button 
                      onClick={exportParticipantAllSessionsToExcel}
                      disabled={participantSessions.length === 0}
                      variant="outline"
                    >
                      <Download className="w-4 h-4 mr-2" />
                      Tüm Oturumları Excel'e Aktar
                    </Button>
                  </div>

                  {/* Test Sonuçları Tablosu */}
                  {sessionTrials.length > 0 && (
                    <div className="border rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Adım</TableHead>
                            <TableHead>Uyaran</TableHead>
                            <TableHead>Yanıt Süresi (ms)</TableHead>
                            <TableHead>Doğruluk</TableHead>
                            <TableHead>Yanıt</TableHead>
                            <TableHead>Tarih/Saat</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {sessionTrials.map((trial, index) => (
                            <TableRow key={trial.id || index}>
                              <TableCell className="font-medium">{index + 1}</TableCell>
                              <TableCell>{trial.stimulus || 'N/A'}</TableCell>
                              <TableCell>{trial.responseTimeMs || 0}</TableCell>
                              <TableCell>
                                <Badge variant={trial.correct ? 'default' : 'destructive'}>
                                  {trial.correct ? 'Doğru' : 'Yanlış'}
                                </Badge>
                              </TableCell>
                              <TableCell>{trial.response || 'N/A'}</TableCell>
                              <TableCell>
                                {new Date(trial.timestamp || Date.now()).toLocaleString('tr-TR')}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              )}

              {participantSessions.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  Bu üye için henüz oturum bulunmuyor.
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Test Ayarları */}
      <Card>
        <CardHeader>
          <CardTitle>Test Ayarları</CardTitle>
          <CardDescription>
            Bilişsel test modüllerinin parametrelerini yapılandırın
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2 mb-4">
            <Button 
              onClick={() => setShowConfig(!showConfig)} 
              variant="outline"
            >
              {showConfig ? 'Ayarları Gizle' : 'Ayarları Göster'}
            </Button>
            <Button 
              onClick={handleSaveConfig} 
              variant="default"
            >
              Ayarları Kaydet
            </Button>
            <Button 
              onClick={handleResetConfig} 
              variant="destructive"
            >
              Varsayılanlara Sıfırla
            </Button>
          </div>

          {showConfig && (
            <div className="space-y-6">
              {/* Reaksiyon Zamanı Ayarları */}
              <div className="border rounded-lg p-4">
                <h4 className="font-semibold mb-3">Reaksiyon Zamanı Modülü</h4>
                <div className="grid grid-cols-2 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium">Toplam Deneme</label>
                    <input
                      type="number"
                      value={testConfig.reactionTime.totalTrials}
                      onChange={(e) => setTestConfig({
                        ...testConfig,
                        reactionTime: {
                          ...testConfig.reactionTime,
                          totalTrials: parseInt(e.target.value)
                        }
                      })}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Stimulus Boyutu</label>
                    <input
                      type="number"
                      value={testConfig.reactionTime.stimulusSize}
                      onChange={(e) => setTestConfig({
                        ...testConfig,
                        reactionTime: {
                          ...testConfig.reactionTime,
                          stimulusSize: parseInt(e.target.value)
                        }
                      })}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                </div>
              </div>

              {/* Seçici Dikkat Ayarları */}
              <div className="border rounded-lg p-4">
                <h4 className="font-semibold mb-3">Seçici Dikkat Modülü</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-sm font-medium">Toplam Deneme</label>
                    <input
                      type="number"
                      value={testConfig.selectiveAttention.totalTrials}
                      onChange={(e) => setTestConfig({
                        ...testConfig,
                        selectiveAttention: {
                          ...testConfig.selectiveAttention,
                          totalTrials: parseInt(e.target.value)
                        }
                      })}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Distraktör Sayısı</label>
                    <input
                      type="number"
                      value={testConfig.selectiveAttention.distractorCount}
                      onChange={(e) => setTestConfig({
                        ...testConfig,
                        selectiveAttention: {
                          ...testConfig.selectiveAttention,
                          distractorCount: parseInt(e.target.value)
                        }
                      })}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Yanıt Zaman Aşımı (ms)</label>
                    <input
                      type="number"
                      value={testConfig.selectiveAttention.responseTimeout}
                      onChange={(e) => setTestConfig({
                        ...testConfig,
                        selectiveAttention: {
                          ...testConfig.selectiveAttention,
                          responseTimeout: parseInt(e.target.value)
                        }
                      })}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Hedef Renk</label>
                    <select
                      value={testConfig.selectiveAttention.selectedTargetColor}
                      onChange={(e) => setTestConfig({
                        ...testConfig,
                        selectiveAttention: {
                          ...testConfig.selectiveAttention,
                          selectedTargetColor: e.target.value
                        }
                      })}
                      className="w-full p-2 border rounded mt-1"
                    >
                      <option value="red">Kırmızı</option>
                      <option value="blue">Mavi</option>
                      <option value="green">Yeşil</option>
                      <option value="yellow">Sarı</option>
                      <option value="purple">Mor</option>
                      <option value="orange">Turuncu</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Hedef Şekil</label>
                    <select
                      value={testConfig.selectiveAttention.selectedTargetShape}
                      onChange={(e) => setTestConfig({
                        ...testConfig,
                        selectiveAttention: {
                          ...testConfig.selectiveAttention,
                          selectedTargetShape: e.target.value
                        }
                      })}
                      className="w-full p-2 border rounded mt-1"
                    >
                      <option value="circle">Daire</option>
                      <option value="square">Kare</option>
                      <option value="triangle">Üçgen</option>
                      <option value="diamond">Elmas</option>
                      <option value="star">Yıldız</option>
                      <option value="hexagon">Altıgen</option>
                    </select>
                  </div>
                </div>
                
              </div>

              {/* Yanıt Baskılama Ayarları */}
              <div className="border rounded-lg p-4">
                <h4 className="font-semibold mb-3">Yanıt Baskılama Modülü</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-sm font-medium">Toplam Deneme</label>
                    <input
                      type="number"
                      value={testConfig.responseInhibition.totalTrials}
                      onChange={(e) => {
                        const newConfig = {
                          ...testConfig,
                          responseInhibition: {
                            ...testConfig.responseInhibition,
                            totalTrials: parseInt(e.target.value)
                          }
                        };
                        setTestConfig(newConfig);
                        saveTestConfig(newConfig);
                      }}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Go Rengi</label>
                    <select
                      value={testConfig.responseInhibition.goColor}
                      onChange={(e) => {
                        const newConfig = {
                          ...testConfig,
                          responseInhibition: {
                            ...testConfig.responseInhibition,
                            goColor: e.target.value
                          }
                        };
                        setTestConfig(newConfig);
                        saveTestConfig(newConfig);
                      }}
                      className="w-full p-2 border rounded mt-1"
                    >
                      <option value="green">Yeşil</option>
                      <option value="blue">Mavi</option>
                      <option value="red">Kırmızı</option>
                      <option value="yellow">Sarı</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">No-Go Rengi</label>
                    <select
                      value={testConfig.responseInhibition.nogoColor}
                      onChange={(e) => {
                        const newConfig = {
                          ...testConfig,
                          responseInhibition: {
                            ...testConfig.responseInhibition,
                            nogoColor: e.target.value
                          }
                        };
                        setTestConfig(newConfig);
                        saveTestConfig(newConfig);
                      }}
                      className="w-full p-2 border rounded mt-1"
                    >
                      <option value="red">Kırmızı</option>
                      <option value="green">Yeşil</option>
                      <option value="blue">Mavi</option>
                      <option value="yellow">Sarı</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">No-Go Geçme Süresi (ms)</label>
                    <input
                      type="number"
                      value={testConfig.responseInhibition.nogoDisplayDuration || 1500}
                      onChange={(e) => {
                        const newConfig = {
                          ...testConfig,
                          responseInhibition: {
                            ...testConfig.responseInhibition,
                            nogoDisplayDuration: parseInt(e.target.value) || 1500
                          }
                        };
                        setTestConfig(newConfig);
                        saveTestConfig(newConfig);
                      }}
                      className="w-full p-2 border rounded mt-1"
                      min="100"
                      step="100"
                    />
                    <p className="text-xs text-gray-500 mt-1">No-Go stimulus'unun ekranda kalma süresi</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Ekranda Kalma Süresi (ms)</label>
                    <input
                      type="number"
                      value={testConfig.responseInhibition.stimulusDisplayDuration || 2000}
                      onChange={(e) => {
                        const newConfig = {
                          ...testConfig,
                          responseInhibition: {
                            ...testConfig.responseInhibition,
                            stimulusDisplayDuration: parseInt(e.target.value) || 2000
                          }
                        };
                        setTestConfig(newConfig);
                        saveTestConfig(newConfig);
                      }}
                      className="w-full p-2 border rounded mt-1"
                      min="100"
                      step="100"
                    />
                    <p className="text-xs text-gray-500 mt-1">Genel stimulus ekranda kalma süresi</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Sıralama Modu</label>
                    <select
                      value={testConfig.responseInhibition.stepByStepMode ? 'step' : 'random'}
                      onChange={(e) => {
                        const isStepByStep = e.target.value === 'step';
                        console.log('🔄 Sıralama modu değiştiriliyor:', isStepByStep ? 'Adım Adım' : 'Random');
                        
                        let newConfig;
                        
                        if (isStepByStep) {
                          // Adım adım mod: Boş sequence oluştur
                          const newSequence = Array.from({ length: testConfig.responseInhibition.totalTrials }, () => 'go' as 'go' | 'nogo');
                          console.log('📝 Yeni sequence oluşturuldu:', newSequence);
                          
                          newConfig = {
                            ...testConfig,
                            responseInhibition: {
                              ...testConfig.responseInhibition,
                              stepByStepMode: true,
                              stepByStepSequence: newSequence
                            }
                          };
                        } else {
                          // Random mod: Sequence'i temizle
                          console.log('🗑️ Random mod - Sequence temizleniyor');
                          
                          newConfig = {
                            ...testConfig,
                            responseInhibition: {
                              ...testConfig.responseInhibition,
                              stepByStepMode: false,
                              stepByStepSequence: []
                            }
                          };
                        }
                        
                        // Config'i güncelle ve kaydet
                        setTestConfig(newConfig);
                        saveTestConfig(newConfig);
                        
                        console.log('✅ Config güncellendi ve kaydedildi:', {
                          stepByStepMode: newConfig.responseInhibition.stepByStepMode,
                          sequenceLength: newConfig.responseInhibition.stepByStepSequence.length,
                          sequence: newConfig.responseInhibition.stepByStepSequence
                        });
                        
                        // localStorage'a kaydedildi mi kontrol et
                        setTimeout(() => {
                          const savedConfig = localStorage.getItem('test-config');
                          if (savedConfig) {
                            const parsed = JSON.parse(savedConfig);
                            console.log('🔍 localStorage doğrulama:', {
                              stepByStepMode: parsed.responseInhibition.stepByStepMode,
                              sequenceLength: parsed.responseInhibition.stepByStepSequence?.length,
                              sequence: parsed.responseInhibition.stepByStepSequence
                            });
                          } else {
                            console.error('❌ localStorage kayıt başarısız!');
                          }
                        }, 200);
                      }}
                      className="w-full p-2 border rounded mt-1"
                    >
                      <option value="random">Random (Rastgele)</option>
                      <option value="step">Adım Adım (Belirli Sıra)</option>
                    </select>
                  </div>
                </div>
                
                {/* Adım Adım Sıralama */}
                {testConfig.responseInhibition.stepByStepMode && (
                  <div className="mt-4">
                    <label className="text-sm font-medium mb-2 block">Adım Adım Sıralama</label>
                    <div className="space-y-2">
                      {Array.from({ length: testConfig.responseInhibition.totalTrials }, (_, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className="text-sm w-8">Adım {i + 1}:</span>
                          <select
                            value={testConfig.responseInhibition.stepByStepSequence?.[i] || 'go'}
                            onChange={(e) => {
                              const newValue = e.target.value as 'go' | 'nogo';
                              console.log(`🔄 Adım ${i + 1} değiştiriliyor: ${newValue}`);
                              
                              // Mevcut sequence'i al
                              const currentSequence = testConfig.responseInhibition.stepByStepSequence || [];
                              const newSequence = [...currentSequence] as ('go' | 'nogo')[];
                              newSequence[i] = newValue;
                              
                              console.log('📝 Yeni sequence:', newSequence);
                              
                              // Config'i güncelle
                              const newConfig = {
                                ...testConfig,
                                responseInhibition: {
                                  ...testConfig.responseInhibition,
                                  stepByStepSequence: newSequence
                                }
                              };
                              
                              // Kaydet
                              setTestConfig(newConfig);
                              saveTestConfig(newConfig);
                              
                              console.log('✅ Manuel değişiklik kaydedildi:', {
                                step: i + 1,
                                oldValue: currentSequence[i],
                                newValue: newValue,
                                fullSequence: newSequence
                              });
                              
                              // localStorage'a kaydedildi mi kontrol et
                              setTimeout(() => {
                                const savedConfig = localStorage.getItem('test-config');
                                if (savedConfig) {
                                  const parsed = JSON.parse(savedConfig);
                                  console.log('🔍 Manuel değişiklik localStorage doğrulama:', {
                                    step: i + 1,
                                    newValue: newValue,
                                    sequence: parsed.responseInhibition.stepByStepSequence
                                  });
                                } else {
                                  console.error('❌ Manuel değişiklik localStorage kayıt başarısız!');
                                }
                              }, 200);
                            }}
                            className="p-1 border rounded text-sm"
                          >
                            <option value="go">Go (Yeşil)</option>
                            <option value="nogo">No-Go (Kırmızı)</option>
                          </select>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={() => {
                          const newSequence = Array.from({ length: testConfig.responseInhibition.totalTrials }, (_, i) => 
                            (i % 2 === 0 ? 'go' : 'nogo') as 'go' | 'nogo'
                          );
                          const newConfig = {
                            ...testConfig,
                            responseInhibition: {
                              ...testConfig.responseInhibition,
                              stepByStepSequence: newSequence
                            }
                          };
                          setTestConfig(newConfig);
                          saveTestConfig(newConfig);
                          console.log('🔄 Alternatif sequence güncellendi:', newSequence);
                        }}
                        className="px-3 py-1 bg-blue-500 text-white rounded text-sm"
                      >
                        Alternatif (Go-NoGo-Go-NoGo...)
                      </button>
                      <button
                        onClick={() => {
                          const newSequence = Array.from({ length: testConfig.responseInhibition.totalTrials }, (_, i) => 
                            (i < testConfig.responseInhibition.totalTrials / 2 ? 'go' : 'nogo') as 'go' | 'nogo'
                          );
                          const newConfig = {
                            ...testConfig,
                            responseInhibition: {
                              ...testConfig.responseInhibition,
                              stepByStepSequence: newSequence
                            }
                          };
                          setTestConfig(newConfig);
                          saveTestConfig(newConfig);
                          console.log('🔄 İlk yarı Go sequence güncellendi:', newSequence);
                        }}
                        className="px-3 py-1 bg-green-500 text-white rounded text-sm"
                      >
                        İlk Yarı Go, İkinci Yarı No-Go
                      </button>
                    </div>
                  </div>
                )}
              </div>

              

              {/* Çift Hedef Ayarları */}
              <div className="border rounded-lg p-4">
                <h3 className="text-lg font-semibold mb-4">Çift Hedef Modülü</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-sm font-medium">Toplam Deneme</label>
                    <input
                      type="number"
                      value={testConfig.dualTarget.totalTrials}
                      onChange={(e) => {
                        const totalTrials = parseInt(e.target.value);
                        const leftSelections = Math.floor(totalTrials / 2);
                        const rightSelections = totalTrials - leftSelections;
                        const newConfig = {
                          ...testConfig,
                          dualTarget: {
                            ...testConfig.dualTarget,
                            totalTrials,
                            leftSelections,
                            rightSelections,
                            stepByStepSequence: Array.from({ length: totalTrials }, (_, i) => i % 2 === 0 ? 'left' : 'right')
                          }
                        };
                        setTestConfig(newConfig);
                        saveTestConfig(newConfig);
                      }}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Sol Seçim Sayısı</label>
                    <input
                      type="number"
                      value={testConfig.dualTarget.leftSelections}
                      onChange={(e) => {
                        const leftSelections = parseInt(e.target.value);
                        const newConfig = {
                          ...testConfig,
                          dualTarget: {
                            ...testConfig.dualTarget,
                            leftSelections,
                            totalTrials: leftSelections + testConfig.dualTarget.rightSelections
                          }
                        };
                        setTestConfig(newConfig);
                        saveTestConfig(newConfig);
                      }}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Sağ Seçim Sayısı</label>
                    <input
                      type="number"
                      value={testConfig.dualTarget.rightSelections}
                      onChange={(e) => {
                        const rightSelections = parseInt(e.target.value);
                        const newConfig = {
                          ...testConfig,
                          dualTarget: {
                            ...testConfig.dualTarget,
                            rightSelections,
                            totalTrials: testConfig.dualTarget.leftSelections + rightSelections
                          }
                        };
                        setTestConfig(newConfig);
                        saveTestConfig(newConfig);
                      }}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                  {/* Çift Hedef: Yanıt Zaman Aşımı ayarı kaldırıldı */}
                  <div>
                    <label className="text-sm font-medium">Sıralama Modu</label>
                    <select
                      value={testConfig.dualTarget.stepByStepMode ? 'step' : 'random'}
                      onChange={(e) => {
                        const isStepByStep = e.target.value === 'step';
                        console.log('🔄 Çift Hedef sıralama modu değiştiriliyor:', isStepByStep ? 'Adım Adım' : 'Random');
                        
                        let newConfig;
                        
                        if (isStepByStep) {
                          // Adım adım mod: Boş sequence oluştur
                          const newSequence = Array.from({ length: testConfig.dualTarget.totalTrials }, () => 'left' as 'left' | 'right');
                          console.log('📝 Çift Hedef yeni sequence oluşturuldu:', newSequence);
                          
                          newConfig = {
                            ...testConfig,
                            dualTarget: {
                              ...testConfig.dualTarget,
                              stepByStepMode: true,
                              stepByStepSequence: newSequence
                            }
                          };
                        } else {
                          // Random mod: Sequence'i temizle
                          console.log('🗑️ Çift Hedef random mod - Sequence temizleniyor');
                          
                          newConfig = {
                            ...testConfig,
                            dualTarget: {
                              ...testConfig.dualTarget,
                              stepByStepMode: false,
                              stepByStepSequence: []
                            }
                          };
                        }
                        
                        // Config'i güncelle ve kaydet
                        setTestConfig(newConfig);
                        saveTestConfig(newConfig);
                        
                        console.log('✅ Çift Hedef config güncellendi ve kaydedildi:', {
                          stepByStepMode: newConfig.dualTarget.stepByStepMode,
                          sequenceLength: newConfig.dualTarget.stepByStepSequence.length,
                          sequence: newConfig.dualTarget.stepByStepSequence
                        });
                      }}
                      className="w-full p-2 border rounded mt-1"
                    >
                      <option value="random">Random (Rastgele)</option>
                      <option value="step">Adım Adım (Belirli Sıra)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Gecikmeli Karar Eşiği (ms)</label>
                    <input
                      type="number"
                      value={testConfig.dualTarget.delayedDecisionThreshold}
                      onChange={(e) => {
                        const newConfig = {
                          ...testConfig,
                          dualTarget: {
                            ...testConfig.dualTarget,
                            delayedDecisionThreshold: parseInt(e.target.value)
                          }
                        };
                        setTestConfig(newConfig);
                        saveTestConfig(newConfig);
                      }}
                      className="w-full p-2 border rounded mt-1"
                      placeholder="5000"
                    />
                  </div>
                </div>
                
                {/* Adım Adım Sıralama */}
                {testConfig.dualTarget.stepByStepMode && (
                  <div className="mt-4">
                    <label className="text-sm font-medium mb-2 block">Adım Adım Sıralama (Sol/Sağ)</label>
                    <div className="space-y-2">
                      {Array.from({ length: testConfig.dualTarget.totalTrials }, (_, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className="text-sm w-8">Adım {i + 1}:</span>
                          <select
                            value={testConfig.dualTarget.stepByStepSequence?.[i] || 'left'}
                            onChange={(e) => {
                              const newValue = e.target.value as 'left' | 'right';
                              console.log(`🔄 Çift Hedef Adım ${i + 1} değiştiriliyor: ${newValue}`);
                              
                              // Mevcut sequence'i al
                              const currentSequence = testConfig.dualTarget.stepByStepSequence || [];
                              const newSequence = [...currentSequence] as ('left' | 'right')[];
                              newSequence[i] = newValue;
                              
                              console.log('📝 Çift Hedef yeni sequence:', newSequence);
                              
                              // Config'i güncelle
                              const newConfig = {
                                ...testConfig,
                                dualTarget: {
                                  ...testConfig.dualTarget,
                                  stepByStepSequence: newSequence
                                }
                              };
                              
                              // Kaydet
                              setTestConfig(newConfig);
                              saveTestConfig(newConfig);
                              
                              console.log('✅ Çift Hedef manuel değişiklik kaydedildi:', {
                                step: i + 1,
                                oldValue: currentSequence[i],
                                newValue: newValue,
                                fullSequence: newSequence
                              });
                            }}
                            className="p-1 border rounded text-sm"
                          >
                            <option value="left">Sol</option>
                            <option value="right">Sağ</option>
                          </select>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={() => {
                          const newSequence = Array.from({ length: testConfig.dualTarget.totalTrials }, (_, i) => 
                            (i % 2 === 0 ? 'left' : 'right') as 'left' | 'right'
                          );
                          const newConfig = {
                            ...testConfig,
                            dualTarget: {
                              ...testConfig.dualTarget,
                              stepByStepSequence: newSequence
                            }
                          };
                          setTestConfig(newConfig);
                          saveTestConfig(newConfig);
                          console.log('🔄 Çift Hedef alternatif sequence güncellendi:', newSequence);
                        }}
                        className="px-3 py-1 bg-blue-500 text-white rounded text-sm"
                      >
                        Alternatif (Sol-Sağ-Sol-Sağ...)
                      </button>
                      <button
                        onClick={() => {
                          const newSequence = Array.from({ length: testConfig.dualTarget.totalTrials }, (_, i) => 
                            (i < testConfig.dualTarget.totalTrials / 2 ? 'left' : 'right') as 'left' | 'right'
                          );
                          const newConfig = {
                            ...testConfig,
                            dualTarget: {
                              ...testConfig.dualTarget,
                              stepByStepSequence: newSequence
                            }
                          };
                          setTestConfig(newConfig);
                          saveTestConfig(newConfig);
                          console.log('🔄 Çift Hedef ilk yarı sol sequence güncellendi:', newSequence);
                        }}
                        className="px-3 py-1 bg-green-500 text-white rounded text-sm"
                      >
                        İlk Yarı Sol, İkinci Yarı Sağ
                      </button>
                    </div>
                  </div>
                )}
              </div>
              {/* Zaman Sıkıştırmalı Ayarları */}
              <div className="border rounded-lg p-4">
                <h3 className="text-lg font-semibold mb-4">Zaman Sıkıştırmalı Modül</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <label className="text-sm font-medium">Toplam Deneme</label>
                    <input
                      type="number"
                      value={testConfig.timePressure.totalTrials}
                      onChange={(e) => setTestConfig({
                        ...testConfig,
                        timePressure: {
                          ...testConfig.timePressure,
                          totalTrials: parseInt(e.target.value)
                        }
                      })}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Zaman Sınırı (ms)</label>
                    <input
                      type="number"
                      value={testConfig.timePressure.timeLimit}
                      onChange={(e) => setTestConfig({
                        ...testConfig,
                        timePressure: {
                          ...testConfig.timePressure,
                          timeLimit: parseInt(e.target.value)
                        }
                      })}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Stimulus Boyutu</label>
                    <input
                      type="number"
                      value={testConfig.timePressure.stimulusSize}
                      onChange={(e) => setTestConfig({
                        ...testConfig,
                        timePressure: {
                          ...testConfig.timePressure,
                          stimulusSize: parseInt(e.target.value)
                        }
                      })}
                      className="w-full p-2 border rounded mt-1"
                    />
                  </div>
                </div>

                {/* Adım Adım Sıra */}
                <div className="mt-4 border-t pt-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center space-x-2">
                      <input
                        id="tp-step-mode"
                        type="checkbox"
                        checked={!!testConfig.timePressure.stepByStepMode}
                        onChange={(e) => setTestConfig({
                          ...testConfig,
                          timePressure: { ...testConfig.timePressure, stepByStepMode: e.target.checked }
                        })}
                        className="rounded border-slate-300"
                      />
                      <label htmlFor="tp-step-mode" className="text-sm">Adım adım sıra kullan</label>
                    </div>
                    <button
                      onClick={() => {
                        const total = testConfig.timePressure.totalTrials;
                        const COLORS = ['red','blue','green','yellow','purple','orange'];
                        const SHAPES = ['circle','square','triangle','diamond'];
                        const seq = Array.from({ length: total }, (_, i) => ({
                          targetColor: COLORS[i % COLORS.length],
                          targetShape: SHAPES[i % SHAPES.length],
                        })) as { targetColor: string; targetShape: string; }[];
                        setTestConfig({
                          ...testConfig,
                          timePressure: { ...testConfig.timePressure, stepByStepSequence: seq, stepByStepMode: true }
                        });
                        saveTestConfig({
                          ...testConfig,
                          timePressure: { ...testConfig.timePressure, stepByStepSequence: seq, stepByStepMode: true }
                        });
                      }}
                      className="px-3 py-1 bg-blue-600 text-white rounded text-sm"
                    >
                      Otomatik Doldur (Örnek)
                    </button>
                  </div>

                  {testConfig.timePressure.stepByStepMode && (
                    <div className="space-y-3 max-h-96 overflow-auto border rounded p-2">
                      {Array.from({ length: testConfig.timePressure.totalTrials }).map((_, idx) => {
                        const step = (testConfig.timePressure.stepByStepSequence || [])[idx] || {
                          targetColor: 'red', targetShape: 'circle'
                        };
                        const COLOR_LABELS: Record<string, string> = { red: 'Kırmızı', blue: 'Mavi', green: 'Yeşil', yellow: 'Sarı', purple: 'Mor', orange: 'Turuncu' };
                        const SHAPE_LABELS: Record<string, string> = { circle: 'Daire', square: 'Kare', triangle: 'Üçgen', diamond: 'Elmas' };
                        return (
                          <div key={idx} className="grid grid-cols-1 md:grid-cols-3 gap-2 items-center">
                            <div className="text-xs font-medium">Adım {idx + 1}</div>
                            <select
                              value={step.targetColor}
                              onChange={(e) => {
                                const seq = [...(testConfig.timePressure.stepByStepSequence || [])];
                                seq[idx] = { ...step, targetColor: e.target.value };
                                setTestConfig({ ...testConfig, timePressure: { ...testConfig.timePressure, stepByStepSequence: seq } });
                              }}
                              className="p-2 border rounded text-sm"
                            >
                              {['red','blue','green','yellow','purple','orange'].map((c) => <option key={c} value={c}>{COLOR_LABELS[c]}</option>)}
                            </select>
                            <select
                              value={step.targetShape}
                              onChange={(e) => {
                                const seq = [...(testConfig.timePressure.stepByStepSequence || [])];
                                seq[idx] = { ...step, targetShape: e.target.value };
                                setTestConfig({ ...testConfig, timePressure: { ...testConfig.timePressure, stepByStepSequence: seq } });
                              }}
                              className="p-2 border rounded text-sm"
                            >
                              {['circle','square','triangle','diamond'].map((s) => <option key={s} value={s}>{SHAPE_LABELS[s]}</option>)}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Genel Ayarlar */}
              
            </div>
          )}
        </CardContent>
      </Card>

      {/* Veri Özeti */}
      {sessionsData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Veri Özeti</CardTitle>
            <CardDescription>
              Dışa aktarılan verilerin detaylı özeti
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {sessionsData.map((session, index) => (
                <div key={session.sessionId} className="border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold">
                      Oturum {index + 1}: {session.sessionId}
                    </h4>
                                          <Badge variant="outline">
                        {session.userEmail}
                      </Badge>
                  </div>
                  
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground">Başlangıç:</span> {new Date(session.startedAt).toLocaleDateString()}
                    </div>
                    <div>
                      <span className="text-muted-foreground">Bitiş:</span> {session.completedAt ? new Date(session.completedAt).toLocaleDateString() : 'Devam Ediyor'}
                    </div>
                    <div>
                      <span className="text-muted-foreground">Modül:</span> {session.moduleType}
                    </div>
                    <div>
                      <span className="text-muted-foreground">Faz:</span> {session.phase}
                    </div>
                  </div>
                  
                  <div className="mt-2">
                    <span className="text-muted-foreground text-sm">Denemeler:</span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {session.trials.map((trial: any, trialIndex: number) => (
                        <Badge key={trialIndex} variant="secondary" className="text-xs">
                          Deneme {trialIndex + 1}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Araştırma Bilgileri */}
      <Card>
        <CardHeader>
          <CardTitle>Araştırma Bilgileri</CardTitle>
          <CardDescription>
            Toplanan veriler hakkında detaylı bilgiler
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="font-semibold mb-2">Toplanan Veri Türleri:</h4>
              <ul className="space-y-1 text-sm text-muted-foreground">
                <li>• Reaksiyon süreleri (ms)</li>
                <li>• Doğruluk oranları (%)</li>
                <li>• Yanıt türleri ve kategorileri</li>
                <li>• Stimulus konumları ve özellikleri</li>
                <li>• Zaman baskısı metrikleri</li>
                <li>• Karar verme gecikme süreleri</li>
                <li>• Pozisyon yanlılığı analizleri</li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-semibold mb-2">Analiz Metrikleri:</h4>
              <ul className="space-y-1 text-sm text-muted-foreground">
                <li>• Ortalama reaksiyon süreleri</li>
                <li>• Standart sapmalar</li>
                <li>• Commission/Omission hataları</li>
                <li>• False alarm oranları</li>
                <li>• Zaman baskısı etkileri</li>
                <li>• Pozisyon yanlılığı</li>
                <li>• Detaylı istatistiksel analizler</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}