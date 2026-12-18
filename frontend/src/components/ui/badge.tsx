import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums transition-colors',
  {
    variants: {
      variant: {
        default: 'border-[#262B38] bg-[#1F2430] text-[#A1A7B5]',
        primary: 'border-[#6366F1]/30 bg-[#6366F1]/14 text-[#818CF8]',
        ai: 'border-[#8B5CF6]/30 bg-[#8B5CF6]/14 text-[#C4B5FD]',
        success: 'border-[#10B981]/25 bg-[#10B981]/12 text-[#10B981]',
        warning: 'border-[#F59E0B]/25 bg-[#F59E0B]/12 text-[#F59E0B]',
        danger: 'border-[#EF4444]/25 bg-[#EF4444]/12 text-[#EF4444]',
        info: 'border-[#38BDF8]/25 bg-[#38BDF8]/12 text-[#38BDF8]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge };
