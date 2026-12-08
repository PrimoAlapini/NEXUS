import { cn } from '@/shared/lib/cn';
import { initials } from '@/shared/lib/initials';

const sizes = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-12 text-base' } as const;

interface AvatarProps {
  name: string;
  size?: keyof typeof sizes;
  className?: string;
}

/** Pastille ronde avec les initiales. Le nom complet est lu par les lecteurs d'écran. */
export function Avatar({ name, size = 'md', className }: AvatarProps) {
  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-border bg-primary-soft font-bold text-primary-text',
        sizes[size],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
