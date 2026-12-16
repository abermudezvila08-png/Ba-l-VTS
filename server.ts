import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import dns from 'dns/promises';
import net from 'net';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function isPrivateIp(ip: string): boolean {
  const normalized = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    const lower = normalized.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe80:')) return true;
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL inválida.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten enlaces http o https.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Host no permitido.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Dirección de red privada no permitida.');
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (records.length === 0) {
      throw new Error('No se pudo resolver el dominio.');
    }
    for (const rec of records) {
      if (isPrivateIp(rec.address)) {
        throw new Error('Destino de red privada no permitido.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('no permitido')) {
      throw err;
    }
    throw new Error('No se pudo verificar el dominio remoto.');
  }

  return parsed;
}

function extractMetaTags(html: string): { title?: string; description?: string } {
  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']{1,300})["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']{1,300})["'][^>]+property=["']og:title["']/i)?.[1];
  const ogDesc =
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{1,600})["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']{1,600})["'][^>]+property=["']og:description["']/i)?.[1];
  const titleTag = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1];

  return {
    title: (ogTitle ?? titleTag)?.trim(),
    description: ogDesc?.trim(),
  };
}

async function fetchPublicMetadata(rawUrl: string): Promise<{ title?: string; description?: string }> {
  try {
    const safeUrl = await assertSafePublicUrl(rawUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; VTSBovedaBot/1.0)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (!response.ok) return {};
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/html')) return {};
      const text = (await response.text()).slice(0, 120_000);
      return extractMetaTags(text);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return {};
  }
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'Verifica la clave GEMINI_API_KEY en el panel Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Límite de cuota alcanzado temporalmente. Intenta de nuevo en unos momentos.',
    };
  }
  return {
    status: 500,
    message: msg || 'Error al procesar con Gemini AI.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/classify', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY no configurada en Settings > Secrets.',
        });
        return;
      }

      const body = req.body as {
        url?: unknown;
        note?: unknown;
        fileName?: unknown;
        localRef?: unknown;
        durationSec?: unknown;
        fileSizeBytes?: unknown;
      };

      const url = typeof body.url === 'string' ? body.url.trim().slice(0, 1000) : '';
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '';
      const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 300) : '';
      const localRef = typeof body.localRef === 'string' ? body.localRef.trim().slice(0, 500) : '';
      const durationSec = typeof body.durationSec === 'number' && Number.isFinite(body.durationSec) ? body.durationSec : 0;
      const fileSizeBytes =
        typeof body.fileSizeBytes === 'number' && Number.isFinite(body.fileSizeBytes) ? body.fileSizeBytes : 0;

      if (!url && !note && !fileName && !localRef) {
        res.status(400).json({ error: 'Envía al menos un enlace, archivo o descripción para clasificar.' });
        return;
      }

      let meta: { title?: string; description?: string } = {};
      if (url && /^https?:\/\//i.test(url)) {
        meta = await fetchPublicMetadata(url);
      }

      const promptContext = [
        url ? `Enlace recibido: ${url}` : '',
        localRef ? `Referencia local del dispositivo: ${localRef}` : '',
        fileName ? `Nombre del archivo local: ${fileName}` : '',
        note ? `Nota o descripción del usuario: ${note}` : '',
        meta.title ? `Título detectado en página: ${meta.title}` : '',
        meta.description ? `Descripción detectada en página: ${meta.description}` : '',
        durationSec > 0 ? `Duración real medida: ${Math.round(durationSec)} segundos` : '',
        fileSizeBytes > 0 ? `Tamaño real del archivo: ${fileSizeBytes} bytes` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'Eres un archivista multimedia experto que clasifica videos en español según el tema tratado. ' +
          'Elige un tema principal claro entre: Tecnología, Música, Legal, Cristianos, Productividad, Diseño, Educación, Negocios, Noticias u otro tema específico corto (1-2 palabras). ' +
          'Por ejemplo: temas bíblicos como Nehemías, las puertas, el muro y los 52 días van en "Cristianos"; herramientas como N8N o GitHub van en "Tecnología"; Office en laptop va en "Productividad" o "Tecnología". ' +
          'Redacta un resumen claro de "parte del contenido" (2-3 oraciones útiles para identificar qué contiene antes de reproducir o borrar).',
        input: `Clasifica y describe este video/recurso para archivarlo:\n\n${promptContext}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Título descriptivo y limpio en español.' },
              topic: {
                type: 'string',
                description: 'Tema principal (ej: Tecnología, Música, Legal, Cristianos, Productividad, Diseño).',
              },
              subtopic: { type: 'string', description: 'Subtema específico (ej: Automatización n8n, Nehemías / Biblia).' },
              summary: {
                type: 'string',
                description: 'Resumen de parte del contenido (2-3 oraciones claras en español).',
              },
              tags: {
                type: 'array',
                items: { type: 'string' },
                description: '3 a 5 etiquetas clave.',
              },
              estimatedDurationSec: {
                type: 'integer',
                description: 'Duración estimada en segundos si no se midió una real.',
              },
              platformLabel: {
                type: 'string',
                description: 'Origen detectado (Facebook, X, Dropbox, Archivo Local, Web).',
              },
            },
            required: ['title', 'topic', 'subtopic', 'summary', 'tags', 'estimatedDurationSec', 'platformLabel'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawJson);
      res.json({
        classification: parsed,
        fetchedMeta: meta,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/find-match', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY no configurada en Settings > Secrets.' });
        return;
      }

      const body = req.body as {
        query?: unknown;
        items?: Array<{
          id: string;
          title: string;
          topic: string;
          subtopic?: string;
          summary: string;
          tags?: string[];
        }>;
      };

      const query = typeof body.query === 'string' ? body.query.trim().slice(0, 300) : '';
      const items = Array.isArray(body.items) ? body.items.slice(0, 60) : [];

      if (!query || items.length === 0) {
        res.status(400).json({ error: 'Indica qué video deseas reproducir.' });
        return;
      }

      const catalog = items
        .map(
          (item) =>
            `ID: ${item.id} | Título: ${item.title} | Tema: ${item.topic} (${item.subtopic || ''}) | Etiquetas: ${(item.tags || []).join(', ')} | Contenido: ${item.summary}`
        )
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'Encuentra el video del catálogo que mejor responde a la petición del usuario para reproducirlo ahora mismo.',
        input: `Petición del usuario: "${query}"\n\nCatálogo archivado:\n${catalog}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              matchedId: { type: 'string', description: 'ID exacto del video más relevante o cadena vacía si ninguno coincide.' },
              reason: { type: 'string', description: 'Breve explicación en español de por qué se seleccionó ese video.' },
            },
            required: ['matchedId', 'reason'],
          },
        },
      });

      const result = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(result);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/pro/ai-edit-plan', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY no configurada en Settings > Secrets.' });
        return;
      }

      const body = req.body as {
        title?: unknown;
        topic?: unknown;
        summary?: unknown;
        goalPrompt?: unknown;
        durationSec?: unknown;
      };

      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : 'Video sin título';
      const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 80) : 'General';
      const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 600) : '';
      const goalPrompt = typeof body.goalPrompt === 'string' ? body.goalPrompt.trim().slice(0, 500) : '';
      const durationSec = typeof body.durationSec === 'number' && body.durationSec > 0 ? Math.min(body.durationSec, 3600) : 30;

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'Eres un director de postproducción y diseño audiovisual. Genera un plan de edición profesional en español ' +
          'con letras/subtítulos cronometrados, titular gráfico estilo Canva, estilo visual y recomendación de cuño VTS.',
        input:
          `Video: ${title}\nTema: ${topic}\nDuración: ${Math.round(durationSec)}s\nContenido: ${summary}\n` +
          `Instrucción del editor: ${goalPrompt || 'Mejorar impacto visual, añadir letras claras y cuño VTS protegido.'}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headlineOverlay: { type: 'string', description: 'Titular gráfico corto para superponer en pantalla (máx 45 caracteres).' },
              subtitleText: { type: 'string', description: 'Texto o letra principal para subtítulo destacado.' },
              effectPreset: {
                type: 'string',
                description: 'Uno de: cinematic, editorial, noir, golden, crisp',
              },
              vtsSubLabel: { type: 'string', description: 'Texto secundario breve para acompañar al cuño VTS.' },
              cutRecommendations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    timestamp: { type: 'string' },
                    action: { type: 'string' },
                    reason: { type: 'string' },
                  },
                  required: ['timestamp', 'action', 'reason'],
                },
              },
            },
            required: ['headlineOverlay', 'subtitleText', 'effectPreset', 'vtsSubLabel', 'cutRecommendations'],
          },
        },
      });

      const plan = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({ plan });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/pro/download-media', async (req: Request, res: Response) => {
    try {
      const body = req.body as { url?: unknown };
      const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'Proporciona una URL válida.' });
        return;
      }

      let safeUrl = await assertSafePublicUrl(rawUrl);

      // Convert Dropbox file links (?dl=0 -> ?dl=1) automatically when it's a file link (/s/ or /scl/fi/)
      if (
        safeUrl.hostname.includes('dropbox.com') &&
        (safeUrl.pathname.startsWith('/s/') || safeUrl.pathname.startsWith('/scl/fi/'))
      ) {
        safeUrl.searchParams.set('dl', '1');
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      let upstream: globalThis.Response;
      try {
        upstream = await fetch(safeUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; VTSBovedaFetcher/1.0)',
          },
        });
      } finally {
        clearTimeout(timer);
      }

      // If redirected to a safe public CDN (common for Dropbox ?dl=1), verify redirect target cleanly
      if (upstream.status >= 300 && upstream.status < 400) {
        const loc = upstream.headers.get('location');
        if (loc) {
          const nextUrl = await assertSafePublicUrl(new URL(loc, safeUrl).toString());
          const controller2 = new AbortController();
          const timer2 = setTimeout(() => controller2.abort(), 20000);
          try {
            upstream = await fetch(nextUrl.toString(), {
              method: 'GET',
              redirect: 'manual',
              signal: controller2.signal,
            });
            safeUrl = nextUrl;
          } finally {
            clearTimeout(timer2);
          }
        }
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const contentLength = Number(upstream.headers.get('content-length') || '0');

      if (!upstream.ok || (!contentType.startsWith('video/') && !contentType.includes('octet-stream'))) {
        const host = safeUrl.hostname.replace(/^www\./, '');
        res.json({
          downloadableDirectly: false,
          platform: host,
          statusCode: upstream.status,
          contentType,
          reason:
            host.includes('facebook.com') || host.includes('x.com') || host.includes('twitter.com')
              ? `El enlace de ${host} es una página social protegida que no expone un flujo MP4 directo sin sesión o extractor nativo.`
              : host.includes('dropbox.com') && safeUrl.pathname.includes('/fo/')
                ? 'Este enlace apunta a una carpeta compartida de Dropbox (/fo/), no a un archivo MP4 individual.'
                : `El servidor remoto respondió con contenido tipo "${contentType || 'HTML'}" en lugar de un archivo de video directo.`,
        });
        return;
      }

      const MAX_BYTES = 45 * 1024 * 1024; // 45 MB safe proxy limit
      if (contentLength > MAX_BYTES) {
        res.status(413).json({
          error: 'El video supera el límite de 45 MB del proxy directo. Descárgalo en tu dispositivo y súbelo en Estudio VTS.',
        });
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength > MAX_BYTES) {
        res.status(413).json({
          error: 'El video supera el límite de 45 MB del proxy directo.',
        });
        return;
      }

      const filenameFromPath = path.basename(safeUrl.pathname) || 'video_vts_pro.mp4';
      res.setHeader('Content-Type', contentType || 'video/mp4');
      res.setHeader('X-Media-Filename', filenameFromPath);
      res.setHeader('X-Media-Bytes', String(arrayBuf.byteLength));
      res.send(Buffer.from(arrayBuf));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'No se pudo descargar el recurso remoto.',
      });
    }
  });

  app.get('/api/canva/status', (_req: Request, res: Response) => {
    const connected = Boolean(process.env.CANVA_ACCESS_TOKEN);
    res.json({
      connected,
      provider: 'Canva Connect API',
      localLibraryReady: true,
    });
  });

  // Vite dev middleware or production static files
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VTS Boveda server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
