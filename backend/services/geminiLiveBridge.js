import WebSocket, { WebSocketServer } from 'ws';
import User from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import { verifyJwt } from '../utils/authCrypto.js';
import { getLocalUsers } from '../utils/localStore.js';
import {
  buildCompanionSystemPrompt,
  gatherLiveContext,
  GEMINI_LIVE_MODEL,
  normalizeGeminiVoice,
} from '../routes/aiRoutes.js';
import { consumeAiQuota, getUserQuotaStatus } from '../utils/aiQuota.js';

const GEMINI_LIVE_WS_BASE =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

async function authenticateWsToken(token) {
  if (!token) return null;
  const payload = verifyJwt(token);
  if (!payload?.sub) return null;

  const userId = String(payload.sub);
  let user = null;

  if (getDbStatus() === 'mongodb') {
    user = await User.findById(userId).lean();
  } else {
    user = getLocalUsers().find((u) => String(u._id) === userId) || null;
  }

  if (!user || user.status !== 'active') return null;
  if ((Number(user.tokenVersion) || 0) !== (Number(payload.tv) || 0)) return null;

  return {
    id: String(user._id),
    email: user.email,
    name: user.name,
  };
}

function safeSend(ws, obj) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(obj));
    } catch {
      // ignore closed socket send errors
    }
  }
}

export function attachGeminiLiveBridge(httpServer) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', async (req, socket, head) => {
    let urlObj;
    try {
      urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      socket.destroy();
      return;
    }

    if (urlObj.pathname !== '/api/ai/live') {
      return;
    }

    const token = urlObj.searchParams.get('token') || '';
    const user = await authenticateWsToken(token);
    if (!user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const voiceName = normalizeGeminiVoice(urlObj.searchParams.get('voice') || 'Puck');
    const rawLang = urlObj.searchParams.get('lang') || '';
    const lockedLang = rawLang === 'en' || rawLang === 'mix' ? rawLang : null;

    wss.handleUpgrade(req, socket, head, (clientWs) => {
      void startLiveSession(clientWs, { user, apiKey, voiceName, lockedLang });
    });
  });

  console.log(`[GeminiLive] WebSocket bridge mounted at /api/ai/live (${GEMINI_LIVE_MODEL})`);
}

async function startLiveSession(clientWs, { user, apiKey, voiceName, lockedLang }) {
  let geminiWs = null;
  let geminiReady = false;
  let pingTimer = null;
  let capTimer = null;
  let sessionStartedAt = 0;
  let usagePersisted = false;

  const persistUsedSeconds = () => {
    if (usagePersisted || !sessionStartedAt) return;
    usagePersisted = true;
    const elapsedSec = Math.max(1, Math.round((Date.now() - sessionStartedAt) / 1000));
    void consumeAiQuota(user.id, 'liveSeconds', elapsedSec).catch(() => {});
  };

  const cleanup = () => {
    persistUsedSeconds();
    if (capTimer) {
      clearTimeout(capTimer);
      capTimer = null;
    }
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (geminiWs && geminiWs.readyState <= WebSocket.OPEN) {
      try {
        geminiWs.close();
      } catch {
        // ignore
      }
    }
    geminiWs = null;
  };

  try {
    const quota = await getUserQuotaStatus(user.id);
    if (quota.remaining.liveSeconds <= 5) {
      safeSend(clientWs, {
        type: 'error',
        message: `Daily Live Voice quota reached (${Math.round(quota.limits.liveSeconds / 60)} min/day on ${quota.plan} plan). Resets at 00:00 UTC.`,
      });
      try {
        clientWs.close();
      } catch {
        // ignore
      }
      return;
    }

    const stats = await gatherLiveContext(user.id, user.name);
    const systemPrompt = buildCompanionSystemPrompt(stats, lockedLang, { isLiveVoice: true });

    const upstreamUrl = `${GEMINI_LIVE_WS_BASE}?key=${encodeURIComponent(apiKey)}`;
    geminiWs = new WebSocket(upstreamUrl);

    geminiWs.on('open', () => {
      const setupPayload = {
        setup: {
          model: GEMINI_LIVE_MODEL,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
        },
      };
      safeSend(geminiWs, setupPayload);
    });

    geminiWs.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.setupComplete) {
        geminiReady = true;
        sessionStartedAt = Date.now();
        capTimer = setTimeout(() => {
          safeSend(clientWs, {
            type: 'error',
            message: 'Daily Live Voice limit reached. Session ended cleanly.',
          });
          cleanup();
          try {
            clientWs.close();
          } catch {
            // ignore
          }
        }, Math.max(5000, quota.remaining.liveSeconds * 1000));
        safeSend(clientWs, {
          type: 'ready',
          voice: voiceName,
          model: GEMINI_LIVE_MODEL,
          remainingSeconds: quota.remaining.liveSeconds,
        });
        return;
      }

      const sc = msg.serverContent;
      if (!sc) return;

      if (sc.interrupted) {
        safeSend(clientWs, { type: 'interrupted' });
      }

      if (sc.inputTranscription?.text) {
        safeSend(clientWs, {
          type: 'input_transcript',
          text: sc.inputTranscription.text,
        });
      }

      if (sc.outputTranscription?.text) {
        safeSend(clientWs, {
          type: 'output_transcript',
          text: sc.outputTranscription.text,
        });
      }

      const parts = sc.modelTurn?.parts || [];
      for (const part of parts) {
        if (part.inlineData?.data && String(part.inlineData.mimeType || '').startsWith('audio/')) {
          safeSend(clientWs, {
            type: 'audio',
            data: part.inlineData.data,
            mimeType: part.inlineData.mimeType,
          });
        }
      }

      if (sc.turnComplete) {
        safeSend(clientWs, { type: 'turn_complete' });
      }
    });

    geminiWs.on('error', (err) => {
      console.error('[GeminiLive Upstream Error]', err.message);
      safeSend(clientWs, {
        type: 'error',
        message: 'Lost connection to Gemini Live Voice. Please try reconnecting.',
      });
    });

    geminiWs.on('close', (code, reasonBuf) => {
      const reason = reasonBuf ? reasonBuf.toString() : '';
      if (!geminiReady) {
        safeSend(clientWs, {
          type: 'error',
          message: reason || `Gemini Live session closed (code ${code}).`,
        });
      } else {
        safeSend(clientWs, { type: 'closed', code, reason });
      }
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.close();
        } catch {
          // ignore
        }
      }
      cleanup();
    });

    clientWs.on('message', (raw) => {
      if (!geminiReady || !geminiWs || geminiWs.readyState !== WebSocket.OPEN) return;
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
        safeSend(geminiWs, {
          realtimeInput: {
            audio: {
              mimeType: 'audio/pcm;rate=16000',
              data: msg.data,
            },
          },
        });
      } else if (msg.type === 'audio_end') {
        safeSend(geminiWs, {
          realtimeInput: { audioStreamEnd: true },
        });
      } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
        safeSend(geminiWs, {
          clientContent: {
            turns: [{ role: 'user', parts: [{ text: msg.text.trim() }] }],
            turnComplete: true,
          },
        });
      }
    });

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    pingTimer = setInterval(() => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.ping();
        } catch {
          // ignore
        }
      }
    }, 25000);
  } catch (err) {
    console.error('[GeminiLive Init Error]', err.message);
    safeSend(clientWs, {
      type: 'error',
      message: err.message || 'Failed to start Gemini Live session.',
    });
    cleanup();
    try {
      clientWs.close();
    } catch {
      // ignore
    }
  }
}
