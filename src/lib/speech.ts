export interface SpeechResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

/**
 * Rebuilds the full transcript from the recogniser's result list.
 *
 * Browsers differ: some deliver partial results even when told not to, and each event can
 * carry a growing version of the same sentence. Appending event by event therefore repeats
 * words. Recomputing the text from the whole list, and replacing rather than appending,
 * gives the same correct sentence however many events arrive.
 */
export function transcriptFromResults(results: ArrayLike<SpeechResultLike>): { final: string; interim: string } {
  const final: string[] = [];
  const interim: string[] = [];
  for (let i = 0; i < results.length; i++) {
    const text = (results[i][0]?.transcript ?? '').trim();
    if (!text) continue;
    (results[i].isFinal ? final : interim).push(text);
  }
  return { final: final.join(' '), interim: interim.join(' ') };
}
