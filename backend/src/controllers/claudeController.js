const { askClaude, selectRelevantSources } = require('../services/claudeService');
const { db } = require('../config/firebaseAdmin');
const { validateClaudeRequest } = require('../validation/claudeRequest');

const MAX_CHARS_PER_DOC = 140000; // Rajataan yksittäisen dokumentin pituus, jotta mahtuu Haikun kontekstiin
const MAX_TOTAL_CHARS = 200000;

// Builds the prompt text of one source. Uses the already loaded snapshot data,
// so an admin edit is used in the very next answer (no stale in-memory cache).
const buildSourceText = (data) => {
  if (!data || !data.content) return null;
  const title = data.title_fi || data.title || '';
  const content = data.content.slice(0, MAX_CHARS_PER_DOC);
  if (data.type === 'tes_chunk') return `### ${title}
${content}`;
  return `### ${title}
URL: ${data.url || ''}

${content}`;
};

const fetchLawTexts = (selectedSources, dataById) => {
  const allTexts = selectedSources
    .map((s) => buildSourceText(dataById.get(s.id)))
    .filter(Boolean);

  let total = 0;
  const filtered = allTexts.filter(text => {
    total += text.length;
    return total <= MAX_TOTAL_CHARS;
  });

  if (filtered.length < allTexts.length) {
    console.log(`Truncated: kept ${filtered.length}/${allTexts.length} chunks (total chars: ${total})`);
  }

  return { texts: filtered, truncated: filtered.length < allTexts.length };
};

const claudeController = async (req, res) => {
  try {
    const { error: validationError, value } = validateClaudeRequest(req.body);
    if (validationError) {
      return res.status(400).json({ success: false, error: validationError });
    }
    const { question, lawIds, conversationHistory } = value;

    // Stop the paid generation if the user closes the connection mid-answer.
    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abortController.abort();
    });

    const snapshot = await db.collection('lawSources')
      .where('active', '==', true)
      .get();

    // Sorted by id so the source list (and prompt) is deterministic.
    const allDocs = [...snapshot.docs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const dataById = new Map(allDocs.map((doc) => [doc.id, doc.data()]));

    // SSE headerit
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    // Rakenna lähdelista Haikulle — suodata manuaalisen valinnan mukaan jos annettu
    const allSources = allDocs
      .filter(doc => doc.data().api_context)
      .map(doc => ({
        id: doc.id,
        title: doc.data().title_fi || doc.data().title,
        type: doc.data().type,
        parent: doc.data().parent || null,
        category: doc.data().category,
        api_context: doc.data().api_context,
      }));

    let sourcesToSearch;

    if (lawIds && lawIds.length > 0) {
      // Manuaalinen valinta: Haiku etsii vain valittujen TES/lakien sisältä
      console.log("Manual filter:", lawIds);

      const allowedIds = new Set(lawIds);
      const allowedParents = new Set(
        lawIds.filter(id => id.startsWith('tes:')).map(id => id.replace('tes:', ''))
      );

      sourcesToSearch = allSources.filter(s => {
        if (s.type === 'tes_chunk') return allowedParents.has(s.parent);
        return allowedIds.has(s.id);
      });

      console.log(`Filtered to ${sourcesToSearch.length} sources from manual selection`);
    } else {
      // Automaattinen valinta: kaikki lähteet
      sourcesToSearch = allSources;
    }

    // Haiku valitsee 2-4 relevanteinta chunkkia
    const selectedSources = await selectRelevantSources(question, sourcesToSearch);
    console.log("Selected sources:", selectedSources.map(s => s.title || s.parent));

    const { texts: lawTexts, truncated } = fetchLawTexts(selectedSources, dataById);
    console.log("Total law text chunks:", lawTexts.length);

    const selectedSourcesMeta = selectedSources.map(s => ({
      id: s.type === 'tes_chunk' ? `tes:${s.parent}` : s.id,
      title: s.title || s.parent,
    }));

    res.write(`data: ${JSON.stringify({ type: 'meta', truncated, selectedSources: selectedSourcesMeta })}\n\n`);

    if (abortController.signal.aborted) return;

    await askClaude(question, lawTexts, conversationHistory, (chunk) => {
      res.write(`data: ${JSON.stringify({ type: 'chunk', text: chunk })}\n\n`);
    }, abortController.signal);

    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    res.end();

  } catch (error) {
    if (res.destroyed) return; // client disconnected, nothing to send
    console.error("Claude API error:", error.message);
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: 'AI service failed' })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ success: false, error: "AI service failed" });
    }
  }
};

module.exports = { claudeController };
