/**
 * The retrieval-augmented generation (RAG) pipeline, step by step. The UI
 * calls these with the real embedder and model; the tests call them with
 * mocks and fixed vectors.
 *
 *   1. embed the question            -> queryVec (skipped in keyword mode)
 *   2. retrieve the top-k passages   -> results + "found anything relevant?"
 *   3. assemble the prompt           -> exact text the model will see
 *   4. generate (optional)           -> answer text, parsed for citations
 *
 * Rule: if step 2 finds nothing relevant, no model is called and the answer
 * is "I couldn't find that in your documents." The model is also told to
 * say exactly that when the passages don't contain the answer.
 */
import { retrieve } from './search.js';
import { buildRagPrompt, parseAnswer, notFoundAnswer } from './prompt.js';

/**
 * Steps 1 + 2.
 * @param {{ question: string, chunks: object[], mode: string, topK: number, minScore: number, modelId: string,
 *           embedQuery?: (q: string) => Promise<Float32Array|null> }} opts
 */
export async function searchStep({ question, chunks, mode, topK, minScore, modelId, embedQuery }) {
  let queryVec = null;
  let embedError = null;
  const hasVectors = chunks.some((c) => c.vector && c.model === modelId);
  if (mode !== 'keyword' && hasVectors && embedQuery) {
    try {
      queryVec = await embedQuery(question);
    } catch (err) {
      embedError = err;
    }
  }
  const retrieval = retrieve({ mode, query: question, queryVec, chunks, topK, minScore, modelId });
  return { queryVec, embedError, fellBackToKeyword: mode !== 'keyword' && retrieval.mode === 'keyword', ...retrieval };
}

/**
 * Steps 3 + 4. `generate({ system, prompt, messages, onText })` resolves to the full answer text.
 * Returns { prompt, answer } where prompt is null when nothing relevant was found.
 */
export async function answerStep({ question, retrieval, docName, generate, onText }) {
  if (!retrieval.found) return { prompt: null, answer: notFoundAnswer() };
  const prompt = buildRagPrompt(question, retrieval.relevant, docName);
  if (!generate) return { prompt, answer: null };
  const text = await generate({ system: prompt.system, prompt: prompt.prompt, messages: prompt.messages, onText });
  return { prompt, answer: { text, parsed: parseAnswer(text, prompt.sources), local: false } };
}
