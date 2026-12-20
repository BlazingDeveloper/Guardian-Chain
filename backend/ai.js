// Optional AI wording. Gemini rephrases the findings; it never changes the
// score, and the rule-based explanation is used whenever it is unavailable.

import { GoogleGenerativeAI } from '@google/generative-ai';
import { explain } from './explain.js';

export async function aiExplain(risk) {
  const fallback = explain(risk);
  const key = process.env.GEMINI_KEY;
  if (!key) return { text: fallback, source: 'rules' };
  try {
    const model = new GoogleGenerativeAI(key).getGenerativeModel({
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      generationConfig: { temperature: 0.2 },
    });
    const prompt = `Explain this wallet risk report to a beginner in at most two short sentences.
Use only the findings given. Do not add new ones, and do not call it safe.
Risk: ${risk.score}/100 (${risk.verdict}). Findings: ${risk.flags.join('; ') || 'none'}.
Checks that could not run: ${risk.unavailable.join(', ') || 'none'}.`;
    const result = await model.generateContent(prompt, { timeout: 5000 });
    const text = result.response.text().trim();
    return text ? { text, source: 'gemini' } : { text: fallback, source: 'rules' };
  } catch (err) {
    console.error('[ai] Gemini unavailable:', err.message);
    return { text: fallback, source: 'rules' };
  }
}
