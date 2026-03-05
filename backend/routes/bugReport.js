const express = require('express');
const router = express.Router();
const OpenAI = require('openai');
const Anthropic = require('@anthropic-ai/sdk');

// ─── AI Bug Report Endpoint ───────────────────────────────────────────────────
// POST /api/bug-report
// Body: { provider, pageUrl, pageTitle, screenshotUrl, xpath, userNote, severity }
router.post('/', async (req, res) => {
    try {
        const {
            provider = 'openai',
            pageUrl,
            pageTitle,
            screenshotUrl,
            xpath,
            userNote,
            severity = 'auto'
        } = req.body;

        if (!pageUrl && !userNote) {
            return res.status(400).json({ error: 'Provide at least pageUrl or userNote' });
        }

        const systemPrompt = `You are an expert QA engineer and bug analyst. 
Analyze the provided context and create a structured bug report.
Always respond with a JSON object in this exact format:
{
  "severity": "critical|high|medium|low",
  "title": "Short bug title (max 80 chars)",
  "description": "Clear description of the bug",
  "steps": ["Step 1", "Step 2", "Step 3"],
  "expectedBehavior": "What should happen",
  "actualBehavior": "What actually happens", 
  "suggestedFix": "Technical recommendation",
  "affectedComponent": "Component or module name",
  "tags": ["tag1", "tag2"]
}`;

        const userPrompt = buildUserPrompt({ pageUrl, pageTitle, screenshotUrl, xpath, userNote, severity });

        let report;

        if (provider === 'claude') {
            report = await callClaude(systemPrompt, userPrompt, screenshotUrl);
        } else {
            report = await callOpenAI(systemPrompt, userPrompt, screenshotUrl);
        }

        return res.json({ report, provider });

    } catch (err) {
        console.error('Bug report error:', err);
        if (err.status === 401) {
            return res.status(401).json({ error: 'Invalid AI API key. Check your environment variables.' });
        }
        return res.status(500).json({ error: err.message || 'AI analysis failed' });
    }
});

// ─── Build Prompt ─────────────────────────────────────────────────────────────
function buildUserPrompt({ pageUrl, pageTitle, screenshotUrl, xpath, userNote, severity }) {
    return `Analyze this bug:

PAGE URL: ${pageUrl || 'Not provided'}
PAGE TITLE: ${pageTitle || 'Not provided'}
XPATH OF AFFECTED ELEMENT: ${xpath || 'Not provided'}
SCREENSHOT: ${screenshotUrl ? `Available at ${screenshotUrl}` : 'No screenshot provided'}
USER NOTE: ${userNote || 'No additional context'}
SEVERITY HINT: ${severity !== 'auto' ? severity : 'Please determine from context'}

Generate a complete, professional bug report as JSON.`;
}

// ─── OpenAI Call ──────────────────────────────────────────────────────────────
async function callOpenAI(systemPrompt, userPrompt, screenshotUrl) {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    const messages = [
        { role: 'system', content: systemPrompt },
    ];

    // Add screenshot if available (GPT-4 Vision)
    if (screenshotUrl) {
        messages.push({
            role: 'user',
            content: [
                { type: 'text', text: userPrompt },
                { type: 'image_url', image_url: { url: screenshotUrl, detail: 'high' } }
            ]
        });
    } else {
        messages.push({ role: 'user', content: userPrompt });
    }

    const response = await openai.chat.completions.create({
        model: screenshotUrl ? 'gpt-4o' : 'gpt-4o-mini',
        messages,
        response_format: { type: 'json_object' },
        max_tokens: 1000,
        temperature: 0.3
    });

    const content = response.choices[0].message.content;
    return JSON.parse(content);
}

// ─── Claude Call ──────────────────────────────────────────────────────────────
async function callClaude(systemPrompt, userPrompt, screenshotUrl) {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

    const content = [];

    if (screenshotUrl) {
        // Fetch image and convert to base64 for Claude
        try {
            const imgResp = await fetch(screenshotUrl);
            const buffer = await imgResp.arrayBuffer();
            const base64 = Buffer.from(buffer).toString('base64');
            const contentType = imgResp.headers.get('content-type') || 'image/jpeg';

            content.push({
                type: 'image',
                source: { type: 'base64', media_type: contentType, data: base64 }
            });
        } catch {
            // Image fetch failed, continue without image
        }
    }

    content.push({ type: 'text', text: userPrompt });

    const response = await anthropic.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1000,
        system: systemPrompt,
        messages: [{ role: 'user', content }]
    });

    const text = response.content[0].text;
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Claude did not return valid JSON');
    return JSON.parse(jsonMatch[0]);
}

module.exports = router;
