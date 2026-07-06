'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { agentApi } from '@/lib/api';
import {
  INITIAL_WIZARD_DATA,
  WIZARD_STEPS,
  toCreateListingInput,
  validateStep,
  type WizardData,
  type WizardStepIndex,
} from './types';
import {
  StepCharacteristics,
  StepLocation,
  StepPhotos,
  StepPrice,
  StepReview,
  StepTransaction,
} from './steps';

const LAST_STEP = (WIZARD_STEPS.length - 1) as WizardStepIndex;

export function ListingWizard() {
  const router = useRouter();
  const [step, setStep] = useState<WizardStepIndex>(0);
  const [data, setData] = useState<WizardData>(INITIAL_WIZARD_DATA);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const update = (patch: Partial<WizardData>) => {
    setData((prev) => ({ ...prev, ...patch }));
    setError(null);
  };

  const goNext = () => {
    const validationError = validateStep(step, data);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setStep((s) => Math.min(s + 1, LAST_STEP) as WizardStepIndex);
  };

  const goBack = () => {
    setError(null);
    setStep((s) => Math.max(s - 1, 0) as WizardStepIndex);
  };

  const submit = async (status: 'DRAFT' | 'ACTIVE') => {
    const validationError = validateStep(LAST_STEP, data);
    if (validationError) {
      setError(validationError);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      await agentApi.createListing(toCreateListingInput(data, status));
      router.push('/agent');
    } catch {
      setSubmitError('La publication a échoué. Vérifiez vos informations et réessayez.');
      setSubmitting(false);
    }
  };

  const progress = ((step + 1) / WIZARD_STEPS.length) * 100;

  return (
    <div className="max-w-2xl mx-auto">
      {/* Progress bar */}
      <div className="mb-6">
        <div className="flex justify-between mb-2">
          {WIZARD_STEPS.map((label, i) => (
            <span
              key={label}
              className={cn(
                'text-xs font-medium',
                i <= step ? 'text-[var(--color-accent-primary)]' : 'text-[var(--color-text-tertiary)]'
              )}
            >
              {label}
            </span>
          ))}
        </div>
        <div
          className="h-1.5 rounded-full bg-[var(--color-surface-subtle)] overflow-hidden"
          role="progressbar"
          aria-valuenow={step + 1}
          aria-valuemin={1}
          aria-valuemax={WIZARD_STEPS.length}
        >
          <div
            className="h-full rounded-full bg-[var(--color-accent-primary)] transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <h1
        className="text-xl font-bold text-[var(--color-text-primary)] mb-4"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {WIZARD_STEPS[step]}
        <span className="ml-2 text-sm font-normal text-[var(--color-text-tertiary)]">
          Étape {step + 1}/{WIZARD_STEPS.length}
        </span>
      </h1>

      {/* Step body */}
      <div className="mb-6">
        {step === 0 && <StepTransaction data={data} update={update} />}
        {step === 1 && <StepLocation data={data} update={update} />}
        {step === 2 && <StepCharacteristics data={data} update={update} />}
        {step === 3 && <StepPhotos data={data} update={update} />}
        {step === 4 && <StepPrice data={data} update={update} />}
        {step === 5 && <StepReview data={data} update={update} />}
      </div>

      {error && (
        <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {submitError && (
        <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">
          {submitError}
        </p>
      )}

      {/* Nav */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={goBack}
          disabled={step === 0}
          className="inline-flex items-center gap-1 px-4 py-2 rounded-[var(--radius-md)] text-sm font-medium text-[var(--color-text-secondary)] disabled:opacity-40 hover:bg-[var(--color-surface-subtle)] transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-4 h-4" />
          Retour
        </button>

        {step < LAST_STEP ? (
          <button
            type="button"
            onClick={goNext}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-[var(--radius-md)] text-sm font-semibold text-white transition-colors cursor-pointer"
            style={{ background: 'var(--color-accent-primary)' }}
          >
            Suivant
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void submit('DRAFT')}
              disabled={submitting}
              className="px-4 py-2 rounded-[var(--radius-md)] text-sm font-medium border border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] transition-colors cursor-pointer disabled:opacity-50"
            >
              Enregistrer en brouillon
            </button>
            <button
              type="button"
              onClick={() => void submit('ACTIVE')}
              disabled={submitting}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-[var(--radius-md)] text-sm font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--color-accent-primary)' }}
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Publier l’annonce
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
