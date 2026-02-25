import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export const Input: React.FC<InputProps> = ({ label, className = '', ...props }) => {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{label}</label>
      <input 
        className={`bg-gray-800 border border-gray-700 text-gray-100 rounded-md px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all ${className}`}
        {...props}
      />
    </div>
  );
};
