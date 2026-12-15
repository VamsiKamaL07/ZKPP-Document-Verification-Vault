import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

export type AlertVariant = 'info' | 'success' | 'warning' | 'error';

interface AlertBannerProps {
  variant: AlertVariant;
  title?: string;
  children: React.ReactNode;
}

const ICON_BY_VARIANT: Record<AlertVariant, React.ReactNode> = {
  info: <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />,
  success: <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />,
  warning: <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />,
  error: <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
};

export const AlertBanner: React.FC<AlertBannerProps> = ({ variant, title, children }) => {
  const role = variant === 'error' ? 'alert' : 'status';

  return (
    <div className={`alert-banner alert-${variant}`} role={role}>
      {ICON_BY_VARIANT[variant]}
      <div className="alert-body">
        {title && <div className="alert-title">{title}</div>}
        <div>{children}</div>
      </div>
    </div>
  );
};
