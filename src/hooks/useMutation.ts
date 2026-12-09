import { useRef, useState } from 'react';

export function useMutation<TInput, TOutput>(
  action: (input: TInput) => Promise<TOutput>,
): { run: (input: TInput) => Promise<TOutput | undefined>; pending: boolean; error: string | null } {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  async function run(input: TInput): Promise<TOutput | undefined> {
    if (pending) return undefined;
    setPending(true);
    setError(null);
    try {
      return await action(input);
    } catch (mutationError) {
      const message = mutationError instanceof Error ? mutationError.message : 'Unable to save change';
      if (mounted.current) setError(message);
      return undefined;
    } finally {
      if (mounted.current) setPending(false);
    }
  }

  return { run, pending, error };
}
