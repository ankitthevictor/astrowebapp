# Divtara: project rules
## Product
Personalized guidance that reads the birth chart for timing and pairs it with practical steps for the user's real situation, delivered with a real human guide. Tagline: "Guidance, not guesswork."
Users: Indian professionals and families (18+). Languages: English first; Hinglish later.
Products: free summary, daily note, 1 free Ask a day; Clarity Pack ₹199; guide call ₹499 (20 min); later Guide Circle ₹699/month, 5 questions ₹99, Timing Check ₹299, Two-chart Match ₹599, Year Map ₹999, Decision Session ₹2,500, retreats.
## How advice is made (must stay true)
1 The user's facts come first and override the chart. 2 Steps come from our practice playbooks (Google Sheet), signed off by our coach. 3 Astrology sets the timing and framing. A human guide reviews every paid plan before it unlocks.
## Hard technical rules
- All chart numbers come from our chart engine code. No LLM calculates or guesses positions, houses, dashas or dates.
- Gemini (GEMINI_API_KEY) writes astrology notes from chart facts only, as JSON, citing fact IDs.
- A validator drops any claim citing a fact that doesn't exist.
- Claude (ANTHROPIC_API_KEY, @anthropic-ai/sdk, latest Sonnet) writes the user-facing text from the validated notes + user context + playbooks. It never adds astrology.
- Same user + same question + same chart = same answer: cache answers. Tarot draws are seeded by user ID + question + date so they don't change on refresh.
- All secrets in Secrets; all AI calls server-side only.
- Data in Firestore (Mumbai region). Phone login via Firebase Auth.
## Tone and safety
Calm, practical, no fear, no superstition. Probability words ("supportive", "needs care"), never "will" or "guaranteed". Timing as ranges. Never name astrology systems in user text. Under 120 words per message block.
Never: predict death, illness, accidents, pregnancy or baby's gender, court outcomes, certain divorce; give stock, crypto or betting picks; suggest remedies, gemstones or pujas; give medical, legal or financial advice; read a third person's chart without consent; serve users under 18.
Crisis signals (self-harm, hopelessness): stop astrology, kindly share Tele-MANAS 14416, alert ops.
## Privacy
India DPDP: explicit consent at sign-up, purpose stated, delete-my-data available, no birth data in logs or URLs.
## Working style
Before coding, explain the plan in 5 lines. Change only what the prompt asks. Add tests for logic. Stop after each step for review.
