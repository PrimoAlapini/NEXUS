import type { Ref, TextareaHTMLAttributes } from 'react';
import { cn } from '@/shared/lib/cn';
import { controlClasses } from './styles';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: Ref<HTMLTextAreaElement>;
}

/** Zone de texte sur plusieurs lignes (questionnaire, message au secrétariat). */
export function Textarea({ className, rows = 4, ...props }: TextareaProps) {
  return <textarea rows={rows} className={cn(controlClasses, 'py-2.5', className)} {...props} />;
}
