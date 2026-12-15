import React from 'react';
import { VerificationStatusType } from '../types/api';
import { BadgeTone, StatusBadge } from './StatusBadge';

const TONE_BY_STATUS: Record<VerificationStatusType, BadgeTone> = {
  Pending: 'warning',
  Verified: 'ok',
  Rejected: 'error',
  Expired: 'neutral'
};

interface VerificationStatusBadgeProps {
  status: VerificationStatusType;
}

export const VerificationStatusBadge: React.FC<VerificationStatusBadgeProps> = ({ status }) => {
  return <StatusBadge tone={TONE_BY_STATUS[status]} label={status} />;
};
