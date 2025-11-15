'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { 
  Brain, 
  Target, 
  TrendingUp, 
  Clock, 
  BarChart3,
  Play,
  Settings,
  ArrowRight,
  LogOut,
  Download,
  Filter,
  Search,
  Trophy,
  Medal
} from 'lucide-react';
import Link from 'next/link';
import { useTestConfig } from '@/hooks/use-test-config';
import { useStore } from '@/lib/store';
import { getSessionsByParticipantId, getParticipantsByUserId, getDailyResetForUser, getAllSessions, getUserFromFirestore } from '@/lib/firebase-helpers';
import { defaultTestConfig } from '@/lib/test-config';
import * as XLSX from 'xlsx';

export default function Dashboard() {
  const { currentUser, isResearcher, setIsResearcher, logout, loadSessionsByDateRange, loadTrialsByDateRange, sessions, trials } = useStore();
  const [recentSessions, setRecentSessions] = useState<any[]>([]);
  const [selectedTest, setSelectedTest] = useState<string>('');
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [testResults, setTestResults] = useState<any[]>([]);
  const [isLoadingTestResults, setIsLoadingTestResults] = useState(false);
  const [userStats, setUserStats] = useState({
    totalSessions: 0,
    averageScore: 0,
    bestModule: 'Reaksiyon Zamanı',
    improvement: '+15%',
    totalTime: 0,
    streak: 0,
    lastActivity: null as Date | null,
    lastSession: null as { moduleName: string; date: Date } | null
  });
  const [moduleStats, setModuleStats] = useState<any>({});
  const [weeklyStats, setWeeklyStats] = useState({
    completedTests: 0,
    totalTime: 0,
    improvement: 0
  });
  const [moduleAvailability, setModuleAvailability] = useState<Record<string, { available: boolean; remainingMs: number }>>({});
  const { config: testConfig, isLoaded: isConfigLoaded } = useTestConfig();
  const [dailyResetAt, setDailyResetAt] = useState<Date | null>(null);
  const [leaderboardData, setLeaderboardData] = useState<Record<string, any[]>>({});
  const [selectedLeaderboardModule, setSelectedLeaderboardModule] = useState<string>('');
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(false);

  // currentUser değişince isResearcher state'ini güncelle
  React.useEffect(() => {
    if (currentUser) {
      setIsResearcher(!!currentUser.isResearcher);
    } else {
      setIsResearcher(false);
    }
  }, [currentUser, setIsResearcher]);

  // Modül listesi
  const modules = [
    {
      name: 'Reaksiyon Zamanı',
      type: 'ReaksiyonZamani',
      description: 'Hızlı tepki verme yeteneğinizi test edin',
      icon: Clock,
      color: 'bg-blue-500',
      path: '/modules/reaksiyonzamani'
    },
    {
      name: 'Seçici Dikkat',
      type: 'SeciciDikkat',
      description: 'Dikkat dağıtıcılar arasından hedefi bulun',
      icon: Target,
      color: 'bg-green-500',
      path: '/modules/secicidikkat'
    },
    {
      name: 'Yanıt Baskılama',
      type: 'YanitBaskilama',
      description: 'Go/No-Go görevlerinde kendinizi kontrol edin',
      icon: Brain,
      color: 'bg-purple-500',
      path: '/modules/yanitbaskilama'
    },
    {
      name: 'Çift Hedef',
      type: 'CiftHedef',
      description: 'İki hedef arasında seçim yapın',
      icon: BarChart3,
      color: 'bg-orange-500',
      path: '/modules/cifthedef'
    },
    {
      name: 'Zaman Sıkıştırmalı',
      type: 'ZamanSikistirmali',
      description: 'Zaman baskısı altında karar verin',
      icon: TrendingUp,
      color: 'bg-red-500',
      path: '/modules/zamansikistirmali'
    }
  ];

  // Kullanıcı verilerini yükle
  const loadUserData = async () => {
    if (!currentUser) return;
    
    try {
      console.log('🔍 Dashboard: Kullanıcı verileri yükleniyor...');
      
      // Son 30 günlük oturumları yükle
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 30);
      
      const userSessions = await loadSessionsByDateRange(startDate, endDate);
      console.log('📊 Dashboard: Yüklenen oturum sayısı:', userSessions.length);
      
      // İstatistikleri hesapla
      calculateUserStats(userSessions);
      calculateModuleStats(userSessions);
      calculateWeeklyStats(userSessions);
      
    } catch (error) {
      console.error('❌ Dashboard: Kullanıcı verileri yüklenirken hata:', error);
    }
  };

  // Kullanıcı istatistiklerini hesapla
  const calculateUserStats = (sessions: any[]) => {
    const totalSessions = sessions.length;
    const averageScore = sessions.length > 0 
      ? Math.round(sessions.reduce((sum, session) => sum + (session.summary?.accuracy || 0), 0) / sessions.length)
      : 0;
    
    // En iyi modülü bul
    const moduleScores: Record<string, number> = {};
    sessions.forEach(session => {
      const moduleType = session.moduleType;
      const score = session.summary?.accuracy || 0;
      if (!moduleScores[moduleType] || score > moduleScores[moduleType]) {
        moduleScores[moduleType] = score;
      }
    });
    
    const bestModule = Object.keys(moduleScores).reduce((a, b) => 
      moduleScores[a] > moduleScores[b] ? a : b, 'ReaksiyonZamani'
    );
    
    // Streak hesapla (basit versiyon)
    const streak = Math.min(sessions.length, 7);
    
    // Son aktivite
    const lastActivity = sessions.length > 0 
      ? new Date(Math.max(...sessions.map(s => new Date(s.startedAt).getTime())))
      : null;
    
    // Son çözülen oturum
    let lastSession: { moduleName: string; date: Date } | null = null;
    if (sessions.length > 0) {
      // Tarihe göre sırala (en yeni en üstte)
      const sortedSessions = [...sessions].sort((a, b) => {
        // Tarih dönüşümü için yardımcı fonksiyon
        const toDate = (dateValue: any): Date => {
          if (!dateValue) return new Date(0);
          if (dateValue instanceof Date) return dateValue;
          if (typeof dateValue === 'object' && 'seconds' in dateValue) {
            return new Date((dateValue as any).seconds * 1000);
          }
          if (typeof dateValue === 'object' && 'toDate' in dateValue) {
            return (dateValue as any).toDate();
          }
          const d = new Date(dateValue);
          return isNaN(d.getTime()) ? new Date(0) : d;
        };
        
        const dateA = toDate(a.startedAt || a.completedAt || a.timestamp).getTime();
        const dateB = toDate(b.startedAt || b.completedAt || b.timestamp).getTime();
        return dateB - dateA;
      });
      
      const mostRecentSession = sortedSessions[0];
      const moduleName = modules.find(m => m.type === mostRecentSession.moduleType)?.name || mostRecentSession.moduleType;
      
      // Tarih dönüşümü için yardımcı fonksiyon
      const toDate = (dateValue: any): Date => {
        if (!dateValue) return new Date();
        if (dateValue instanceof Date) return dateValue;
        if (typeof dateValue === 'object' && 'seconds' in dateValue) {
          return new Date((dateValue as any).seconds * 1000);
        }
        if (typeof dateValue === 'object' && 'toDate' in dateValue) {
          return (dateValue as any).toDate();
        }
        const d = new Date(dateValue);
        return isNaN(d.getTime()) ? new Date() : d;
      };
      
      const sessionDate = toDate(mostRecentSession.startedAt || mostRecentSession.completedAt || mostRecentSession.timestamp);
      
      lastSession = {
        moduleName,
        date: sessionDate
      };
    }
    
    setUserStats({
      totalSessions,
      averageScore,
      bestModule: modules.find(m => m.type === bestModule)?.name || 'Reaksiyon Zamanı',
      improvement: '+15%',
      totalTime: Math.round(sessions.reduce((sum, session) => {
        const duration = session.completedAt && session.startedAt 
          ? (new Date(session.completedAt).getTime() - new Date(session.startedAt).getTime()) / 60000
          : 0;
        return sum + duration;
      }, 0)),
      streak,
      lastActivity,
      lastSession
    });
  };

  // Modül istatistiklerini hesapla
  const calculateModuleStats = (sessions: any[]) => {
    const stats: any = {};
    
    modules.forEach(module => {
      const moduleSessions = sessions.filter(s => s.moduleType === module.type);
      const completedSessions = moduleSessions.length;
      const averageScore = completedSessions > 0 
        ? Math.round(moduleSessions.reduce((sum, session) => sum + (session.summary?.accuracy || 0), 0) / completedSessions)
        : 0;
      const lastScore = completedSessions > 0 
        ? Math.round(moduleSessions[0].summary?.accuracy || 0)
        : 0;
      
      stats[module.type] = { completedSessions, averageScore, lastScore };
    });
    
    setModuleStats(stats);
  };

  // Modül günlük limit uygunluğunu hesapla (00:00-00:00 yerel saat)
  const calculateModuleAvailability = (sessions: any[]) => {
    if (!isConfigLoaded || !testConfig?.general) {
      // Config yoksa tüm modülleri kullanılabilir kabul et
      const availability: Record<string, { available: boolean; remainingMs: number }> = {};
      modules.forEach(m => availability[m.type] = { available: true, remainingMs: 0 });
      setModuleAvailability(availability);
      return;
    }
    if (!testConfig.general.dailyLimitEnabled) {
      const availability: Record<string, { available: boolean; remainingMs: number }> = {};
      modules.forEach(m => availability[m.type] = { available: true, remainingMs: 0 });
      setModuleAvailability(availability);
      return;
    }
    const now = new Date();
    const limitHours = testConfig.general.dailyLimitHours || 24;
    const windowMs = limitHours * 60 * 60 * 1000;

    const availability: Record<string, { available: boolean; remainingMs: number }> = {};
    modules.forEach((module) => {
      // İlgili modül için son oturum bulunur
      const lastSessionForModule = sessions
        .filter((s) => s.moduleType === module.type)
        .map((s) => {
          const ts = (s as any).startedAt ?? (s as any).timestamp;
          if (!ts) return 0;
          if (ts.seconds) return ts.seconds * 1000;
          if (typeof ts.toDate === 'function') return ts.toDate().getTime();
          if (typeof ts === 'number') return ts;
          const d = new Date(ts);
          return isNaN(d.getTime()) ? 0 : d.getTime();
        })
        .reduce((max, t) => Math.max(max, t), 0);
      if (dailyResetAt && lastSessionForModule && dailyResetAt.getTime() > lastSessionForModule) {
        // Reset damgası son oturumdan sonra ise modül hemen açılır
        availability[module.type] = { available: true, remainingMs: 0 };
      } else if (!lastSessionForModule) {
        availability[module.type] = { available: true, remainingMs: 0 };
      } else {
        const elapsed = now.getTime() - lastSessionForModule;
        const remaining = Math.max(0, windowMs - elapsed);
        availability[module.type] = { available: remaining <= 0, remainingMs: remaining };
      }
    });
    setModuleAvailability(availability);
  };

  // Geri sayımı her saniye güncelle
  useEffect(() => {
    if (!sessions || sessions.length === 0) {
      // boşsa tüm modüller açık
      const availability: Record<string, { available: boolean; remainingMs: number }> = {};
      modules.forEach(m => availability[m.type] = { available: true, remainingMs: 0 });
      setModuleAvailability(availability);
      return;
    }
    calculateModuleAvailability(sessions);
    const interval = setInterval(() => {
      setModuleAvailability((prev) => {
        const updated: typeof prev = { ...prev };
        Object.keys(updated).forEach((k) => {
          if (!updated[k].available && updated[k].remainingMs > 0) {
            updated[k] = { ...updated[k], remainingMs: Math.max(0, updated[k].remainingMs - 1000) };
          }
        });
        return updated;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [sessions, isConfigLoaded, testConfig]);

  const formatRemaining = (ms: number) => {
    const totalSeconds = Math.ceil(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
    const minutes = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
    const seconds = (totalSeconds % 60).toString().padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
  };

  // Seçili modül tipine göre (timeout'ları hariç tutarak) ortalama RT hesapla
  const getDisplayedAverageRT = (): number => {
    if (!testResults || testResults.length === 0) return 0;
    const selectedModuleType = (recentSessions.find(s => s.id === selectedSession)?.moduleType) || selectedTest;
    const excludeTimeout = selectedModuleType === 'SeciciDikkat' || selectedModuleType === 'ZamanSikistirmali';
    const isResponseInhibition = selectedModuleType === 'YanitBaskilama';

    const valid = testResults.filter(r => {
      // 1) Tüm testlerde yanlış yanıtlar hariç tutulur
      const isCorrectLabel = r && typeof r.correct !== 'undefined'
        ? (r.correct === 'Doğru' || r.correct === 'Gecikmeli Doğru')
        : true;
      if (!isCorrectLabel) return false;

      // 2) Yanıt Baskılama modülü için: Sadece Go trial'larını dahil et (No-Go'da tıklanmadığı için RT yok)
      if (isResponseInhibition) {
        // ResponseTime > 0 olmalı (Go trial'larında tıklama yapıldığı için RT var)
        // No-Go'da tıklanmadığı için responseTime 0 veya null olur
        const hasResponseTime = r.responseTime !== null && typeof r.responseTime === 'number' && r.responseTime > 0;
        if (!hasResponseTime) return false;
        
        // Ayrıca stimulus tipini kontrol et (opsiyonel, ek güvenlik için)
        // Eğer detailedData varsa ve stimulusType 'nogo' ise hariç tut
        if (r.detailedData?.responseInhibition?.stimulusType === 'nogo') {
          return false;
        }
      }

      // 3) SeçiciDikkat ve ZamanSikistirmali için timeout'lar hariç
      if (excludeTimeout) {
        const isTimeout = (String(r.response || '').toLowerCase() === 'timeout') || r.correct === 'Timeout' || r.responseTime === null || (r.responseTime ?? 0) <= 0;
        if (isTimeout) return false;
      }
      
      // 4) Genel kontrol: ResponseTime > 0 olmalı (tüm modüller için)
      const hasValidResponseTime = r.responseTime !== null && typeof r.responseTime === 'number' && r.responseTime > 0;
      if (!hasValidResponseTime) return false;
      
      return true;
    });
    if (valid.length === 0) return 0;
    const sum = valid.reduce((acc, r) => acc + ((r.responseTime && typeof r.responseTime === 'number') ? r.responseTime : 0), 0);
    return Math.round(sum / valid.length);
  };

  // Haftalık istatistikleri hesapla
  const calculateWeeklyStats = (sessions: any[]) => {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    const currentWeekSessions = sessions.filter(session => 
      new Date(session.startedAt) >= weekAgo
    );
    
    const previousWeekStart = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const previousWeekSessions = sessions.filter(session => {
      const sessionDate = new Date(session.startedAt);
      return sessionDate >= previousWeekStart && sessionDate < weekAgo;
    });
    
    const currentWeekAvg = currentWeekSessions.length > 0 
      ? currentWeekSessions.reduce((sum, session) => sum + (session.summary?.accuracy || 0), 0) / currentWeekSessions.length
      : 0;
    
    const previousWeekAvg = previousWeekSessions.length > 0 
      ? previousWeekSessions.reduce((sum, session) => sum + (session.summary?.accuracy || 0), 0) / previousWeekSessions.length
      : 0;
    
    const improvement = previousWeekAvg > 0 
      ? Math.round(((currentWeekAvg - previousWeekAvg) / previousWeekAvg) * 100)
      : 0;
    
    setWeeklyStats({
      completedTests: currentWeekSessions.length,
      totalTime: Math.round(currentWeekSessions.reduce((sum, session) => {
        const duration = session.completedAt && session.startedAt 
          ? (new Date(session.completedAt).getTime() - new Date(session.startedAt).getTime()) / 60000
          : 0;
        return sum + duration;
      }, 0)),
      improvement: Math.max(0, improvement)
    });
  };

  // Test sonuçlarını yükle
  const loadTestResults = async (sessionId: string): Promise<boolean> => {
    if (!sessionId) {
      setTestResults([]);
      return false;
    }
    
    setIsLoadingTestResults(true);
    
    try {
      console.log('🔍 Test sonuçları yükleniyor, session ID:', sessionId);
      
      // Store'dan loadTrialsFromFirebase fonksiyonunu kullan
      const { loadTrialsFromFirebase } = useStore.getState();
      await loadTrialsFromFirebase(sessionId);
      
      // Store'dan güncel trials'ı al
      const { trials: currentTrials } = useStore.getState();
      console.log('📊 Yüklenen trial sayısı:', currentTrials.length);
      
      // Trial'ları formatla
      const formattedResults = currentTrials.map((trial, index) => {
        // Timeout kontrolü
        const isTimeout = String(trial.response || '').toLowerCase() === 'timeout';
        
        // Doğruluk değerini belirle
        let correctLabel: string;
        if (isTimeout) {
          correctLabel = 'Timeout';
        } else {
          correctLabel = trial.correct ? 'Doğru' : 'Yanlış';
        }
        
        return {
          id: trial.id || index + 1,
          step: index + 1,
          stimulus: trial.stimulus || 'N/A',
          responseTime: isTimeout ? null : (trial.responseTimeMs || 0),
          correct: correctLabel,
          response: trial.response || 'N/A',
          timestamp: new Date(trial.timestamp || Date.now()).toLocaleString('tr-TR'),
          detailedData: trial.detailedData || null
        };
      });
      
      console.log('✅ Formatlanmış sonuçlar:', formattedResults.length);
      setTestResults(formattedResults);
      return true;
    } catch (error) {
      console.error('❌ Test sonuçları yüklenirken hata:', error);
      setTestResults([]);
      return false;
    } finally {
      setIsLoadingTestResults(false);
    }
  };

  // Seçili oturum için Excel export (standart 7 kolon)
  const exportSelectedSessionToExcel = () => {
    if (testResults.length === 0) {
      alert('Export edilecek veri bulunmuyor. Lütfen bir oturum seçin.');
      return;
    }

    try {
      const selectedSessionData = recentSessions.find(s => s.id === selectedSession);

      // Başlıklar
      const isDualTarget = selectedSessionData?.moduleType === 'CiftHedef';
      const isTimePressure = selectedSessionData?.moduleType === 'ZamanSikistirmali';
      const headers = [
        'Oturum ID',
        'Modül Türü',
        'Adım',
        'Uyaran',
        'Yanıt Süresi (ms)',
        'Doğruluk',
        ...(isDualTarget || isTimePressure ? ['Seçim'] : []),
        'Ortalama RT (ms)',
        'Tarih/Saat'
      ];

      // Ortalama RT hesapla (sadece doğru tepkiler için)
      const isResponseInhibition = selectedSessionData?.moduleType === 'YanitBaskilama';
      const correctResponseTimes = testResults
        .filter(r => {
          // Doğru yanıt kontrolü
          if (r.correct !== 'Doğru' && r.correct !== 'Gecikmeli Doğru') return false;
          // ResponseTime kontrolü
          if (typeof r.responseTime !== 'number' || r.responseTime <= 0) return false;
          // Yanıt Baskılama modülü için: No-Go trial'larını hariç tut
          if (isResponseInhibition) {
            // No-Go trial'larında tıklanmadığı için responseTime 0 olur, zaten yukarıda filtrelendi
            // Ek güvenlik: detailedData'dan stimulusType kontrolü
            if (r.detailedData?.responseInhibition?.stimulusType === 'nogo') return false;
          }
          return true;
        })
        .map(r => r.responseTime as number);
      const avgRT = correctResponseTimes.length > 0
        ? Math.round(correctResponseTimes.reduce((sum, rt) => sum + rt, 0) / correctResponseTimes.length)
        : 0;

      // Excel için veri formatla
      const rows = testResults.map((result, index) => {
        let accuracyValue = result.correct;
        
        // Çift Hedef modülü için gecikmeli doğru kontrolü
        if (isDualTarget && result.correct === 'Doğru') {
          let isDelayedDecision = false;
          
          // Önce testResults'taki detailedData'yı kontrol et
          if (result.detailedData?.dualTarget?.isDelayedDecision !== undefined) {
            isDelayedDecision = result.detailedData.dualTarget.isDelayedDecision;
          } else {
            // Yoksa trials store'undan bul
            const trial = trials.find(t => (t.id === result.id || t.stimulus === result.stimulus) && t.detailedData?.dualTarget);
            if (trial?.detailedData?.dualTarget?.isDelayedDecision !== undefined) {
              isDelayedDecision = trial.detailedData.dualTarget.isDelayedDecision;
            } else {
              // Eski veriler için hesapla
              const delayedThreshold = testConfig?.dualTarget?.delayedDecisionThreshold || defaultTestConfig.dualTarget.delayedDecisionThreshold;
              const responseTime = typeof result.responseTime === 'number' ? result.responseTime : 0;
              isDelayedDecision = responseTime >= delayedThreshold;
            }
          }
          
          // Eğer gecikmeli doğru ise Doğruluk kolonunda "Gecikmeli Doğru" göster
          if (isDelayedDecision) {
            accuracyValue = 'Gecikmeli Doğru';
          }
        }
        
        // Seçim değerini belirle
        let selectionValue = '-';
        if (isDualTarget) {
          selectionValue = result.detailedData?.dualTarget?.selectedPosition === 'left' ? 'Sol Seçim' : 
                          result.detailedData?.dualTarget?.selectedPosition === 'right' ? 'Sağ Seçim' : '-';
        } else if (isTimePressure) {
          // Zaman sıkıştırmalı modülü için trial.response değerini kullan
          const response = result.response;
          if (response === 'left') {
            selectionValue = 'Sol Seçim';
          } else if (response === 'right') {
            selectionValue = 'Sağ Seçim';
          } else if (response === 'timeout') {
            selectionValue = 'Timeout';
          }
        }
        
        const row: any = {
          'Oturum ID': selectedSessionData?.id || '-',
          'Modül Türü': selectedSessionData?.moduleType || '-',
          'Adım': result.step,
          'Uyaran': result.stimulus,
          'Yanıt Süresi (ms)': result.response === 'timeout' || result.correct === 'Timeout' || result.responseTime === null ? '-' : result.responseTime,
          'Doğruluk': accuracyValue,
          ...(isDualTarget || isTimePressure ? { 'Seçim': selectionValue } : {}),
          'Ortalama RT (ms)': '', // Her satırda boş, özet satırında gösterilecek
          'Tarih/Saat': result.timestamp
        };
        
        return row;
      });

      // Özet satırı ekle (ortalama RT için)
      if (avgRT > 0) {
        rows.push({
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

      // Workbook oluştur
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet([headers, ...rows.map(r => headers.map(h => (r as any)[h]))], { skipHeader: true });

      // Sütun genişliklerini ayarla
      const colWidths = [
        { wch: 25 },  // Oturum ID
        { wch: 18 },  // Modül Türü
        { wch: 12 },  // Adım
        { wch: 30 },  // Uyaran (özet satırı için daha geniş)
        { wch: 18 },  // Yanıt Süresi (ms)
        { wch: 18 },  // Doğruluk (Gecikmeli Doğru için daha geniş)
        { wch: 18 },  // Ortalama RT (ms)
        { wch: 20 }   // Tarih/Saat
      ];
      ws['!cols'] = colWidths;

      // Sheet'i workbook'a ekle
      XLSX.utils.book_append_sheet(wb, ws, 'Test Sonuçları');

      // Dosya adını oluştur
      const fileName = `Test_Sonuclari_${selectedSessionData?.moduleType || 'Bilinmeyen'}_${new Date().toISOString().split('T')[0]}.xlsx`;

      // Excel dosyasını indir
      XLSX.writeFile(wb, fileName);
      
      console.log('✅ Excel export başarılı:', fileName);
    } catch (error) {
      console.error('❌ Excel export hatası:', error);
    }
  };

  // Seçili oturum için Admin formatında JSON export
  const exportSelectedSessionToAdminJSON = async () => {
    if (!selectedSession) {
      alert('Lütfen bir oturum seçin.');
      return;
    }

    try {
      const selected = recentSessions.find(s => s.id === selectedSession);
      if (!selected) {
        alert('Seçili oturum bulunamadı.');
        return;
      }

      const { loadTrialsFromFirebase } = useStore.getState();
      await loadTrialsFromFirebase(selected.id);
      const { trials: currentTrials } = useStore.getState();

      // Admin panelindeki `exportAllSessionsData` şemasını baz al
      const sessionExport = {
        sessionId: selected.id,
        participantId: selected.participantId,
        userEmail: currentUser?.email || 'Bilinmeyen',
        moduleType: selected.moduleType,
        phase: selected.phase,
        startedAt: selected.startedAt || selected.date || new Date(),
        completedAt: selected.completedAt || null,
        summary: selected.summary,
        detailedAnalysis: selected.detailedAnalysis,
        trials: (currentTrials || []).map((trial: any) => ({
          id: trial.id,
          stimulus: trial.stimulus,
          responseTimeMs: trial.responseTimeMs,
          correct: trial.correct,
          response: trial.response,
          timestamp: trial.timestamp,
          detailedData: trial.detailedData
        }))
      };

      const data = [sessionExport];
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const dateStr = new Date().toISOString().split('T')[0];
      link.download = `sessions_data_${dateStr}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('❌ Admin JSON export hatası (seçili oturum):', error);
    }
  };

  // Tüm oturumlar için Excel export (standart 7 kolon)
  const exportAllSessionsToExcel = async () => {
    if (recentSessions.length === 0) {
      alert('Export edilecek oturum bulunmuyor.');
      return;
    }

    try {
      // Başlıklar - Çift Hedef modülü için Seçim kolonu ekle
      const headers = [
        'Oturum ID',
        'Modül Türü',
        'Adım',
        'Uyaran',
        'Yanıt Süresi (ms)',
        'Doğruluk',
        'Seçim', // Çift Hedef modülü için
        'Ortalama RT (ms)',
        'Tarih/Saat'
      ];

      const allRows: any[] = [];

      for (const session of recentSessions) {
        try {
          const { loadTrialsFromFirebase } = useStore.getState();
          await loadTrialsFromFirebase(session.id);
          const { trials: currentTrials } = useStore.getState();
          const isDualTarget = session.moduleType === 'CiftHedef';
          const isTimePressure = session.moduleType === 'ZamanSikistirmali';
          const isResponseInhibition = session.moduleType === 'YanitBaskilama';

          // Bu oturum için ortalama RT hesapla (sadece doğru tepkiler için)
          const correctRTs = currentTrials
            .filter(t => {
              // Doğru yanıt kontrolü
              if (!t.correct) return false;
              // ResponseTime kontrolü
              if (!t.responseTimeMs || t.responseTimeMs <= 0) return false;
              // Timeout kontrolü
              if (t.response === 'timeout') return false;
              // Yanıt Baskılama modülü için: No-Go trial'larını hariç tut
              if (isResponseInhibition) {
                // No-Go trial'larında tıklanmadığı için responseTimeMs 0 olur, zaten yukarıda filtrelendi
                // Ek güvenlik: detailedData'dan stimulusType kontrolü
                if (t.detailedData?.responseInhibition?.stimulusType === 'nogo') return false;
              }
              return true;
            })
            .map(t => t.responseTimeMs || 0);
          const sessionAvgRT = correctRTs.length > 0
            ? Math.round(correctRTs.reduce((sum, rt) => sum + rt, 0) / correctRTs.length)
            : 0;

          const rows = currentTrials.map((trial, index) => {
            let accuracyValue = trial.correct ? 'Doğru' : 'Yanlış';
            
            // Çift Hedef modülü için gecikmeli doğru kontrolü
            if (isDualTarget && trial.correct) {
              let isDelayedDecision = false;
              
              if (trial.detailedData?.dualTarget?.isDelayedDecision !== undefined) {
                isDelayedDecision = trial.detailedData.dualTarget.isDelayedDecision;
              } else {
                // Eski veriler için hesapla
                const delayedThreshold = testConfig?.dualTarget?.delayedDecisionThreshold || defaultTestConfig.dualTarget.delayedDecisionThreshold;
                const responseTime = trial.responseTimeMs || 0;
                isDelayedDecision = responseTime >= delayedThreshold;
              }
              
              // Eğer gecikmeli doğru ise Doğruluk kolonunda "Gecikmeli Doğru" göster
              if (isDelayedDecision) {
                accuracyValue = 'Gecikmeli Doğru';
              }
            }
            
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
            
            const row: any = {
              'Oturum ID': session.id,
              'Modül Türü': session.moduleType,
              'Adım': index + 1,
              'Uyaran': trial.stimulus || 'N/A',
              'Yanıt Süresi (ms)': (trial.response === 'timeout') ? '-' : (trial.responseTimeMs || 0),
              'Doğruluk': accuracyValue,
              'Seçim': selectionValue,
              'Ortalama RT (ms)': '', // Her satırda boş, özet satırında gösterilecek
              'Tarih/Saat': new Date(trial.timestamp || Date.now()).toLocaleString('tr-TR')
            };
            
            return row;
          });

          // Oturum verilerini ekle
          allRows.push(...rows);
          
          // Özet satırı ekle (ortalama RT için)
          if (sessionAvgRT > 0) {
            allRows.push({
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

      if (allRows.length === 0) {
        alert('Export edilecek veri bulunmuyor.');
        return;
      }

      // Workbook oluştur
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet([headers, ...allRows.map(r => headers.map(h => (r as any)[h]))], { skipHeader: true });

      // Sütun genişliklerini ayarla
      ws['!cols'] = [
        { wch: 25 },  // Oturum ID
        { wch: 18 },  // Modül Türü
        { wch: 12 },  // Adım
        { wch: 30 },  // Uyaran (özet satırı için daha geniş)
        { wch: 18 },  // Yanıt Süresi (ms)
        { wch: 18 },  // Doğruluk (Gecikmeli Doğru için daha geniş)
        { wch: 18 },  // Ortalama RT (ms)
        { wch: 20 }   // Tarih/Saat
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'Tüm Oturumlar');

      const fileName = `Tum_Oturumlar_${new Date().toISOString().split('T')[0]}.xlsx`;
      XLSX.writeFile(wb, fileName);
      console.log('✅ Tüm oturumlar Excel export başarılı:', fileName);
    } catch (error) {
      console.error('❌ Tüm oturumlar Excel export hatası:', error);
    }
  };

  // Tüm oturumlar için Admin formatında JSON export
  const exportAllSessionsToAdminJSON = async () => {
    if (recentSessions.length === 0) {
      alert('Export edilecek oturum bulunmuyor.');
      return;
    }

    try {
      const allSessionsData: any[] = [];
      const { loadTrialsFromFirebase } = useStore.getState();

      for (const session of recentSessions) {
        try {
          await loadTrialsFromFirebase(session.id);
          const { trials: currentTrials } = useStore.getState();

          const sessionExport = {
            sessionId: session.id,
            participantId: session.participantId,
            userEmail: currentUser?.email || 'Bilinmeyen',
            moduleType: session.moduleType,
            phase: session.phase,
            startedAt: session.startedAt || session.date || new Date(),
            completedAt: session.completedAt || null,
            summary: session.summary,
            detailedAnalysis: session.detailedAnalysis,
            trials: (currentTrials || []).map((trial: any) => ({
              id: trial.id,
              stimulus: trial.stimulus,
              responseTimeMs: trial.responseTimeMs,
              correct: trial.correct,
              response: trial.response,
              timestamp: trial.timestamp,
              detailedData: trial.detailedData
            }))
          };

          allSessionsData.push(sessionExport);
        } catch (error) {
          console.warn(`⚠️ Oturum ${session.id} admin JSON formatında hazırlanamadı:`, error);
        }
      }

      if (allSessionsData.length === 0) {
        alert('Export edilecek veri bulunmuyor.');
        return;
      }

      const blob = new Blob([JSON.stringify(allSessionsData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const dateStr = new Date().toISOString().split('T')[0];
      link.download = `sessions_data_${dateStr}.json`;
      link.click();
      URL.revokeObjectURL(url);
      console.log('✅ Tüm oturumlar admin formatında JSON export başarılı');
    } catch (error) {
      console.error('❌ Tüm oturumlar admin JSON export hatası:', error);
    }
  };

  // Liderlik tablosu verilerini yükle
  const loadLeaderboardData = async () => {
    setIsLoadingLeaderboard(true);
    try {
      console.log('🏆 Liderlik tablosu verileri yükleniyor...');
      
      // Tüm oturumları getir
      const allSessions = await getAllSessions();
      console.log('📊 Toplam oturum sayısı:', allSessions.length);
      
      // Tarih dönüşümü için yardımcı fonksiyon
      const toDate = (dateValue: any): Date => {
        if (!dateValue) return new Date();
        if (dateValue instanceof Date) return dateValue;
        if (typeof dateValue === 'object' && 'seconds' in dateValue) {
          return new Date((dateValue as any).seconds * 1000);
        }
        if (typeof dateValue === 'object' && 'toDate' in dateValue) {
          return (dateValue as any).toDate();
        }
        const d = new Date(dateValue);
        return isNaN(d.getTime()) ? new Date() : d;
      };
      
      // Her modül için liderlik verilerini hesapla
      const leaderboard: Record<string, any[]> = {};
      
      for (const module of modules) {
        const moduleSessions = allSessions.filter(s => s.moduleType === module.type);
        console.log(`📊 ${module.name} için ${moduleSessions.length} oturum bulundu`);
        
        // Kullanıcı bazında en iyi skorları topla
        const userBestScores: Record<string, {
          userId: string;
          bestScore: number;
          bestAvgRT: number;
          sessionCount: number;
          latestDate: Date;
          userName: string;
        }> = {};
        
        moduleSessions.forEach(session => {
          const userId = (session as any).userId || session.participantId || 'unknown';
          const accuracy = session.summary?.accuracy || 0;
          const avgRT = session.summary?.meanReactionTime || 0;
          const sessionDate = toDate(session.startedAt || session.completedAt || (session as any).timestamp);
          
          if (!userBestScores[userId]) {
            userBestScores[userId] = {
              userId,
              bestScore: accuracy,
              bestAvgRT: avgRT,
              sessionCount: 1,
              latestDate: sessionDate,
              userName: ''
            };
          } else {
            // En yüksek skoru tut
            if (accuracy > userBestScores[userId].bestScore) {
              userBestScores[userId].bestScore = accuracy;
              userBestScores[userId].bestAvgRT = avgRT;
            }
            userBestScores[userId].sessionCount++;
            // En yeni tarihi tut
            if (sessionDate > userBestScores[userId].latestDate) {
              userBestScores[userId].latestDate = sessionDate;
            }
          }
        });
        
        // Kullanıcı adlarını al
        const leaderboardEntries = await Promise.all(
          Object.values(userBestScores).map(async (entry) => {
            try {
              if (entry.userId && entry.userId !== 'unknown' && !entry.userId.startsWith('temp_')) {
                const user = await getUserFromFirestore(entry.userId);
                if (user) {
                  entry.userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Bilinmeyen';
                } else {
                  entry.userName = 'Bilinmeyen';
                }
              } else {
                entry.userName = 'Bilinmeyen';
              }
            } catch (error) {
              console.warn('Kullanıcı bilgisi alınamadı:', entry.userId);
              entry.userName = 'Bilinmeyen';
            }
            return entry;
          })
        );
        
        // Skora göre sırala (yüksekten düşüğe)
        leaderboardEntries.sort((a, b) => {
          if (b.bestScore !== a.bestScore) {
            return b.bestScore - a.bestScore;
          }
          // Aynı skor ise ortalama RT'ye göre (düşükten yükseğe)
          return a.bestAvgRT - b.bestAvgRT;
        });
        
        leaderboard[module.type] = leaderboardEntries.slice(0, 50); // İlk 50'yi al
      }
      
      setLeaderboardData(leaderboard);
      console.log('✅ Liderlik tablosu verileri yüklendi');
      
      // İlk modülü seç
      if (!selectedLeaderboardModule && modules.length > 0) {
        setSelectedLeaderboardModule(modules[0].type);
      }
    } catch (error) {
      console.error('❌ Liderlik tablosu verileri yüklenirken hata:', error);
    } finally {
      setIsLoadingLeaderboard(false);
    }
  };

  // Sayfa yüklendiğinde verileri yükle
  useEffect(() => {
    if (currentUser) {
    loadUserData();
    }
  }, [currentUser]);

  // Sessions güncellendiğinde recentSessions'ı güncelle
  useEffect(() => {
    if (sessions && sessions.length > 0) {
      console.log('🔄 Sessions güncellendi, istatistikler yeniden hesaplanıyor:', sessions);
      console.log('🔄 Sessions sayısı:', sessions.length);
      
      // Sessions'ları recentSessions formatına çevir
      const formattedSessions = sessions.map(session => {
        console.log('🔄 Session işleniyor:', session.id, session.moduleType, session.summary);
        // startedAt'ı güvenli şekilde Date'e çevir
        let startedAtDate: Date;
        if (session.startedAt instanceof Date) {
          startedAtDate = session.startedAt;
        } else if (session.startedAt && typeof session.startedAt === 'object' && 'seconds' in session.startedAt) {
          startedAtDate = new Date((session.startedAt as any).seconds * 1000);
        } else if (session.startedAt && typeof session.startedAt === 'object' && 'toDate' in session.startedAt) {
          startedAtDate = (session.startedAt as any).toDate();
        } else {
          startedAtDate = new Date(session.startedAt || Date.now());
        }

        return {
            id: session.id,
            moduleType: session.moduleType,
          date: startedAtDate,
          score: Math.round(session.summary?.accuracy || 0),
          duration: `${Math.round(((session.completedAt instanceof Date ? session.completedAt.getTime() : Date.now()) - startedAtDate.getTime()) / 60000)} min`
        };
      });
      
      console.log('🔄 Formatlanmış sessions:', formattedSessions.length);
          setRecentSessions(formattedSessions);
      calculateUserStats(sessions);
      calculateModuleStats(sessions);
      calculateWeeklyStats(sessions);
    } else {
      console.log('⚠️ Sessions yok veya boş:', sessions);
    }
  }, [sessions]);

  // Seçili oturum değiştiğinde test sonuçlarını yükle
  useEffect(() => {
    const loadReset = async () => {
      if (!currentUser) return;
      try {
        const r = await getDailyResetForUser(currentUser.id);
        setDailyResetAt(r);
      } catch {}
    };
    void loadReset();
    
    // Oturum değiştiğinde önce verileri temizle, sonra yeni verileri yükle
    let isCancelled = false;
    const sessionIdToLoad = selectedSession;
    
    if (selectedSession) {
      // Önce temizle
      setTestResults([]);
      setIsLoadingTestResults(true);
      
      // Sonra yükle
      loadTestResults(sessionIdToLoad).then(() => {
        // Yükleme tamamlandıktan sonra iptal edilmiş mi kontrol et
        if (isCancelled) {
          // İptal edilmiş, verileri temizle
          setTestResults([]);
          setIsLoadingTestResults(false);
        }
      });
    } else {
      // Oturum seçili değilse verileri temizle
      setTestResults([]);
      setIsLoadingTestResults(false);
    }
    
    // Cleanup: Oturum değişirse önceki yükleme işlemini iptal et
    return () => {
      isCancelled = true;
    };
  }, [selectedSession, currentUser]);

  // Liderlik tablosu modülü seçildiğinde verileri yükle
  useEffect(() => {
    if (selectedLeaderboardModule && Object.keys(leaderboardData).length === 0) {
      loadLeaderboardData();
    }
  }, [selectedLeaderboardModule]);

  // İlk açılışta ilk modülü seç
  useEffect(() => {
    if (!selectedLeaderboardModule && modules.length > 0) {
      setSelectedLeaderboardModule(modules[0].type);
    }
  }, []);

  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="p-8 text-center">
          <h1 className="text-2xl font-bold mb-4">Giriş Gerekli</h1>
          <p className="text-muted-foreground mb-4">
            Bu sayfayı görüntülemek için giriş yapmanız gerekiyor.
          </p>
          <Link href="/">
            <Button>Ana Sayfaya Dön</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header */}
      <div className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="p-2 bg-blue-500 rounded-lg">
                <Brain className="w-6 h-6 text-white" />
              </div>
            <div>
                <h1 className="text-2xl font-bold">Bilişsel Test Dashboard</h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Hoş geldiniz, {currentUser.firstName} {currentUser.lastName}
              </p>
            </div>
                    </div>
            
            <div className="flex items-center space-x-4">
              {isResearcher && (
                <Link href="/admin">
                  <Button variant="outline" size="sm">
                    <Settings className="w-4 h-4 mr-2" />
                    Admin Panel
                  </Button>
                </Link>
              )}
              <Button variant="outline" size="sm" onClick={logout}>
                <LogOut className="w-4 h-4 mr-2" />
                Çıkış
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-3 py-8">
        {/* İstatistik Kartları */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8"
        >
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Toplam Oturum</CardTitle>
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{userStats.totalSessions}</div>
              <p className="text-xs text-muted-foreground">
                Son 30 gün
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Son Çözülen Oturum</CardTitle>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {userStats.lastSession ? userStats.lastSession.moduleName : '-'}
              </div>
              <p className="text-xs text-muted-foreground">
                {userStats.lastSession 
                  ? userStats.lastSession.date.toLocaleDateString('tr-TR', { 
                      day: '2-digit', 
                      month: '2-digit', 
                      year: 'numeric' 
                    })
                  : 'Henüz oturum yok'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">En İyi Modül</CardTitle>
              <Target className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{userStats.bestModule}</div>
              <p className="text-xs text-muted-foreground">
                En yüksek performans
              </p>
            </CardContent>
          </Card>

          
        </motion.div>

        <Tabs defaultValue="modules" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="modules">Modüller</TabsTrigger>
            <TabsTrigger value="recent">Son Oturumlar</TabsTrigger>
            <TabsTrigger value="leaderboard">Liderlik Tablosu</TabsTrigger>
            <TabsTrigger value="research">Araştırma</TabsTrigger>
          </TabsList>

          <TabsContent value="modules" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {modules.map((module, index) => (
                <motion.div
                  key={module.type}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                >
                  <Card className="hover:shadow-lg transition-shadow">
                    {moduleAvailability[module.type]?.available ? (
                      <Link href={module.path}>
                    <CardHeader>
                        <div className="flex items-center space-x-3">
                          <div className={`p-3 rounded-lg ${module.color}`}>
                          <module.icon className="w-6 h-6 text-white" />
                        </div>
                          <div>
                      <CardTitle className="text-lg">{module.name}</CardTitle>
                            <CardDescription className="text-sm">
                              {module.description}
                            </CardDescription>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center justify-between">
                          <div className="text-sm text-muted-foreground">
                            {moduleStats[module.type]?.completedSessions || 0} tamamlandı
                          </div>
                          <Button size="sm" className="ml-auto">
                            <Play className="w-4 h-4 mr-2" />
                            Başlat
                            <ArrowRight className="w-4 h-4 ml-2" />
                          </Button>
                        </div>
                      </CardContent>
                      </Link>
                    ) : (
                      <>
                        <CardHeader>
                          <div className="flex items-center space-x-3">
                            <div className={`p-3 rounded-lg ${module.color}`}>
                              <module.icon className="w-6 h-6 text-white" />
                            </div>
                            <div>
                              <CardTitle className="text-lg flex items-center gap-2">
                                {module.name}
                                <Badge variant="outline">Bugün tamamlandı</Badge>
                              </CardTitle>
                              <CardDescription className="text-sm">
                                {module.description}
                              </CardDescription>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="flex items-center justify-between">
                            <div className="text-sm text-muted-foreground">
                              {moduleStats[module.type]?.completedSessions || 0} tamamlandı
                            </div>
                            <Button size="sm" className="ml-auto" disabled>
                              Yenilenme: {formatRemaining(moduleAvailability[module.type]?.remainingMs || 0)}
                            </Button>
                          </div>
                        </CardContent>
                      </>
                    )}
                  </Card>
                </motion.div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="recent" className="space-y-6">
              <Card>
                <CardHeader>
                <CardTitle>Test Sonuçları ve Oturumlar</CardTitle>
                  <CardDescription>
                  Tamamlanan testlerin detaylı sonuçlarını görüntüleyin
                  </CardDescription>
                </CardHeader>
              <CardContent className="space-y-6">
                {/* Test Seçimi */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium mb-2 block">Test Türü Seçin</label>
                    <Select value={selectedTest} onValueChange={setSelectedTest}>
                      <SelectTrigger>
                        <SelectValue placeholder="Test türü seçin" />
                      </SelectTrigger>
                      <SelectContent>
                        {modules.map((module) => (
                          <SelectItem key={module.type} value={module.type}>
                            {module.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                              </div>
                  
                              <div>
                    <label className="text-sm font-medium mb-2 block">Oturum Seçin</label>
                    <Select value={selectedSession} onValueChange={setSelectedSession}>
                      <SelectTrigger>
                        <SelectValue placeholder="Oturum seçin" />
                      </SelectTrigger>
                      <SelectContent>
                        {recentSessions
                          .filter(session => !selectedTest || session.moduleType === selectedTest)
                          .map((session) => (
                            <SelectItem key={session.id} value={session.id}>
                              {session.moduleType} - {session.date.toLocaleDateString('tr-TR')} ({session.score}%)
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                              </div>
                            </div>

                {/* Dışa Aktarım Butonları */}
                <div className="flex gap-2 flex-wrap">
                  <Button 
                    onClick={exportSelectedSessionToExcel}
                    disabled={testResults.length === 0}
                    variant="outline"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Seçili Oturumu Excel'e Aktar
                  </Button>
                  <Button 
                    onClick={exportAllSessionsToExcel}
                    disabled={recentSessions.length === 0}
                    variant="outline"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Tüm Oturumları Excel'e Aktar
                  </Button>
                  <Button 
                    onClick={exportSelectedSessionToAdminJSON}
                    disabled={!selectedSession}
                    variant="outline"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Seçili Oturumu (Admin Formatı JSON)
                  </Button>
                  <Button 
                    onClick={exportAllSessionsToAdminJSON}
                    disabled={recentSessions.length === 0}
                    variant="outline"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Tüm Oturumlar (Admin Formatı JSON)
                  </Button>
                          </div>
                          
                {/* Test Sonuçları Tablosu */}
                {isLoadingTestResults ? (
                  <div className="text-center py-8">
                    <p className="text-muted-foreground">Test sonuçları yükleniyor...</p>
                  </div>
                ) : testResults.length > 0 ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold">Detaylı Test Sonuçları</h3>
                      <Badge variant="outline">
                        {testResults.length} adım
                      </Badge>
                    </div>
                          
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
                            <TableHead>Detaylar</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {testResults.map((result, index) => {
                            // Badge variant'ını belirle
                            let badgeVariant: 'default' | 'destructive' | 'secondary' = 'default';
                            if (result.correct === 'Doğru') {
                              badgeVariant = 'default';
                            } else if (result.correct === 'Timeout') {
                              badgeVariant = 'secondary';
                            } else {
                              badgeVariant = 'destructive';
                            }
                            
                            return (
                              <TableRow key={result.id || index}>
                                <TableCell className="font-medium">{result.step}</TableCell>
                                <TableCell>{result.stimulus}</TableCell>
                                <TableCell>{result.responseTime === null ? '-' : result.responseTime}</TableCell>
                                <TableCell>
                                  <Badge variant={badgeVariant}>
                                    {result.correct}
                                  </Badge>
                                </TableCell>
                                <TableCell>{result.response}</TableCell>
                                <TableCell>{result.timestamp}</TableCell>
                                <TableCell>
                                  {result.detailedData ? (
                                    <Badge variant="outline">Mevcut</Badge>
                                  ) : (
                                    <Badge variant="secondary">Yok</Badge>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                ) : selectedSession ? (
                  <div className="text-center py-8">
                    <p className="text-muted-foreground">Bu oturum için veri bulunamadı.</p>
                  </div>
                ) : null}

                {/* Özet İstatistikler */}
                {!isLoadingTestResults && testResults.length > 0 && (
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    <Card>
                      <CardContent className="p-4">
                        <div className="text-2xl font-bold">{testResults.length}</div>
                        <div className="text-sm text-muted-foreground">Toplam Adım</div>
                </CardContent>
              </Card>
              <Card>
                      <CardContent className="p-4">
                        <div className="text-2xl font-bold text-green-600">
                          {testResults.filter(r => r.correct === 'Doğru').length}
                                </div>
                        <div className="text-sm text-muted-foreground">Doğru Yanıt</div>
                </CardContent>
              </Card>
                    <Card>
                      <CardContent className="p-4">
                        <div className="text-2xl font-bold text-red-600">
                          {testResults.filter(r => r.correct === 'Yanlış').length}
                        </div>
                        <div className="text-sm text-muted-foreground">Yanlış Yanıt</div>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <div className="text-2xl font-bold text-orange-600">
                          {testResults.filter(r => r.correct === 'Timeout').length}
                        </div>
                        <div className="text-sm text-muted-foreground">Timeout</div>
                      </CardContent>
                    </Card>
            <Card>
                      <CardContent className="p-4">
                        <div className="text-2xl font-bold text-blue-600">
                          {getDisplayedAverageRT()}ms
                        </div>
                        <div className="text-sm text-muted-foreground">Ortalama RT</div>
              </CardContent>
            </Card>
                  </div>
                )}

                {/* Son Oturumlar Listesi */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Son Oturumlar</h3>
                    <div className="flex gap-2">
                      <Button 
                        onClick={exportAllSessionsToExcel}
                        disabled={recentSessions.length === 0}
                        variant="outline"
                        size="sm"
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Tüm Oturumları Excel'e Aktar
                      </Button>
                      <Button 
                        onClick={exportAllSessionsToAdminJSON}
                        disabled={recentSessions.length === 0}
                        variant="outline"
                        size="sm"
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Admin Formatı (JSON)
                      </Button>
                    </div>
                  </div>
                  
                  {recentSessions.length > 0 ? (
                    <div className="space-y-2">
                  {recentSessions.map((session) => (
                        <Card 
                      key={session.id}
                          className="cursor-pointer hover:shadow-md transition-shadow"
                          onClick={() => {
                            setSelectedTest(session.moduleType);
                            setSelectedSession(session.id);
                          }}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-3">
                                <div className={`p-2 rounded-lg ${
                                  modules.find(m => m.type === session.moduleType)?.color || 'bg-gray-500'
                                }`}>
                                  {modules.find(m => m.type === session.moduleType)?.icon && 
                                    React.createElement(modules.find(m => m.type === session.moduleType)!.icon, {
                                      className: "w-4 h-4 text-white"
                                    })
                                  }
                        </div>
                        <div>
                                  <div className="font-medium">
                                    {modules.find(m => m.type === session.moduleType)?.name || session.moduleType}
                          </div>
                                  <div className="text-sm text-muted-foreground">
                                    {session.date.toLocaleDateString('tr-TR')} - {session.duration}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                                <div className="text-lg font-bold text-green-600">
                          {session.score}%
                        </div>
                                <div className="text-xs text-muted-foreground">
                                  Başarı Oranı
                        </div>
                      </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  ) : (
                    <Card>
                      <CardContent className="p-8 text-center">
                        <div className="text-muted-foreground">
                          <BarChart3 className="w-12 h-12 mx-auto mb-4 opacity-50" />
                          <p className="text-lg font-medium mb-2">Henüz oturum bulunmuyor</p>
                          <p className="text-sm">
                            Testleri tamamladığınızda sonuçlar burada görünecek.
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="leaderboard" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="w-5 h-5" />
                  Liderlik Tablosu
                </CardTitle>
                <CardDescription>
                  Her modül için en iyi performans gösteren kullanıcılar
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Modül Seçimi */}
                <div>
                  <label className="text-sm font-medium mb-2 block">Modül Seçin</label>
                  <Select 
                    value={selectedLeaderboardModule} 
                    onValueChange={(value) => {
                      setSelectedLeaderboardModule(value);
                      if (Object.keys(leaderboardData).length === 0) {
                        loadLeaderboardData();
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Modül seçin" />
                    </SelectTrigger>
                    <SelectContent>
                      {modules.map((module) => (
                        <SelectItem key={module.type} value={module.type}>
                          {module.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Liderlik Tablosu */}
                {isLoadingLeaderboard ? (
                  <div className="text-center py-8">
                    <p className="text-muted-foreground">Liderlik tablosu yükleniyor...</p>
                  </div>
                ) : selectedLeaderboardModule && leaderboardData[selectedLeaderboardModule] ? (
                  <div className="space-y-4">
                    <div className="border rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-16">Sıra</TableHead>
                            <TableHead>Kullanıcı</TableHead>
                            <TableHead className="text-right">En İyi Skor</TableHead>
                            <TableHead className="text-right">Ortalama RT</TableHead>
                            <TableHead className="text-right">Oturum Sayısı</TableHead>
                            <TableHead className="text-right">Son Oturum</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {leaderboardData[selectedLeaderboardModule].map((entry, index) => (
                            <TableRow 
                              key={entry.userId}
                              className={currentUser?.id === entry.userId ? 'bg-blue-50 dark:bg-blue-900/20' : ''}
                            >
                              <TableCell className="font-medium">
                                <div className="flex items-center gap-2">
                                  {index === 0 && <Medal className="w-4 h-4 text-yellow-500" />}
                                  {index === 1 && <Medal className="w-4 h-4 text-gray-400" />}
                                  {index === 2 && <Medal className="w-4 h-4 text-orange-600" />}
                                  <span>{index + 1}</span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  {entry.userName}
                                  {currentUser?.id === entry.userId && (
                                    <Badge variant="outline" className="text-xs">Siz</Badge>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-right font-semibold">
                                {entry.bestScore.toFixed(1)}%
                              </TableCell>
                              <TableCell className="text-right">
                                {entry.bestAvgRT > 0 ? `${entry.bestAvgRT}ms` : '-'}
                              </TableCell>
                              <TableCell className="text-right">
                                {entry.sessionCount}
                              </TableCell>
                              <TableCell className="text-right text-sm text-muted-foreground">
                                {entry.latestDate.toLocaleDateString('tr-TR', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  year: 'numeric'
                                })}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    
                    {leaderboardData[selectedLeaderboardModule].length === 0 && (
                      <div className="text-center py-8">
                        <p className="text-muted-foreground">Bu modül için henüz veri bulunmuyor.</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Button onClick={loadLeaderboardData} disabled={isLoadingLeaderboard}>
                      Liderlik Tablosunu Yükle
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="research" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Araştırma Bilgileri</CardTitle>
                <CardDescription>
                  Bu platform hakkında detaylı bilgiler
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h4 className="font-semibold mb-3">Test Modülleri</h4>
                    <ul className="space-y-2 text-sm">
                      <li>• <strong>Reaksiyon Zamanı:</strong> Hızlı tepki verme yeteneği</li>
                      <li>• <strong>Seçici Dikkat:</strong> Dikkat dağıtıcılar arasından hedef bulma</li>
                      <li>• <strong>Yanıt Baskılama:</strong> Go/No-Go görevlerinde kendini kontrol</li>
                      <li>• <strong>Çift Hedef:</strong> İki hedef arasında seçim yapma</li>
                      <li>• <strong>Zaman Sıkıştırmalı:</strong> Zaman baskısı altında karar verme</li>
                    </ul>
                  </div>
                  
                  <div>
                    <h4 className="font-semibold mb-3">Toplanan Veriler</h4>
                    <ul className="space-y-2 text-sm">
                      <li>• Reaksiyon süreleri (milisaniye)</li>
                      <li>• Doğruluk oranları (%)</li>
                      <li>• Yanıt türleri ve kategorileri</li>
                      <li>• Stimulus konumları ve özellikleri</li>
                      <li>• Zaman baskısı metrikleri</li>
                      <li>• Karar verme gecikme süreleri</li>
                    </ul>
                  </div>
                  </div>
                  
                <div className="border-t pt-6">
                  <h4 className="font-semibold mb-3">Gizlilik ve Etik</h4>
                  <div className="text-sm text-muted-foreground space-y-2">
                    <p>
                      Bu platform, bilişsel performans araştırmaları için tasarlanmıştır. 
                      Tüm veriler anonim olarak toplanır ve sadece araştırma amaçlı kullanılır.
                    </p>
                    <p>
                      Test sonuçlarınız kişisel gelişim için kullanılabilir ve araştırma 
                      verilerine katkı sağlar.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}