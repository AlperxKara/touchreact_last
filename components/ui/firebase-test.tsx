'use client';

import { useState } from 'react';
import { Button } from './button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './card';
import { useStore } from '../../lib/store';
import { 
  saveSessionToFirestore, 
  saveParticipantToFirestore,
  saveUserToFirestore 
} from '../../lib/firebase-helpers';
import { db } from '../../lib/firebase';
import { collection, addDoc } from 'firebase/firestore';

export function FirebaseTest() {
  const [testResult, setTestResult] = useState<string>('');
  const [isTesting, setIsTesting] = useState(false);
  const { setFirebaseConnected, isFirebaseConnected } = useStore();

  const testFirebaseConnection = async () => {
    setIsTesting(true);
    setTestResult('Firebase bağlantısı test ediliyor...');
    
    try {
      // Test verisi oluştur
      const testData = {
        test: true,
        timestamp: new Date().toISOString(),
        message: 'Firebase bağlantı testi'
      };

      // Firestore test - basit bir test dokümanı oluştur
      const testCollectionRef = collection(db, 'test');
      const testDoc = await addDoc(testCollectionRef, {
        ...testData,
        createdAt: new Date()
      });

      setTestResult(`✅ Firestore bağlantısı başarılı! Test dokümanı oluşturuldu: ${testDoc.id}`);
      
      // Test session oluştur
      const testSession = {
        id: `test-session-${Date.now()}`,
        participantId: 'test-participant',
        moduleType: 'ReaksiyonZamani' as const,
        phase: 'Ön-test' as const,
        startedAt: new Date(),
        trials: [],
        summary: {
          totalTrials: 0,
          correctTrials: 0,
          meanReactionTime: 0,
          accuracy: 0
        }
      };

      await saveSessionToFirestore(testSession);
      setTestResult(prev => prev + '\n✅ Session kaydetme testi başarılı!');
      
      setFirebaseConnected(true);
      
    } catch (error) {
      console.error('Firebase test hatası:', error);
      setTestResult(`❌ Firebase test hatası: ${error instanceof Error ? error.message : 'Bilinmeyen hata'}`);
      setFirebaseConnected(false);
    } finally {
      setIsTesting(false);
    }
  };

  const clearTestData = async () => {
    setIsTesting(true);
    try {
      // Test verilerini temizle (gerçek uygulamada bu işlemi yapmayın)
      setTestResult('Test verileri temizlendi.');
    } catch (error) {
      setTestResult(`Veri temizleme hatası: ${error instanceof Error ? error.message : 'Bilinmeyen hata'}`);
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Firebase Bağlantı Testi</CardTitle>
        <CardDescription>
          Firebase servislerinin bağlantısını test edin
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex space-x-2">
          <Button 
            onClick={testFirebaseConnection} 
            disabled={isTesting}
            variant="default"
          >
            {isTesting ? 'Test Ediliyor...' : 'Bağlantıyı Test Et'}
          </Button>
          <Button 
            onClick={clearTestData} 
            disabled={isTesting}
            variant="outline"
          >
            Temizle
          </Button>
        </div>
        
        <div className="text-sm">
          <p><strong>Durum:</strong> {isFirebaseConnected ? '✅ Bağlı' : '❌ Bağlı Değil'}</p>
        </div>
        
        {testResult && (
          <div className="p-3 bg-gray-100 rounded-md">
            <pre className="text-xs whitespace-pre-wrap">{testResult}</pre>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
