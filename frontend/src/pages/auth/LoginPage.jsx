import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  ArrowUpRight,
  CalendarCheck,
  CheckSquare,
  Eye,
  EyeOff,
  FileBarChart2,
  FileText,
  Lock,
  Mail,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { roleHomePath } from '../../routes/ProtectedRoute';
import { getErrorMessage } from '../../utils/format';
import { RotatingSeal, WorklogEmblem } from '../../components/common/WorklogMark';
import bentoSilhouette from '../../assets/bento-silhouette.jpg';
import bentoAbstract from '../../assets/bento-abstract.jpg';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const DEMO_ACCOUNTS = [
  {
    label: 'Admin',
    hint: 'Users, cohorts, projects & analytics',
    email: 'admin@worklog.io',
    password: 'Admin@Worklog123!',
  },
  {
    label: 'Supervisor',
    hint: 'Assign tasks, review logs & leave',
    email: 'supervisor@worklog.io',
    password: 'Supervisor@123!',
  },
  {
    label: 'Intern (Raj)',
    hint: 'Log work, attendance & PDF diary',
    email: 'raj@worklog.io',
    password: 'Intern@123!',
  },
  {
    label: 'Intern (Ananya)',
    hint: 'UI tasks, leave & approved logs',
    email: 'ananya@worklog.io',
    password: 'Intern@123!',
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const gridRef = useRef(null);
  const rafRef = useRef(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const handlePointerMove = (e) => {
    const el = gridRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      el.style.setProperty('--px', nx.toFixed(3));
      el.style.setProperty('--py', ny.toFixed(3));
    });
  };

  const handlePointerLeave = () => {
    const el = gridRef.current;
    if (!el) return;
    el.style.setProperty('--px', '0');
    el.style.setProperty('--py', '0');
  };

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const loggedInUser = await login(values.email, values.password);
      navigate(roleHomePath(loggedInUser.role), { replace: true });
    } catch (err) {
      setServerError(getErrorMessage(err, 'Invalid email or password'));
    }
  };

  const fillDemo = (acct) => {
    setValue('email', acct.email, { shouldValidate: true });
    setValue('password', acct.password, { shouldValidate: true });
    setServerError('');
  };

  return (
    <div
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className="min-h-screen bg-[#101110] text-[#F4F7F4] flex items-center justify-center p-4 sm:p-6 lg:p-8 overflow-x-hidden"
    >
      <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 7 Cols: Directional One-by-One Brand Identity Bento Grid */}
        <div
          ref={gridRef}
          style={{ '--px': 0, '--py': 0 }}
          className="hidden md:grid lg:col-span-7 grid-cols-12 auto-rows-[minmax(92px,auto)] gap-3 select-none"
        >
          {/* 1. Horizontal Tile (fills Left -> Right) */}
          <div
            style={{ animationDelay: '0ms' }}
            className="animate-bento-ltr col-span-5 rounded-2xl border border-[#252A24] bg-[#191C19] p-5 flex items-center justify-between overflow-hidden relative"
          >
            <div
              style={{ animationDelay: '160ms' }}
              className="animate-obj-ltr flex items-center gap-3"
            >
              <div
                className="transition-transform duration-300 ease-out flex items-center gap-3"
                style={{
                  transform:
                    'translate3d(calc(var(--px) * 5px), calc(var(--py) * -5px), 0)',
                }}
              >
                <WorklogEmblem className="h-9 w-9 text-[#B5E853] shrink-0" />
                <div>
                  <span className="text-2xl font-extrabold tracking-tight text-[#F4F7F4] block leading-none">
                    worklog
                  </span>
                  <span className="text-[11px] text-[#9BA39A]">Internship Operations</span>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Vertical Silhouette Image Tile (fills Bottom -> Top) */}
          <div
            style={{ animationDelay: '90ms' }}
            className="animate-bento-btt col-span-2 rounded-2xl border border-[#252A24] bg-[#101110] relative overflow-hidden"
          >
            <img
              src={bentoSilhouette}
              alt="Worklog creator silhouette"
              style={{
                animationDelay: '240ms',
                transform:
                  'scale(1.08) translate3d(calc(var(--px) * -6px), calc(var(--py) * 8px), 0)',
              }}
              className="animate-obj-rise h-full w-full object-cover opacity-90 transition-transform duration-300"
            />
            <span
              style={{ animationDelay: '300ms' }}
              className="animate-obj-rise absolute bottom-2 left-2 rounded-md bg-[#101110]/80 px-1.5 py-0.5 text-[10px] font-semibold text-[#D9F99D] backdrop-blur-xs"
            >
              Live Pulse
            </span>
          </div>

          {/* 3. Vertical Typography Tile (fills Bottom -> Top) */}
          <div
            style={{ animationDelay: '180ms' }}
            className="animate-bento-btt col-span-3 rounded-2xl border border-[#252A24] bg-[#191C19] p-4 relative overflow-hidden flex flex-col justify-between"
          >
            <p
              style={{ animationDelay: '320ms' }}
              className="animate-obj-rise text-xs leading-snug text-[#D2D8D1] font-medium max-w-[115px] z-10"
            >
              Progress, always in motion.
            </p>
            <span
              style={{ animationDelay: '380ms' }}
              className="animate-obj-rise text-[10px] text-[#8F998E] z-10"
            >
              Daily Accountability
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-6 top-3 text-3xl font-black tracking-tight text-[#252A24] rotate-90 origin-center transition-transform duration-300"
              style={{
                transform:
                  'rotate(90deg) translate3d(calc(var(--py) * 12px), calc(var(--px) * -6px), 0)',
              }}
            >
              OPERATE
            </span>
          </div>

          {/* 4. Vertical Rotating Seal Tile (fills Bottom -> Top) */}
          <div
            style={{ animationDelay: '270ms' }}
            className="animate-bento-btt col-span-2 rounded-2xl bg-[#B5E853] p-3 text-[#101110] flex flex-col items-center justify-between"
          >
            <div style={{ animationDelay: '410ms' }} className="animate-obj-rise">
              <RotatingSeal className="h-20 w-20" textColor="#101110" />
            </div>
            <span
              style={{ animationDelay: '460ms' }}
              className="animate-obj-rise text-[11px] font-bold text-center leading-tight"
            >
              Structured by design
            </span>
          </div>

          {/* 5. Vertical Tall Blueprint Emblem Tile (fills Bottom -> Top) */}
          <div
            style={{ animationDelay: '360ms' }}
            className="animate-bento-btt col-span-4 row-span-2 rounded-2xl bg-gradient-to-br from-[#B5E853] to-[#D9F99D] p-6 relative overflow-hidden flex flex-col items-center justify-center"
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #101110 1px, transparent 1px), linear-gradient(to bottom, #101110 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
            />
            <div
              style={{ animationDelay: '500ms' }}
              className="animate-obj-rise relative flex flex-col items-center"
            >
              <div
                className="transition-transform duration-300 ease-out"
                style={{
                  transform:
                    'translate3d(calc(var(--px) * 10px), calc(var(--py) * -10px), 0)',
                }}
              >
                <WorklogEmblem className="h-28 w-28 text-[#101110]" color="#101110" />
              </div>
              <span className="mt-2 text-xs font-extrabold uppercase tracking-widest text-[#101110]/80">
                Track Every Milestone
              </span>
            </div>
          </div>

          {/* 6. Vertical Mini Phone OS Tile (fills Bottom -> Top) */}
          <div
            style={{ animationDelay: '450ms' }}
            className="animate-bento-btt col-span-2 row-span-2 rounded-2xl border border-[#252A24] bg-[#141714] p-3 flex flex-col justify-between overflow-hidden"
          >
            <div
              style={{ animationDelay: '580ms' }}
              className="animate-obj-rise flex items-center justify-between text-[10px] font-semibold text-[#9BA39A]"
            >
              <span>9:41</span>
              <span className="h-1.5 w-6 rounded-full bg-[#252A24]" />
            </div>
            <div
              style={{ animationDelay: '630ms' }}
              className="animate-obj-rise grid grid-cols-2 gap-1.5 my-2"
            >
              <div className="aspect-square rounded-xl bg-[#B5E853] flex items-center justify-center text-[#101110]">
                <FileText className="h-4 w-4" />
              </div>
              <div className="aspect-square rounded-xl bg-[#252A24] flex items-center justify-center text-[#D9F99D]">
                <CheckSquare className="h-4 w-4" />
              </div>
              <div className="aspect-square rounded-xl bg-[#252A24] flex items-center justify-center text-[#9BA39A]">
                <CalendarCheck className="h-4 w-4" />
              </div>
              <div className="aspect-square rounded-xl bg-[#191C19] border border-[#B5E853]/40 flex items-center justify-center text-[#B5E853]">
                <FileBarChart2 className="h-4 w-4" />
              </div>
            </div>
            <p
              style={{ animationDelay: '670ms' }}
              className="animate-obj-rise text-[10px] font-semibold text-center text-[#D9F99D]"
            >
              4 Core Modules
            </p>
          </div>

          {/* 7. Horizontal Wide Focal Card with 3D Abstract Image (fills Left -> Right) */}
          <div
            style={{ animationDelay: '540ms' }}
            className="animate-bento-ltr col-span-4 row-span-2 rounded-2xl border border-[#252A24] bg-[#191C19] p-5 flex flex-col justify-between relative overflow-hidden"
          >
            <img
              src={bentoAbstract}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-lighten"
              style={{
                transform:
                  'scale(1.06) translate3d(calc(var(--px) * -8px), calc(var(--py) * -6px), 0)',
              }}
            />
            <div
              style={{ animationDelay: '680ms' }}
              className="animate-obj-ltr relative flex items-start justify-between gap-2"
            >
              <p className="text-xs leading-relaxed text-[#E5EAE4] max-w-[205px]">
                Unify daily reporting, supervisor feedback &amp; verified internship records.
              </p>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#B5E853] text-[#101110]">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>

            <div
              style={{ animationDelay: '730ms' }}
              className="animate-obj-ltr relative my-2"
            >
              <p className="text-4xl font-extrabold tracking-tight text-[#B5E853] tabular-nums">
                6 PDF
              </p>
              <p className="text-xs text-[#9BA39A]">Exportable report formats</p>
            </div>

            <div
              style={{ animationDelay: '780ms' }}
              className="animate-obj-ltr relative flex items-center gap-2.5 pt-2 border-t border-[#252A24]"
            >
              <div className="flex -space-x-2">
                {['AD', 'SV', 'IN'].map((init, i) => (
                  <span
                    key={init}
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold ring-2 ring-[#191C19] ${i === 0
                      ? 'bg-[#B5E853] text-[#101110]'
                      : i === 1
                        ? 'bg-[#D9F99D] text-[#101110]'
                        : 'bg-[#252A24] text-[#F4F7F4]'
                      }`}
                  >
                    {init}
                  </span>
                ))}
              </div>
              <div className="text-[11px] leading-tight">
                <p className="font-semibold text-[#F4F7F4]">3 Role Portals</p>
                <p className="text-[#8F998E]">Admin • Supervisor • Intern</p>
              </div>
            </div>
          </div>

          {/* 8. Vertical Tall Outlined Wordmark (fills Bottom -> Top) */}
          <div
            style={{ animationDelay: '630ms' }}
            className="animate-bento-btt col-span-2 row-span-3 rounded-2xl border border-[#252A24] bg-[#141714] relative overflow-hidden flex items-center justify-center"
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #2F362E 1px, transparent 1px), linear-gradient(to bottom, #2F362E 1px, transparent 1px)',
                backgroundSize: '20px 20px',
              }}
            />
            <span
              aria-hidden="true"
              className="animate-obj-rise text-5xl font-black tracking-tight -rotate-90 whitespace-nowrap transition-transform duration-300"
              style={{
                animationDelay: '770ms',
                color: 'transparent',
                WebkitTextStroke: '1px rgba(181, 232, 83, 0.55)',
                transform:
                  'rotate(-90deg) translate3d(calc(var(--py) * 18px), calc(var(--px) * 6px), 0)',
              }}
            >
              GROWTH
            </span>
          </div>

          {/* 9. Horizontal Bottom-Left Strip (fills Left -> Right) */}
          <div
            style={{ animationDelay: '720ms' }}
            className="animate-bento-ltr col-span-5 rounded-2xl border border-[#252A24] bg-[#191C19] px-5 py-3 flex items-center justify-between"
          >
            <span
              style={{ animationDelay: '840ms' }}
              className="animate-obj-ltr text-xs font-semibold text-[#D9F99D]"
            >
              Draft → Submit → Review → Approve
            </span>
            <span className="h-2 w-2 rounded-full bg-[#B5E853]" />
          </div>

          {/* 10. Horizontal Bottom-Center Acid-Lime Strip (fills Left -> Right) */}
          <div
            style={{ animationDelay: '810ms' }}
            className="animate-bento-ltr col-span-5 rounded-2xl bg-[#B5E853] px-5 py-3 flex items-center justify-between text-[#101110]"
          >
            <span
              style={{ animationDelay: '920ms' }}
              className="animate-obj-ltr text-xs font-extrabold uppercase tracking-wider"
            >
              Verified Internship Diary
            </span>
            <span className="text-[11px] font-bold">ReportLab PDF</span>
          </div>
        </div>

        {/* Right 5 Cols: Sign-In Form */}
        <div className="lg:col-span-5 flex flex-col justify-center">
          <div className="rounded-2xl border border-[#252A24] bg-[#191C19] px-6 py-8 shadow-2xl sm:px-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#B5E853] text-[#101110] shadow-md">
                <WorklogEmblem className="h-6 w-6" color="#101110" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[#F4F7F4]">
                  Sign in to Worklog
                </h1>
                <p className="text-xs text-[#9BA39A]">
                  Manage Work. Track Progress. Document Growth.
                </p>
              </div>
            </div>

            {serverError && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-200">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-rose-400" />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-[#D2D8D1]">
                  Work Email
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6E776D]" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@company.com"
                    {...register('email')}
                    className="block w-full rounded-xl border border-[#2F362E] bg-[#101110] py-2 pl-9 pr-3 text-sm text-[#F4F7F4] placeholder-[#6E776D] focus:border-[#B5E853] focus:outline-none focus:ring-2 focus:ring-[#B5E853]/25"
                  />
                </div>
                {errors.email && (
                  <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-medium text-[#D2D8D1]">
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-[#B5E853] hover:text-[#D9F99D]"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6E776D]" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    {...register('password')}
                    className="block w-full rounded-xl border border-[#2F362E] bg-[#101110] py-2 pl-9 pr-10 text-sm text-[#F4F7F4] placeholder-[#6E776D] focus:border-[#B5E853] focus:outline-none focus:ring-2 focus:ring-[#B5E853]/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-2 text-[#6E776D] hover:text-[#F4F7F4]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-xl bg-[#B5E853] px-4 py-2.5 text-sm font-bold text-[#101110] shadow-xs hover:bg-[#D9F99D] focus:outline-none focus:ring-2 focus:ring-[#B5E853] focus:ring-offset-2 focus:ring-offset-[#191C19] disabled:opacity-60 transition-colors"
              >
                {isSubmitting ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <div className="mt-6 border-t border-[#252A24] pt-5">
              <p className="text-xs font-medium uppercase tracking-wider text-[#9BA39A] mb-2.5">
                Demo Workspace Accounts (Click to Fill)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acct) => (
                  <button
                    key={acct.label}
                    type="button"
                    onClick={() => fillDemo(acct)}
                    className="rounded-xl border border-[#2F362E] bg-[#101110]/70 px-3 py-2 text-left hover:border-[#B5E853] hover:bg-[#252A24] transition-colors"
                  >
                    <div className="text-xs font-semibold text-[#D9F99D]">{acct.label}</div>
                    <div className="text-[11px] text-[#9BA39A]">{acct.hint}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
