import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  caption?: React.ReactNode;
  accent?: 'blue' | 'green' | 'amber' | 'red';
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  icon,
  caption,
  accent = 'blue'
}) => {
  return (
    <div className="card stat-card">
      <div className="stat-card-top">
        <div className="stat-label">{label}</div>
        <div className={`stat-icon stat-icon-${accent}`}>{icon}</div>
      </div>
      <div className="stat-value">{value}</div>
      {caption && <div className="stat-caption">{caption}</div>}
    </div>
  );
};
