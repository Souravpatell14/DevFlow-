import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md';
  children: ReactNode;
}

export function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
}: ModalShellProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-[#090B10]/75 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className={cn(
          'relative z-10 flex max-h-dvh w-full flex-col overflow-hidden border border-[#363D4E] bg-[#11141C] shadow-2xl sm:max-h-[90dvh] sm:rounded-xl',
          size === 'sm' ? 'sm:max-w-[480px]' : 'sm:max-w-[640px]'
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#262B38] px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-[16px] font-semibold text-[#F4F5F7]">{title}</h3>
            {subtitle ? <p className="mt-0.5 text-xs text-[#8B92A5]">{subtitle}</p> : null}
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close dialog"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
