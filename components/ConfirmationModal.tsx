import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({ 
  isOpen, 
  onClose, 
  onConfirm, 
  title, 
  message,
  confirmLabel = "Confirm"
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
        <div className="p-6 flex flex-col items-center text-center space-y-4">
          <div className="w-12 h-12 bg-red-500/10 text-red-500 rounded-full flex items-center justify-center mb-1">
            <AlertTriangle size={24} />
          </div>
          <h3 className="text-lg font-bold text-gray-100">{title}</h3>
          <p className="text-sm text-gray-400 leading-relaxed">{message}</p>
        </div>
        <div className="flex border-t border-gray-800">
           <button 
             onClick={onClose}
             className="flex-1 py-4 text-sm font-medium text-gray-300 hover:bg-gray-800 transition-colors"
           >
             Cancel
           </button>
           <button 
             onClick={() => { onConfirm(); onClose(); }}
             className="flex-1 py-4 text-sm font-bold text-red-500 hover:bg-red-500/10 border-l border-gray-800 transition-colors"
           >
             {confirmLabel}
           </button>
        </div>
      </div>
    </div>
  );
};