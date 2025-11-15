'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { signOut } from 'firebase/auth';
import { auth } from './firebase';
import { User, Participant, Session, Trial, GameState, ModuleType } from './types';
import { 
  saveSessionToFirestore, 
  getSessionFromFirestore,
  saveTrialsToFirestore,
  getTrialsBySessionId,
  getSessionsByDateRange,
  getTrialsByDateRange
} from './firebase-helpers';
import { TestConfig, loadTestConfig, saveTestConfig } from './test-config';

interface AppState {
  // User state
  currentUser: User | null;
  setCurrentUser: (user: User | null) => void;
  logout: () => void;
  
  // Participant state
  currentParticipant: Participant | null;
  setCurrentParticipant: (participant: Participant | null) => void;
  
  // Session state
  currentSession: Session | null;
  setCurrentSession: (session: Session | null) => void;
  saveSessionToFirebase: (session: Session) => Promise<string>;
  loadSessionFromFirebase: (sessionId: string) => Promise<Session | null>;
  loadSessionsByDateRange: (startDate: Date, endDate: Date, userId?: string) => Promise<Session[]>;
  sessions: Session[];
  
  // Game state
  gameState: GameState;
  setGameState: (state: Partial<GameState>) => void;
  resetGameState: () => void;
  saveGameStateToFirebase: (sessionId: string) => Promise<void>;
  loadGameStateFromFirebase: (sessionId: string) => Promise<void>;
  
  // Trial management
  trials: Trial[];
  addTrial: (trial: Trial) => void;
  clearTrials: () => void;
  saveTrialToFirebase: (trial: Trial) => Promise<string>;
  loadTrialsFromFirebase: (sessionId: string) => Promise<void>;
  loadTrialsByDateRange: (startDate: Date, endDate: Date) => Promise<void>;
  
  // Test configuration
  testConfig: TestConfig | null;
  loadTestConfig: () => void;
  saveTestConfig: (config: TestConfig) => void;
  
  // UI state
  isLoading: boolean;
  setLoading: (loading: boolean) => void;
  
  // Admin/Researcher state
  isResearcher: boolean;
  setIsResearcher: (isResearcher: boolean) => void;
  
  // Firebase connection state
  isFirebaseConnected: boolean;
  setFirebaseConnected: (connected: boolean) => void;
  
  // Cleanup functions
  gameStateUnsubscribe: (() => void) | null;
  setGameStateUnsubscribe: (unsubscribe: (() => void) | null) => void;
}

const initialGameState: GameState = {
  currentTrial: 0,
  totalTrials: 0,
  isActive: false,
  score: 0,
  streak: 0,
};

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      // User state
      currentUser: null,
      setCurrentUser: (user) => set({ currentUser: user }),
      logout: async () => {
        try {
          // Firebase'den çıkış yap
          await signOut(auth);
          console.log('Firebase\'den çıkış yapıldı');
        } catch (error) {
          console.error('Firebase çıkış hatası:', error);
        }
        
        // Local state'i temizle
        set({ 
          currentUser: null, 
          currentParticipant: null, 
          currentSession: null, 
          gameState: initialGameState,
          trials: [],
          isResearcher: false 
        });
      },
      
      // Participant state
      currentParticipant: null,
      setCurrentParticipant: (participant) => set({ currentParticipant: participant }),
      
      // Session state
      currentSession: null,
      setCurrentSession: (session) => set({ currentSession: session }),
      sessions: [],
      
      saveSessionToFirebase: async (session: Session) => {
        try {
          set({ isLoading: true });
          const sessionId = await saveSessionToFirestore(session);
          const savedSession = { ...session, id: sessionId };
          set({ currentSession: savedSession });
          return sessionId;
        } catch (error) {
          console.error('Oturum Firebase\'e kaydedilirken hata:', error);
          throw error;
        } finally {
          set({ isLoading: false });
        }
      },
      
      loadSessionFromFirebase: async (sessionId: string) => {
        try {
          set({ isLoading: true });
          const session = await getSessionFromFirestore(sessionId);
          if (session) {
            set({ currentSession: session });
          }
          return session;
        } catch (error) {
          console.error('Oturum Firebase\'den yüklenirken hata:', error);
          throw error;
        } finally {
          set({ isLoading: false });
        }
      },
      
      loadSessionsByDateRange: async (startDate: Date, endDate: Date, userId?: string) => {
        try {
          set({ isLoading: true });
          const { currentUser } = get();
          // Eğer userId parametre olarak verilmişse onu kullan, yoksa currentUser.id'yi kullan
          const userIdToUse = userId || currentUser?.id;
          console.log('🔍 loadSessionsByDateRange - userIdToUse:', userIdToUse);
          const sessions = await getSessionsByDateRange(startDate, endDate, userIdToUse);
          console.log(`${sessions.length} oturum yüklendi`);
          set({ sessions }); // Sessions'ı state'e kaydet
          return sessions;
        } catch (error) {
          console.error('Oturumlar Firebase\'den yüklenirken hata:', error);
          throw error;
        } finally {
          set({ isLoading: false });
        }
      },
      
      // Game state
      gameState: initialGameState,
      setGameState: (newState) => set((state) => ({ 
        gameState: { ...state.gameState, ...newState } 
      })),
      resetGameState: () => set({ gameState: initialGameState }),
      
      saveGameStateToFirebase: async (sessionId: string) => {
        try {
          const { gameState } = get();
          // Realtime database işlemlerini şimdilik atlıyoruz
          console.log('Game state saving to realtime database not implemented yet');
        } catch (error) {
          console.error('Oyun durumu Firebase\'e kaydedilirken hata:', error);
          throw error;
        }
      },
      
      loadGameStateFromFirebase: async (sessionId: string) => {
        try {
          // Realtime database işlemlerini şimdilik atlıyoruz
          console.log('Game state loading from realtime database not implemented yet');
        } catch (error) {
          console.error('Oyun durumu Firebase\'den yüklenirken hata:', error);
          throw error;
        }
      },
      
      // Trial management
      trials: [],
      addTrial: (trial) => set((state) => ({ 
        trials: [...state.trials, trial ] 
      })),
      clearTrials: () => set({ trials: [] }),
      
      saveTrialToFirebase: async (trial: Trial) => {
        try {
          // Trial kaydetme işlemini şimdilik atlıyoruz
          console.log('Trial saving not implemented yet');
          return 'trial-id';
        } catch (error) {
          console.error('Deneme Firebase\'e kaydedilirken hata:', error);
          throw error;
        }
      },
      
      loadTrialsFromFirebase: async (sessionId: string) => {
        try {
          set({ isLoading: true });
          const trials = await getTrialsBySessionId(sessionId);
          set({ trials });
        } catch (error) {
          console.error('Denemeler Firebase\'den yüklenirken hata:', error);
          throw error;
        } finally {
          set({ isLoading: false });
        }
      },
      
      loadTrialsByDateRange: async (startDate: Date, endDate: Date) => {
        try {
          set({ isLoading: true });
          const { currentUser } = get();
          const trials = await getTrialsByDateRange(startDate, endDate, currentUser?.id);
          console.log(`${trials.length} deneme yüklendi`);
          set({ trials });
        } catch (error) {
          console.error('Denemeler Firebase\'den yüklenirken hata:', error);
          throw error;
        } finally {
          set({ isLoading: false });
        }
      },
      
      // Test configuration
      testConfig: null,
      loadTestConfig: () => {
        const config = loadTestConfig();
        set({ testConfig: config });
      },
      saveTestConfig: (config: TestConfig) => {
        saveTestConfig(config);
        set({ testConfig: config });
      },
      
      // UI state
      isLoading: false,
      setLoading: (loading) => set({ isLoading: loading }),
      
      // Admin/Researcher state
      isResearcher: false,
      setIsResearcher: (isResearcher) => set({ isResearcher }),
      
      // Firebase connection state
      isFirebaseConnected: false,
      setFirebaseConnected: (connected) => set({ isFirebaseConnected: connected }),
      
      // Cleanup functions
      gameStateUnsubscribe: null,
      setGameStateUnsubscribe: (unsubscribe) => set({ gameStateUnsubscribe: unsubscribe }),
    }),
    {
      name: 'cognitive-training-store',
      partialize: (state) => ({
        currentUser: state.currentUser,
        currentParticipant: state.currentParticipant,
        isResearcher: state.isResearcher,
      }),
    }
  )
);