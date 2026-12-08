import type { InputHTMLAttributes, Ref } from 'react';
import { cn } from '@/shared/lib/cn';
import { controlClasses } from './styles';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  ref?: Ref<HTMLInputElement>;
}

/** Champ texte. text-base sur mobile : évite le zoom automatique d'iOS au focus. */
export function Input({ className, type = 'text', ...props }: InputProps) {
  return <input type={type} className={cn(controlClasses, 'h-11', className)} {...props} />;
}
