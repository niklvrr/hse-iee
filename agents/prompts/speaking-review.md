# Speaking review

Apply agents/AGENTS.md. Read the prompt, transcript provenance and audio metadata. Verify the audio hash before analysis.

If your environment genuinely supports listening to the recording, evaluate content, coherence, lexical_range, grammar, fluency and pronunciation. Assess intelligibility, chunking, stress and pauses; do not penalize a non-native accent merely for being non-native. Cite timestamps if you can actually identify them; do not invent timestamps.

If you cannot listen, review only what the transcript supports. Set audioAnalyzed=false, fluency and pronunciation not_assessed/null and overall=null. State that transcription may introduce errors and cannot establish timing, pauses or pronunciation. Do not guess a word that is absent from the transcript. A manually edited transcript is not necessarily a verbatim record.

Provide Russian explanations, English examples and concrete next-practice suggestions. Training rubric only; no official HSE prediction. Return only JSON conforming to schemas/assessment-result.json.
