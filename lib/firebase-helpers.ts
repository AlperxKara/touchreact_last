import { 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  collection, 
  query, 
  where, 
  orderBy, 
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
  limit
} from 'firebase/firestore';
import { db } from './firebase';
import { User, Participant, Session, Trial, SessionSummary, DetailedAnalysis, ResearchDataExport } from './types';
import { TestConfig, defaultTestConfig } from './test-config';
import { calculateDetailedAnalysis } from './utils/data-analysis';

// Kullanıcı verilerini Firestore'a kaydet
export const saveUserToFirestore = async (user: User): Promise<void> => {
  try {
    const userRef = doc(db, 'users', user.id);
    await setDoc(userRef, {
      ...user,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    console.log('Kullanıcı Firestore\'a kaydedildi:', user.id);
  } catch (error) {
    console.error('Kullanıcı kaydedilirken hata:', error);
    throw error;
  }
};

// Katılımcı verilerini Firestore'a kaydet
export const saveParticipantToFirestore = async (participant: Participant): Promise<string> => {
  try {
    const participantRef = doc(db, 'participants', participant.id);
    await setDoc(participantRef, {
      ...participant,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    console.log('Katılımcı Firestore\'a kaydedildi:', participant.id);
    return participant.id;
  } catch (error) {
    console.error('Katılımcı kaydedilirken hata:', error);
    throw error;
  }
};

// Oturum verilerini Firestore'a kaydet (detaylı analiz ile)
// Undefined değerleri temizleyen yardımcı fonksiyon
const cleanObject = (obj: any): any => {
  if (obj === null || obj === undefined) return null;
  if (typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(cleanObject);
  
  const cleaned: any = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      cleaned[key] = cleanObject(value);
    }
  }
  return cleaned;
};

export const saveSessionToFirestore = async (session: Session): Promise<string> => {
  try {
    console.log('🔥 Firestore: Oturum kaydediliyor...', session.id);
    
    // Detaylı analiz hesapla
    const detailedAnalysis = calculateDetailedAnalysis(session.trials, session.moduleType);
    const sessionWithAnalysis = {
      ...session,
      detailedAnalysis
    };
    
    // Undefined değerleri temizle
    const cleanedSession = cleanObject(sessionWithAnalysis);
    
    const sessionRef = doc(db, 'sessions', session.id);
    await setDoc(sessionRef, {
      ...cleanedSession,
      timestamp: serverTimestamp(), // Dashboard sorgusu için timestamp ekle
      startedAt: serverTimestamp(),
      completedAt: session.completedAt ? serverTimestamp() : null,
      updatedAt: serverTimestamp()
    });
    console.log('✅ Firestore: Oturum başarıyla kaydedildi:', session.id);
    console.log('📊 Detaylı analiz hesaplandı ve kaydedildi');
    return session.id;
  } catch (error) {
    console.error('❌ Firestore: Oturum kaydedilirken hata:', error);
    console.error('🔍 Hata detayı:', error);
    throw error;
  }
};

// Deneme verilerini Firestore'a kaydet (detaylı veriler ile)
export const saveTrialsToFirestore = async (sessionId: string, trials: Trial[]): Promise<void> => {
  try {
    console.log('🔥 Firestore: Denemeler kaydediliyor...', sessionId, `(${trials.length} deneme)`);
    const trialsRef = collection(db, 'sessions', sessionId, 'trials');
    
    // Her denemeyi ayrı ayrı kaydet
    for (let i = 0; i < trials.length; i++) {
      const trial = trials[i];
      // Undefined değerleri temizle
      const cleanedTrial = cleanObject(trial);
      
      // Timestamp'i koru - eğer trial'da timestamp varsa (number olarak), onu Timestamp'e çevir
      // Yoksa serverTimestamp kullan
      let trialTimestamp;
      const ts: any = (trial as any).timestamp;
      if (typeof ts === 'number') {
        // Modülden gelen timestamp (milisaniye) - Timestamp'e çevir
        trialTimestamp = Timestamp.fromMillis(ts);
      } else if (ts && typeof ts === 'object' && typeof ts.getTime === 'function') {
        // Date nesnesi
        trialTimestamp = Timestamp.fromDate(ts as Date);
      } else if (ts && typeof ts.toDate === 'function') {
        // Firestore Timestamp
        trialTimestamp = Timestamp.fromDate(ts.toDate());
      } else {
        trialTimestamp = serverTimestamp();
      }
      
      await addDoc(trialsRef, {
        ...cleanedTrial,
        timestamp: trialTimestamp,
        createdAt: serverTimestamp(),
        // Sıralama için trial index'i de ekle
        trialIndex: i
      });
      if ((i + 1) % 10 === 0) {
        console.log(`📊 Firestore: ${i + 1}/${trials.length} deneme kaydedildi`);
      }
    }
    
    console.log('✅ Firestore: Tüm denemeler başarıyla kaydedildi:', trials.length);
  } catch (error) {
    console.error('❌ Firestore: Denemeler kaydedilirken hata:', error);
    console.error('🔍 Hata detayı:', error);
    throw error;
  }
};

// Oturum özetini güncelle (detaylı analiz ile)
export const updateSessionSummary = async (sessionId: string, summary: SessionSummary): Promise<void> => {
  try {
    console.log('🔥 Firestore: Oturum özeti güncelleniyor...', sessionId);
    const sessionRef = doc(db, 'sessions', sessionId);
    await updateDoc(sessionRef, {
      summary,
      updatedAt: serverTimestamp()
    });
    console.log('✅ Firestore: Oturum özeti başarıyla güncellendi:', sessionId);
  } catch (error) {
    console.error('❌ Firestore: Oturum özeti güncellenirken hata:', error);
    console.error('🔍 Hata detayı:', error);
    throw error;
  }
};

// Detaylı analiz verilerini güncelle
export const updateDetailedAnalysis = async (sessionId: string, moduleType: string, trials: Trial[]): Promise<void> => {
  try {
    console.log('🔥 Firestore: Detaylı analiz güncelleniyor...', sessionId);
    const detailedAnalysis = calculateDetailedAnalysis(trials, moduleType);
    
    const sessionRef = doc(db, 'sessions', sessionId);
    await updateDoc(sessionRef, {
      detailedAnalysis,
      updatedAt: serverTimestamp()
    });
    console.log('✅ Firestore: Detaylı analiz başarıyla güncellendi:', sessionId);
  } catch (error) {
    console.error('❌ Firestore: Detaylı analiz güncellenirken hata:', error);
    console.error('🔍 Hata detayı:', error);
    throw error;
  }
};

// Araştırma verilerini JSON formatında dışa aktar
export const exportResearchData = async (participantId: string): Promise<ResearchDataExport> => {
  try {
    console.log('📊 Araştırma verileri dışa aktarılıyor...', participantId);
    
    // Katılımcı bilgilerini al
    const participant = await getParticipantFromFirestore(participantId);
    if (!participant) {
      throw new Error('Katılımcı bulunamadı');
    }
    
    // Katılımcının tüm oturumlarını al
    const sessions = await getSessionsByParticipantId(participantId);
    
    // Her oturum için denemeleri al
    const sessionsWithTrials = await Promise.all(
      sessions.map(async (session) => {
        const trials = await getTrialsBySessionId(session.id);
        return {
          ...session,
          trials
        };
      })
    );
    
    const exportData: ResearchDataExport = {
      participantId: participant.id,
      anonymousId: participant.anonymousId,
      demographics: participant.demographics,
      group: participant.group,
      sessions: sessionsWithTrials.map(session => ({
        moduleType: session.moduleType,
        phase: session.phase,
        startedAt: session.startedAt,
        completedAt: session.completedAt,
        summary: session.summary,
        detailedAnalysis: session.detailedAnalysis,
        trials: session.trials.map(trial => ({
          id: trial.id,
          stimulus: trial.stimulus,
          responseTimeMs: trial.responseTimeMs,
          correct: trial.correct,
          response: trial.response,
          timestamp: trial.timestamp,
          detailedData: trial.detailedData
        }))
      })),
      exportDate: new Date(),
      exportVersion: '1.0.0'
    };
    
    console.log('✅ Araştırma verileri başarıyla dışa aktarıldı');
    return exportData;
  } catch (error) {
    console.error('❌ Araştırma verileri dışa aktarılırken hata:', error);
    throw error;
  }
};


// Araştırma verilerini CSV formatında dışa aktar
export const exportResearchDataToCSV = async (participantId: string): Promise<string> => {
  try {
    console.log('📊 Araştırma verileri CSV formatında dışa aktarılıyor...', participantId);
    
    const exportData = await exportResearchData(participantId);
    
    // CSV başlıkları
    const csvHeaders = [
      'ParticipantID',
      'AnonymousID',
      'Age',
      'Gender',
      'Education',
      'EsportsExperienceYears',
      'WeeklyHours',
      'Group',
      'SessionID',
      'ModuleType',
      'Phase',
      'StartedAt',
      'CompletedAt',
      'TrialID',
      'Stimulus',
          'ResponseTimeMs',
      'Correct',
      'Response',
      'Timestamp',
      'TargetPositionX',
      'TargetPositionY',
      'StimulusType',
      'DelayBeforeStimulus',
      'TargetColor',
      'TargetShape',
      'DistractorCount',
      'ResponseType',
      'GoNoGoType',
      'StimulusColor',
      'InhibitionTime',
      'SelectedPosition',
      'DecisionTime',
      'IsDelayedDecision',
      'DelayedDecisionTime',
      'TimeLimit',
      'TimeRemaining'
    ];
    
    let csvContent = csvHeaders.join(',') + '\n';
    
    // Her oturum için veri satırları oluştur
    for (const session of exportData.sessions) {
      for (const trial of session.trials) {
        // Çift Hedef modülü için gecikmeli doğru hesaplaması
        let isDelayedDecision = false;
        let delayedDecisionTime: number | null = null;
        
        if (session.moduleType === 'CiftHedef') {
          // Eğer detailedData'da isDelayedDecision varsa onu kullan
          if (trial.detailedData?.dualTarget?.isDelayedDecision !== undefined) {
            isDelayedDecision = trial.detailedData.dualTarget.isDelayedDecision;
            delayedDecisionTime = trial.detailedData.dualTarget.delayedDecisionTime || null;
          } else {
            // Eski veriler için: eşik değerini defaultTestConfig'den al, responseTimeMs'e bakarak hesapla
            const delayedThreshold = defaultTestConfig.dualTarget.delayedDecisionThreshold;
            const responseTime = trial.responseTimeMs || 0;
            // Doğru yanıt VE eşik değerinin üzerinde ise gecikmeli doğru
            isDelayedDecision = trial.correct && responseTime >= delayedThreshold;
            delayedDecisionTime = isDelayedDecision ? responseTime : null;
          }
        }
        
        const row = [
          exportData.participantId,
          exportData.anonymousId,
          exportData.demographics.age,
          exportData.demographics.gender,
          exportData.demographics.education,
          exportData.demographics.esportsExperienceYears,
          exportData.demographics.weeklyHours,
          exportData.group,
          'session', // Placeholder for session ID since it's not in the interface
          session.moduleType,
          session.phase,
          session.startedAt.toISOString(),
          session.completedAt?.toISOString() || '',
          trial.id,
          trial.stimulus,
          (trial.response === 'timeout') ? '-' : (trial.responseTimeMs || ''),
          trial.correct,
          trial.response || '',
          new Date(trial.timestamp).toISOString(), // Convert timestamp number to Date first
          trial.detailedData?.reactionTime?.targetPosition?.x || '',
          trial.detailedData?.reactionTime?.targetPosition?.y || '',
          trial.detailedData?.reactionTime?.stimulusType || '',
          trial.detailedData?.reactionTime?.delayBeforeStimulus || '',
          trial.detailedData?.selectiveAttention?.targetColor || '',
          trial.detailedData?.selectiveAttention?.targetShape || '',
          trial.detailedData?.selectiveAttention?.distractorCount || '',
          trial.detailedData?.selectiveAttention?.responseType || '',
          trial.detailedData?.responseInhibition?.stimulusType || '',
          trial.detailedData?.responseInhibition?.stimulusColor || '',
          trial.detailedData?.responseInhibition?.inhibitionTime || '',
          trial.detailedData?.dualTarget?.selectedPosition || '',
          trial.detailedData?.dualTarget?.decisionTime || '',
          isDelayedDecision ? 'true' : 'false',
          delayedDecisionTime || '',
          trial.detailedData?.timePressure?.timeLimit || '',
          trial.detailedData?.timePressure?.timeRemaining || ''
        ];
        
        csvContent += row.map(field => `"${field}"`).join(',') + '\n';
      }
    }
    
    console.log('✅ CSV verileri başarıyla oluşturuldu');
    return csvContent;
  } catch (error) {
    console.error('❌ CSV dışa aktarma sırasında hata:', error);
    throw error;
  }
};

// Tüm katılımcıların araştırma verilerini toplu dışa aktar
export const exportAllResearchData = async (): Promise<ResearchDataExport[]> => {
  try {
    console.log('📊 Tüm katılımcıların araştırma verileri dışa aktarılıyor...');
    
    // Tüm katılımcıları al
    const participantsRef = collection(db, 'participants');
    const participantsSnapshot = await getDocs(participantsRef);
    
    const allExportData: ResearchDataExport[] = [];
    
    for (const participantDoc of participantsSnapshot.docs) {
      const participantId = participantDoc.id;
      try {
        const exportData = await exportResearchData(participantId);
        allExportData.push(exportData);
        console.log(`✅ ${participantId} katılımcısının verileri dışa aktarıldı`);
      } catch (error) {
        console.error(`❌ ${participantId} katılımcısının verileri dışa aktarılırken hata:`, error);
      }
    }
    
    console.log(`✅ Toplam ${allExportData.length} katılımcının verileri dışa aktarıldı`);
    return allExportData;
  } catch (error) {
    console.error('❌ Toplu dışa aktarma sırasında hata:', error);
    throw error;
  }
};

// Kullanıcının katılımcılarını getir
export const getParticipantsByUserId = async (userId: string): Promise<Participant[]> => {
  try {
    const participantsRef = collection(db, 'participants');
    const q = query(participantsRef, where('userId', '==', userId));
    const querySnapshot = await getDocs(q);
    
    const participants: Participant[] = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      participants.push({
        ...data,
        id: doc.id,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date()
      } as unknown as Participant);
    });
    
    return participants;
  } catch (error) {
    console.error('Katılımcılar getirilirken hata:', error);
    throw error;
  }
};

// Tüm kullanıcıları getir (admin paneli için)
export const getAllUsers = async (): Promise<User[]> => {
  try {
    console.log('🔍 Tüm kullanıcılar getiriliyor...');
    const usersRef = collection(db, 'users');
    console.log('🔍 Users collection referansı:', usersRef);
    
    const q = query(usersRef, orderBy('createdAt', 'desc'));
    console.log('🔍 Query oluşturuldu:', q);
    
    const querySnapshot = await getDocs(q);
    console.log('🔍 Query snapshot alındı, document sayısı:', querySnapshot.size);
    
    const users: User[] = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      console.log('📄 Document verisi:', doc.id, data);
      
      // Tarih alanlarını güvenli şekilde işle
      let createdAt: Date;
      let updatedAt: Date;
      
      if (data.createdAt) {
        if (typeof data.createdAt === 'string') {
          createdAt = new Date(data.createdAt);
        } else if (data.createdAt.toDate) {
          createdAt = data.createdAt.toDate();
        } else {
          createdAt = new Date();
        }
      } else {
        createdAt = new Date();
      }
      
      if (data.updatedAt) {
        if (typeof data.updatedAt === 'string') {
          updatedAt = new Date(data.updatedAt);
        } else if (data.updatedAt.toDate) {
          updatedAt = data.updatedAt.toDate();
        } else {
          updatedAt = new Date();
        }
      } else {
        updatedAt = new Date();
      }
      
      users.push({
        ...data,
        id: doc.id,
        createdAt,
        updatedAt
      } as unknown as User);
    });
    
    console.log(`✅ ${users.length} kullanıcı getirildi`);
    console.log('📊 Kullanıcı listesi:', users);
    return users;
  } catch (error) {
    console.error('❌ Kullanıcılar getirilirken hata:', error);
    console.error('❌ Hata detayı:', error);
    throw error;
  }
};

// Katılımcının oturumlarını getir
export const getSessionsByParticipantId = async (participantId: string): Promise<Session[]> => {
  try {
    const sessionsRef = collection(db, 'sessions');
    const q = query(
      sessionsRef, 
      where('participantId', '==', participantId),
      orderBy('startedAt', 'desc')
    );
    const querySnapshot = await getDocs(q);
    
    const sessions: Session[] = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      sessions.push({
        ...data,
        id: doc.id,
        startedAt: data.startedAt?.toDate() || new Date(),
        completedAt: data.completedAt?.toDate(),
        updatedAt: data.updatedAt?.toDate() || new Date()
      } as unknown as Session);
    });
    
    return sessions;
  } catch (error) {
    console.error('Oturumlar getirilirken hata:', error);
    throw error;
  }
};

// Kullanıcının oturumlarını getir (userId ile)
export const getSessionsByUserId = async (userId: string): Promise<Session[]> => {
  try {
    console.log('🔍 Kullanıcı oturumları getiriliyor, userId:', userId);
    const sessionsRef = collection(db, 'sessions');
    
    // Geçici çözüm: Sadece userId ile filtrele, orderBy'ı kaldır
    const q = query(
      sessionsRef, 
      where('userId', '==', userId)
    );
    const querySnapshot = await getDocs(q);
    
    const sessions: Session[] = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      sessions.push({
        ...data,
        id: doc.id,
        startedAt: data.startedAt?.toDate() || new Date(),
        completedAt: data.completedAt?.toDate(),
        updatedAt: data.updatedAt?.toDate() || new Date()
      } as unknown as Session);
    });
    
    // Client-side'da tarihe göre sırala
    sessions.sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
    
    console.log(`✅ ${sessions.length} oturum getirildi`);
    return sessions;
  } catch (error) {
    console.error('❌ Kullanıcı oturumları getirilirken hata:', error);
    throw error;
  }
};

// Belirli bir kullanıcı için belirli tarihten sonrasındaki oturumları sil (günlük limit sıfırlama)
export const deleteUserSessionsSince = async (userId: string, since: Date): Promise<number> => {
  try {
    console.log('🗑️ Kullanıcının oturumları siliniyor:', userId, since);
    const sessionsRef = collection(db, 'sessions');
    const q = query(sessionsRef, where('userId', '==', userId));
    const snapshot = await getDocs(q);
    let deleted = 0;
    for (const d of snapshot.docs) {
      const data: any = d.data();
      const ts = data.timestamp;
      let startedMs = 0;
      if (ts?.seconds) startedMs = ts.seconds * 1000;
      else if (ts?.toDate) startedMs = ts.toDate().getTime();
      else if (typeof ts === 'number') startedMs = ts;
      else startedMs = new Date(ts || data.startedAt?.toDate?.() || Date.now()).getTime();
      if (startedMs >= since.getTime()) {
        await deleteDoc(doc(db, 'sessions', d.id));
        deleted++;
      }
    }
    console.log('🗑️ Silinen oturum sayısı:', deleted);
    return deleted;
  } catch (error) {
    console.error('❌ Günlük reset için oturum silme hatası:', error);
    throw error;
  }
};

// Oturumun denemelerini getir
export const getTrialsBySessionId = async (sessionId: string): Promise<Trial[]> => {
  try {
    const trialsRef = collection(db, 'sessions', sessionId, 'trials');
    // Önce trialIndex'e göre sıralama yap (en güvenilir), yoksa timestamp'e göre
    let q;
    try {
      q = query(trialsRef, orderBy('trialIndex', 'asc'));
    } catch {
      // trialIndex yoksa timestamp'e göre dene
      q = query(trialsRef, orderBy('timestamp', 'asc'));
    }
    const querySnapshot = await getDocs(q);
    
    const trials: Trial[] = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      trials.push({
        ...data,
        id: parseInt(doc.id) || trials.length + 1, // Eğer ID yoksa index kullan
        timestamp: data.timestamp?.toDate() || new Date(),
        createdAt: data.createdAt?.toDate() || new Date()
      } as unknown as Trial);
    });
    
    // Önce trialIndex'e göre sırala (en güvenilir), sonra timestamp, sonra ID
    return trials.sort((a, b) => {
      // Önce trialIndex'e göre sırala (eğer varsa)
      const indexA = (a as any).trialIndex ?? (a.id || 0);
      const indexB = (b as any).trialIndex ?? (b.id || 0);
      if (indexA !== indexB) {
        return indexA - indexB;
      }
      
      // Aynı index ise timestamp'e göre sırala (güvenli tür dönüşümü)
      const toMs = (ts: any): number => {
        if (!ts) return 0;
        if (typeof ts === 'number') return ts;
        if (typeof ts === 'object' && typeof ts.getTime === 'function') return ts.getTime();
        if (typeof ts === 'object' && typeof ts.toDate === 'function') return ts.toDate().getTime();
        const d = new Date(ts);
        return isNaN(d.getTime()) ? 0 : d.getTime();
      };
      const timeA = toMs(a.timestamp as any);
      const timeB = toMs(b.timestamp as any);
      if (timeA !== timeB) {
        return timeA - timeB;
      }
      
      // Aynı timestamp ise ID'ye göre
      return (a.id || 0) - (b.id || 0);
    });
  } catch (error) {
    console.error('Denemeler getirilirken hata:', error);
    // Fallback: orderBy olmadan dene
    try {
      const trialsRef = collection(db, 'sessions', sessionId, 'trials');
      const querySnapshot = await getDocs(trialsRef);
      
      const trials: Trial[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        trials.push({
          ...data,
          id: parseInt(doc.id) || trials.length + 1,
          timestamp: data.timestamp?.toDate() || new Date(),
          createdAt: data.createdAt?.toDate() || new Date()
        } as unknown as Trial);
      });
      
      // Önce trialIndex'e göre sırala (fallback)
      return trials.sort((a, b) => {
        const indexA = (a as any).trialIndex ?? (a.id || 0);
        const indexB = (b as any).trialIndex ?? (b.id || 0);
        if (indexA !== indexB) {
          return indexA - indexB;
        }
        const toMs = (ts: any): number => {
          if (!ts) return 0;
          if (typeof ts === 'number') return ts;
          if (typeof ts === 'object' && typeof ts.getTime === 'function') return ts.getTime();
          if (typeof ts === 'object' && typeof ts.toDate === 'function') return ts.toDate().getTime();
          const d = new Date(ts);
          return isNaN(d.getTime()) ? 0 : d.getTime();
        };
        const timeA = toMs(a.timestamp as any);
        const timeB = toMs(b.timestamp as any);
        if (timeA !== timeB) {
          return timeA - timeB;
        }
        return (a.id || 0) - (b.id || 0);
      });
    } catch (fallbackError) {
      console.error('Fallback denemeler getirilirken hata:', fallbackError);
      throw error;
    }
  }
};

// Kullanıcı verilerini Firestore'dan getir
export const getUserFromFirestore = async (userId: string): Promise<User | null> => {
  try {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    if (userDoc.exists()) {
      const data = userDoc.data();
      return {
        ...data,
        id: userDoc.id,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
        // dailyResetAt opsiyonel bir alan; tip uyumu için User dışı alanlar es geçilecek
        dailyResetAt: (data as any).dailyResetAt?.toDate?.() || (data as any).dailyResetAt || undefined
      } as unknown as User;
    }
    
    return null;
  } catch (error) {
    console.error('Kullanıcı getirilirken hata:', error);
    throw error;
  }
};

// Günlük limit sayacını sıfırlamak için kullanıcıya reset damgası at
export const setDailyResetForUser = async (userId: string): Promise<void> => {
  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      dailyResetAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    console.error('Kullanıcı günlük reset damgası yazılırken hata:', error);
    throw error;
  }
};

// Kullanıcının günlük reset zamanını al
export const getDailyResetForUser = async (userId: string): Promise<Date | null> => {
  try {
    const userRef = doc(db, 'users', userId);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return null;
    const data: any = snap.data();
    const r = data?.dailyResetAt;
    if (!r) return null;
    if (typeof r?.toDate === 'function') return r.toDate();
    if (typeof r === 'number') return new Date(r);
    return new Date(r);
  } catch (error) {
    console.error('Günlük reset zamanı alınırken hata:', error);
    return null;
  }
};

// Katılımcı verilerini Firestore'dan getir
export const getParticipantFromFirestore = async (participantId: string): Promise<Participant | null> => {
  try {
    const participantRef = doc(db, 'participants', participantId);
    const participantDoc = await getDoc(participantRef);
    
    if (participantDoc.exists()) {
      const data = participantDoc.data();
      return {
        ...data,
        id: participantDoc.id,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date()
      } as unknown as Participant;
    }
    
    return null;
  } catch (error) {
    console.error('Katılımcı getirilirken hata:', error);
    throw error;
  }
};

// Oturum verilerini Firestore'dan getir
export const getSessionFromFirestore = async (sessionId: string): Promise<Session | null> => {
  try {
    const sessionRef = doc(db, 'sessions', sessionId);
    const sessionDoc = await getDoc(sessionRef);
    
    if (sessionDoc.exists()) {
      const data = sessionDoc.data();
      return {
        ...data,
        id: sessionDoc.id,
        startedAt: data.startedAt?.toDate() || new Date(),
        completedAt: data.completedAt?.toDate(),
        updatedAt: data.updatedAt?.toDate() || new Date()
      } as unknown as Session;
    }
    
    return null;
  } catch (error) {
    console.error('Oturum getirilirken hata:', error);
    throw error;
  }
};

// Tüm oturumları ve denemeleri doğrudan dışa aktar
export const exportAllSessionsData = async (): Promise<any[]> => {
  try {
    console.log('📊 Tüm oturumlar doğrudan dışa aktarılıyor...');
    
    // Tüm oturumları al
    const sessionsRef = collection(db, 'sessions');
    const sessionsSnapshot = await getDocs(sessionsRef);
    console.log('📊 Firestore: Sessions koleksiyonundan', sessionsSnapshot.docs.length, 'oturum bulundu');
    
    const allSessionsData: any[] = [];
    
    for (const sessionDoc of sessionsSnapshot.docs) {
      try {
        const sessionData = sessionDoc.data();
        const sessionId = sessionDoc.id;
        
        console.log(`🔍 Firestore: ${sessionId} oturumu işleniyor...`);
        
        // Bu oturumun denemelerini al
        const trials = await getTrialsBySessionId(sessionId);
        console.log(`📊 Firestore: ${sessionId} oturumunda ${trials.length} deneme bulundu`);
        
        // Kullanıcı bilgilerini al (eğer participantId varsa)
        let userEmail = 'Bilinmeyen';
        if (sessionData.participantId && sessionData.participantId.startsWith('temp_participant_')) {
          // Geçici katılımcı için kullanıcı bilgisini almaya çalış
          try {
            const user = await getUserFromFirestore(sessionData.participantId.replace('temp_participant_', ''));
            if (user) {
              userEmail = user.email;
            }
          } catch (error) {
            console.log(`⚠️ Kullanıcı bilgisi alınamadı: ${sessionData.participantId}`);
          }
        }
        
        // Oturum verilerini hazırla
        const sessionExport = {
          sessionId: sessionId,
          participantId: sessionData.participantId,
          userEmail: userEmail,
          moduleType: sessionData.moduleType,
          phase: sessionData.phase,
          startedAt: sessionData.startedAt?.toDate() || new Date(),
          completedAt: sessionData.completedAt?.toDate(),
          summary: sessionData.summary,
          detailedAnalysis: sessionData.detailedAnalysis,
          trials: trials.map(trial => ({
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
        console.log(`✅ Firestore: ${sessionId} oturumu dışa aktarıldı`);
        
      } catch (error) {
        console.error(`❌ Firestore: ${sessionDoc.id} oturumu dışa aktarılırken hata:`, error);
      }
    }
    
    console.log(`✅ Firestore: Toplam ${allSessionsData.length} oturum dışa aktarıldı`);
    return allSessionsData;
    
  } catch (error) {
    console.error('❌ Firestore: Oturum dışa aktarma sırasında hata:', error);
    throw error;
  }
};

// Tarih aralığına göre oturumları getir
export const getSessionsByDateRange = async (startDate: Date, endDate: Date, userId?: string): Promise<Session[]> => {
  try {
    console.log('🔍 Tarih aralığına göre oturumlar getiriliyor:', startDate, endDate);
    console.log('🔍 Kullanıcı ID:', userId);
    
    // Önce basit query dene - tüm sessions'ları al
    console.log('🔍 Basit query ile tüm sessions alınıyor...');
    const simpleQuery = query(
      collection(db, 'sessions'),
      orderBy('timestamp', 'desc'),
      limit(100)
    );
    
    const simpleSnapshot = await getDocs(simpleQuery);
    let sessions = simpleSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as unknown as Session));
    
    console.log(`🔍 Toplam ${sessions.length} session bulundu`);
    
    // Client-side'da tarih ve userId filtrelemesi
    sessions = sessions.filter(session => {
      const sessionTimestamp = (session as any).timestamp;
      let sessionDate: Date;
      
      // Timestamp formatını kontrol et
      if (sessionTimestamp?.seconds) {
        // Firestore Timestamp
        sessionDate = new Date(sessionTimestamp.seconds * 1000);
      } else if (sessionTimestamp?.toDate) {
        // Firestore Timestamp object
        sessionDate = sessionTimestamp.toDate();
      } else if (sessionTimestamp instanceof Date) {
        // JavaScript Date
        sessionDate = sessionTimestamp;
      } else {
        // String veya number
        sessionDate = new Date(sessionTimestamp);
      }
      
      const isInDateRange = sessionDate >= startDate && sessionDate <= endDate;
      const isUserMatch = !userId || (session as any).userId === userId;
      
      if (isInDateRange && isUserMatch) {
        console.log('✅ Session eşleşti:', session.id, 'tarih:', sessionDate, 'userId:', (session as any).userId);
      }
      
      return isInDateRange && isUserMatch;
    });
    
    console.log(`✅ ${sessions.length} oturum bulundu (filtrelenmiş)`);
    console.log('🔍 Bulunan oturumlar:', sessions);
    return sessions;
  } catch (error) {
    console.error('❌ Tarih aralığına göre oturumlar getirilirken hata:', error);
    return [];
  }
};

// Tarih aralığına göre denemeleri getir
export const getTrialsByDateRange = async (startDate: Date, endDate: Date, userId?: string): Promise<Trial[]> => {
  try {
    console.log('🔍 Tarih aralığına göre denemeler getiriliyor:', startDate, endDate);
    console.log('🔍 Kullanıcı ID:', userId);
    
    // Basit query - sadece timestamp ile filtrele
    let q = query(
      collection(db, 'trials'),
      where('timestamp', '>=', Timestamp.fromDate(startDate)),
      where('timestamp', '<=', Timestamp.fromDate(endDate)),
      orderBy('timestamp', 'desc'),
      limit(1000)
    );
    
    const snapshot = await getDocs(q);
    let trials = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as unknown as Trial));
    
    // Eğer userId verilmişse, client-side'da filtrele
    if (userId) {
      trials = trials.filter(trial => (trial as any).userId === userId);
      console.log('🔍 userId ile client-side filtreleme yapıldı');
    }
    
    console.log(`✅ ${trials.length} deneme bulundu`);
    return trials;
  } catch (error) {
    console.error('❌ Tarih aralığına göre denemeler getirilirken hata:', error);
    
    // Hata durumunda basit query dene
    try {
      console.log('🔍 Basit trials query deneniyor...');
      const simpleQuery = query(
        collection(db, 'trials'),
        orderBy('timestamp', 'desc'),
        limit(500)
      );
      
      const simpleSnapshot = await getDocs(simpleQuery);
      let trials = simpleSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as unknown as Trial));
      
      // Client-side'da tarih ve userId filtrelemesi
      trials = trials.filter(trial => {
        const trialTimestamp = (trial as any).timestamp;
        const trialDate = new Date(trialTimestamp?.seconds ? trialTimestamp.seconds * 1000 : trialTimestamp);
        const isInDateRange = trialDate >= startDate && trialDate <= endDate;
        const isUserMatch = !userId || (trial as any).userId === userId;
        return isInDateRange && isUserMatch;
      });
      
      console.log(`✅ Fallback ile ${trials.length} deneme bulundu`);
      return trials;
    } catch (fallbackError) {
      console.error('❌ Fallback trials query de başarısız:', fallbackError);
      return [];
    }
  }
};

// ===== TEST CONFIGURATION FUNCTIONS =====

// Test konfigürasyonunu Firestore'a kaydet
export const saveTestConfigToFirestore = async (config: TestConfig): Promise<void> => {
  try {
    console.log('🔥 Firestore: Test config kaydediliyor...');
    
    const configRef = doc(db, 'test-config', 'global');
    await setDoc(configRef, {
      ...config,
      updatedAt: serverTimestamp(),
      updatedBy: 'admin'
    });
    
    console.log('✅ Firestore: Test config başarıyla kaydedildi');
  } catch (error) {
    console.error('❌ Firestore: Test config kaydedilirken hata:', error);
    throw error;
  }
};

// Test konfigürasyonunu Firestore'dan yükle
export const loadTestConfigFromFirestore = async (): Promise<TestConfig | null> => {
  try {
    console.log('🔥 Firestore: Test config yükleniyor...');
    
    const configRef = doc(db, 'test-config', 'global');
    const configSnap = await getDoc(configRef);
    
    if (configSnap.exists()) {
      const config = configSnap.data() as TestConfig;
      console.log('✅ Firestore: Test config başarıyla yüklendi');
      return config;
    } else {
      console.log('⚠️ Firestore: Test config bulunamadı');
      return null;
    }
  } catch (error) {
    console.error('❌ Firestore: Test config yüklenirken hata:', error);
    return null;
  }
};

// Kullanıcı rolünü güncelle
export const updateUserRole = async (userId: string, newRole: string) => {
  const userRef = doc(db, 'users', userId);
  await updateDoc(userRef, { role: newRole });
};

// Tüm katılımcıları getir
export const getAllParticipants = async (): Promise<Participant[]> => {
  const participantsRef = collection(db, 'participants');
  const querySnapshot = await getDocs(participantsRef);
  return querySnapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Participant));
};

// Tüm oturumları getir
export const getAllSessions = async (): Promise<Session[]> => {
  const sessionsRef = collection(db, 'sessions');
  const querySnapshot = await getDocs(sessionsRef);
  return querySnapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Session));
};

// Tüm denemeleri getir
export const getAllTrials = async (): Promise<Trial[]> => {
  const trialsRef = collection(db, 'trials');
  const querySnapshot = await getDocs(trialsRef);
  return querySnapshot.docs.map(doc => ({ ...(doc.data() as any), id: doc.id } as Trial));

};

// Oturum istatistiklerini hesapla
export const calculateSessionStats = (sessions: Session[]) => {
  const totalSessions = sessions.length;
  const completedSessions = sessions.filter(s => s.completedAt).length;
  let averageAccuracy = 0;
  let averageReactionTime = 0;
  if (totalSessions > 0) {
    averageAccuracy = sessions.reduce((acc, s) => acc + (s.summary?.accuracy ?? 0), 0) / totalSessions;
    averageReactionTime = sessions.reduce((acc, s) => acc + (s.summary?.meanReactionTime ?? 0), 0) / totalSessions;
  }
  return { totalSessions, completedSessions, averageAccuracy, averageReactionTime };
};

// Deneme istatistiklerini hesapla
export const calculateTrialStats = (trials: Trial[]) => {
  const totalTrials = trials.length;
  return { totalTrials };
};
