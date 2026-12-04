import { useRef, useState } from "react";
import type { InsuranceRequest } from "../types/domain";

export type SubmitRequest = (data: Partial<InsuranceRequest>) => void | Promise<void>;

export function useRequestSubmission(onSubmit: SubmitRequest) {
  const active = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const submit = async (data: Partial<InsuranceRequest>) => {
    if (active.current) return;
    active.current = true;
    setSubmitting(true);
    setSubmissionError("");
    try {
      await onSubmit(data);
    } catch (cause) {
      setSubmissionError(cause instanceof Error ? cause.message : "La demande n’a pas pu être enregistrée.");
    } finally {
      active.current = false;
      setSubmitting(false);
    }
  };
  return { submit, submitting, submissionError };
}
