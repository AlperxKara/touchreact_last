'use client';

import { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { motion } from 'framer-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Brain, Users, BarChart3, Shield, ArrowRight } from 'lucide-react';
import { useStore } from '@/lib/store';
import { useRouter } from 'next/navigation';
import { AuthForm } from '@/components/auth/auth-form';
import { User } from '@/lib/types';
import { saveParticipantToFirestore } from '@/lib/firebase-helpers';

export default function Home() {
  const router = useRouter();
  const { currentUser, setCurrentUser, currentParticipant, setCurrentParticipant, isResearcher, setIsResearcher } = useStore();
  const [loading, setLoading] = useState(true);
  const [showParticipantForm, setShowParticipantForm] = useState(false);
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [formData, setFormData] = useState({
    age: '',
    gender: '',
    education: '',
    esportsExperienceYears: '',
    weeklyHours: '',
    primaryGame: '',
  });

  // URL'den tab parametresini al
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const tab = urlParams.get('tab');
      if (tab === 'register') {
        setActiveTab('register');
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (userDoc.exists()) {
            const userData = userDoc.data();
            const user: User = {
              id: firebaseUser.uid,
              email: userData.email,
              firstName: userData.firstName,
              lastName: userData.lastName,
              createdAt: userData.createdAt.toDate(),
              isResearcher: userData.isResearcher || false,
              role: userData.role ?? "user",

            };
            setCurrentUser(user);
          }
        } catch (error) {
          console.error('Kullanıcı verisi yüklenirken hata:', error);
        }
      } else {
        setCurrentUser(null);
      }
      setLoading(false);
    });
    if (currentParticipant) {
      router.push('/dashboard');
    }

    return () => unsubscribe();
  }, [currentParticipant, router, setCurrentUser]);

  // currentUser değiştiğinde, kullanıcı seçimindeki araştırmacı moduna göre yönlendir
  useEffect(() => {
    if (currentUser && !loading) {
      router.push(isResearcher ? '/admin' : '/dashboard');
    }
  }, [currentUser, loading, router, isResearcher]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-slate-900 dark:to-slate-800 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-slate-600 dark:text-slate-400">Yükleniyor...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthForm onSuccess={() => {
      // Authentication başarılı olduğunda yönlendirme yap
      console.log('AuthForm onSuccess çağrıldı');
      const shouldGoAdmin = !!(useStore.getState().isResearcher);
      router.push(shouldGoAdmin ? '/admin' : '/dashboard');
    }} activeTab={activeTab} />;
  }

  const handleStartAsParticipant = () => {
    setShowParticipantForm(true);
  };

  const handleStartAsResearcher = () => {
    if (!currentUser) {
      // Kullanıcı giriş yapmamışsa, giriş sayfasına yönlendir ve araştırmacı modunu aktif et
      setIsResearcher(true);
      router.push('/?tab=login');
    } else {
      // Kullanıcı giriş yapmışsa direkt admin paneline yönlendir
      setIsResearcher(true);
      router.push('/admin');
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.age || !formData.gender || !formData.education || 
        !formData.esportsExperienceYears || !formData.weeklyHours) {
      alert('Lütfen tüm gerekli alanları doldurun.');
      return;
    }

    try {
      const participant = {
        id: Date.now().toString(),
        userId: currentUser.id,
        anonymousId: `P${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
        demographics: {
          age: parseInt(formData.age),
          gender: formData.gender as any,
          education: formData.education as any,
          esportsExperienceYears: parseInt(formData.esportsExperienceYears),
          weeklyHours: parseInt(formData.weeklyHours),
          primaryGame: formData.primaryGame || undefined,
        },
        group: Math.random() < 0.5 ? 'Deney' as const : 'Kontrol' as const, // Random assignment
        createdAt: new Date(),
        sessions: [],
      };

      // Firestore'a kaydet
      console.log('Katılımcı Firestore\'a kaydediliyor:', participant);
      await saveParticipantToFirestore(participant);
      console.log('Katılımcı başarıyla kaydedildi');
      
      setCurrentParticipant(participant);
      router.push('/dashboard');
    } catch (error) {
      console.error('Katılımcı kaydedilirken hata:', error);
      alert('Katılımcı kaydedilirken bir hata oluştu. Lütfen tekrar deneyin.');
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  if (showParticipantForm) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-slate-900 dark:to-slate-800 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-2xl"
        >
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl text-center">Katılımcı Bilgileri</CardTitle>
              <CardDescription className="text-center">
                Başlamak için lütfen bazı temel bilgileri sağlayın. Tüm veriler anonimleştirilir.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitForm} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="age">Yaş *</Label>
                    <Input
                      id="age"
                      type="number"
                      min="18"
                      max="65"
                      value={formData.age}
                      onChange={(e) => handleInputChange('age', e.target.value)}
                      placeholder="örn. 21"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="gender">Cinsiyet *</Label>
                    <Select onValueChange={(value) => handleInputChange('gender', value)}>
                      <SelectTrigger>
                        <SelectValue placeholder="Cinsiyet seçin" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Erkek">Erkek</SelectItem>
                        <SelectItem value="Kadın">Kadın</SelectItem>
                        <SelectItem value="Diğer">Diğer</SelectItem>
                        <SelectItem value="Belirtmek istemiyorum">Belirtmek istemiyorum</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="education">Eğitim Seviyesi *</Label>
                  <Select onValueChange={(value) => handleInputChange('education', value)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Eğitim seviyesi seçin" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Lise">Lise</SelectItem>
                      <SelectItem value="Üniversite">Üniversite</SelectItem>
                      <SelectItem value="Lisansüstü">Lisansüstü</SelectItem>
                      <SelectItem value="Diğer">Diğer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="experience">E-spor Deneyimi (yıl) *</Label>
                    <Input
                      id="experience"
                      type="number"
                      min="0"
                      max="20"
                      value={formData.esportsExperienceYears}
                      onChange={(e) => handleInputChange('esportsExperienceYears', e.target.value)}
                      placeholder="örn. 3"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="hours">Haftalık Oyun Saatleri *</Label>
                    <Input
                      id="hours"
                      type="number"
                      min="0"
                      max="168"
                      value={formData.weeklyHours}
                      onChange={(e) => handleInputChange('weeklyHours', e.target.value)}
                      placeholder="örn. 15"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="game">Ana Oyun (İsteğe bağlı)</Label>
                  <Input
                    id="game"
                    value={formData.primaryGame}
                    onChange={(e) => handleInputChange('primaryGame', e.target.value)}
                    placeholder="örn. League of Legends, CS:GO, Valorant"
                  />
                </div>

                <div className="flex gap-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowParticipantForm(false)}
                    className="flex-1"
                  >
                    Geri
                  </Button>
                  <Button type="submit" className="flex-1">
                    Panele Devam Et
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-slate-900 dark:to-slate-800">
      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 py-20">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center mb-16"
          >
            <div className="flex justify-center mb-6">
              <div className="p-4 bg-blue-100 dark:bg-blue-800 rounded-full">
                <Brain className="w-12 h-12 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
            <h1 className="text-5xl font-bold text-slate-800 dark:text-slate-200 mb-6">
              Bilişsel Eğitim Platformu
            </h1>
            <p className="text-xl text-slate-600 dark:text-slate-400 mb-8 max-w-3xl mx-auto">
              E-spor araştırmaları için özel olarak tasarlanmış gelişmiş bilişsel değerlendirme ve eğitim sistemi.
              Reaksiyon zamanı, seçici dikkat ve karar verme becerilerini geliştirin.
            </p>
            <div className="flex items-center justify-center gap-2 mb-8">
              <Badge variant="secondary" className="text-sm">Araştırma Kalitesi</Badge>
              <Badge variant="secondary" className="text-sm">Doğrulanmış Testler</Badge>
              <Badge variant="secondary" className="text-sm">Veri Dışa Aktarma</Badge>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-4xl mx-auto"
          >
            <Card className="border-2 hover:border-blue-300 transition-colors cursor-pointer group">
              <CardHeader className="text-center pb-4">
                <div className="flex justify-center mb-4">
                  <div className="p-3 bg-blue-100 dark:bg-blue-800 rounded-full group-hover:bg-blue-200 dark:group-hover:bg-blue-700 transition-colors">
                    <Users className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                  </div>
                </div>
                <CardTitle className="text-2xl">I'm a Participant</CardTitle>
                <CardTitle className="text-2xl">Katılımcıyım</CardTitle>
                <CardDescription className="text-base">
                  Araştırma çalışmasına katılın ve bilişsel eğitim modüllerini tamamlayın
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3 mb-6 text-sm text-slate-600 dark:text-slate-400">
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full" />
                    Etkileşimli bilişsel eğitim oyunları
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full" />
                    Standartlaştırılmış bilişsel değerlendirmeler
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full" />
                    Bilişsel performansınızı takip edin
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full" />
                    Anonim ve güvenli katılım
                  </li>
                </ul>
                <Button onClick={handleStartAsParticipant} className="w-full" size="lg">
                  Katılımcı Olarak Başla
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </CardContent>
            </Card>

            <Card className="border-2 hover:border-purple-300 transition-colors cursor-pointer group">
              <CardHeader className="text-center pb-4">
                <div className="flex justify-center mb-4">
                  <div className="p-3 bg-purple-100 dark:bg-purple-800 rounded-full group-hover:bg-purple-200 dark:group-hover:bg-purple-700 transition-colors">
                    <BarChart3 className="w-8 h-8 text-purple-600 dark:text-purple-400" />
                  </div>
                </div>
                <CardTitle className="text-2xl">I'm a Researcher</CardTitle>
                <CardTitle className="text-2xl">Araştırmacıyım</CardTitle>
                <CardDescription className="text-base">
                  Katılımcıları yönetmek ve verileri dışa aktarmak için yönetici paneline erişin
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3 mb-6 text-sm text-slate-600 dark:text-slate-400">
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-purple-500 rounded-full" />
                    Katılımcı yönetim sistemi
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-purple-500 rounded-full" />
                    Gerçek zamanlı performans analitiği
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-purple-500 rounded-full" />
                    CSV/JSON formatında veri dışa aktarma
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-purple-500 rounded-full" />
                    Araştırma kalitesinde metrikler ve raporlama
                  </li>
                </ul>
                <Button onClick={handleStartAsResearcher} className="w-full" size="lg" variant="outline">
                  Yönetici Paneline Eriş
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-sm py-20">
        <div className="max-w-7xl mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="text-center mb-16"
          >
            <h2 className="text-3xl font-bold text-slate-800 dark:text-slate-200 mb-4">
              Araştırma Kalitesinde Bilişsel Değerlendirme
            </h2>
            <p className="text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
              Doğrulanmış bilişsel testler ve kapsamlı veri toplama ile akademik araştırma için özel olarak geliştirildi
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              {
                icon: Brain,
                title: 'Bilişsel Modüller',
                description: 'Reaksiyon zamanı, seçici dikkat, yanıt engelleme ve çift hedef ayrımı eğitimi',
              },
              {
                icon: Shield,
                title: 'Standartlaştırılmış Testler',
                description: 'Araştırma doğrulamalı protokollerle Stroop testi, Git/Gitme testi ve Flanker görevi',
              },
              {
                icon: BarChart3,
                title: 'Veri Analitiği',
                description: 'Kapsamlı performans metrikleri, istatistiksel analiz ve dışa aktarılabilir araştırma verileri',
              },
            ].map((feature, index) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 + index * 0.1 }}
              >
                <Card className="text-center h-full">
                  <CardHeader>
                    <div className="flex justify-center mb-4">
                      <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-full">
                        <feature.icon className="w-8 h-8 text-slate-600 dark:text-slate-400" />
                      </div>
                    </div>
                    <CardTitle className="text-xl">{feature.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="text-base leading-relaxed">
                      {feature.description}
                    </CardDescription>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}