import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound, ShieldAlert } from 'lucide-react';

export default function ForgotPasswordPage() {
  return (
    <div className="min-h-screen bg-[#101110] text-[#F4F7F4] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="rounded-2xl border border-[#252A24] bg-[#191C19] px-6 py-8 shadow-2xl sm:px-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#252A24] text-[#B5E853]">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#F4F7F4]">Password Recovery</h1>
          <p className="mt-2 text-sm text-[#9BA39A]">
            Worklog accounts are centrally provisioned by your company workspace administrator.
          </p>

          <div className="mt-5 rounded-xl border border-[#252A24] bg-[#101110]/70 p-4 text-xs text-[#9BA39A] space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[#D9F99D]">
              <ShieldAlert className="h-4 w-4 text-[#B5E853]" />
              <span>How to regain access</span>
            </div>
            <p>
              Contact your organization&apos;s Worklog Administrator to reset or reactivate your
              credentials. Once signed in, you can update your password anytime from{' '}
              <span className="font-medium text-[#F4F7F4]">Profile &amp; Security</span>.
            </p>
          </div>

          <Link
            to="/login"
            className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[#B5E853] hover:text-[#D9F99D]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
