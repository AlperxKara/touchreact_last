'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Eye, EyeOff, Mail, Lock, User, Brain } from 'lucide-react';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { useStore } from '@/lib/store';
import { User as UserType } from '@/lib/types';
import { saveUserToFirestore } from '@/lib/firebase-helpers';

interface AuthFormProps {
  onSuccess: () => void;
  activeTab?: 'login' | 'register';
}

export function AuthForm({ onSuccess, activeTab = 'login' }: AuthFormProps) {
  const [activeTabState, setActiveTabState] = useState<'login' | 'register'>(activeTab);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const { setCurrentUser } = useStore();
  
  // activeTab prop değiştiğinde state'i güncelle
  useEffect(() => {
    setActiveTabState(activeTab);
  }, [activeTab]);
  
  const [loginData, setLoginData] = useState({
    email: '',
    password: '',
  });
  
  const [registerData, setRegisterData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    isResearcher: false,
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      console.log('Login denemesi başlatılıyor:', loginData.email);
      const userCredential = await signInWithEmailAndPassword(auth, loginData.email, loginData.password);
      console.log('Firebase auth başarılı:', userCredential.user.uid);
      
      const userDoc = await getDoc(doc(db, 'users', userCredential.user.uid));
      console.log('Firestore dokümanı alındı:', userDoc.exists());
      
      if (userDoc.exists()) {
        const userData = userDoc.data();
        console.log('Kullanıcı verisi:', userData);
        
        const user: UserType = {
          id: userCredential.user.uid,
          email: userData.email,
          firstName: userData.firstName,
          lastName: userData.lastName,
          createdAt: userData.createdAt.toDate(),
          isResearcher: userData.isResearcher || false,
          role: userData.role ?? "user",

        };
        
        // Firestore'dan kullanıcı verilerini güncelle
        await saveUserToFirestore(user);
        console.log('Kullanıcı Firestore\'a kaydedildi');
        
        setCurrentUser(user);
        // onSuccess callback'ini çağır
        console.log('Login başarılı, onSuccess çağrılıyor');
        onSuccess();
      } else {
        console.error('Kullanıcı dokümanı bulunamadı');
        setError('Kullanıcı bilgileri bulunamadı. Lütfen tekrar kayıt olun.');
      }
    } catch (error: any) {
      console.error('Login hatası:', error);
      console.error('Hata kodu:', error.code);
      console.error('Hata mesajı:', error.message);
      setError(getErrorMessage(error.code));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (registerData.password !== registerData.confirmPassword) {
      setError('Şifreler eşleşmiyor');
      setLoading(false);
      return;
    }

    if (registerData.password.length < 6) {
      setError('Şifre en az 6 karakter olmalıdır');
      setLoading(false);
      return;
    }

    try {
      console.log('Kayıt denemesi başlatılıyor:', registerData.email);
      const userCredential = await createUserWithEmailAndPassword(auth, registerData.email, registerData.password);
      console.log('Firebase kullanıcı oluşturuldu:', userCredential.user.uid);
      
      const userData = {
        email: registerData.email,
        firstName: registerData.firstName,
        lastName: registerData.lastName,
        createdAt: new Date(),
        isResearcher: false,
      };
      
      console.log('Kullanıcı verisi Firestore\'a kaydediliyor:', userData);
      await setDoc(doc(db, 'users', userCredential.user.uid), userData);
      console.log('Kullanıcı verisi Firestore\'a kaydedildi');
      
      const user: UserType = {
        id: userCredential.user.uid,
        ...userData,
        role: "user"
      };
      
      // Firestore'a kaydet
      await saveUserToFirestore(user);
      console.log('Kullanıcı Firestore helper ile kaydedildi');
      
      setCurrentUser(user);
      // onSuccess callback'ini çağır
      console.log('Kayıt başarılı, onSuccess çağrılıyor');
      onSuccess();
    } catch (error: any) {
      console.error('Kayıt hatası:', error);
      console.error('Hata kodu:', error.code);
      console.error('Hata mesajı:', error.message);
      setError(getErrorMessage(error.code));
    } finally {
      setLoading(false);
    }
  };

  const getErrorMessage = (errorCode: string): string => {
    switch (errorCode) {
      case 'auth/email-already-in-use':
        return 'Bu e-posta adresi zaten kullanımda';
      case 'auth/weak-password':
        return 'Şifre çok zayıf';
      case 'auth/invalid-email':
        return 'Geçersiz e-posta adresi';
      case 'auth/user-not-found':
        return 'Bu e-posta adresi ile kayıtlı kullanıcı bulunamadı. Lütfen önce kayıt olun.';
      case 'auth/wrong-password':
        return 'Yanlış şifre';
      case 'auth/invalid-credential':
        return 'Geçersiz kimlik bilgileri. E-posta adresi veya şifre yanlış olabilir.';
      case 'auth/too-many-requests':
        return 'Çok fazla başarısız deneme. Lütfen daha sonra tekrar deneyin';
      case 'auth/network-request-failed':
        return 'Ağ bağlantısı hatası. Lütfen internet bağlantınızı kontrol edin';
      case 'auth/popup-closed-by-user':
        return 'Giriş penceresi kapatıldı';
      case 'auth/cancelled-popup-request':
        return 'Giriş işlemi iptal edildi';
      default:
        return `Bir hata oluştu: ${errorCode}. Lütfen tekrar deneyin`;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-slate-900 dark:to-slate-800 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="p-4 bg-blue-100 dark:bg-blue-800 rounded-full">
              <Brain className="w-12 h-12 text-blue-600 dark:text-blue-400" />
            </div>
          </div>
          <h1 className="text-3xl font-bold text-slate-800 dark:text-slate-200 mb-2">
            Bilişsel Eğitim Platformu
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            E-spor oyuncuları için bilişsel değerlendirme ve eğitim sistemi
          </p>
        </div>

        <Card>
          <CardHeader className="pb-4">
            <Tabs value={activeTabState} onValueChange={(value) => setActiveTabState(value as 'login' | 'register')}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">Giriş Yap</TabsTrigger>
                <TabsTrigger value="register">Kayıt Ol</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          
          <CardContent>
            <Tabs value={activeTabState}>
              <TabsContent value="login">
                <form onSubmit={handleLogin} className="space-y-4">
                  
                  <div className="space-y-2">
                    <Label htmlFor="login-email">E-posta</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4" />
                      <Input
                        id="login-email"
                        type="email"
                        value={loginData.email}
                        onChange={(e) => setLoginData(prev => ({ ...prev, email: e.target.value }))}
                        placeholder="ornek@email.com"
                        className="pl-10"
                        required
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="login-password">Şifre</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={loginData.password}
                        onChange={(e) => setLoginData(prev => ({ ...prev, password: e.target.value }))}
                        className="pl-10 pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  
                  {error && (
                    <Alert variant="destructive">
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}
                  
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? 'Giriş yapılıyor...' : 'Giriş Yap'}
                  </Button>
                </form>
              </TabsContent>
              
              <TabsContent value="register">
                <form onSubmit={handleRegister} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="firstName">Ad</Label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                        <Input
                          id="firstName"
                          placeholder="Adınız"
                          value={registerData.firstName}
                          onChange={(e) => setRegisterData(prev => ({ ...prev, firstName: e.target.value }))}
                          className="pl-10"
                          required
                        />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="lastName">Soyad</Label>
                      <Input
                        id="lastName"
                        placeholder="Soyadınız"
                        value={registerData.lastName}
                        onChange={(e) => setRegisterData(prev => ({ ...prev, lastName: e.target.value }))}
                        required
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="register-email">E-posta</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        id="register-email"
                        type="email"
                        placeholder="ornek@email.com"
                        value={registerData.email}
                        onChange={(e) => setRegisterData(prev => ({ ...prev, email: e.target.value }))}
                        className="pl-10"
                        required
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="register-password">Şifre</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        id="register-password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={registerData.password}
                        onChange={(e) => setRegisterData(prev => ({ ...prev, password: e.target.value }))}
                        className="pl-10 pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Şifre Tekrar</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        id="confirmPassword"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={registerData.confirmPassword}
                        onChange={(e) => setRegisterData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                        className="pl-10"
                        required
                      />
                    </div>
                  </div>
                  
                  {/* Araştırmacı olarak kayıt ol seçeneği kaldırıldı */}
                  
                  {error && (
                    <Alert variant="destructive">
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}
                  
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? 'Kayıt oluşturuluyor...' : 'Kayıt Ol'}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}