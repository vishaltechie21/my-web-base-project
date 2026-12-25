import React from 'react';

interface AccountsErrorBannerProps {
  title: string;
  message: string;
  onRetry?: () => void;
}

export const AccountsErrorBanner: React.FC<AccountsErrorBannerProps> = ({
  title,
  message,
  onRetry,
}) => {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <i className="fa-solid fa-circle-exclamation mt-0.5 text-rose-600" />
        <div>
          <p className="text-sm font-bold text-rose-900">{title}</p>
          <p className="mt-0.5 text-xs text-rose-700">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 cursor-pointer rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
        >
          Retry
        </button>
      )}
    </div>
  );
};

export default AccountsErrorBanner;
