import { ArrowRight, ClipboardList } from 'lucide-react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/locales';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Input } from '@/shared/ui/Input';
import { buttonClasses } from '@/shared/ui/styles';
import { Textarea } from '@/shared/ui/Textarea';
import { DEMO_QUESTIONS } from '../demo';

/** Questions du modèle (maquette 11). « Rédiger le brouillon » passe à l'étape suivante. */
export function QuestionnaireStep({ onSubmit }: { onSubmit: () => void }) {
  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary-soft text-primary-text">
            <ClipboardList className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-2xl font-semibold">{t('documents.questionnaire.title')}</h2>
            <p className="text-sm text-muted">{t('documents.questionnaire.hint')}</p>
          </div>
        </div>

        {DEMO_QUESTIONS.map((question, index) => (
          <Field
            key={question.id}
            label={`${index + 1}. ${question.label}`}
            hint={question.section}
            optional={question.optional}
          >
            {(control) =>
              question.multiline ? (
                <Textarea defaultValue={question.answer} {...control} />
              ) : (
                <Input defaultValue={question.answer} {...control} />
              )
            }
          </Field>
        ))}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link to={ROUTES.documents} className={buttonClasses({ variant: 'secondary' })}>
            {t('documents.questionnaire.saveLater')}
          </Link>
          <Button type="submit">
            {t('documents.questionnaire.submit')}
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      </form>
    </Card>
  );
}
