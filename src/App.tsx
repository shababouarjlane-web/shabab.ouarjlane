import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useState, useEffect, lazy, Suspense } from 'react';
import { Toaster } from '@/components/ui/toaster';
import { Toaster as SonnerToaster } from 'sonner';
import { supabase, type Profile } from './lib/supabase';
import { AnimatePresence } from 'framer-motion';
import PageTransition from './components/PageTransition';
import PWAInstallBanner from './components/PWAInstallBanner';
import { InterestsOnboardingModal } from './components/InterestsOnboardingModal';
import { hasSeenOnboarding, hydratePreferencesFromUser } from './lib/userInterests';
import { clearPrivateApiCache } from './lib/helpers';
import { useNotifications } from './hooks/useNotifications';
import ErrorBoundary from './components/ErrorBoundary';

// Lazy loading for heavy pages to optimize initial bundle size & mobile load time
const LandingPage = lazy(() => import('./pages/LandingPage'));
const Login = lazy(() => import('./pages/Login'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AssociationDashboard = lazy(() => import('./pages/association/AssociationDashboard'));
const CreateEvent = lazy(() => import('./pages/association/CreateEvent'));
const EditEvent = lazy(() => import('./pages/association/EditEvent'));
const AttendeeDashboard = lazy(() => import('./pages/attendee/AttendeeDashboard'));
const EventDetails = lazy(() => import('./pages/EventDetails'));
const Heritage = lazy(() => import('./pages/Heritage'));
const HeritageMap = lazy(() => import('./pages/HeritageMap'));
const ManuscriptReader = lazy(() => import('./pages/ManuscriptReader'));
const EventsExplorer = lazy(() => import('./pages/EventsExplorer'));
const AssociationProfile = lazy(() => import('./pages/AssociationProfile'));
const AssociationsDirectory = lazy(() => import('./pages/AssociationsDirectory'));

function RouteLoadingFallback() {
  return (
    <div className="h-screen w-full flex flex-col items-center justify-center bg-[#fdfbf7]" dir="rtl">
      <div className="w-12 h-12 border-4 border-[#b87a29] border-t-transparent rounded-full animate-spin mb-3"></div>
      <p className="text-sm font-bold text-[#723c11] animate-pulse">جاري تحميل الصفحة...</p>
    </div>
  );
}

function AppRoutes({ session, profile, loading }: { session: any, profile: Profile | null, loading: boolean }) {
  const location = useLocation();

  return (
    <ErrorBoundary>
      <Suspense fallback={<RouteLoadingFallback />}>
        <AnimatePresence mode="wait">
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<PageTransition><LandingPage /></PageTransition>} />
            
            <Route path="/login" element={
              <PageTransition>
                {!session ? (
                  <Login />
                ) : loading ? (
                  <div className="h-screen flex flex-col items-center justify-center bg-[#fdfbf7]" dir="rtl">
                    <div className="w-14 h-14 border-4 border-[#b87a29] border-t-transparent rounded-full animate-spin mb-4"></div>
                    <h2 className="text-lg font-thmanyah font-bold text-[#301809]">جاري تجهيز حسابك...</h2>
                  </div>
                ) : !profile ? (
                  <div className="h-screen flex flex-col items-center justify-center bg-[#fdfbf7] p-6 text-center space-y-4" dir="rtl">
                    <h2 className="text-xl font-thmanyah font-bold text-[#301809]">تعذر تحميل بيانات الحساب</h2>
                    <p className="text-xs text-[#723c11] max-w-sm">يرجى المحاولة مرة أخرى أو تسجيل الخروج ثم إعادة الدخول.</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="px-4 h-10 rounded-xl bg-gradient-to-l from-[#b87a29] to-[#efa83f] text-[#301809] font-bold text-xs cursor-pointer"
                      >
                        إعادة المحاولة
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await supabase.auth.signOut();
                          window.location.href = '/login';
                        }}
                        className="px-4 h-10 rounded-xl border border-[#dbc397] text-[#723c11] font-bold text-xs cursor-pointer"
                      >
                        تسجيل الخروج
                      </button>
                    </div>
                  </div>
                ) : (
                  <Navigate to={
                    profile.role === 'super_admin' ? '/admin' :
                      profile.role === 'association' ? '/association' : '/attendee'
                  } replace />
                )}
              </PageTransition>
            } />

          <Route path="/events" element={<PageTransition><EventsExplorer /></PageTransition>} />
          <Route path="/associations" element={<PageTransition><AssociationsDirectory /></PageTransition>} />
          <Route path="/heritage" element={<PageTransition><Heritage /></PageTransition>} />
          <Route path="/history-assistant" element={<PageTransition><Heritage /></PageTransition>} />
          <Route path="/manuscripts" element={<PageTransition><ManuscriptReader /></PageTransition>} />
          <Route path="/map" element={<PageTransition><HeritageMap /></PageTransition>} />
          <Route path="/event/:id" element={<PageTransition><EventDetails userRole={profile?.role || null} /></PageTransition>} />
          <Route path="/association-profile/:id" element={<PageTransition><AssociationProfile /></PageTransition>} />

          <Route path="/admin" element={session && profile?.role === 'super_admin' ? <PageTransition><AdminDashboard /></PageTransition> : (loading ? <RouteLoadingFallback /> : <Navigate to="/" replace />)} />
          <Route path="/association" element={session && profile?.role === 'association' ? <PageTransition><AssociationDashboard /></PageTransition> : (loading ? <RouteLoadingFallback /> : <Navigate to="/" replace />)} />
          <Route path="/association/create-event" element={session && profile?.role === 'association' ? <PageTransition><CreateEvent /></PageTransition> : (loading ? <RouteLoadingFallback /> : <Navigate to="/" replace />)} />
          <Route path="/association/edit-event/:id" element={session && profile?.role === 'association' ? <PageTransition><EditEvent /></PageTransition> : (loading ? <RouteLoadingFallback /> : <Navigate to="/" replace />)} />
          <Route path="/attendee" element={session && profile?.role === 'attendee' ? <PageTransition><AttendeeDashboard /></PageTransition> : (loading ? <RouteLoadingFallback /> : <Navigate to="/" replace />)} />

          <Route path="*" element={<Navigate to={session ? (profile?.role === 'super_admin' ? '/admin' : profile?.role === 'association' ? '/association' : '/attendee') : '/'} replace />} />
          </Routes>
        </AnimatePresence>
      </Suspense>
    </ErrorBoundary>
  );
}

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [showPasswordReset, setShowPasswordReset] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [showInterestsModal, setShowInterestsModal] = useState(false);

  // Initialize notifications globally
  useNotifications();

  // الاستماع لطلب فتح نافذة الاهتمامات من أي صفحة (مثل دليل الفعاليات)
  useEffect(() => {
    const openHandler = () => setShowInterestsModal(true);
    window.addEventListener('sahara-open-interests-modal', openHandler);
    return () => window.removeEventListener('sahara-open-interests-modal', openHandler);
  }, []);

  // إظهار نافذة اختيار الاهتمامات تلقائياً عند أول تسجيل دخول للمشاركين/الزوار فقط (لا تظهر للمدير أو الجمعيات)
  useEffect(() => {
    const user = session?.user;
    if (!user || loading) return;

    hydratePreferencesFromUser(user);

    const role = profile?.role;
    const isAdminOrAssociation = role === 'super_admin' || role === 'association';
    const currentPath = window.location.pathname;
    const isRestrictedRoute =
      currentPath.startsWith('/admin') || currentPath.startsWith('/association');

    if (isAdminOrAssociation || isRestrictedRoute || role !== 'attendee') {
      setShowInterestsModal(false);
      return;
    }

    if (!hasSeenOnboarding(user.id)) {
      const timer = setTimeout(() => {
        setShowInterestsModal(true);
      }, 450);
      return () => clearTimeout(timer);
    }
  }, [session?.user, profile?.role, loading]);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) return;
    setResetLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setShowPasswordReset(false);
      setNewPassword('');
    } catch (err: any) {
      alert('خطأ: ' + (err.message || 'فشل تحديث كلمة المرور'));
    } finally {
      setResetLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    let lastFetchedUserId: string | null = null;

    const fetchProfile = async (userId: string, attempts = 3) => {
      if (lastFetchedUserId === userId) return;
      lastFetchedUserId = userId;
      setLoading(true);
      try {
        for (let i = 0; i < attempts; i++) {
          if (!active) return;
          const { data } = await supabase
            .from('users')
            .select('*')
            .eq('id', userId)
            .maybeSingle();

          if (!active) return;
          if (data) {
            setProfile(data);
            return;
          }

          if (i < attempts - 1) {
            await new Promise(resolve => setTimeout(resolve, 1200));
          }
        }
        lastFetchedUserId = null;
        console.warn("لم يتم العثور على البروفايل بعد عدة محاولات.");
      } catch (err) {
        lastFetchedUserId = null;
        console.error("خطأ في جلب البروفايل:", err);
      } finally {
        if (active) setLoading(false);
      }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') {
        setShowPasswordReset(true);
        if (nextSession) fetchProfile(nextSession.user.id);
      } else if (nextSession) {
        fetchProfile(nextSession.user.id);
      } else {
        lastFetchedUserId = null;
        setProfile(null);
        setLoading(false);
        if (event === 'SIGNED_OUT') {
          clearPrivateApiCache();
        }
      }
    });

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (!active) return;
      setSession(initialSession);
      if (initialSession) fetchProfile(initialSession.user.id);
      else setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return (
    <div dir="rtl">
      <Toaster />
      <SonnerToaster position="top-center" dir="rtl" richColors closeButton duration={15000} />
      <PWAInstallBanner />
      <Router>
        <AppRoutes session={session} profile={profile} loading={loading} />
      </Router>

      {/* نافذة اختيار الاهتمامات عند أول تسجيل دخول */}
      <InterestsOnboardingModal
        isOpen={showInterestsModal}
        userId={session?.user?.id || null}
        userName={(profile as any)?.name || session?.user?.user_metadata?.full_name || null}
        onClose={() => setShowInterestsModal(false)}
      />

      {/* Password Recovery Modal */}
      {showPasswordReset && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" dir="rtl">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden">
            {/* Header */}
            <div className="bg-gradient-to-br from-[#301809] to-[#723c11] px-8 py-7 text-center">
              <div className="text-4xl mb-2">🔑</div>
              <h2 className="text-xl font-extrabold text-[#fae1b7]">تعيين كلمة مرور جديدة</h2>
              <p className="text-[#d4b174]/70 text-sm mt-1">اختر كلمة مرور قوية لحسابك</p>
            </div>

            {/* Form */}
            <form onSubmit={handleUpdatePassword} className="p-8 space-y-5">
              <div>
                <label className="block text-[#301809] font-bold text-sm mb-2">
                  كلمة المرور الجديدة
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="6 أحرف على الأقل"
                  minLength={6}
                  required
                  dir="ltr"
                  className="w-full border-2 border-[#dbc397] rounded-xl px-4 py-3 text-[#301809] focus:outline-none focus:border-[#b87a29] transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={resetLoading || newPassword.length < 6}
                className="w-full bg-gradient-to-r from-[#b87a29] to-[#efa83f] text-white font-extrabold py-3.5 rounded-xl disabled:opacity-50 transition-all hover:shadow-lg"
              >
                {resetLoading ? 'جاري الحفظ...' : 'حفظ كلمة المرور'}
              </button>

              <button
                type="button"
                onClick={() => setShowPasswordReset(false)}
                className="w-full text-center text-sm text-gray-400 hover:text-gray-600 py-1"
              >
                تخطي الآن
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}