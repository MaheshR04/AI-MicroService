import axios from 'axios';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import chatService from '../services/chat.service.js';

const SUPPORTED_TTS_LANGS = new Set(['en', 'hi', 'mr', 'gu', 'ta', 'bn', 'te', 'kn']);

const splitTextForTts = (text, maxLen = 180) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const chunks = [];
  let remaining = clean;
  while (remaining.length > maxLen) {
    let splitIdx = remaining.lastIndexOf('।', maxLen);
    if (splitIdx < 40) splitIdx = remaining.lastIndexOf('.', maxLen);
    if (splitIdx < 40) splitIdx = remaining.lastIndexOf(' ', maxLen);
    if (splitIdx < 1) splitIdx = maxLen;
    chunks.push(remaining.slice(0, splitIdx + 1).trim());
    remaining = remaining.slice(splitIdx + 1).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
};

/**
 * @desc Process chat message and receive AI response
 * @route POST /api/v1/chat
 * @access Public / Authenticated
 */
export const sendChatMessage = asyncHandler(async (req, res, next) => {
  const { message, conversationId, conversation_id, customerId, customer_id } = req.body;

  // 1. Input Validation Fallback Check
  if (!message || typeof message !== 'string' || !message.trim()) {
    throw new ApiError(400, 'Message content is required and cannot be empty.');
  }

  const selectedConversationId = conversationId || conversation_id || 'conv_default_001';
  const selectedCustomerId = customerId || customer_id || 'cust_1001';

  // Pass through optional multi-turn history
  const aiResult = await chatService.sendMessage({
    message: message.trim(),
    conversation_id: selectedConversationId,
    customer_id: selectedCustomerId,
    history: Array.isArray(req.body.history) ? req.body.history : []
  });

  // 3. Return Standardized Response
  if (res.ok) {
    return res.ok(aiResult, 'AI response processed successfully');
  }

  return res.status(200).json({
    success: true,
    message: 'AI response processed successfully',
    data: aiResult,
    errors: null
  });
});

/**
 * @desc Get AI chat service status
 * @route GET /api/v1/chat/health
 * @access Public / Authenticated
 */
export const getChatHealth = asyncHandler(async (req, res, next) => {
  const healthData = await chatService.getHealth();

  if (res.ok) {
    return res.ok(healthData, 'Chat AI service status retrieved successfully');
  }

  return res.status(200).json({
    success: true,
    message: 'Chat AI service status retrieved successfully',
    data: healthData,
    errors: null
  });
});

/**
 * @desc Get chat history list
 * @route GET /api/v1/chat/history
 * @access Public / Authenticated
 */
export const getChatHistory = asyncHandler(async (req, res, next) => {
  const historyData = await chatService.getHistory();

  if (res.ok) {
    return res.ok(historyData, 'Chat history retrieved successfully');
  }

  return res.status(200).json({
    success: true,
    message: 'Chat history retrieved successfully',
    data: historyData,
    errors: null
  });
});

/**
 * @desc Convert text to native-language speech (MP3 audio stream)
 * @route POST /api/v1/chat/tts
 */
export const textToSpeech = asyncHandler(async (req, res) => {
  const { text, lang = 'en' } = req.body || {};
  if (!text || typeof text !== 'string' || !text.trim()) {
    throw new ApiError(400, 'Text is required for TTS.');
  }

  const elevenLabsKey = process.env.ELEVENLABS_API_KEY;
  const elevenLabsVoiceId = process.env.ELEVENLABS_VOICE_ID || 'EXAVITQu4vr4xnSDxMaL';
  const elevenLabsModel = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2';

  const cleanSpeechText = text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[*_`#>|•→]/g, ' ')
    .replace(/₹\s*/g, lang === 'kn' ? 'ರೂಪಾಯಿ ' : 'rupees ')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2500);

  // 0. Kannada-specific Neural TTS (ElevenLabs v2 does not support Kannada script natively)
  if (lang === 'kn') {
    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata('kn-IN-SapnaNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(cleanSpeechText);
      const chunks = [];
      for await (const chunk of audioStream) {
        chunks.push(chunk);
      }
      const audioBuf = Buffer.concat(chunks);
      if (audioBuf.length > 0) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Length', audioBuf.length);
        return res.status(200).send(audioBuf);
      }
    } catch (err) {
      console.warn('[TTS] Kannada Neural TTS failed, falling back to Google TTS:', err.message);
    } finally {
      if (typeof tts.close === 'function') {
        try { tts.close(); } catch {}
      }
    }
  }

  // 1. Primary for other languages: ElevenLabs Multilingual v2 (clear, calm customer-care voice & tone)
  if (elevenLabsKey && lang !== 'kn') {
    try {
      const elUrl = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(elevenLabsVoiceId)}`;
      const elRes = await axios.post(
        elUrl,
        {
          text: cleanSpeechText,
          model_id: elevenLabsModel,
          voice_settings: {
            stability: 0.58,
            similarity_boost: 0.82,
            style: 0.15,
            use_speaker_boost: true
          }
        },
        {
          responseType: 'arraybuffer',
          headers: {
            'xi-api-key': elevenLabsKey,
            'Content-Type': 'application/json',
            'Accept': 'audio/mpeg'
          },
          timeout: 20000
        }
      );

      const audioBuf = Buffer.from(elRes.data);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', audioBuf.length);
      return res.status(200).send(audioBuf);
    } catch (err) {
      console.warn('[TTS] ElevenLabs failed, falling back to standard TTS:', err.message);
    }
  }

  // 2. Fallback: Google TTS stream
  const targetLang = SUPPORTED_TTS_LANGS.has(lang) ? lang : 'en';
  const chunks = splitTextForTts(text, 180).slice(0, 12);

  const audioBuffers = [];
  for (const chunk of chunks) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(targetLang)}&q=${encodeURIComponent(chunk)}`;
    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 10000
    });
    audioBuffers.push(Buffer.from(response.data));
  }

  const combined = Buffer.concat(audioBuffers);
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Content-Length', combined.length);
  return res.status(200).send(combined);
});

export default {
  sendChatMessage,
  getChatHealth,
  getChatHistory
};
