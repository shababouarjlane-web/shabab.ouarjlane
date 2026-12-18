import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Building2, User, LogOut, Sparkles } from 'lucide-react';
import {
  enterDemoMode,
  exitDemoMode,
  getDemoRole,
  type DemoRole,
} from '@/lib/demoSandbox';

const ROLE_OPTIONS: { role: DemoRole; label: string; dest: string; icon: typeof Shield }[] = [
  { role: 'super_admin', label: 'مدير', dest: '/admin', icon: Shield },
  { role: 'association', label: 'جمعية', dest: '/association', icon: Building2 },
  { role: 'attendee', label: 'زائر', dest: '/attendee', icon: User },
];

export default function DemoBanner() {
  const navigate = useNavigate();
  const [role, setRole] = useState<DemoRole | null>(() => getDemoRole());

  useEffect(() => {
    const handler = () => setRole(getDemoRole());
    window.addEventListener('sahara-demo-change', handler);
    return () => window.removeEventListener('sahara-demo-change', handler);
  }, []);

  if (!role) return null;

  const handleSwitch = (nextRole: DemoRole, dest: string) => {
    enterDemoMode(nextRole);
    setTimeout(() => navigate(dest), 0);
  };

  const handleExit = () => {
    exitDemoMode();
    navigate('/login');
  };

  return (
    <>
      <div
        className="fixed top-0 inset-x-0 z-[70] h-10 bg-gradient-to-l from-[#301809] via-[#4a2711] to-[#301809] text-[#fae1b7] border-b border-[#efa83f]/40 px-3 sm:px-6 flex items-center justify-between gap-2 text-xs shadow-md"
        dir="rtl"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#efa83f] text-[#301809] font-black text-[11px] shrink-0">
            <Sparkles className="w-3 h-3" />
            <span>وضع التجربة</span>
          </span>
          <span className="hidden md:inline text-[#fae1b7]/80 truncate">
            معاينة حية — أي إضافة أو تعديل مؤقت ويختفي تماماً عند تحديث الصفحة
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {ROLE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = role === opt.role;
            return (
              <button
                key={opt.role}
                type="button"
                onClick={() => handleSwitch(opt.role, opt.dest)}
                className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-all cursor-pointer text-[11px] ${
                  active
                    ? 'bg-[#efa83f] text-[#301809] shadow-xs'
                    : 'bg-white/10 text-[#fae1b7] hover:bg-white/20'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span>{opt.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleExit}
            className="mr-1 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-300/30 text-rose-100 font-bold flex items-center gap-1 transition-colors cursor-pointer text-[11px]"
            title="الخروج من الوضع التجريبي"
          >
            <LogOut className="w-3 h-3" />
            <span className="hidden sm:inline">خروج</span>
          </button>
        </div>
      </div>
      <div className="h-10 shrink-0" aria-hidden="true" />
    </>
  );
}
