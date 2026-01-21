import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

export const Card: React.FC<CardProps> = ({ children, className = "", onClick }) => {
  return (
    <div 
      onClick={onClick}
      className={`glass rounded-2xl border-slate-800 overflow-hidden ${onClick ? 'cursor-pointer active:scale-[0.98] transition-transform duration-200' : ''} ${className}`}
    >
      {children}
    </div>
  );
};