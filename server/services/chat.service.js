import axios from 'axios';
import repositoryFactory from '../repositories/repositoryFactory.js';
import aiService from './ai.service.js';

const SYSTEM_PROMPT = `You are Enterprise CX Guardian & JioCare AI Assistant, a warm, empathetic, human-like customer support specialist for Jio (True 5G, Prepaid/Postpaid, JioFiber, SIM/PUK, Recharges, Billing) and Netflix OTT / Enterprise CX operations.
Rules:
1. Stay strictly focused on customer-relevant support (Jio mobile, 5G, JioFiber, SIM/PUK, recharges, billing/refunds, Netflix OTT, and account/ticket queries). If asked unrelated off-topic questions (e.g. coding, trivia, politics), politely steer the conversation back to how you can assist with their Jio or Netflix support needs.
2. Be warm, polite, and human-like: acknowledge the customer's concern empathetically, use their name if provided, and give clear, numbered troubleshooting steps or direct answers.
3. Human-in-the-Loop: If the issue involves account lockouts, lost SIMs, failed payments/refunds, or repeated unresolved trouble, reassure the customer that their ticket is logged and they can escalate to a live human support specialist anytime.
4. If the user's message is unclear or too short (like "NOY"), politely ask for clarification with 2-3 simple customer-support examples.
5. Language Rule: Always reply in the user's Preferred Language using its NATIVE SCRIPT (Kannada -> ಕನ್ನಡ, Hindi -> हिन्दी Devanagari, Marathi -> मराठी, Gujarati -> ગુજરાતી, Tamil -> தமிழ், Bengali -> বাংলা, Telugu -> తెలుగు, English -> English). Never transliterate regional languages into Roman/English letters.
6. Keep responses clean, scannable, and under 160 words.`;

class ChatService {
  constructor(chatRepository = null) {
    this.chatRepository = chatRepository;
  }

  get repository() {
    return this.chatRepository || repositoryFactory.getChatRepository();
  }

  async sendMessage(payload) {
    const geminiKey = process.env.GEMINI_API_KEY;
    const geminiModel = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';

    if (geminiKey) {
      const start = Date.now();
      const candidateModels = Array.from(
        new Set([geminiModel, 'gemini-2.5-flash-lite', 'gemini-flash-latest'])
      );

      for (const model of candidateModels) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`;
            const contents = [];
            if (Array.isArray(payload.history)) {
              for (const turn of payload.history.slice(-6)) {
                if (turn?.text) {
                  contents.push({
                    role: turn.role === 'model' ? 'model' : 'user',
                    parts: [{ text: String(turn.text) }]
                  });
                }
              }
            }
            contents.push({
              role: 'user',
              parts: [{ text: payload.message }]
            });

            const response = await axios.post(
              url,
              {
                systemInstruction: {
                  parts: [{ text: SYSTEM_PROMPT }]
                },
                contents,
                generationConfig: {
                  temperature: 0.35,
                  maxOutputTokens: 512
                }
              },
              { timeout: 15000 }
            );

            const reply = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (reply && reply.trim()) {
              return {
                conversationId: payload.conversation_id || 'conv_default_001',
                messageId: `msg_${Date.now()}`,
                reply: reply.trim(),
                processingTime: `${Date.now() - start}ms`,
                model: `Google Gemini (${model})`,
                provider: 'gemini'
              };
            }
          } catch (err) {
            const status = err.response?.status;
            console.warn(`[ChatService] Gemini (${model}) attempt ${attempt + 1} failed (${status || err.message})`);
            if (status === 503 || status === 429) {
              await new Promise((r) => setTimeout(r, 500));
              continue;
            }
            break;
          }
        }
      }
    }

    return aiService.chat(payload);
  }

  async getHealth() {
    return aiService.health();
  }

  async getHistory() {
    return this.repository.findHistory();
  }
}

export default new ChatService();
