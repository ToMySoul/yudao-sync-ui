import React, { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';

interface ConfirmDeleteButtonProps {
  onConfirm: () => void;
  title?: string;
  confirmText?: string;
  disabled?: boolean;
}

export const ConfirmDeleteButton: React.FC<ConfirmDeleteButtonProps> = ({
  onConfirm,
  title = '删除',
  confirmText = '确认',
  disabled = false,
}) => {
  const [confirming, setConfirming] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!confirming) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setConfirming(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setConfirming(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [confirming]);

  if (confirming) {
    return (
      <span ref={containerRef} className="inline-flex items-center gap-1 ml-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onConfirm();
            setConfirming(false);
          }}
          className="px-2 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors whitespace-nowrap"
        >
          {confirmText}
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setConfirming(false);
          }}
          className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
        >
          取消
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        setConfirming(true);
      }}
      className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors disabled:opacity-40"
      title={title}
      aria-label={title}
    >
      <Trash2 className="w-3.5 h-3.5" />
    </button>
  );
};
